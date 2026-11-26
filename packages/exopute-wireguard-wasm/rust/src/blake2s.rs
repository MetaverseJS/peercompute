//! RFC 7693 BLAKE2s-256 + keyed MAC + HMAC-BLAKE2s + WireGuard HKDF.

const IV: [u32; 8] = [
    0x6A09E667, 0xBB67AE85, 0x3C6EF372, 0xA54FF53A,
    0x510E527F, 0x9B05688C, 0x1F83D9AB, 0x5BE0CD19,
];

const SIGMA: [[usize; 16]; 10] = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    [14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3],
    [11, 8, 12, 0, 5, 2, 15, 13, 10, 14, 3, 6, 7, 1, 9, 4],
    [7, 9, 3, 1, 13, 12, 11, 14, 2, 6, 5, 10, 4, 0, 15, 8],
    [9, 0, 5, 7, 2, 4, 10, 15, 14, 1, 11, 12, 6, 8, 3, 13],
    [2, 12, 6, 10, 0, 11, 8, 3, 4, 13, 7, 5, 15, 14, 1, 9],
    [12, 5, 1, 15, 14, 13, 4, 10, 0, 7, 6, 3, 9, 2, 8, 11],
    [13, 11, 7, 14, 12, 1, 3, 9, 5, 0, 15, 4, 8, 6, 2, 10],
    [6, 15, 14, 9, 11, 3, 0, 8, 12, 2, 13, 7, 1, 4, 10, 5],
    [10, 2, 8, 4, 7, 6, 1, 5, 15, 11, 9, 14, 3, 12, 13, 0],
];

#[inline(always)]
fn g(v: &mut [u32; 16], a: usize, b: usize, c: usize, d: usize, x: u32, y: u32) {
    v[a] = v[a].wrapping_add(v[b]).wrapping_add(x);
    v[d] = (v[d] ^ v[a]).rotate_right(16);
    v[c] = v[c].wrapping_add(v[d]);
    v[b] = (v[b] ^ v[c]).rotate_right(12);
    v[a] = v[a].wrapping_add(v[b]).wrapping_add(y);
    v[d] = (v[d] ^ v[a]).rotate_right(8);
    v[c] = v[c].wrapping_add(v[d]);
    v[b] = (v[b] ^ v[c]).rotate_right(7);
}

pub struct Blake2s {
    h: [u32; 8],
    t: u64,
    buf: [u8; 64],
    buf_len: usize,
    out_len: usize,
}

impl Blake2s {
    pub fn new(out_len: usize, key: &[u8]) -> Self {
        assert!(out_len >= 1 && out_len <= 32);
        assert!(key.len() <= 32);
        let mut h = IV;
        h[0] ^= 0x01010000 ^ ((key.len() as u32) << 8) ^ (out_len as u32);
        let mut st = Self {
            h,
            t: 0,
            buf: [0u8; 64],
            buf_len: 0,
            out_len,
        };
        if !key.is_empty() {
            let mut block = [0u8; 64];
            block[..key.len()].copy_from_slice(key);
            st.update(&block);
        }
        st
    }

    fn compress(&mut self, block: &[u8; 64], last: bool) {
        let mut m = [0u32; 16];
        for i in 0..16 {
            m[i] = u32::from_le_bytes([
                block[i * 4],
                block[i * 4 + 1],
                block[i * 4 + 2],
                block[i * 4 + 3],
            ]);
        }
        let mut v = [0u32; 16];
        v[..8].copy_from_slice(&self.h);
        v[8..16].copy_from_slice(&IV);
        v[12] ^= self.t as u32;
        v[13] ^= (self.t >> 32) as u32;
        if last {
            v[14] = !v[14];
        }
        for r in 0..10 {
            let s = &SIGMA[r];
            g(&mut v, 0, 4, 8, 12, m[s[0]], m[s[1]]);
            g(&mut v, 1, 5, 9, 13, m[s[2]], m[s[3]]);
            g(&mut v, 2, 6, 10, 14, m[s[4]], m[s[5]]);
            g(&mut v, 3, 7, 11, 15, m[s[6]], m[s[7]]);
            g(&mut v, 0, 5, 10, 15, m[s[8]], m[s[9]]);
            g(&mut v, 1, 6, 11, 12, m[s[10]], m[s[11]]);
            g(&mut v, 2, 7, 8, 13, m[s[12]], m[s[13]]);
            g(&mut v, 3, 4, 9, 14, m[s[14]], m[s[15]]);
        }
        for i in 0..8 {
            self.h[i] ^= v[i] ^ v[i + 8];
        }
    }

