import { loadWasm, run, bwtPrimary } from './wasm.js';
import { initPixels } from './pixel.js';
import { initGuide, guideSay } from './guide.js';

const $ = (id) => document.getElementById(id);
const encoder = new TextEncoder();
const decoder = new TextDecoder();

let lastBytes = null;
let lastCompressed = null;
let lastMtf = null;

const printable = (b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '·');
const previewText = (bytes, max = 60) =>
  Array.from(bytes.slice(0, max), printable).join('') + (bytes.length > max ? '…' : '');

function downloadBlob(blob, name, linkEl) {
  const url = URL.createObjectURL(blob);
  if (linkEl) {
    linkEl.href = url;
    linkEl.download = name;
    linkEl.hidden = false;
  } else {
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

// ---------------- hero ----------------

initPixels();

// ---------------- pipeline ----------------

function renderRle(bytes, originalLen) {
  const chips = $('rle-out');
  chips.innerHTML = '';
  let i = 0;
  while (i < bytes.length) {
    const h = bytes[i++];
    const chip = document.createElement('span');
    if (h < 128) {
      const len = h + 1;
      chip.className = 'chip';
      chip.textContent = JSON.stringify(decoder.decode(bytes.slice(i, i + len)));
      i += len;
    } else {
      chip.className = 'chip rep';
      chip.textContent = `${JSON.stringify(String.fromCharCode(bytes[i]))} × ${h - 125}`;
      i += 1;
    }
    chips.appendChild(chip);
  }
  $('rle-summary').textContent =
    `${originalLen} bytes → ${bytes.length} bytes after RLE. ` +
    (bytes.length <= originalLen ? 'Runs collapsed.' : 'No long runs — literal packets only.');
}

function parseSa(bytes) {
  const out = [];
  for (let i = 0; i + 4 <= bytes.length; i += 4) {
    out.push(new DataView(bytes.buffer, bytes.byteOffset + i, 4).getUint32(0, true));
  }
  return out;
}

// 2D pixel grid of rotations. Without `order` the rows stay in their original
// order; with it (rotation_order from Rust, order[rank] = rotation start) the
// rows are sorted and the last column is highlighted as the BWT output.
// When animate is set, rows glide to their new positions (FLIP technique).
function renderBwtGrid(chars, order, highlightLast = false, animate = false) {
  const grid = $('bwt-grid');
  const n = chars.length;
  const prevTop = new Map();
  if (animate) {
    grid.querySelectorAll('.bwt-row').forEach((row) => {
      prevTop.set(row.dataset.start, row.getBoundingClientRect().top);
    });
  }
  grid.innerHTML = '';
  const starts = order && order.length === n
    ? order
    : Array.from({ length: n }, (_, i) => i);
  starts.forEach((start, rank) => {
    const row = document.createElement('div');
    row.className = 'bwt-row';
    row.dataset.start = start;
    const idx = document.createElement('span');
    idx.className = 'bwt-idx';
    idx.textContent = String(rank).padStart(2, '0');
    row.appendChild(idx);
    for (let k = 0; k < n; k++) {
      const cell = document.createElement('span');
      cell.className = 'bwt-cell' + (highlightLast && k === n - 1 ? ' last' : '');
      cell.textContent = chars[(start + k) % n];
      row.appendChild(cell);
    }
    grid.appendChild(row);
  });
  if (!animate || !prevTop.size) return;
  grid.querySelectorAll('.bwt-row').forEach((row) => {
    const before = prevTop.get(row.dataset.start);
    if (before === undefined) return;
    const delta = before - row.getBoundingClientRect().top;
    if (!delta) return;
    row.style.transition = 'none';
    row.style.transform = `translateY(${delta}px)`;
  });
  requestAnimationFrame(() => {
    grid.querySelectorAll('.bwt-row').forEach((row) => {
      row.style.transition = 'transform 600ms cubic-bezier(0.22, 1, 0.36, 1)';
      row.style.transform = '';
    });
  });
}

function renderMtf(bytes) {
  const bars = $('mtf-out');
  bars.innerHTML = '';
  const n = Math.min(bytes.length, 96);
  for (let i = 0; i < n; i++) {
    const bar = document.createElement('div');
    bar.className = 'bar';
    bar.style.height = `${Math.max(3, (bytes[i] / 255) * 100)}%`;
    bar.title = `index ${bytes[i]}`;
    bars.appendChild(bar);
  }
  $('stage-mtf').querySelector('.stage-note').textContent =
    `MTF output: ${bytes.length} symbols. ` +
    (bytes.length ? `First values: ${Array.from(bytes.slice(0, 16)).join(', ')} …` : '');
}

function runPipeline() {
  const text = $('input-text').value;
  const bytes = encoder.encode(text);
  $('stages').hidden = false;
  lastBytes = bytes;
  lastCompressed = null;
  $('verify-btn').disabled = true;
  $('download-btn').hidden = true;
  $('compress-out').textContent = '';
  $('hex-preview').hidden = true;

  const rle = run('stage_rle', bytes);
  renderRle(rle, bytes.length);

  const bwtFull = run('stage_bwt', rle);
  const primaryFull = bwtPrimary();
  $('bwt-summary').textContent =
    `BWT of the full RLE block: ${rle.length} bytes, primary index ${primaryFull}. ` +
    `Last column preview: “${previewText(bwtFull)}”`;

  // 2D pixel view: at most 12 rotations so the grid stays readable
  const trunc = rle.slice(0, 12);
  const sortBtn = $('sort-btn');
  if (trunc.length >= 2) {
    const chars = Array.from(trunc, printable);
    const order = parseSa(run('stage_sa', trunc));
    const bwt2d = run('stage_bwt', trunc);
    const primary2d = bwtPrimary();
    renderBwtGrid(chars, null);
    sortBtn.disabled = false;
    sortBtn.onclick = () => {
      renderBwtGrid(chars, order, true, true);
      $('bwt-primary').textContent =
        `Last column = BWT output: “${previewText(bwt2d)}” · primary index ${primary2d}`;
      guideSay('sorted');
    };
    $('bwt-primary').textContent = `${trunc.length} rotations · then sort`;
  } else {
    sortBtn.disabled = true;
    $('bwt-grid').innerHTML = '';
    $('bwt-primary').textContent = 'Need at least 2 bytes for the grid view.';
  }

  const mtf = run('stage_mtf', bwtFull);
  lastMtf = mtf;
  renderMtf(mtf);
  guideSay('run');
}

// ---------------- arithmetic illustration ----------------

const MAX_TOTAL = 16383;
const BATCH = 10;
const INC = 16;

function makeIllModel() {
  const freq = new Array(256).fill(1);
  let cum = new Array(257).fill(0);
  let since = 0;
  const rebuild = () => {
    cum = new Array(257).fill(0);
    for (let i = 255; i >= 0; i--) cum[i] = cum[i + 1] + freq[i];
    since = 0;
  };
  rebuild();
  return {
    cum: () => cum,
    freq: (s) => freq[s],
    update(s) {
      freq[s] += INC;
      if (++since >= BATCH) {
        if (cum[0] + BATCH * INC > MAX_TOTAL) {
          for (let i = 0; i < 256; i++) freq[i] = Math.floor((freq[i] + 1) / 2);
        }
        rebuild();
      }
    },
  };
}

let arithAnim = null;

function fitArithCanvas() {
  const canvas = $('arith-canvas');
  const w = canvas.parentElement.clientWidth;
  if (!w) return;
  canvas.width = w;
  canvas.height = Math.max(170, Math.round(w * 0.26));
  if (!arithAnim) drawArithPlaceholder();
}

function drawArithPlaceholder() {
  const canvas = $('arith-canvas');
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#0a0a0a';
  ctx.font = `${Math.max(12, Math.round(canvas.width / 40))}px ui-monospace, monospace`;
  ctx.fillText('Run the pipeline first.', 16, 40);
}

// 60fps requestAnimationFrame loop: within each symbol step the highlighted
// slice eases from the whole code interval down to the symbol's share.
function animateArithmetic() {
  if (arithAnim) cancelAnimationFrame(arithAnim);
  fitArithCanvas();
  const canvas = $('arith-canvas');
  const ctx = canvas.getContext('2d');
  const symbols = Array.from((lastMtf || new Uint8Array(0)).slice(0, 24));
  if (!symbols.length) {
    drawArithPlaceholder();
    return;
  }
  const model = makeIllModel();
  const STEP_MS = 1100;
  let step = 0;
  let stepStart = performance.now();

  const draw = (now) => {
    const t = Math.min(1, (now - stepStart) / STEP_MS);
    const e = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
    const s = symbols[step];
    const cum = model.cum();
    const total = cum[0];
    const W = canvas.width;
    const H = canvas.height;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    const x0 = 16;
    const span = W - 32;
    const trackY = Math.round(H * 0.42);
    const trackH = Math.round(H * 0.32);
    ctx.fillStyle = '#fff3e6';
    ctx.fillRect(x0, trackY, span, trackH);
    ctx.strokeStyle = '#0a0a0a';
    ctx.lineWidth = 2;
    ctx.strokeRect(x0, trackY, span, trackH);

    // highlighted slice eases from the full interval to the symbol's share
    const sliceA = x0 + span * (cum[s + 1] / total);
    const sliceB = x0 + span * (cum[s] / total);
    const a = x0 + (sliceA - x0) * e;
    const b = x0 + span + (sliceB - (x0 + span)) * e;
    ctx.fillStyle = '#ff7000';
    ctx.fillRect(a, trackY, Math.max(2, b - a), trackH);

    const p = model.freq(s) / total;
    const bits = -Math.log2(p);
    ctx.fillStyle = '#0a0a0a';
    ctx.font = `${Math.max(12, Math.round(W / 48))}px ui-monospace, monospace`;
    ctx.fillText(
      `step ${step + 1}/${symbols.length} · '${printable(s)}' (code ${s}) · p = ${p.toFixed(4)} · ≈ ${bits.toFixed(2)} bits`,
      x0, Math.round(H * 0.24)
    );
    ctx.fillStyle = '#555555';
    ctx.font = `${Math.max(10, Math.round(W / 64))}px ui-monospace, monospace`;
    ctx.fillText('orange slice = the symbol’s share → it becomes the whole interval', x0, Math.round(H * 0.92));

    if (t < 1) {
      arithAnim = requestAnimationFrame(draw);
      return;
    }
    model.update(s);
    step += 1;
    if (step >= symbols.length) {
      arithAnim = null;
      return;
    }
    stepStart = now;
    arithAnim = requestAnimationFrame(draw);
  };
  arithAnim = requestAnimationFrame(draw);
}

// ---------------- compress / verify ----------------

function compressText() {
  lastCompressed = run('compress_pipe', lastBytes);
  const ratio = lastBytes.length ? (100 * lastCompressed.length / lastBytes.length).toFixed(1) : '0';
  $('compress-out').className = 'status ok';
  $('compress-out').textContent =
    `${lastBytes.length} → ${lastCompressed.length} bytes (${ratio}% of original)`;
  const hex = Array.from(lastCompressed.slice(0, 48), (b) => b.toString(16).padStart(2, '0')).join(' ');
  $('hex-preview').textContent = `header + payload preview:\n${hex}${lastCompressed.length > 48 ? ' …' : ''}`;
  $('hex-preview').hidden = false;
  downloadBlob(new Blob([lastCompressed]), 'output.bwt', $('download-btn'));
  $('verify-btn').disabled = false;
  guideSay('compressed');
}

function verifyRoundtrip() {
  try {
    const restored = run('decompress_pipe', lastCompressed);
    const same = restored.length === lastBytes.length && restored.every((b, i) => b === lastBytes[i]);
    $('compress-out').className = same ? 'status ok' : 'status err';
    $('compress-out').textContent = same
      ? '✓ Round-trip verified: decompressed output is byte-identical to the input.'
      : '✗ Mismatch — something went wrong.';
    if (same) guideSay('verified');
  } catch (e) {
    $('compress-out').className = 'status err';
    $('compress-out').textContent = `Decompression failed: ${e.message}`;
  }
}

// ---------------- files ----------------

$('file-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file || !wasmReady()) return;
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    const compressed = run('compress_pipe', bytes);
    const ratio = bytes.length ? (100 * compressed.length / bytes.length).toFixed(1) : '0';
    $('file-compress-out').className = 'status ok';
    $('file-compress-out').textContent =
      `${file.name}: ${bytes.length} → ${compressed.length} bytes (${ratio}%)`;
    downloadBlob(new Blob([compressed]), file.name + '.bwt', $('file-download-btn'));
  } catch (err) {
    $('file-compress-out').className = 'status err';
    $('file-compress-out').textContent = err.message;
  }
});

