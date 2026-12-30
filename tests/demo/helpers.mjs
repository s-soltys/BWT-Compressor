// Shared test helpers: a minimal DOM stub and WASM loader for demo tests.
import { readFileSync } from 'node:fs';

export function makeEl(tag) {
  const listeners = {};
  return {
    tag, children: [], style: {}, className: '', textContent: '', offsetWidth: 100, listeners,
    append(...kids) { this.children.push(...kids); },
    set innerHTML(v) { this.children = []; },
    get innerHTML() { return ''; },
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    setAttribute() {},
    classList: { add() {}, remove() {} },
    click() { (listeners.click || []).forEach((fn) => fn()); },
  };
}

export function installDocument() {
  globalThis.document = { createElement: makeEl };
}

export function loadWasm() {
  const bytes = readFileSync(new URL('../../docs/wasm/bwt_compressor.wasm', import.meta.url));
  return WebAssembly.instantiate(bytes, {}).then(({ instance }) => {
    const w = instance.exports;
    function run(fn, data) {
      const ptr = w.alloc(data.length);
      new Uint8Array(w.memory.buffer).set(data, ptr);
      const status = w[fn](ptr, data.length);
      const outPtr = w.out_ptr();
      const out = new Uint8Array(w.memory.buffer).slice(outPtr, outPtr + w.out_len());
      w.release(ptr, data.length);
      if (status !== 0) throw new Error(`${fn} failed with status ${status}`);
      return out;
    }
    return { w, run };
  });
}

export function collectCaptions(container, lesson, count = 250) {
  const captions = [];
  for (let i = 0; i < count; i++) {
    lesson.show(i);
    captions.push(container.children[1].textContent);
  }
  lesson.destroy();
  return captions;
}
