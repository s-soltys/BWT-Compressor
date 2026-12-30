import { loadWasm, run, bwtPrimary } from './wasm.js';
import { HeroRing, BwtScene } from './scene3d.js';

const $ = (id) => document.getElementById(id);
const encoder = new TextEncoder();
const decoder = new TextDecoder();

let bwtScene = null;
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

new HeroRing($('hero-canvas'), 'Burrows-Wheeler · transform · compress · decompress · ');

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

  // 3D view: at most 12 rotations so the matrix stays readable
  if (bwtScene) { bwtScene.dispose(); bwtScene = null; }
  const trunc = rle.slice(0, 12);
  const sortBtn = $('sort-btn');
  if (trunc.length >= 2) {
    const chars = Array.from(trunc, printable);
    const order = parseSa(run('stage_sa', trunc));
    const bwt3d = run('stage_bwt', trunc);
    const primary3d = bwtPrimary();
    bwtScene = new BwtScene($('bwt-canvas'), chars, order);
    sortBtn.disabled = false;
    sortBtn.onclick = async () => {
      sortBtn.disabled = true;
      await bwtScene.sort();
      $('bwt-primary').textContent =
        `Last column = BWT output: “${previewText(bwt3d)}” · primary index ${primary3d}`;
    };
    $('bwt-primary').textContent = `${trunc.length} rotations · drag to orbit · then sort`;
  } else {
    sortBtn.disabled = true;
    $('bwt-primary').textContent = 'Need at least 2 bytes for the 3D view.';
  }

  const mtf = run('stage_mtf', bwtFull);
  lastMtf = mtf;
  renderMtf(mtf);

  $('stages').hidden = false;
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

let arithTimer = null;

function animateArithmetic() {
  if (arithTimer) clearInterval(arithTimer);
  const canvas = $('arith-canvas');
  const ctx = canvas.getContext('2d');
  const symbols = Array.from((lastMtf || new Uint8Array(0)).slice(0, 24));
  if (!symbols.length) {
    ctx.fillStyle = '#8b98ad';
    ctx.fillText('Run the pipeline first.', 20, 40);
    return;
  }
  const model = makeIllModel();
  let step = 0;
  arithTimer = setInterval(() => {
    const s = symbols[step];
    const cum = model.cum();
    const total = cum[0];
    const W = canvas.width;
    const H = canvas.height;
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, W, H);

    // current code interval fills the track; the chosen symbol's slice is highlighted
    const x0 = 30;
    const x1 = W - 30;
    const span = x1 - x0;
    ctx.fillStyle = '#1a2338';
    ctx.fillRect(x0, 90, span, 60);
    const a = x0 + span * (cum[s + 1] / total);
    const b = x0 + span * (cum[s] / total);
    ctx.fillStyle = '#4cc9f0';
    ctx.fillRect(a, 90, Math.max(1.5, b - a), 60);

    const p = model.freq(s) / total;
    const bits = -Math.log2(p);
    ctx.fillStyle = '#e6ecf5';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(
      `step ${step + 1}/${symbols.length} · symbol '${printable(s)}' (code ${s}) · p = ${p.toFixed(4)} · ≈ ${bits.toFixed(2)} bits`,
      x0, 50
    );
    ctx.fillStyle = '#8b98ad';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('the highlighted slice is the symbol’s share of the current code interval — it then becomes the whole interval (zoom)', x0, 190);

    model.update(s);
    if (++step >= symbols.length) clearInterval(arithTimer);
  }, 750);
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
$('arith-btn').addEventListener('click', animateArithmetic);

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
