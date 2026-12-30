// Arithmetic coding lesson: a worked illustration of the code interval
// narrowing to each symbol's share as the adaptive model learns.
import { createPlayer, cell, row, label } from './player.js';

const SYMBOLS = [
  { ch: 'A', freq: 5 },
  { ch: 'B', freq: 3 },
  { ch: 'C', freq: 2 },
];
const SEQUENCE = ['A', 'B', 'A', 'C'];

function cumulative(model) {
  const cum = [0];
  for (const s of model) cum.push(cum[cum.length - 1] + s.freq);
  return cum;
}

function intervalDiagram(model, lo, hi, slice) {
  const wrap = document.createElement('div');
  wrap.append(label('interval'));
  const bar = document.createElement('div');
  bar.className = 'interval';
  const view = document.createElement('div');
  view.className = 'interval-view';
  view.style.left = `${lo * 100}%`;
  view.style.width = `${(hi - lo) * 100}%`;
  bar.append(view);
  if (slice) {
    const s = document.createElement('div');
    s.className = 'interval-slice';
    s.style.left = `${(lo + (hi - lo) * slice.lo) * 100}%`;
    s.style.width = `${(hi - lo) * (slice.hi - slice.lo) * 100}%`;
    bar.append(s);
  }
  wrap.append(bar);
  const cum = cumulative(model);
  const total = cum[cum.length - 1];
  const readout = document.createElement('div');
  readout.className = 'learn-note';
  readout.textContent = `interval [${lo.toFixed(3)}, ${hi.toFixed(3)})` + (slice ? ` → symbol slice [${(lo + (hi - lo) * slice.lo).toFixed(3)}, ${(lo + (hi - lo) * slice.hi).toFixed(3)})` : '');
  wrap.append(readout);
  const legend = document.createElement('div');
  legend.className = 'learn-note';
  legend.textContent = 'slices: ' + model.map((s, i) => `${s.ch} ${(((cum[i + 1] - cum[i]) / total) * 100).toFixed(0)}%`).join(' · ');
  wrap.append(legend);
  const table = document.createElement('div');
  table.className = 'learn-note';
  table.textContent = 'model: ' + model.map((s) => `${s.ch}:${s.freq}`).join('  ');
  wrap.append(table);
  return wrap;
}

export function buildArithLesson(container, { output } = {}) {
  const initialModel = SYMBOLS.map((s) => ({ ...s }));
  const model = SYMBOLS.map((s) => ({ ...s }));
  let lo = 0;
  let hi = 1;
  let totalBits = 0;
  const frames = [{
    caption: 'Illustration: arithmetic coding keeps a code interval between 0 and 1. Each symbol owns a slice proportional to its frequency.',
    draw: (d) => d.append(intervalDiagram(model, lo, hi, null)),
  }];

  SEQUENCE.forEach((ch) => {
    const cum = cumulative(model);
    const total = cum[cum.length - 1];
    const i = model.findIndex((s) => s.ch === ch);
    const shareLo = cum[i] / total;
    const shareHi = cum[i + 1] / total;
    const p = model[i].freq / total;
    const bits = -Math.log2(p);
    totalBits += bits;
    const slice = { lo: shareLo, hi: shareHi };
    frames.push({
      caption: `Symbol “${ch}” owns slice ${shareLo.toFixed(2)}–${shareHi.toFixed(2)} of the interval (p = ${p.toFixed(2)} ≈ ${bits.toFixed(2)} bits). Narrow the interval to that slice.`,
      draw: (d) => d.append(intervalDiagram(model, lo, hi, slice)),
    });
    const oldLo = lo;
    const oldHi = hi;
    lo = oldLo + (oldHi - oldLo) * shareLo;
    hi = oldLo + (oldHi - oldLo) * shareHi;
    model[i].freq += 1;
    frames.push({
      caption: `Interval narrowed to [${lo.toFixed(3)}, ${hi.toFixed(3)}] · ≈ ${totalBits.toFixed(2)} bits total so far. The model adapts: “${ch}” becomes more likely, so next time it gets a smaller slice.`,
      draw: (d) => d.append(intervalDiagram(model, lo, hi, null)),
    });
  });

  frames.push({
    caption: 'Rare symbols force the interval to shrink slowly (more bits); common symbols shrink it fast (few bits). That is compression.',
    draw: (d) => d.append(intervalDiagram(model, lo, hi, null)),
  });


  frames.push({
    caption: 'Decoding mirrors this: start at [0,1), use the bit stream to pick a slice, output that symbol, narrow the interval, and repeat.',
    draw: (d) => d.append(intervalDiagram(initialModel, 0, 1, { lo: 0.5, hi: 0.8 })),
  });
  frames.push({
    caption: 'After the last symbol, the final narrow interval defines one binary fraction — that fraction IS the compressed data.',
    draw: (d) => d.append(intervalDiagram(model, lo, hi, null)),
  });


  if (output && output.length) {
    frames.push({
      caption: 'On your real data the adaptive model sees the actual MTF sequence below. Frequent small indices get tiny slices, so they cost fewer bits.',
      draw: (d) => {
        const r = row();
        r.append(label('real MTF'));
        Array.from(output.slice(0, 24)).forEach((v) => r.append(cell(String(v), v <= 1 ? 'repeat num' : 'num')));
        d.append(r);
      },
    });
  }

  return createPlayer(container, { frames, interval: 2400 });
}
