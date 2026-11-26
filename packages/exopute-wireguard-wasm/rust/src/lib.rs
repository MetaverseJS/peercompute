//! eXoPute Browser WASM WireGuard C-ABI exports + RFC cryptographic test suite.

extern crate alloc;
use alloc::boxed::Box;
use alloc::vec::Vec;
use core::slice;

pub mod blake2s;
pub mod chacha20poly1305;
pub mod noise;
pub mod x25519;

use noise::{ConsumeOutcome, WireGuardSession};

// Status codes returned by wg_consume_packet:
//   >= 0 : packet bytes written to out_ptr (Type 2 response or decrypted Type 4 transport payload)
//   -1   : handshake established (0 bytes output, session ready!)
//   -2   : invalid arguments / null pointer
//   -3   : buffer too small
//   -4   : crypto / protocol error (bad MAC, AEAD failure, replay, or wrong peer key)

#[no_mangle]
pub extern "C" fn wg_alloc(size: usize) -> *mut u8 {
    let mut buf = Vec::<u8>::with_capacity(size);
    let ptr = buf.as_mut_ptr();
    core::mem::forget(buf);
    ptr
}

#[no_mangle]
pub extern "C" fn wg_free(ptr: *mut u8, size: usize) {
    if !ptr.is_null() {
        unsafe {
            let _ = Vec::from_raw_parts(ptr, 0, size);
        }
    }
}

#[no_mangle]
pub extern "C" fn wg_pubkey_from_priv(priv_ptr: *const u8, pub_out_ptr: *mut u8) -> i32 {
    if priv_ptr.is_null() || pub_out_ptr.is_null() {
        return -2;
    }
    let mut priv_key = [0u8; 32];
    unsafe {
        priv_key.copy_from_slice(slice::from_raw_parts(priv_ptr, 32));
        let pub_key = x25519::public_key(&priv_key);
        slice::from_raw_parts_mut(pub_out_ptr, 32).copy_from_slice(&pub_key);
    }
    0
}

#[no_mangle]
pub extern "C" fn wg_session_create(
    local_priv_ptr: *const u8,
    remote_pub_ptr: *const u8,
    psk_ptr: *const u8,
) -> *mut WireGuardSession {
    if local_priv_ptr.is_null() || remote_pub_ptr.is_null() {
        return core::ptr::null_mut();
    }
    let mut local_priv = [0u8; 32];
    let mut remote_pub = [0u8; 32];
    let mut psk = [0u8; 32];
    unsafe {
        local_priv.copy_from_slice(slice::from_raw_parts(local_priv_ptr, 32));
        remote_pub.copy_from_slice(slice::from_raw_parts(remote_pub_ptr, 32));
        if !psk_ptr.is_null() {
            psk.copy_from_slice(slice::from_raw_parts(psk_ptr, 32));
        }
    }
    Box::into_raw(Box::new(WireGuardSession::new(local_priv, remote_pub, psk)))
}

#[no_mangle]
pub extern "C" fn wg_session_destroy(session: *mut WireGuardSession) {
    if !session.is_null() {
        unsafe {
            let _ = Box::from_raw(session);
        }
    }
}

#[no_mangle]
pub extern "C" fn wg_is_established(session: *const WireGuardSession) -> i32 {
    if session.is_null() {
        return 0;
    }
    unsafe { if (*session).is_established() { 1 } else { 0 } }
}

#[no_mangle]
pub extern "C" fn wg_initiate_handshake(
    session: *mut WireGuardSession,
    eph_priv_ptr: *const u8,
    sender_index: u32,
    ts_ptr: *const u8,
    out_ptr: *mut u8,
    out_cap: usize,
) -> i32 {
    if session.is_null() || eph_priv_ptr.is_null() || ts_ptr.is_null() || out_ptr.is_null() {
        return -2;
    }
    if out_cap < noise::HANDSHAKE_INIT_LEN {
        return -3;
    }
    let mut eph = [0u8; 32];
    let mut ts = [0u8; 12];
    unsafe {
        eph.copy_from_slice(slice::from_raw_parts(eph_priv_ptr, 32));
        ts.copy_from_slice(slice::from_raw_parts(ts_ptr, 12));
        match (*session).initiate_handshake(eph, sender_index, ts) {
            Ok(pkt) => {
                slice::from_raw_parts_mut(out_ptr, pkt.len()).copy_from_slice(&pkt);
                pkt.len() as i32
            }
            Err(_) => -4,
        }
    }
}

