pub mod arith;
pub mod bwt;
pub mod mtf;
pub mod rle;
pub mod wasm;

pub const MAGIC: [u8; 4] = *b"BWT2";
pub const HEADER_LEN: usize = 24;
/// Whole-file processing is O(n log^2 n); files are capped at 64 MiB.
pub const MAX_FILE_SIZE: usize = 64 * 1024 * 1024;

pub fn compress(data: &[u8]) -> Vec<u8> {
    let rle = rle::encode(data);
    let (bwt, primary) = bwt::encode(&rle);
    let mtf = mtf::encode(&bwt);
    let payload = arith::encode_all(&mtf);

    let mut out = Vec::with_capacity(HEADER_LEN + payload.len());
    out.extend_from_slice(&MAGIC);
    out.extend_from_slice(&(data.len() as u64).to_le_bytes());
    out.extend_from_slice(&(rle.len() as u64).to_le_bytes());
    out.extend_from_slice(&(primary as u32).to_le_bytes());
    out.extend_from_slice(&payload);
    out
}

pub fn decompress(data: &[u8]) -> Result<Vec<u8>, String> {
    if data.len() < HEADER_LEN || data[..4] != MAGIC {
        return Err("not a BWT2 compressed file".to_string());
    }
    let orig_len = u64::from_le_bytes(data[4..12].try_into().unwrap()) as usize;
    let rle_len = u64::from_le_bytes(data[12..20].try_into().unwrap()) as usize;
    let primary = u32::from_le_bytes(data[20..24].try_into().unwrap()) as usize;

    if orig_len > MAX_FILE_SIZE || rle_len > MAX_FILE_SIZE + MAX_FILE_SIZE / 128 + 2 {
        return Err("file exceeds the 64 MiB size limit".to_string());
    }
    if rle_len > 0 && primary >= rle_len {
        return Err("corrupt header: primary index out of range".to_string());
    }

    let mtf = arith::decode_all(&data[HEADER_LEN..], rle_len);
    let bwt_data = mtf::decode(&mtf);
    let rle_data = bwt::decode(&bwt_data, primary);
    let out = rle::decode(&rle_data)?;
    if out.len() != orig_len {
        return Err("length mismatch after decompression".to_string());
    }
    Ok(out)
}
