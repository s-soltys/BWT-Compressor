// Burrows-Wheeler transform built on a suffix array constructed with the
// prefix-doubling algorithm: O(n log^2 n) instead of the naive O(n^2 log n)
// rotation sort of the original C++ implementation.

pub fn suffix_array(s: &[u8]) -> Vec<usize> {
    let n = s.len();
    let mut sa: Vec<usize> = (0..n).collect();
    if n == 0 {
        return sa;
    }
    let mut rank: Vec<i64> = s.iter().map(|&c| c as i64).collect();
    let mut tmp = vec![0i64; n];
    let mut k = 1usize;
    while k < n {
        sa.sort_by_key(|&i| (rank[i], if i + k < n { rank[i + k] } else { -1 }));
        tmp[sa[0]] = 0;
        for w in 1..n {
            let (prev, cur) = (sa[w - 1], sa[w]);
            let prev_key = (rank[prev], if prev + k < n { rank[prev + k] } else { -1 });
            let cur_key = (rank[cur], if cur + k < n { rank[cur + k] } else { -1 });
            tmp[cur] = tmp[prev] + if prev_key != cur_key { 1 } else { 0 };
        }
        rank.clone_from(&tmp);
        if rank[sa[n - 1]] == n as i64 - 1 {
            break;
        }
        k *= 2;
    }
    sa
}

// Order of the rotations of `s` when sorted lexicographically. Computed as the
// suffix array of s+s restricted to start positions < n: two rotations compare
// exactly like their first n characters, and equal rotations are interchangeable.
pub fn rotation_order(s: &[u8]) -> Vec<usize> {
    let n = s.len();
    if n == 0 {
        return Vec::new();
    }
    let mut doubled = Vec::with_capacity(2 * n);
    doubled.extend_from_slice(s);
    doubled.extend_from_slice(s);
    suffix_array(&doubled)
        .into_iter()
        .filter(|&p| p < n)
        .collect()
}

pub fn encode(input: &[u8]) -> (Vec<u8>, usize) {
    let n = input.len();
    if n == 0 {
        return (Vec::new(), 0);
    }
    let sa = rotation_order(input);
    let mut out = Vec::with_capacity(n);
    let mut primary = 0;
    for &p in &sa {
        if p == 0 {
            primary = out.len();
            out.push(input[n - 1]);
        } else {
            out.push(input[p - 1]);
        }
    }
    (out, primary)
}

pub fn decode(input: &[u8], primary: usize) -> Vec<u8> {
    let n = input.len();
    if n == 0 {
        return Vec::new();
    }
    assert!(primary < n, "bwt: primary index out of range");

    let mut counts = [0usize; 256];
    for &b in input {
        counts[b as usize] += 1;
    }
    let mut start = [0usize; 256];
    let mut sum = 0;
    for (c, slot) in start.iter_mut().enumerate() {
        *slot = sum;
        sum += counts[c];
    }

    // LF mapping: inv[i] = row of the rotation that precedes row i.
    let mut inv = vec![0usize; n];
    let mut occ = [0usize; 256];
    for (i, &b) in input.iter().enumerate() {
        let c = b as usize;
        inv[i] = start[c] + occ[c];
        occ[c] += 1;
    }

    let mut out = vec![0u8; n];
    let mut row = primary;
    for i in (0..n).rev() {
        out[i] = input[row];
        row = inv[row];
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn known_vector_banana() {
        let (encoded, primary) = encode(b"banana");
        assert_eq!(encoded, b"nnbaaa");
        assert_eq!(primary, 3);
        assert_eq!(decode(&encoded, primary), b"banana");
    }

    #[test]
    fn suffix_array_sorted() {
        let s = b"banana";
        let sa = suffix_array(s);
        let mut sorted = sa.clone();
        sorted.sort();
        assert_eq!(sorted, vec![0, 1, 2, 3, 4, 5]);
        for w in 1..sa.len() {
            assert!(s[sa[w - 1]..] <= s[sa[w]..]);
        }
    }

    #[test]
    fn exhaustive_small_strings() {
        // Every string up to length 9 over {a,b,c}: rotation order and the
        // inverse transform must agree even when suffixes are prefix-related.
        for len in 0..=9usize {
            let total = 3usize.pow(len as u32);
            for mut v in 0..total {
                let mut s = Vec::with_capacity(len);
                for _ in 0..len {
                    s.push(b'a' + (v % 3) as u8);
                    v /= 3;
                }
                let (encoded, primary) = encode(&s);
                assert_eq!(decode(&encoded, primary), s, "input: {:?}", s);
            }
        }
    }

    #[test]
    fn round_trip() {
        let cases: Vec<Vec<u8>> = vec![
            vec![],
            vec![7u8],
            b"banana bandana".to_vec(),
            vec![3u8; 1000],
            (0..=255).cycle().take(2000).collect(),
        ];
        for case in cases {
            let (encoded, primary) = encode(&case);
            assert_eq!(decode(&encoded, primary), case);
        }
    }
}