/// Returns:
///   bit 30 set (`0x40000000 | len`) => Type 2 Handshake Response written to out_ptr
///   `0..0x3fffffff`                 => Decrypted Type 4 Transport Data written to out_ptr
///   `-1`                            => Handshake Established (no response needed)
///   `<= -2`                         => Error
#[no_mangle]
pub extern "C" fn wg_consume_packet(
    session: *mut WireGuardSession,
    in_ptr: *const u8,
    in_len: usize,
    resp_eph_ptr: *const u8,
    resp_index: u32,
    out_ptr: *mut u8,
    out_cap: usize,
) -> i32 {
    if session.is_null() || in_ptr.is_null() || out_ptr.is_null() {
        return -2;
    }
    let mut resp_eph = [0u8; 32];
    unsafe {
        if !resp_eph_ptr.is_null() {
            resp_eph.copy_from_slice(slice::from_raw_parts(resp_eph_ptr, 32));
        }
        let packet = slice::from_raw_parts(in_ptr, in_len);
        match (*session).consume_packet(packet, resp_eph, resp_index) {
            Ok(ConsumeOutcome::HandshakeResponse(resp)) => {
                if resp.len() > out_cap {
                    return -3;
                }
                slice::from_raw_parts_mut(out_ptr, resp.len()).copy_from_slice(&resp);
                (0x4000_0000 | resp.len()) as i32
            }
            Ok(ConsumeOutcome::HandshakeEstablished) => -1,
            Ok(ConsumeOutcome::TransportData(pt)) => {
                if pt.len() > out_cap {
                    return -3;
                }
                slice::from_raw_parts_mut(out_ptr, pt.len()).copy_from_slice(&pt);
                pt.len() as i32
            }
            Err(_) => -4,
        }
    }
}

