# `@exopute/wireguard-wasm`

Pure-Rust WireGuard (`Noise_IKpsk2_25519_ChaChaPoly_BLAKE2s`) tunnel engine compiled to `wasm32-unknown-unknown` (`42 KB` raw / `17.4 KB` gzipped) for browser Web Workers and Node 24.

## Implemented RFC Primitives

- **X25519** (RFC 7748 Montgomery ladder, constant-time scalar multiplication)
- **ChaCha20-Poly1305 AEAD** (RFC 8439, constant-time Poly1305 tag check, WireGuard LE64 counter nonces)
- **BLAKE2s-256** (RFC 7693 unkeyed hash, keyed 16-byte MAC1, HMAC-BLAKE2s, WireGuard HKDF `KDF1`/`KDF2`/`KDF3`)
- **WireGuard Protocol (`noise.rs`):**
  - Type 1 Handshake Initiation (`148` bytes)
  - Type 2 Handshake Response (`92` bytes)
  - Type 4 Transport Data (`32 + len(plaintext)` bytes) with 64-bit sliding anti-replay window

## Build & Test

```bash
cd packages/exopute-wireguard-wasm
cargo test --manifest-path rust/Cargo.toml
npm run build:wasm
node --test tests/wireguardWasm.test.mjs
```
