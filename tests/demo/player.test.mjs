import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEl, installDocument } from './helpers.mjs';

installDocument();
const { createPlayer } = await import('../../docs/js/player.js');

function makeFrames(n) {
  return Array.from({ length: n }, (_, i) => ({ caption: `frame ${i}`, draw() {} }));
}

test('player steps through frames and wraps manually', () => {
  const container = makeEl('div');
  const player = createPlayer(container, { frames: makeFrames(3), interval: 10000 });
  const caption = container.children[1];
  assert.equal(caption.textContent, 'frame 0');
  player.show(1);
  assert.equal(caption.textContent, 'frame 1');
  player.show(3);
  assert.equal(caption.textContent, 'frame 0');
  player.show(-1);
  assert.equal(caption.textContent, 'frame 2');
  player.destroy();
});

test('skip-to-end button jumps to the last frame', () => {
  const container = makeEl('div');
  createPlayer(container, { frames: makeFrames(3), interval: 10000 });
  const controls = container.children[2];
  controls.children[3].click(); // end button
  assert.equal(container.children[1].textContent, 'frame 2');
});

test('play stops at the last frame instead of looping forever', async () => {
  const container = makeEl('div');
  const player = createPlayer(container, { frames: makeFrames(2), interval: 20 });
  const playBtn = container.children[2].children[1];
  playBtn.click();
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(playBtn.textContent, '▶ Play');
  assert.equal(container.children[1].textContent, 'frame 1');
  player.destroy();
});
