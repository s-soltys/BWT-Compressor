// Shared animated-lesson player: a diagram area, a caption, and
// prev / play / next controls stepping through explanatory frames.
// Each frame is { caption, draw(diagram) }.

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createPlayer(container, { frames, interval = 2000 }) {
  container.innerHTML = '';
  const diagram = el('div', 'learn-diagram');
  const caption = el('p', 'learn-caption');
  caption.setAttribute('aria-live', 'polite');
  const controls = el('div', 'learn-controls');
  const progress = el('span', 'learn-progress');
  const prevBtn = el('button', 'secondary', '← Back');
  const playBtn = el('button', '', '▶ Play');
  const nextBtn = el('button', 'secondary', 'Next →');
  const endBtn = el('button', 'secondary', '⏭ End');
  controls.append(prevBtn, playBtn, nextBtn, endBtn, progress);
  container.append(diagram, caption, controls);

  let index = 0;
  let timer = null;

  function show(i) {
    index = (i + frames.length) % frames.length;
    const frame = frames[index];
    diagram.innerHTML = '';
    frame.draw(diagram);
    caption.textContent = frame.caption;
    progress.textContent = `${index + 1} / ${frames.length}`;
    diagram.classList.remove('learn-fade');
    void diagram.offsetWidth;
    diagram.classList.add('learn-fade');
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
    playBtn.textContent = '▶ Play';
  }

  prevBtn.addEventListener('click', () => { stop(); show(index - 1); });
  nextBtn.addEventListener('click', () => { stop(); show(index + 1); });
  endBtn.addEventListener('click', () => { stop(); show(frames.length - 1); });
  playBtn.addEventListener('click', () => {
    if (timer) { stop(); return; }
    playBtn.textContent = '⏸ Pause';
    timer = setInterval(() => {
      if (index >= frames.length - 1) { stop(); return; }
      show(index + 1);
    }, interval);
  });

  show(0);
  return { show, stop, destroy: stop };
}

// Small helpers shared by the stage lessons.
export function cell(text, className = '') {
  return el('span', `cell ${className}`.trim(), text);
}

export function row(className = '') {
  return el('div', `learn-row ${className}`.trim());
}

export function label(text, className = '') {
  return el('span', `learn-label ${className}`.trim(), text);
}
