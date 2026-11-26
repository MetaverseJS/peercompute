//! WireGuard Noise_IKpsk2_25519_ChaChaPoly_BLAKE2s protocol engine.
//! Wire-compatible packet layouts:
//!   Type 1 (Handshake Initiation): 148 bytes
//!   Type 2 (Handshake Response):    92 bytes
//!   Type 4 (Transport Data):        32 + len(plaintext) bytes

extern crate alloc;
use alloc::vec;
use alloc::vec::Vec;

use crate::blake2s;
use crate::chacha20poly1305 as aead;
use crate::x25519;

const CONSTRUCTION: &[u8] = b"Noise_IKpsk2_25519_ChaChaPoly_BLAKE2s";
const IDENTIFIER: &[u8] = b"WireGuard v1 zx2c4 Jason@zx2c4.com";
const LABEL_MAC1: &[u8] = b"mac1----";

pub const MSG_HANDSHAKE_INIT: u8 = 1;
pub const MSG_HANDSHAKE_RESP: u8 = 2;
pub const MSG_TRANSPORT_DATA: u8 = 4;

pub const HANDSHAKE_INIT_LEN: usize = 148;
pub const HANDSHAKE_RESP_LEN: usize = 92;
pub const TRANSPORT_OVERHEAD: usize = 32; // 16-byte header + 16-byte Poly1305 tag

struct ReplayWindow {
    highest: u64,
    bitmap: u64,
    initialized: bool,
}

impl ReplayWindow {
    fn new() -> Self {
        Self { highest: 0, bitmap: 0, initialized: false }
    }

    fn accept(&mut self, counter: u64) -> bool {
        if !self.initialized {
            self.initialized = true;
            self.highest = counter;
            self.bitmap = 1;
            return true;
        }
        if counter > self.highest {
            let shift = counter - self.highest;
            if shift >= 64 {
                self.bitmap = 1;
            } else {
                self.bitmap = (self.bitmap << shift) | 1;
            }
            self.highest = counter;
            return true;
        }
        let diff = self.highest - counter;
        if diff >= 64 {
            return false;
        }
        let mask = 1u64 << diff;
        if (self.bitmap & mask) != 0 {
            return false;
        }
        self.bitmap |= mask;
        true
    }
}

struct HandshakeState {
    chaining_key: [u8; 32],
    hash: [u8; 32],
    local_ephemeral_priv: [u8; 32],
    local_index: u32,
}

pub struct WireGuardSession {
    local_static_priv: [u8; 32],
    local_static_pub: [u8; 32],
    remote_static_pub: [u8; 32],
    preshared_key: [u8; 32],

    pending: Option<HandshakeState>,
    established: bool,
    send_key: [u8; 32],
    recv_key: [u8; 32],
    local_index: u32,
    remote_index: u32,
    send_counter: u64,
    replay: ReplayWindow,
}

#[derive(Debug, PartialEq, Eq)]
pub enum ConsumeOutcome {
    /// Responder processed Type 1 and produced a 92-byte Type 2 Handshake Response.
    HandshakeResponse(Vec<u8>),
    /// Initiator processed Type 2 and tunnel transport keys are now live!
    HandshakeEstablished,
    /// Decrypted transport payload bytes from a Type 4 Transport Data packet.
    TransportData(Vec<u8>),
}

fn initial_ck_h() -> ([u8; 32], [u8; 32]) {
    let ck = blake2s::hash(CONSTRUCTION);
    let h = blake2s::hash2(&ck, IDENTIFIER);
    (ck, h)
}

fn compute_mac1(peer_static_pub: &[u8; 32], msg_before_mac1: &[u8]) -> [u8; 16] {
    let key = blake2s::hash2(LABEL_MAC1, peer_static_pub);
    blake2s::mac16(&key, msg_before_mac1)
}

fn ct_eq16(a: &[u8], b: &[u8]) -> bool {
    if a.len() != 16 || b.len() != 16 {
        return false;
    }
    let mut diff = 0u8;
    for i in 0..16 {
        diff |= a[i] ^ b[i];
    }
    diff == 0
}

