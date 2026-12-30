// RLE lesson: animates how the real RLE output was produced from the input.
import { createPlayer, cell, row, label } from './player.js';

const printable = (b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '·');

function parsePackets(rle) {
  const packets = [];
  let i = 0;
  while (i < rle.length) {
    const h = rle[i++];
    if (h < 128) {
      const len = h + 1;
      packets.push({ type: 'literal', data: Array.from(rle.slice(i, i + len)) });
      i += len;
    } else {
      packets.push({ type: 'repeat', char: rle[i], count: h - 125 });
      i += 1;
    }
  }
  return packets;
}

function assignSpans(bytes, packets) {
  let pos = 0;
  for (const p of packets) {
    const len = p.type === 'literal' ? p.data.length : p.count;
    p.span = [pos, pos + len];
    pos += len;
  }
  return pos === bytes.length;
}

function legend() {
  const r = row();
  r.append(label('legend'));
  r.append(cell('abc', 'literal'), label('literal packet'));
  r.append(cell('3×a', 'repeat'), label('repeat packet'));
  r.append(cell('run', 'run'), label('bytes being read'));
  return r;
}


function sizeBar(value, max, color) {
  const track = document.createElement('div');
  track.style.cssText = 'background:var(--cream);border:1px solid var(--ink);height:14px;width:120px;display:inline-block;';
  const fill = document.createElement('div');
  fill.style.cssText = `background:${color};height:100%;width:${Math.min(100, (value / max) * 100)}%;transition:width 400ms ease;`;
  track.append(fill);
  return track;
}

function sizeRow(consumed, produced, total) {
  const r = row();
  r.append(label('size so far'));
  r.append(sizeBar(consumed, total, '#0a0a0a'), label(`${consumed} B input`));
  r.append(sizeBar(produced, total, '#ff7000'), label(`${produced} B RLE`));
  return r;
}

export function buildRleLesson(container, { bytes, rle }) {
  const packets = parsePackets(rle);
  assignSpans(bytes, packets);
  const chars = Array.from(bytes, printable);

  const inputRow = (highlight) => {
    const r = row();
    r.append(label('input'));
    chars.forEach((ch, i) => {
      const inSpan = highlight && i >= highlight[0] && i < highlight[1];
      r.append(cell(ch, inSpan ? 'run active' : highlight ? 'dim' : ''));
    });
    return r;
  };

  const frames = [{
    caption: 'Run-length encoding (RLE) shrinks repeated bytes. Colors: orange = repeat packet, white = literal packet, yellow = the run being read.',
    draw: (d) => { d.append(inputRow(null)); d.append(legend()); },
  }];

  let produced = 0;
  packets.forEach((p) => {
    const isRepeat = p.type === 'repeat';
    produced += isRepeat ? 2 : 1 + p.data.length;
    const text = isRepeat
      ? `Repeat packet: ${p.count}× “${printable(p.char)}” → stored as count + byte (2 bytes).`
      : `Literal packet: ${p.data.length} raw byte(s) copied as-is: ${JSON.stringify(p.data.map(printable).join(''))}.`;
    frames.push({
      caption: text,
      draw: (d) => {
        d.append(inputRow(p.span));
        const arrow = row();
        arrow.append(label(''));
        arrow.append(label(`↓ read ${p.span[1] - p.span[0]} byte(s)`, 'learn-arrow'));
        d.append(arrow);
        const pr = row();
        pr.append(label('packet'));
        pr.append(cell(isRepeat ? `${p.count}×${printable(p.char)}` : JSON.stringify(p.data.map(printable).join('')), isRepeat ? 'repeat' : 'literal'));
        d.append(pr);
        d.append(sizeRow(p.span[1], produced, bytes.length));
      },
    });
  });

  frames.push({
    caption: `Done: ${bytes.length} input bytes became ${rle.length} RLE bytes across ${packets.length} packet(s).`,
    draw: (d) => {
      d.append(inputRow(null));
      const pr = row();
      pr.append(label('packets'));
      packets.forEach((p) => pr.append(cell(p.type === 'repeat' ? `${p.count}×${printable(p.char)}` : 'lit', p.type === 'repeat' ? 'repeat' : 'literal')));
      d.append(pr);
      d.append(sizeRow(bytes.length, rle.length, bytes.length));
    },
  });

  return createPlayer(container, { frames, interval: 2200 });
}
