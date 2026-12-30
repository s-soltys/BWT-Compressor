import test from 'node:test';
import assert from 'node:assert/strict';
import { loadWasm } from './helpers.mjs';

const { run } = await loadWasm();
const enc = new TextEncoder();

test('WASM compress/decompress round trip is byte-identical', () => {
  const input = enc.encode('banana bandana'.repeat(5));
  const compressed = run('compress_pipe', input);
  const restored = run('decompress_pipe', compressed);
  assert.deepEqual([...restored], [...input]);
});

test('WASM round trip works on binary data', () => {
  const input = new Uint8Array(256).map((_, i) => i);
  const compressed = run('compress_pipe', input);
  const restored = run('decompress_pipe', compressed);
  assert.deepEqual([...restored], [...input]);
});

test('pipeline stages compose: RLE then BWT then MTF', () => {
  const input = enc.encode('banana bandana');
  const rle = run('stage_rle', input);
  const bwt = run('stage_bwt', rle);
  const mtf = run('stage_mtf', bwt);
  assert.ok(rle.length > 0 && bwt.length === rle.length && mtf.length === bwt.length);
});
