// BWT lesson: rotations of the real block appear, get sorted, and the last
// column is revealed as the BWT output, with the primary index explained.
import { createPlayer, cell, row, label } from './player.js';

function rotation(chars, start) {
  const n = chars.length;
  return Array.from({ length: n }, (_, k) => chars[(start + k) % n]);
}

export function buildBwtLesson(container, { chars, order, primary }) {
  const n = chars.length;
  const frames = [{
    caption: `BWT needs every rotation of the block “${chars.join('')}”. Watch them appear one by one.`,
    draw: (d) => {
      const r = row();
      r.append(label('original'));
      rotation(chars, 0).forEach((ch) => r.append(cell(ch)));
      d.append(r);
    },
  }];

  for (let start = 0; start < n; start++) {
    frames.push({
      caption: `Rotation ${start}: start at index ${start} and wrap around → “${rotation(chars, start).join('')}”.`,
      draw: (d) => {
        for (let s = 0; s <= start; s++) {
          const r = row();
          r.append(label(s === start ? `rot ${s}` : `· ${s}`));
          rotation(chars, s).forEach((ch, k) => r.append(cell(ch, s === start ? 'active' : '')));
          d.append(r);
        }
      },
    });
  }

  for (let rank = 0; rank < n; rank++) {
    frames.push({
      caption: `Sort step ${rank + 1}/${n}: the next smallest rotation is “${rotation(chars, order[rank]).join('')}” (starts at index ${order[rank]}).`,
      draw: (d) => {
        order.slice(0, rank + 1).forEach((start, r) => {
          const rowEl = row();
          rowEl.append(label(`rank ${r}`));
          rotation(chars, start).forEach((ch) => rowEl.append(cell(ch, r === rank ? 'active' : '')));
          d.append(rowEl);
        });
      },
    });
  }

  frames.push({
    caption: 'Read down the LAST column: that is the BWT output. Similar bytes now sit next to each other.',
    draw: (d) => {
      const out = [];
      order.forEach((start, rank) => {
        const rot = rotation(chars, start);
        const r = row();
        r.append(label(`rank ${rank}`));
        rot.forEach((ch, k) => {
          const isLast = k === n - 1;
          if (isLast) out.push(ch);
          r.append(cell(ch, isLast ? 'last' : ''));
        });
        d.append(r);
      });
      const o = row();
      o.append(label('BWT out'));
      out.forEach((ch) => o.append(cell(ch, 'last')));
      d.append(o);
    },
  });

  frames.push({
    caption: `The primary index (${primary}) marks the row of the ORIGINAL block in the sorted matrix — needed to invert the transform.`,
    draw: (d) => {
      order.forEach((start, rank) => {
        const r = row();
        r.append(label(`rank ${rank}`));
        rotation(chars, start).forEach((ch, k) => r.append(cell(ch, rank === primary ? 'active' : k === n - 1 ? 'last' : '')));
        d.append(r);
      });
    },
  });

  return createPlayer(container, { frames, interval: 1800 });
}
