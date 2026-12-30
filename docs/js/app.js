import { loadWasm, run, bwtPrimary } from './wasm.js';
import { initPixels } from './pixel.js';
import { buildRleLesson } from './learn-rle.js';
import { buildBwtLesson } from './learn-bwt.js';
import { buildMtfLesson } from './learn-mtf.js';
import { buildArithLesson } from './learn-arith.js';

const $ = (id) => document.getElementById(id);
const encoder = new TextEncoder();
const decoder = new TextDecoder();

let lastBytes = null;
let lastCompressed = null;
let lessons = [];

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

  lessons.forEach((lesson) => lesson.destroy());
  lessons = [];

  const rle = run('stage_rle', bytes);
  renderRle(rle, bytes.length);
  lessons.push(buildRleLesson($('learn-rle'), { bytes, rle }));

  const bwtFull = run('stage_bwt', rle);
  const primaryFull = bwtPrimary();
  $('bwt-summary').textContent =
    `BWT of the full RLE block: ${rle.length} bytes, primary index ${primaryFull}. ` +
    `Last column preview: “${previewText(bwtFull)}”`;

  // rotation lesson uses a small block so the grid stays readable
  const trunc = rle.slice(0, 12);
  if (trunc.length >= 2) {
    const chars = Array.from(trunc, printable);
    const order = parseSa(run('stage_sa', trunc));
    run('stage_bwt', trunc);
    const primary = bwtPrimary();
    lessons.push(buildBwtLesson($('learn-bwt'), { chars, order, primary }));
  } else {
    $('learn-bwt').innerHTML = '<p class="learn-note">Need at least 2 bytes for the rotation lesson.</p>';
  }

  const mtf = run('stage_mtf', bwtFull);
  renderMtf(mtf);
  lessons.push(buildMtfLesson($('learn-mtf'), { input: bwtFull, output: mtf }));
  lessons.push(buildArithLesson($('learn-arith'), { output: mtf }));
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

// ---------------- boot ----------------

$('run-btn').addEventListener('click', runPipeline);
$('compress-btn').addEventListener('click', compressText);
$('verify-btn').addEventListener('click', verifyRoundtrip);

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
