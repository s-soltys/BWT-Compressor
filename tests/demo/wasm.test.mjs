import test from 'node:test';
import assert from 'node:assert/strict';
import { loadWasm } from './helpers.mjs';

const { run } = await loadWasm();
const enc = new TextEncoder();

test('pipeline stages compose: RLE then BWT then MTF', () => {
  const input = enc.encode('banana bandana');
  const rle = run('stage_rle', input);
  const bwt = run('stage_bwt', rle);
  const mtf = run('stage_mtf', bwt);
  assert.ok(rle.length > 0 && bwt.length === rle.length && mtf.length === bwt.length);
});

test('stage_sa rotation order matches stage_bwt output', () => {
  const input = enc.encode('banana bandana');
  const rle = run('stage_rle', input);
  const trunc = rle.slice(0, 12);
  const sa = run('stage_sa', trunc);
  const order = [];
  for (let i = 0; i + 4 <= sa.length; i += 4) order.push(new DataView(sa.buffer, sa.byteOffset + i, 4).getUint32(0, true));
  const chars = Array.from(trunc, (b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '·'));
  const n = chars.length;
  const lastCol = order.map((start) => chars[(start + n - 1) % n]);
  const expected = Array.from(run('stage_bwt', trunc), (b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '·'));
  assert.deepEqual(lastCol, expected);
});
