pub fn encode(input: &[u8]) -> Vec<u8> {
    let mut state = [0u8; 256];
    for (i, slot) in state.iter_mut().enumerate() {
        *slot = i as u8;
    }
    let mut out = Vec::with_capacity(input.len());
    for &b in input {
        let pos = state.iter().position(|&x| x == b).unwrap();
        out.push(pos as u8);
        state.copy_within(..pos, 1);
        state[0] = b;
    }
    out
}

pub fn decode(input: &[u8]) -> Vec<u8> {
    let mut state = [0u8; 256];
    for (i, slot) in state.iter_mut().enumerate() {
        *slot = i as u8;
    }
    let mut out = Vec::with_capacity(input.len());
    for &idx in input {
        let b = state[idx as usize];
        out.push(b);
        let pos = idx as usize;
        state.copy_within(..pos, 1);
        state[0] = b;
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trip() {
        let cases: Vec<Vec<u8>> = vec![
            vec![],
            b"banana bandana".to_vec(),
            vec![42u8; 500],
            (0..=255).cycle().take(1000).collect(),
        ];
        for case in cases {
            assert_eq!(decode(&encode(&case)), case);
        }
    }

    #[test]
    fn known_vector() {
        assert_eq!(encode(b"aaa"), vec![97, 0, 0]);
        assert_eq!(encode(b"abc"), vec![97, 98, 99]);
    }
}
