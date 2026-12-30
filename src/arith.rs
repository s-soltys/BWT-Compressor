// Adaptive binary arithmetic coder with E1/E2/E3 scaling and an order-0
// frequency model that adapts in batches, keeping the cumulative table
// capped at 15 bits so intermediate products fit easily in u64.

const TOP: u64 = 0xFFFF_FFFF;
const Q1: u64 = 0x4000_0000;
const Q2: u64 = 0x8000_0000;
const Q3: u64 = 0xC000_0000;
const MAX_TOTAL: u32 = 16383;
const BATCH: usize = 10;
const INCREMENT: u32 = 16;

pub struct Model {
    freq: [u32; 256],
    cum: [u32; 257],
    since_rebuild: usize,
}

impl Model {
    fn new() -> Self {
        let mut m = Model {
            freq: [1; 256],
            cum: [0; 257],
            since_rebuild: 0,
        };
        m.rebuild();
        m
    }

    fn rebuild(&mut self) {
        self.cum[256] = 0;
        for i in (0..256).rev() {
            self.cum[i] = self.cum[i + 1] + self.freq[i];
        }
        self.since_rebuild = 0;
    }

    fn update(&mut self, symbol: usize) {
        self.freq[symbol] += INCREMENT;
        self.since_rebuild += 1;
        if self.since_rebuild >= BATCH {
            if self.cum[0] + BATCH as u32 * INCREMENT > MAX_TOTAL {
                for f in self.freq.iter_mut() {
                    *f = f.div_ceil(2);
                }
            }
            self.rebuild();
        }
    }
}

impl Default for Encoder {
    fn default() -> Self {
        Self::new()
    }
}

pub struct Encoder {
    low: u64,
    high: u64,
    pending: u64,
    out: Vec<u8>,
    cur: u8,
    nbits: u32,
    model: Model,
}

impl Encoder {
    pub fn new() -> Self {
        Encoder {
            low: 0,
            high: TOP,
            pending: 0,
            out: Vec::new(),
            cur: 0,
            nbits: 0,
            model: Model::new(),
        }
    }

    fn write_bit(&mut self, bit: u8) {
        self.cur = (self.cur << 1) | bit;
        self.nbits += 1;
        if self.nbits == 8 {
            self.out.push(self.cur);
            self.cur = 0;
            self.nbits = 0;
        }
    }

    fn write_bit_with_follow(&mut self, bit: u8) {
        self.write_bit(bit);
        while self.pending > 0 {
            self.write_bit(1 - bit);
            self.pending -= 1;
        }
    }

    pub fn encode_symbol(&mut self, symbol: usize) {
        let total = self.model.cum[0] as u64;
        let range = self.high - self.low + 1;
        self.high = self.low + range * self.model.cum[symbol] as u64 / total - 1;
        self.low += range * self.model.cum[symbol + 1] as u64 / total;
        loop {
            if self.high < Q2 {
                self.write_bit_with_follow(0);
            } else if self.low >= Q2 {
                self.write_bit_with_follow(1);
                self.low -= Q2;
                self.high -= Q2;
            } else if self.low >= Q1 && self.high < Q3 {
                self.pending += 1;
                self.low -= Q1;
                self.high -= Q1;
            } else {
                break;
            }
            self.low *= 2;
            self.high = self.high * 2 + 1;
        }
        self.model.update(symbol);
    }

    pub fn finish(mut self) -> Vec<u8> {
        self.pending += 1;
        if self.low < Q1 {
            self.write_bit_with_follow(0);
        } else {
            self.write_bit_with_follow(1);
        }
        if self.nbits > 0 {
            self.out.push(self.cur << (8 - self.nbits));
        }
        self.out
    }
}

struct BitReader<'a> {
    data: &'a [u8],
    pos: usize,
    cur: u8,
    remaining: u32,
}

impl<'a> BitReader<'a> {
    fn read_bit(&mut self) -> u64 {
        if self.remaining == 0 {
            if self.pos >= self.data.len() {
                return 0;
            }
            self.cur = self.data[self.pos];
            self.pos += 1;
            self.remaining = 8;
        }
        self.remaining -= 1;
        ((self.cur >> self.remaining) & 1) as u64
    }
}

pub struct Decoder<'a> {
    reader: BitReader<'a>,
    value: u64,
    low: u64,
    high: u64,
    model: Model,
}

impl<'a> Decoder<'a> {
    pub fn new(data: &'a [u8]) -> Self {
        let mut reader = BitReader {
            data,
            pos: 0,
            cur: 0,
            remaining: 0,
        };
        let mut value = 0u64;
        for _ in 0..32 {
            value = value * 2 + reader.read_bit();
        }
        Decoder {
            reader,
            value,
            low: 0,
            high: TOP,
            model: Model::new(),
        }
    }

    pub fn decode_symbol(&mut self) -> u8 {
        let total = self.model.cum[0] as u64;
        let range = self.high - self.low + 1;
        let target = ((self.value - self.low + 1) * total - 1) / range;

        let mut s = 0usize;
        while s < 255 && target < self.model.cum[s + 1] as u64 {
            s += 1;
        }

        self.high = self.low + range * self.model.cum[s] as u64 / total - 1;
        self.low += range * self.model.cum[s + 1] as u64 / total;

        loop {
            if self.high < Q2 {
            } else if self.low >= Q2 {
                self.value -= Q2;
                self.low -= Q2;
                self.high -= Q2;
            } else if self.low >= Q1 && self.high < Q3 {
                self.value -= Q1;
                self.low -= Q1;
                self.high -= Q1;
            } else {
                break;
            }
            self.low *= 2;
            self.high = self.high * 2 + 1;
            self.value = self.value * 2 + self.reader.read_bit();
        }
        self.model.update(s);
        s as u8
    }
}

pub fn encode_all(data: &[u8]) -> Vec<u8> {
    let mut enc = Encoder::new();
    for &b in data {
        enc.encode_symbol(b as usize);
    }
    enc.finish()
}

pub fn decode_all(data: &[u8], n: usize) -> Vec<u8> {
    let mut dec = Decoder::new(data);
    (0..n).map(|_| dec.decode_symbol()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn prng_bytes(n: usize, seed: u64) -> Vec<u8> {
        let mut state = seed;
        (0..n)
            .map(|_| {
                state = state.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
                (state >> 33) as u8
            })
            .collect()
    }

    #[test]
    fn round_trip() {
        let cases: Vec<Vec<u8>> = vec![
            vec![],
            vec![0u8],
            b"banana bandana".to_vec(),
            vec![7u8; 10000],
            (0..=255).cycle().take(5000).collect(),
            prng_bytes(50000, 42),
            prng_bytes(50000, 1),
        ];
        for case in cases {
            let encoded = encode_all(&case);
            assert_eq!(decode_all(&encoded, case.len()), case);
        }
    }

    #[test]
    fn compresses_repetitive_data() {
        let case = vec![b'a'; 10000];
        assert!(encode_all(&case).len() < 100);
    }
}
