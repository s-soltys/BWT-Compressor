// Pixel-art sprites in a Mistral-inspired identity: ink, orange, yellow, white.
// Sprites are string grids; each character maps to a palette color, '.' is transparent.
// Canvases are rendered at native pixel size and scaled up with image-rendering: pixelated.

const PALETTE = {
  k: '#0a0a0a',
  o: '#ff7000',
  w: '#ffffff',
  y: '#ffd500',
};

export const SPRITES = {
  bot: [
    '.....yy.....',
    '.....kk.....',
    '..kkkkkkkk..',
    '..kooooook..',
    '..kwwoowwk..',
    '..kwwoowwk..',
    '..kooooook..',
    '..kooyyook..',
    '..kooooook..',
    '..kkkkkkkk..',
    '...kk..kk...',
    '..kkk..kkk..',
  ],
  cat: [
    '..k......k..',
    '..kk....kk..',
    '..kooooook..',
    '.kkooooookk.',
    '.koyyooyyok.',
    '.koyyooyyok.',
    '.kooooooook.',
    '.kooowwoook.',
    '.koowwwwook.',
    '..kkkkkkkk..',
    '..kk....kk..',
    '..kkk..kkk..',
  ],
  heart: [
    '.oo..oo.',
    'oooooooo',
    'oooooooo',
    'oooooooo',
    '.oooooo.',
    '..oooo..',
    '...oo...',
    '........',
  ],
  fox: [
    '..k......k..',
    '..kk....kk..',
    '..ko....ok..',
    '.kkooooookk.',
    '.kooooooook.',
    '.kokkookkok.',
    '.koowwwwook.',
    '.koowkkwook.',
    '.kooowwoook.',
    '..kkkkkkkk..',
    '..kk....kk..',
    '..kkk..kkk..',
  ],
  foxBlink: [
    '..k......k..',
    '..kk....kk..',
    '..ko....ok..',
    '.kkooooookk.',
    '.kooooooook.',
    '.kooooooook.',
    '.koowwwwook.',
    '.koowkkwook.',
    '.kooowwoook.',
    '..kkkkkkkk..',
    '..kk....kk..',
    '..kkk..kkk..',
  ],
};

export function drawSprite(canvas, rows) {
  canvas.width = rows[0].length;
  canvas.height = rows.length;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  rows.forEach((row, y) => {
    row.split('').forEach((ch, x) => {
      const color = PALETTE[ch];
      if (!color) return;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    });
  });
}

export function initPixels(root = document) {
  root.querySelectorAll('canvas[data-sprite]').forEach((canvas) => {
    const rows = SPRITES[canvas.dataset.sprite];
    if (rows) drawSprite(canvas, rows);
  });
}