impl WireGuardSession {
    pub fn new(local_static_priv: [u8; 32], remote_static_pub: [u8; 32], preshared_key: [u8; 32]) -> Self {
        let local_static_pub = x25519::public_key(&local_static_priv);
        Self {
            local_static_priv,
            local_static_pub,
            remote_static_pub,
            preshared_key,
            pending: None,
            established: false,
            send_key: [0; 32],
            recv_key: [0; 32],
            local_index: 0,
            remote_index: 0,
            send_counter: 0,
            replay: ReplayWindow::new(),
        }
    }

    pub fn is_established(&self) -> bool {
        self.established
    }

    pub fn local_public_key(&self) -> [u8; 32] {
        self.local_static_pub
    }

    /// Build a 148-byte WireGuard Type 1 Handshake Initiation packet.
    pub fn initiate_handshake(
        &mut self,
        ephemeral_priv: [u8; 32],
        sender_index: u32,
        tai64n_timestamp: [u8; 12],
    ) -> Result<Vec<u8>, &'static str> {
        let (mut ck, mut h) = initial_ck_h();
        h = blake2s::hash2(&h, &self.remote_static_pub);

        let e_pub = x25519::public_key(&ephemeral_priv);
        ck = blake2s::kdf1(&ck, &e_pub);
        h = blake2s::hash2(&h, &e_pub);

        let es = x25519::x25519(&ephemeral_priv, &self.remote_static_pub);
        if x25519::is_all_zero(&es) {
            return Err("weak remote static key");
        }
        let (ck_next, key1) = blake2s::kdf2(&ck, &es);
        ck = ck_next;

        let mut enc_static = [0u8; 48];
        aead::seal(&key1, &[0u8; 12], &h, &self.local_static_pub, &mut enc_static);
        h = blake2s::hash2(&h, &enc_static);

        let ss = x25519::x25519(&self.local_static_priv, &self.remote_static_pub);
        if x25519::is_all_zero(&ss) {
            return Err("weak static shared secret");
        }
        let (ck_next2, key2) = blake2s::kdf2(&ck, &ss);
        ck = ck_next2;

        let mut enc_ts = [0u8; 28];
        aead::seal(&key2, &[0u8; 12], &h, &tai64n_timestamp, &mut enc_ts);
        h = blake2s::hash2(&h, &enc_ts);

        let mut msg = vec![0u8; HANDSHAKE_INIT_LEN];
        msg[0] = MSG_HANDSHAKE_INIT;
        msg[4..8].copy_from_slice(&sender_index.to_le_bytes());
        msg[8..40].copy_from_slice(&e_pub);
        msg[40..88].copy_from_slice(&enc_static);
        msg[88..116].copy_from_slice(&enc_ts);
        let mac1 = compute_mac1(&self.remote_static_pub, &msg[..116]);
        msg[116..132].copy_from_slice(&mac1);
        // mac2 [132..148] stays zero when no cookie challenge is active

