// Thin wrapper around the raw WebAssembly exports of the Rust compressor.
// The JS side owns input buffers (alloc/release) and copies results out
// through out_ptr/out_len after every call.

let w = null;

export async function loadWasm() {
  const res = await fetch('./wasm/bwt_compressor.wasm');
  const bytes = await res.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  w = instance.exports;
  return w;
}

export function wasmReady() {
  return w !== null;
}

// run('compress_pipe', uint8array) -> Uint8Array (result copied out of WASM memory)
export function run(fn, data) {
  const ptr = w.alloc(data.length);
  new Uint8Array(w.memory.buffer).set(data, ptr);
  const status = w[fn](ptr, data.length);
  const outPtr = w.out_ptr();
  const out = new Uint8Array(w.memory.buffer).slice(outPtr, outPtr + w.out_len());
  w.release(ptr, data.length);
  if (status !== 0) {
    throw new Error(`${fn} failed with status ${status}`);
  }
  return out;
}

export function bwtPrimary() {
  return w.bwt_primary();
}
