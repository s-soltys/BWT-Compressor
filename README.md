# BWT-Compressor

A file compressor based on the **Burrows-Wheeler transform**, now in Rust.
The original C++ implementation is preserved unchanged on the `vibe/legacy-c396fa` branch.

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

`docs/` is a self-contained interactive site:

- a 3D ring and a 3D BWT matrix that sorts rotations live (Three.js),
- stage-by-stage visualization of RLE → BWT → MTF → arithmetic coding,
- real compression/decompression in the browser via the Rust compressor
  compiled to WebAssembly (`docs/wasm/bwt_compressor.wasm`, no JS reimplementation),
- in-browser file compress/decompress — files never leave your device.

The WASM binary is checked in so the site is plain static files. To rebuild it:

```sh
rustup target add wasm32-unknown-unknown
cargo build --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/bwt_compressor.wasm docs/wasm/
```

### Publishing to GitHub Pages

1. Merge this branch so `docs/` lands on the default branch.
2. In the repo: **Settings → Pages → Build and deployment → Source: Deploy from a branch**.
3. Choose branch `master`, folder `/docs`, Save.

The site goes live at `https://<owner>.github.io/<repo>/`.

## CI

`.github/workflows/ci.yml` runs `cargo test` on Linux, Windows and macOS,
Clippy with warnings denied, and a WebAssembly build.
