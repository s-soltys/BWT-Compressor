// Pixel fox guide: a small animated character with dialog boxes that
// explains each section as the user scrolls, and reacts to actions.
import { drawSprite, SPRITES } from './pixel.js';

const MESSAGES = {
  welcome: "Hi, I'm Pixel the fox! Scroll down — I'll explain each part as you go.",
  pipeline: 'Four stages: RLE, BWT, MTF, arithmetic coding. Each one makes the data more compressible.',
  playground: 'Type some text and press Run pipeline — every stage runs for real in Rust (WebAssembly).',
  bwt: 'Each row is a rotation of your block. Sort them and the yellow last column becomes the BWT output.',
  mtf: 'Move-to-front: clustered bytes become tiny numbers, and tiny codes compress better.',
  arith: 'Adaptive arithmetic coding: each symbol’s slice of the interval becomes the new, smaller interval.',
  compress: 'Compress with Rust, then verify the round trip comes back byte-identical.',
  files: 'Compress or decompress your own files here — they never leave your device.',
  run: 'Nice! Now open stage 02 and press Sort rotations — watch the last column turn yellow.',
  sorted: 'That yellow column is the BWT output. Stage 03 turns those bytes into tiny codes.',
  compressed: 'Compressed! Hit Decompress & verify to prove the round trip is byte-identical.',
  verified: 'Byte-identical round trip! Try compressing your own file in the Files section.',
};

let foxCanvas = null;
let dismissed = false;

function say(key) {
  if (dismissed) return;
  const el = document.getElementById('guide-text');
  if (el && MESSAGES[key]) el.textContent = MESSAGES[key];
}

export function guideSay(key) {
  say(key);
}

// Scroll spy: the last [data-guide] element above the reading line (35% of
// the viewport) drives the dialog, so the fox narrates as you scroll.
function setupScrollSpy() {
  const targets = Array.from(document.querySelectorAll('[data-guide]'));
  let ticking = false;
  const update = () => {
    ticking = false;
    const line = window.scrollY + window.innerHeight * 0.35;
    let current = null;
    for (const el of targets) {
      if (el.getBoundingClientRect().top + window.scrollY <= line) current = el;
    }
    if (current) say(current.dataset.guide);
  };
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  }, { passive: true });
  update();
}

export function initGuide() {
  foxCanvas = document.getElementById('guide-fox');
  const aside = document.getElementById('guide');
  drawSprite(foxCanvas, SPRITES.fox);
  aside.hidden = false;
  say('welcome');
  document.getElementById('guide-close').addEventListener('click', () => {
    dismissed = true;
    aside.hidden = true;
  });
  setInterval(() => {
    if (dismissed || document.hidden) return;
    drawSprite(foxCanvas, SPRITES.foxBlink);
    setTimeout(() => drawSprite(foxCanvas, SPRITES.fox), 150);
  }, 2800);
  setupScrollSpy();
}
