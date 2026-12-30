// MTF lesson: a small worked example showing the list, the current symbol's
// index, and the move-to-front update after every symbol.
import { createPlayer, cell, row, label } from './player.js';

const ALPHABET = ['A', 'B', 'C', 'D'];
const SEQUENCE = ['B', 'A', 'B', 'D', 'A', 'B'];

export function buildMtfLesson(container, { output } = {}) {
  let list = [...ALPHABET];
  const outputs = [];
  const frames = [{
    caption: 'Worked example: move-to-front keeps a list of symbols. Each input symbol is replaced by its current index in the list.',
    draw: (d) => {
      const r = row();
      r.append(label('list'));
      list.forEach((s, i) => r.append(cell(`${i}:${s}`)));
      d.append(r);
    },
  }];

  SEQUENCE.forEach((symbol) => {
    const index = list.indexOf(symbol);
    outputs.push(index);
    const soFar = [...outputs];
    frames.push({
      caption: `Read “${symbol}”: it sits at index ${index} → output ${index}. Now move “${symbol}” to the front.`,
      draw: (d) => {
        const r = row();
        r.append(label('list'));
        list.forEach((s, i) => r.append(cell(`${i}:${s}`, i === index ? 'active' : '')));
        d.append(r);
        const out = row();
        out.append(label('output'));
        soFar.forEach((v, i) => out.append(cell(String(v), i === soFar.length - 1 ? 'repeat active' : 'repeat')));
        d.append(out);
      },
    });
    list = [symbol, ...list.filter((s) => s !== symbol)];
    frames.push({
      caption: `List updated: “${symbol}” is now at the front, so next time it costs index 0.`,
      draw: (d) => {
        const r = row();
        r.append(label('list'));
        list.forEach((s, i) => r.append(cell(`${i}:${s}`, i === 0 ? 'run active' : '')));
        d.append(r);
        const note = row();
        note.append(label('moved'));
        note.append(label(`“${symbol}” jumped from index ${index} to the front`, 'learn-arrow'));
        d.append(note);
      },
    });
  });

  frames.push({
    caption: `Output so far: ${outputs.join(', ')}. Because BWT clustered similar bytes, MTF yields many small numbers — and small numbers compress better.`,
    draw: (d) => {
      const r = row();
      r.append(label('output'));
      outputs.forEach((v) => r.append(cell(String(v), v <= 1 ? 'repeat' : '')));
      d.append(r);
    },
  });


  if (output && output.length) {
    frames.push({
      caption: `Your real pipeline output: the first ${Math.min(24, output.length)} MTF values. Many are 0 or 1 — tiny codes for the bytes that appear most often.`,
      draw: (d) => {
        const r = row();
        r.append(label('real MTF'));
        Array.from(output.slice(0, 24)).forEach((v) => r.append(cell(String(v), v <= 1 ? 'repeat num' : 'num')));
        d.append(r);
      },
    });
  }


  const zeros = outputs.filter((v) => v === 0).length;
  const avg = outputs.reduce((a, b) => a + b, 0) / outputs.length;
  frames.push({
    caption: `${zeros}/${outputs.length} symbols became index 0 (almost free), average index ${avg.toFixed(2)}. Small indices mean high probability — the next stage, arithmetic coding, spends fewer bits on them.`,
    draw: (d) => {
      const r = row();
      r.append(label('output'));
      outputs.forEach((v) => r.append(cell(String(v), v <= 1 ? 'repeat' : '')));
      d.append(r);
    },
  });

  return createPlayer(container, { frames, interval: 2000 });
}
