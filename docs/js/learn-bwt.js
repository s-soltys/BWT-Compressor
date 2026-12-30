// BWT lesson: rotations of the real block appear, get sorted, and the last
// column is revealed as the BWT output, with the primary index explained.
import { createPlayer, cell, row, label } from './player.js';

function rotation(chars, start) {
  const n = chars.length;
  return Array.from({ length: n }, (_, k) => chars[(start + k) % n]);
}


function tint(ch) {
  const code = ch.charCodeAt(0) || 32;
  const hue = (code * 47) % 360;
  return `hsl(${hue}, 70%, 85%)`;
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

  const extracted = [];
  order.forEach((start, rank) => {
    const rot = rotation(chars, start);
    extracted.push(rot[n - 1]);
    frames.push({
      caption: `Rank ${rank}: read the LAST byte “${rot[n - 1]}” and append it to the BWT output (${extracted.length}/${n}).`,
      draw: (d) => {
        order.slice(0, rank + 1).forEach((s, r) => {
          const rowEl = row();
          rowEl.append(label(`rank ${r}`));
          rotation(chars, s).forEach((ch, k) => rowEl.append(cell(ch, k === n - 1 ? (r === rank ? 'last active' : 'last') : '')));
          d.append(rowEl);
        });
        const o = row();
        o.append(label('BWT out'));
        extracted.forEach((ch) => o.append(cell(ch, 'last')));
        d.append(o);
      },
    });
  });

  frames.push({
    caption: `The primary index (${primary}) marks the ORIGINAL block “${chars.join('')}” at rank ${primary} (★). To decompress, the decoder finds that row and walks the sorted matrix backwards, rebuilding the original text.`,
    draw: (d) => {
      order.forEach((start, rank) => {
        const r = row();
        r.append(label(rank === primary ? 'original ★' : `rank ${rank}`));
        rotation(chars, start).forEach((ch, k) => r.append(cell(ch, rank === primary ? 'active' : k === n - 1 ? 'last' : '')));
        d.append(r);
      });
    },
  });


  frames.push({
    caption: 'Colors represent byte values. In the sorted matrix, similar bytes cluster together — watch the last column (yellow) group them. That clustering is what makes MTF and arithmetic coding compress well next.',
    draw: (d) => {
      order.forEach((start, rank) => {
        const r = row();
        r.append(label(`rank ${rank}`));
        rotation(chars, start).forEach((ch, k) => {
          const c = cell(ch, k === n - 1 ? 'last' : '');
          if (k !== n - 1) c.style.background = tint(ch);
          r.append(c);
        });
        d.append(r);
      });
      const legendRow = row();
      legendRow.append(label('byte colors'));
      ['a', 'b', 'n', ' '].forEach((ch) => {
        const c = cell(ch === ' ' ? '·' : ch);
        c.style.background = tint(ch);
        legendRow.append(c);
      });
      d.append(legendRow);
    },
  });

  return createPlayer(container, { frames, interval: 1800 });
}
