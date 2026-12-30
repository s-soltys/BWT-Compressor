import { loadWasm, run, bwtPrimary } from './wasm.js';
import { initPixels } from './pixel.js';

const $ = (id) => document.getElementById(id);
const encoder = new TextEncoder();
const decoder = new TextDecoder();

let lastBytes = null;
let lastCompressed = null;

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
    };
    $('bwt-primary').textContent = `${trunc.length} rotations · then sort`;
  } else {
    sortBtn.disabled = true;
    $('bwt-grid').innerHTML = '';
    $('bwt-primary').textContent = 'Need at least 2 bytes for the grid view.';
  }

  const mtf = run('stage_mtf', bwtFull);
  renderMtf(mtf);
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
}

function verifyRoundtrip() {
  try {
    const restored = run('decompress_pipe', lastCompressed);
    const same = restored.length === lastBytes.length && restored.every((b, i) => b === lastBytes[i]);
    $('compress-out').className = same ? 'status ok' : 'status err';
    $('compress-out').textContent = same
      ? '✓ Round-trip verified: decompressed output is byte-identical to the input.'
      : '✗ Mismatch — something went wrong.';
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