$('bwt-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file || !wasmReady()) return;
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    const restored = run('decompress_pipe', bytes);
    $('file-decompress-out').className = 'status ok';
    $('file-decompress-out').textContent =
      `${file.name}: decompressed to ${restored.length} bytes`;
    const name = file.name.replace(/\.bwt$/, '') || 'restored.bin';
    downloadBlob(new Blob([restored]), name, $('bwt-download-btn'));
  } catch (err) {
    $('file-decompress-out').className = 'status err';
    $('file-decompress-out').textContent = `Not a valid .bwt file: ${err.message}`;
  }
});

// ---------------- boot ----------------

$('run-btn').addEventListener('click', runPipeline);
$('compress-btn').addEventListener('click', compressText);
$('verify-btn').addEventListener('click', verifyRoundtrip);
$('arith-btn').addEventListener('click', animateArithmetic);

fitArithCanvas();
window.addEventListener('resize', fitArithCanvas);
initGuide();

function wasmReady() {
  return $('wasm-status').dataset.ready === '1';
}

loadWasm()
  .then(() => {
    $('wasm-status').textContent = 'Rust → WebAssembly ready. Type some text and run the pipeline.';
    $('wasm-status').dataset.ready = '1';
    $('run-btn').disabled = false;
  })
  .catch((e) => {
    $('wasm-status').className = 'status err';
    $('wasm-status').textContent = `Failed to load WASM: ${e.message}`;
  });
