fn prng_bytes(n: usize, seed: u64) -> Vec<u8> {
    let mut state = seed;
    (0..n)
        .map(|_| {
            state = state
                .wrapping_mul(6364136223846793005)
                .wrapping_add(1442695040888963407);
            (state >> 33) as u8
        })
        .collect()
}

fn check(data: &[u8]) {
    let compressed = bwt_compressor::compress(data);
    let restored = bwt_compressor::decompress(&compressed)
        .unwrap_or_else(|e| panic!("input len {}: {e}", data.len()));
    assert_eq!(restored, data);
}

#[test]
fn round_trip_various_inputs() {
    check(b"");
    check(b"a");
    check(b"banana bandana");
    check(&vec![0u8; 4096]);
    check(&vec![255u8; 4096]);
    check(&(0..=255).cycle().take(10000).collect::<Vec<u8>>());
    check(&prng_bytes(100_000, 42));
    check(&prng_bytes(100_000, 7));
}

#[test]
fn repetitive_data_compresses_well() {
    let data = vec![b'a'; 100_000];
    let compressed = bwt_compressor::compress(&data);
    assert!(compressed.len() < data.len() / 10);
}

#[test]
fn rejects_invalid_input() {
    assert!(bwt_compressor::decompress(b"").is_err());
    assert!(bwt_compressor::decompress(b"not compressed data at all").is_err());
    let mut corrupted = bwt_compressor::compress(b"hello world");
    corrupted[0] = b'X';
    assert!(bwt_compressor::decompress(&corrupted).is_err());
}

#[test]
fn compressed_header_is_self_describing() {
    let data = b"header check";
    let compressed = bwt_compressor::compress(data);
    assert_eq!(&compressed[..4], b"BWT2");
    let orig_len = u64::from_le_bytes(compressed[4..12].try_into().unwrap());
    assert_eq!(orig_len, data.len() as u64);
}