    pub fn update(&mut self, mut data: &[u8]) {
        while !data.is_empty() {
            if self.buf_len == 64 {
                self.t += 64;
                let block = self.buf;
                self.compress(&block, false);
                self.buf_len = 0;
            }
            let take = core::cmp::min(64 - self.buf_len, data.len());
            self.buf[self.buf_len..self.buf_len + take].copy_from_slice(&data[..take]);
            self.buf_len += take;
            data = &data[take..];
        }
    }

    pub fn finalize(mut self, out: &mut [u8]) {
        assert_eq!(out.len(), self.out_len);
        self.t += self.buf_len as u64;
        for b in &mut self.buf[self.buf_len..] {
            *b = 0;
        }
        let block = self.buf;
        self.compress(&block, true);
        let mut full = [0u8; 32];
        for i in 0..8 {
            full[i * 4..i * 4 + 4].copy_from_slice(&self.h[i].to_le_bytes());
        }
        out.copy_from_slice(&full[..self.out_len]);
    }
}

pub fn hash(data: &[u8]) -> [u8; 32] {
    let mut h = Blake2s::new(32, &[]);
    h.update(data);
    let mut out = [0u8; 32];
    h.finalize(&mut out);
    out
}

pub fn hash2(a: &[u8], b: &[u8]) -> [u8; 32] {
    let mut h = Blake2s::new(32, &[]);
    h.update(a);
    h.update(b);
    let mut out = [0u8; 32];
    h.finalize(&mut out);
    out
}

pub fn mac16(key: &[u8], data: &[u8]) -> [u8; 16] {
    let mut h = Blake2s::new(16, key);
    h.update(data);
    let mut out = [0u8; 16];
    h.finalize(&mut out);
    out
}

pub fn hmac(key: &[u8], parts: &[&[u8]]) -> [u8; 32] {
    let mut k_pad = [0u8; 64];
    if key.len() > 64 {
        let hashed = hash(key);
        k_pad[..32].copy_from_slice(&hashed);
    } else {
        k_pad[..key.len()].copy_from_slice(key);
    }
    let mut ipad = [0x36u8; 64];
    let mut opad = [0x5cu8; 64];
    for i in 0..64 {
        ipad[i] ^= k_pad[i];
        opad[i] ^= k_pad[i];
    }
    let mut inner = Blake2s::new(32, &[]);
    inner.update(&ipad);
    for p in parts {
        inner.update(p);
    }
    let mut inner_hash = [0u8; 32];
    inner.finalize(&mut inner_hash);

    let mut outer = Blake2s::new(32, &[]);
    outer.update(&opad);
    outer.update(&inner_hash);
    let mut out = [0u8; 32];
    outer.finalize(&mut out);
    out
}

pub fn kdf1(key: &[u8; 32], input: &[u8]) -> [u8; 32] {
    let tau0 = hmac(key, &[input]);
    hmac(&tau0, &[&[1u8]])
}

pub fn kdf2(key: &[u8; 32], input: &[u8]) -> ([u8; 32], [u8; 32]) {
    let tau0 = hmac(key, &[input]);
    let tau1 = hmac(&tau0, &[&[1u8]]);
    let tau2 = hmac(&tau0, &[&tau1, &[2u8]]);
    (tau1, tau2)
}

pub fn kdf3(key: &[u8; 32], input: &[u8]) -> ([u8; 32], [u8; 32], [u8; 32]) {
    let tau0 = hmac(key, &[input]);
    let tau1 = hmac(&tau0, &[&[1u8]]);
    let tau2 = hmac(&tau0, &[&tau1, &[2u8]]);
    let tau3 = hmac(&tau0, &[&tau2, &[3u8]]);
    (tau1, tau2, tau3)
}
