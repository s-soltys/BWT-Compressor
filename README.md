# BWT-Compressor

A file compressor based on the **Burrows-Wheeler transform**, now in Rust.
The original C++ implementation is preserved unchanged in the [`legacy/`](legacy/) folder — see [Legacy C++ version](#legacy-c-version).

## The pipeline

Every input block travels through four stages:

1. **RLE** — run-length encoding collapses long runs of identical bytes
   (literal packets of up to 128 bytes, or repeat packets of 3–130 bytes).
2. **BWT** — all rotations of the block are sorted lexicographically and the
   last column is emitted. Similar bytes cluster together. The suffix array is
   built with prefix doubling in O(n log² n), replacing the naive O(n² log n)
   rotation sort of the C++ version.
3. **MTF** — move-to-front turns the clustered bytes into small integers.
4. **Adaptive arithmetic coding** — an order-0 model adapts in batches and
   codes each symbol at nearly its entropy cost.

File format: 4-byte magic `BWT2`, original length (u64 LE), RLE output length
(u64 LE), BWT primary index (u32 LE), then the arithmetic-coded payload.
Whole-file processing is capped at 64 MiB.

## Build, test, use

```sh
cargo build --release
cargo test

./target/release/bwt compress   input.bin output.bwt
./target/release/bwt decompress output.bwt restored.bin
```

## Browser demo (GitHub Pages)

`docs/` is a self-contained interactive **pixel-art** site, live at
<https://s-soltys.github.io/BWT-Compressor/>:

- pixel characters and a fox explainer that guides you through the stages,
- animated, step-through lessons for every stage (play / back / next) with
  captions that explain what is happening at each step,
- a 2D pixel BWT grid that sorts rotations live, with the last column highlighted,
- stage-by-stage visualization of RLE → BWT → MTF → arithmetic coding,
- real compression/decompression in the browser via the Rust compressor
  compiled to WebAssembly (`docs/wasm/bwt_compressor.wasm`, no JS reimplementation),
- compress and verify a round trip with typed text — everything runs locally.

The site is mobile-first and fully static. The WASM binary is checked in; to rebuild it:

```sh
rustup target add wasm32-unknown-unknown
cargo build --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/bwt_compressor.wasm docs/wasm/
```

### Publishing to GitHub Pages

Pages is configured to **deploy from the `master` branch, `/docs` folder**, and
rebuilds automatically on every push to `master`. If it ever needs reconfiguring:
**Settings → Pages → Build and deployment → Source: Deploy from a branch →
`master` / `/docs`**.

## Legacy C++ version

The [`legacy/`](legacy/) folder contains the **original C++ implementation** of
this project, unchanged from the pre-Rust version: all `.cpp`/`.h` sources
(`main.cpp`, `bw.cpp`, `rle.cpp`, `mtf.cpp`, `model.cpp`, `file.cpp`,
`a_coder.cpp`, `a_decoder.cpp`, and headers), plus its original `README.md`,
`LICENSE`, and `.gitignore`. It is kept for reference only — the Rust
implementation in `src/` is the maintained version.


## Demo JS tests

The animated lessons and the WASM interface have Node test suites (no browser needed):

```sh
node --test tests/demo/*.test.mjs
```

CI runs them in the `Demo JS tests` job.

## CI

`.github/workflows/ci.yml` runs `cargo test` on Linux, Windows and macOS,
Clippy with warnings denied, and a WebAssembly build.