#[no_mangle]
pub extern "C" fn wg_encrypt_transport(
    session: *mut WireGuardSession,
    in_ptr: *const u8,
    in_len: usize,
    out_ptr: *mut u8,
    out_cap: usize,
) -> i32 {
    if session.is_null() || out_ptr.is_null() || (in_len > 0 && in_ptr.is_null()) {
        return -2;
    }
    if out_cap < in_len + noise::TRANSPORT_OVERHEAD {
        return -3;
    }
    unsafe {
        let pt = if in_len == 0 { &[] } else { slice::from_raw_parts(in_ptr, in_len) };
        match (*session).encrypt_transport(pt) {
            Ok(pkt) => {
                slice::from_raw_parts_mut(out_ptr, pkt.len()).copy_from_slice(&pkt);
                pkt.len() as i32
            }
            Err(_) => -4,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn from_hex(s: &str) -> Vec<u8> {
        let clean: Vec<u8> = s.bytes().filter(|b| !b.is_ascii_whitespace()).collect();
        clean.chunks(2).map(|c| {
            let hi = (c[0] as char).to_digit(16).unwrap() as u8;
            let lo = (c[1] as char).to_digit(16).unwrap() as u8;
            (hi << 4) | lo
        }).collect()
    }

    #[test]
    fn rfc7748_x25519_vectors() {
        let alice_priv: [u8; 32] = from_hex("77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a").try_into().unwrap();
        let alice_pub_expected = from_hex("8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a");
        let bob_priv: [u8; 32] = from_hex("5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb").try_into().unwrap();
        let bob_pub_expected = from_hex("de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f");
        let shared_expected = from_hex("4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742");

        let alice_pub = x25519::public_key(&alice_priv);
        let bob_pub = x25519::public_key(&bob_priv);
        assert_eq!(alice_pub.as_slice(), alice_pub_expected.as_slice());
        assert_eq!(bob_pub.as_slice(), bob_pub_expected.as_slice());

        let s1 = x25519::x25519(&alice_priv, &bob_pub);
        let s2 = x25519::x25519(&bob_priv, &alice_pub);
        assert_eq!(s1, s2);
        assert_eq!(s1.as_slice(), shared_expected.as_slice());
    }

    #[test]
    fn rfc7693_blake2s_vector() {
        let digest = blake2s::hash(b"abc");
        let expected = from_hex("508c5e8c327c14e2e1a72ba34eeb452f37458b209ed63a294d999b4c86675982");
        assert_eq!(digest.as_slice(), expected.as_slice());
    }

    #[test]
    fn rfc8439_chacha20_poly1305_vector() {
        let key: [u8; 32] = from_hex("808182838485868788898a8b8c8d8e8f909192939495969798999a9b9c9d9e9f").try_into().unwrap();
        let nonce: [u8; 12] = from_hex("070000004041424344454647").try_into().unwrap();
        let aad = from_hex("50515253c0c1c2c3c4c5c6c7");
        let pt = b"Ladies and Gentlemen of the class of '99: If I could offer you only one tip for the future, sunscreen would be it.";
        let expected_ct = from_hex(
            "d31a8d34648e60db7b86afbc53ef7ec2a4aded51296e08fea9e2b5a736ee62d6\
             3dbea45e8ca9671282fafb69da92728b1a71de0a9e060b2905d6a5b67ecd3b36\
             92ddbd7f2d778b8c9803aee328091b58fab324e4fad675945585808b4831d7bc\
             3ff4def08e4b7a9de576d26586cec64b6116"
        );
        let expected_tag = from_hex("1ae10b594f09e26a7e902ecbd0600691");

        let mut sealed = vec![0u8; pt.len() + 16];
        chacha20poly1305::seal(&key, &nonce, &aad, pt, &mut sealed);
        assert_eq!(&sealed[..pt.len()], expected_ct.as_slice());
        assert_eq!(&sealed[pt.len()..], expected_tag.as_slice());

        let mut opened = vec![0u8; pt.len()];
        assert!(chacha20poly1305::open(&key, &nonce, &aad, &sealed, &mut opened));
        assert_eq!(opened.as_slice(), pt);
    }

    #[test]
    fn wireguard_noise_ikpsk2_full_handshake_transport_and_replay_rejection() {
        let a_priv = [0x11u8; 32];
        let b_priv = [0x22u8; 32];
        let psk = [0x33u8; 32];
        let a_pub = x25519::public_key(&a_priv);
        let b_pub = x25519::public_key(&b_priv);

        let mut alice = WireGuardSession::new(a_priv, b_pub, psk);
        let mut bob = WireGuardSession::new(b_priv, a_pub, psk);

        let init = alice.initiate_handshake([0x44u8; 32], 1001, [0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]).unwrap();
        assert_eq!(init.len(), noise::HANDSHAKE_INIT_LEN);
        assert_eq!(init[0], noise::MSG_HANDSHAKE_INIT);

        let resp = match bob.consume_packet(&init, [0x55u8; 32], 2002).unwrap() {
            ConsumeOutcome::HandshakeResponse(pkt) => pkt,
            other => panic!("expected HandshakeResponse, got {:?}", other),
        };
        assert_eq!(resp.len(), noise::HANDSHAKE_RESP_LEN);
        assert_eq!(resp[0], noise::MSG_HANDSHAKE_RESP);
        assert!(bob.is_established());

        let fin = alice.consume_packet(&resp, [0u8; 32], 0).unwrap();
        assert_eq!(fin, ConsumeOutcome::HandshakeEstablished);
        assert!(alice.is_established());

        // Bidirectional encrypted transport
        let ct1 = alice.encrypt_transport(b"hello over WASM WireGuard!").unwrap();
        assert_eq!(ct1[0], noise::MSG_TRANSPORT_DATA);
        assert_eq!(
            bob.consume_packet(&ct1, [0; 32], 0).unwrap(),
            ConsumeOutcome::TransportData(b"hello over WASM WireGuard!".to_vec())
        );

        // Replay of exact packet MUST be rejected
        assert!(bob.consume_packet(&ct1, [0; 32], 0).is_err());

        // Tampered ciphertext MUST be rejected
        let mut bad = alice.encrypt_transport(b"tamper-me").unwrap();
        let last = bad.len() - 1;
        bad[last] ^= 0xff;
        assert!(bob.consume_packet(&bad, [0; 32], 0).is_err());

        // Reverse direction Bob -> Alice
        let ct2 = bob.encrypt_transport(b"roger big dog!").unwrap();
        assert_eq!(
            alice.consume_packet(&ct2, [0; 32], 0).unwrap(),
            ConsumeOutcome::TransportData(b"roger big dog!".to_vec())
        );
    }
}
