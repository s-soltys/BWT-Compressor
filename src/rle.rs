// Packet format:
//   control byte h < 128  -> the next h+1 bytes are literals (1..=128)
//   control byte h >= 128 -> the next single byte is repeated (h-125) times (3..=130)

pub fn encode(input: &[u8]) -> Vec<u8> {
    let n = input.len();
    let mut out = Vec::new();
    let mut i = 0;
    while i < n {
        let run = run_length(input, i);
        if run >= 3 {
            out.push((run + 125) as u8);
            out.push(input[i]);
            i += run;
        } else {
            let start = i;
            i += run;
            while i < n && i - start < 128 {
                let r = run_length(input, i);
                if r >= 3 {
                    break;
                }
                i += r.min(128 - (i - start));
            }
            let len = i - start;
            out.push((len - 1) as u8);
            out.extend_from_slice(&input[start..i]);
        }
    }
    out
}

fn run_length(input: &[u8], i: usize) -> usize {
    let mut run = 1;
    while i + run < input.len() && input[i + run] == input[i] && run < 130 {
        run += 1;
    }
    run
}

pub fn decode(input: &[u8]) -> Result<Vec<u8>, String> {
    let mut out = Vec::new();
    let mut i = 0;
    while i < input.len() {
        let h = input[i];
        i += 1;
        if h < 128 {
            let len = h as usize + 1;
            if i + len > input.len() {
                return Err("rle: literal run overruns input".to_string());
            }
            out.extend_from_slice(&input[i..i + len]);
            i += len;
        } else {
            if i >= input.len() {
                return Err("rle: missing repeated byte".to_string());
            }
            let count = h as usize - 125;
            out.extend(std::iter::repeat_n(input[i], count));
            i += 1;
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trip() {
        let cases: Vec<Vec<u8>> = vec![
            vec![],
            vec![b'a'],
            b"banana bandana".to_vec(),
            vec![7u8; 1000],
            (0..=255).collect(),
            vec![1, 1, 2, 2, 2, 3, 3, 3, 3, 4],
        ];
        for case in cases {
            assert_eq!(decode(&encode(&case)).unwrap(), case);
        }
    }

    #[test]
    fn literal_block_never_exceeds_128() {
        // A 2-byte run starting at offset 127 of a literal block must not
        // push the block past the 128-byte literal limit.
        let mut case: Vec<u8> = (0..127).map(|i| i as u8).collect();
        case.extend_from_slice(&[200, 200]);
        case.extend_from_slice(&(0..50).map(|i| i as u8).collect::<Vec<u8>>());
        let encoded = encode(&case);
        assert_eq!(decode(&encoded).unwrap(), case);
    }

    #[test]
    fn long_runs_are_chunked() {
        let case = vec![9u8; 300];
        let encoded = encode(&case);
        assert!(encoded.len() < case.len());
        assert_eq!(decode(&encoded).unwrap(), case);
    }
}