        self.pending = Some(HandshakeState {
            chaining_key: ck,
            hash: h,
            local_ephemeral_priv: ephemeral_priv,
            local_index: sender_index,
        });
        Ok(msg)
    }

    /// Consume any incoming WireGuard packet (Type 1, Type 2, or Type 4).
    pub fn consume_packet(
        &mut self,
        packet: &[u8],
        resp_ephemeral_priv: [u8; 32],
        resp_sender_index: u32,
    ) -> Result<ConsumeOutcome, &'static str> {
        if packet.len() < 4 {
            return Err("packet too short");
        }
        match packet[0] {
            MSG_HANDSHAKE_INIT => self.consume_init(packet, resp_ephemeral_priv, resp_sender_index),
            MSG_HANDSHAKE_RESP => self.consume_response(packet),
            MSG_TRANSPORT_DATA => self.decrypt_transport(packet),
            _ => Err("unsupported WireGuard packet type"),
        }
    }

    fn consume_init(
        &mut self,
        msg: &[u8],
        resp_ephemeral_priv: [u8; 32],
        resp_sender_index: u32,
    ) -> Result<ConsumeOutcome, &'static str> {
        if msg.len() != HANDSHAKE_INIT_LEN {
            return Err("invalid handshake initiation length");
        }
        let expected_mac1 = compute_mac1(&self.local_static_pub, &msg[..116]);
        if !ct_eq16(&msg[116..132], &expected_mac1) {
            return Err("invalid handshake initiation mac1");
        }

        let peer_index = u32::from_le_bytes([msg[4], msg[5], msg[6], msg[7]]);
        let mut peer_e_pub = [0u8; 32];
        peer_e_pub.copy_from_slice(&msg[8..40]);

        let (mut ck, mut h) = initial_ck_h();
        h = blake2s::hash2(&h, &self.local_static_pub);
        ck = blake2s::kdf1(&ck, &peer_e_pub);
        h = blake2s::hash2(&h, &peer_e_pub);

        let es = x25519::x25519(&self.local_static_priv, &peer_e_pub);
        if x25519::is_all_zero(&es) {
            return Err("invalid ephemeral DH");
        }
        let (ck_next, key1) = blake2s::kdf2(&ck, &es);
        ck = ck_next;

        let mut peer_static = [0u8; 32];
        if !aead::open(&key1, &[0u8; 12], &h, &msg[40..88], &mut peer_static) {
            return Err("handshake static key decryption failed");
        }
        if peer_static != self.remote_static_pub {
            return Err("unexpected remote static public key");
        }
        h = blake2s::hash2(&h, &msg[40..88]);

        let ss = x25519::x25519(&self.local_static_priv, &peer_static);
        let (ck_next2, key2) = blake2s::kdf2(&ck, &ss);
        ck = ck_next2;

        let mut ts = [0u8; 12];
        if !aead::open(&key2, &[0u8; 12], &h, &msg[88..116], &mut ts) {
            return Err("handshake timestamp decryption failed");
        }
        h = blake2s::hash2(&h, &msg[88..116]);

        // Now construct Type 2 Handshake Response (92 bytes)
        let r_e_pub = x25519::public_key(&resp_ephemeral_priv);
        ck = blake2s::kdf1(&ck, &r_e_pub);
        h = blake2s::hash2(&h, &r_e_pub);

        let ee = x25519::x25519(&resp_ephemeral_priv, &peer_e_pub);
        let se = x25519::x25519(&resp_ephemeral_priv, &peer_static);
        if x25519::is_all_zero(&ee) || x25519::is_all_zero(&se) {
            return Err("weak responder DH");
        }
        ck = blake2s::kdf1(&ck, &ee);
        ck = blake2s::kdf1(&ck, &se);

        let (ck_next3, tau, key3) = blake2s::kdf3(&ck, &self.preshared_key);
        ck = ck_next3;
        h = blake2s::hash2(&h, &tau);

        let mut enc_nothing = [0u8; 16];
        aead::seal(&key3, &[0u8; 12], &h, &[], &mut enc_nothing);

        let mut resp = vec![0u8; HANDSHAKE_RESP_LEN];
        resp[0] = MSG_HANDSHAKE_RESP;
        resp[4..8].copy_from_slice(&resp_sender_index.to_le_bytes());
        resp[8..12].copy_from_slice(&peer_index.to_le_bytes());
        resp[12..44].copy_from_slice(&r_e_pub);
        resp[44..60].copy_from_slice(&enc_nothing);
        let mac1 = compute_mac1(&self.remote_static_pub, &resp[..60]);
        resp[60..76].copy_from_slice(&mac1);

        // Derive transport keys: responder receives with t1 and sends with t2
        let (t_recv, t_send) = blake2s::kdf2(&ck, &[]);
        self.recv_key = t_recv;
        self.send_key = t_send;
        self.local_index = resp_sender_index;
        self.remote_index = peer_index;
        self.send_counter = 0;
        self.replay = ReplayWindow::new();
        self.established = true;

        Ok(ConsumeOutcome::HandshakeResponse(resp))
    }

    fn consume_response(&mut self, msg: &[u8]) -> Result<ConsumeOutcome, &'static str> {
        if msg.len() != HANDSHAKE_RESP_LEN {
            return Err("invalid handshake response length");
        }
        let expected_mac1 = compute_mac1(&self.local_static_pub, &msg[..60]);
        if !ct_eq16(&msg[60..76], &expected_mac1) {
            return Err("invalid handshake response mac1");
        }
        let state = self.pending.take().ok_or("no pending handshake")?;
        let peer_index = u32::from_le_bytes([msg[4], msg[5], msg[6], msg[7]]);
        let receiver_index = u32::from_le_bytes([msg[8], msg[9], msg[10], msg[11]]);
        if receiver_index != state.local_index {
            self.pending = Some(state);
            return Err("handshake response receiver index mismatch");
        }

        let mut resp_e_pub = [0u8; 32];
        resp_e_pub.copy_from_slice(&msg[12..44]);

        let mut ck = blake2s::kdf1(&state.chaining_key, &resp_e_pub);
        let mut h = blake2s::hash2(&state.hash, &resp_e_pub);

        let ee = x25519::x25519(&state.local_ephemeral_priv, &resp_e_pub);
        let se = x25519::x25519(&self.local_static_priv, &resp_e_pub);
        if x25519::is_all_zero(&ee) || x25519::is_all_zero(&se) {
            return Err("weak initiator response DH");
        }
        ck = blake2s::kdf1(&ck, &ee);
        ck = blake2s::kdf1(&ck, &se);

        let (ck_next, tau, key3) = blake2s::kdf3(&ck, &self.preshared_key);
        ck = ck_next;
        h = blake2s::hash2(&h, &tau);

        let mut empty = [0u8; 0];
        if !aead::open(&key3, &[0u8; 12], &h, &msg[44..60], &mut empty) {
            return Err("handshake response authentication failed");
        }

        // Initiator sends with t1 and receives with t2
        let (t_send, t_recv) = blake2s::kdf2(&ck, &[]);
        self.send_key = t_send;
        self.recv_key = t_recv;
        self.local_index = state.local_index;
        self.remote_index = peer_index;
        self.send_counter = 0;
        self.replay = ReplayWindow::new();
        self.established = true;

        Ok(ConsumeOutcome::HandshakeEstablished)
    }

    /// Encrypt plaintext payload into a WireGuard Type 4 Transport Data packet.
    pub fn encrypt_transport(&mut self, plaintext: &[u8]) -> Result<Vec<u8>, &'static str> {
        if !self.established {
            return Err("WireGuard session is not established");
        }
        let counter = self.send_counter;
        self.send_counter = self.send_counter.checked_add(1).ok_or("send counter overflow")?;

        let mut out = vec![0u8; TRANSPORT_OVERHEAD + plaintext.len()];
        out[0] = MSG_TRANSPORT_DATA;
        out[4..8].copy_from_slice(&self.remote_index.to_le_bytes());
        out[8..16].copy_from_slice(&counter.to_le_bytes());
        let nonce = aead::wg_nonce(counter);
        aead::seal(&self.send_key, &nonce, &[], plaintext, &mut out[16..]);
        Ok(out)
    }

    fn decrypt_transport(&mut self, packet: &[u8]) -> Result<ConsumeOutcome, &'static str> {
        if !self.established {
            return Err("WireGuard session is not established");
        }
        if packet.len() < TRANSPORT_OVERHEAD {
            return Err("transport packet too short");
        }
        let receiver_index = u32::from_le_bytes([packet[4], packet[5], packet[6], packet[7]]);
        if receiver_index != self.local_index {
            return Err("transport receiver index mismatch");
        }
        let counter = u64::from_le_bytes([
            packet[8], packet[9], packet[10], packet[11],
            packet[12], packet[13], packet[14], packet[15],
        ]);
        let pt_len = packet.len() - TRANSPORT_OVERHEAD;
        let mut pt = vec![0u8; pt_len];
        let nonce = aead::wg_nonce(counter);
        if !aead::open(&self.recv_key, &nonce, &[], &packet[16..], &mut pt) {
            return Err("transport AEAD authentication failed");
        }
        if !self.replay.accept(counter) {
            return Err("replayed or out-of-window transport counter");
        }
        Ok(ConsumeOutcome::TransportData(pt))
    }
}
