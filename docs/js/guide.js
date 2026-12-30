// Pixel fox guide: a small animated character with dialog boxes that
// reacts to the user's progress through the demo.
import { drawSprite, SPRITES } from './pixel.js';

const MESSAGES = {
  intro: "Hi, I'm Pixel the fox! Press Run pipeline below and I'll show you around.",
  run: 'Nice! Now open stage 02 and press Sort rotations — watch the last column turn yellow.',
  sorted: 'That yellow column is the BWT output. Stage 03 turns those bytes into tiny codes.',
  compressed: 'Compressed! Hit Decompress & verify to prove the round trip is byte-identical.',
  verified: 'Byte-identical round trip! Try compressing your own file in the Files section.',
};

let foxCanvas = null;
let dismissed = false;

function say(key) {
  const el = document.getElementById('guide-text');
  if (el && MESSAGES[key]) el.textContent = MESSAGES[key];
}

export function guideSay(key) {
  if (!dismissed) say(key);
}

export function initGuide() {
  foxCanvas = document.getElementById('guide-fox');
  const aside = document.getElementById('guide');
  drawSprite(foxCanvas, SPRITES.fox);
  aside.hidden = false;
  say('intro');
  document.getElementById('guide-close').addEventListener('click', () => {
    dismissed = true;
    aside.hidden = true;
  });
  setInterval(() => {
    if (dismissed || document.hidden) return;
    drawSprite(foxCanvas, SPRITES.foxBlink);
    setTimeout(() => drawSprite(foxCanvas, SPRITES.fox), 150);
  }, 2800);
}
