import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEl, installDocument, loadWasm, collectCaptions } from './helpers.mjs';

installDocument();
const { buildRleLesson } = await import('../../docs/js/learn-rle.js');
const { buildBwtLesson } = await import('../../docs/js/learn-bwt.js');
const { buildMtfLesson } = await import('../../docs/js/learn-mtf.js');
const { buildArithLesson } = await import('../../docs/js/learn-arith.js');
const { w, run } = await loadWasm();

const printable = (b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '·');
const enc = new TextEncoder();

function bwtFixture(text) {
  const input = enc.encode(text);
  const rle = run('stage_rle', input);
  const trunc = rle.slice(0, 12);
  const chars = Array.from(trunc, printable);
  const sa = run('stage_sa', trunc);
  const order = [];
  for (let i = 0; i + 4 <= sa.length; i += 4) order.push(new DataView(sa.buffer, sa.byteOffset + i, 4).getUint32(0, true));
  run('stage_bwt', trunc);
  const primary = w.bwt_primary();
  return { input, rle, trunc, chars, order, primary };
}

test('RLE lesson explains repeat and literal packets', () => {
  // "aaab": repeat packet (3×a = header 128, 'a') + literal packet ('b')
  const bytes = new Uint8Array([97, 97, 97, 98]);
  const rle = new Uint8Array([128, 97, 0, 98]);
  const container = makeEl('div');
  const captions = collectCaptions(container, buildRleLesson(container, { bytes, rle }));
  assert.ok(captions.some((c) => c.includes('Repeat packet: 3×')), 'repeat packet explained');
  assert.ok(captions.some((c) => c.includes('Literal packet')), 'literal packet explained');
  assert.ok(captions.some((c) => c.includes('bytes saved')), 'savings summarized');
});

test('RLE lesson truncates long inputs for readability', () => {
  const bytes = enc.encode('aaabbbcccaaabbbccc'.repeat(10));
  const rle = run('stage_rle', bytes);
  const container = makeEl('div');
  const captions = collectCaptions(container, buildRleLesson(container, { bytes, rle }));
  assert.ok(captions.some((c) => c.includes('truncated for readability')), 'truncation disclosed');
});

test('BWT rotation order reproduces the Rust BWT last column', () => {
  const { trunc, chars, order } = bwtFixture('banana bandana');
  const n = chars.length;
  const lastCol = order.map((start) =>
    Array.from({ length: n }, (_, k) => chars[(start + k) % n])[n - 1]);
  assert.deepEqual(lastCol, Array.from(run('stage_bwt', trunc), printable));
});

test('BWT primary index marks the original rotation', () => {
  for (const text of ['banana bandana', 'aaaa', 'abcabc', 'mississippi']) {
    const { chars, order, primary } = bwtFixture(text);
    const n = chars.length;
    const row = Array.from({ length: n }, (_, k) => chars[(order[primary] + k) % n]).join('');
    assert.equal(row, chars.join(''), `primary row mismatch for ${text}`);
  }
});

test('BWT lesson narrates rotations, sorting and primary index', () => {
  const { chars, order, primary } = bwtFixture('banana bandana');
  const container = makeEl('div');
  const captions = collectCaptions(container, buildBwtLesson(container, { chars, order, primary }));
  assert.ok(captions.some((c) => c.includes('Rotation 0')), 'rotations introduced');
  assert.ok(captions.some((c) => c.includes('Sort step')), 'sorting step-by-step');
  assert.ok(captions.some((c) => c.includes('primary index')), 'primary index explained');
  assert.ok(captions.some((c) => c.includes('BWT output')), 'output explained');
});

test('MTF worked example produces the expected indices', () => {
  const container = makeEl('div');
  const captions = collectCaptions(container, buildMtfLesson(container, {}));
  assert.ok(captions.some((c) => c.includes('output 3')), 'index 3 output shown');
  assert.ok(captions.some((c) => c.includes('average index 1.67')), 'stats computed');
});

test('MTF lesson renders real pipeline values without overflow', () => {
  const { input, rle } = bwtFixture('banana bandana');
  const bwtFull = run('stage_bwt', rle);
  const mtf = run('stage_mtf', bwtFull);
  const container = makeEl('div');
  const captions = collectCaptions(container, buildMtfLesson(container, { input: bwtFull, output: mtf }));
  assert.ok(captions.some((c) => c.includes('real pipeline output')), 'real values shown');
});

test('arithmetic lesson narrows the interval correctly and stays in [0,1]', () => {
  const container = makeEl('div');
  const captions = collectCaptions(container, buildArithLesson(container, {}));
  assert.ok(captions.some((c) => c.includes('Interval narrowed to [0.000, 0.500]')), 'first narrowing correct');
  assert.ok(captions.some((c) => c.includes('bits total so far')), 'bits counter present');
  assert.ok(captions.some((c) => c.includes('Decoding mirrors this')), 'decoder explained');
  for (const c of captions) {
    const m = c.match(/Interval narrowed to \[([\d.]+), ([\d.]+)\]/);
    if (m) {
      const lo = Number(m[1]);
      const hi = Number(m[2]);
      assert.ok(lo >= 0 && lo < hi && hi <= 1, `interval out of bounds: ${c}`);
    }
  }
});

test('arithmetic lesson links to real MTF data', () => {
  const { rle } = bwtFixture('banana bandana');
  const bwtFull = run('stage_bwt', rle);
  const mtf = run('stage_mtf', bwtFull);
  const container = makeEl('div');
  const captions = collectCaptions(container, buildArithLesson(container, { output: mtf }));
  assert.ok(captions.some((c) => c.includes('actual MTF sequence')), 'real data shown');
});
