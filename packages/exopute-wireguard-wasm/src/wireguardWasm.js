/**
 * @fileoverview Vanilla ES6 loader and multi-peer WireGuard interface backed by
 * the compiled Rust WASM Noise_IKpsk2 + X25519 + ChaCha20-Poly1305 + BLAKE2s engine.
 *
 * Works identically in browsers (Web Worker or main thread via fetch/URL) and
 * Node.js 24 (via fs.readFile), with zero TypeScript or bundler magic required.
 */

const RESP_FLAG = 0x40000000;
const HANDSHAKE_INIT_LEN = 148;
const HANDSHAKE_RESP_LEN = 92;
const TRANSPORT_OVERHEAD = 32;

function toBytes(input) {
  if (input instanceof Uint8Array) return input;
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  throw new TypeError('Expected Uint8Array or ArrayBuffer');
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function tai64nNow() {
  const out = new Uint8Array(12);
  const view = new DataView(out.buffer);
  const nowMs = Date.now();
  const secs = BigInt(Math.floor(nowMs / 1000)) + 0x400000000000000an;
  const nanos = (nowMs % 1000) * 1_000_000;
  view.setBigUint64(0, secs, false);
  view.setUint32(8, nanos, false);
  return out;
}

function randomBytes(len) {
  const out = new Uint8Array(len);
  crypto.getRandomValues(out);
  return out;
}

function randomU32() {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return (arr[0] || 1) >>> 0;
}

let cachedBytesPromise = null;

async function loadDefaultWasmBytes(wasmUrl) {
  const url = wasmUrl
    ? new URL(wasmUrl, import.meta.url)
    : new URL('../dist/exopute_wireguard.wasm', import.meta.url);

  if (url.protocol === 'file:' && typeof process !== 'undefined' && process.versions?.node) {
    const fsSpec = 'node:' + 'fs/promises';
    const fs = await import(/* @vite-ignore */ fsSpec);
    return new Uint8Array(await fs.readFile(url));
  }
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch WireGuard WASM (${response.status}): ${url}`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

export async function loadWireGuardWasm({ wasmBytes = null, wasmUrl = null } = {}) {
  let bytes;
  if (wasmBytes) {
    bytes = toBytes(wasmBytes);
  } else if (wasmUrl) {
    bytes = await loadDefaultWasmBytes(wasmUrl);
  } else {
    cachedBytesPromise ??= loadDefaultWasmBytes(null);
    bytes = await cachedBytesPromise;
  }

  const { instance } = await WebAssembly.instantiate(bytes, {});
  const exports = instance.exports;

  function withBuffer(srcBytes, fn) {
    const len = srcBytes.length;
    const ptr = exports.wg_alloc(Math.max(1, len));
    try {
      if (len > 0) {
        new Uint8Array(exports.memory.buffer, ptr, len).set(srcBytes);
      }
      return fn(ptr, len);
    } finally {
      exports.wg_free(ptr, Math.max(1, len));
    }
  }

  function withOutBuffer(cap, fn) {
    const ptr = exports.wg_alloc(cap);
    try {
      const rc = fn(ptr, cap);
      return { rc, read: (len) => new Uint8Array(exports.memory.buffer, ptr, len).slice() };
    } finally {
      exports.wg_free(ptr, cap);
    }
  }

  function publicKeyFromPrivate(privKeyBytes) {
    const priv = toBytes(privKeyBytes);
    if (priv.length !== 32) throw new RangeError('X25519 private key must be 32 bytes');
    return withBuffer(priv, (privPtr) => {
      const outPtr = exports.wg_alloc(32);
      try {
        const rc = exports.wg_pubkey_from_priv(privPtr, outPtr);
        if (rc !== 0) throw new Error(`wg_pubkey_from_priv failed (${rc})`);
        return new Uint8Array(exports.memory.buffer, outPtr, 32).slice();
      } finally {
        exports.wg_free(outPtr, 32);
      }
    });
  }

  function createPeerSession({ localPrivateKey, remotePublicKey, presharedKey = null }) {
    const priv = toBytes(localPrivateKey);
    const pub = toBytes(remotePublicKey);
    const psk = presharedKey ? toBytes(presharedKey) : new Uint8Array(32);
    if (priv.length !== 32 || pub.length !== 32 || psk.length !== 32) {
      throw new RangeError('WireGuard keys must be 32 bytes');
    }

    let handle = withBuffer(priv, (pPtr) =>
      withBuffer(pub, (rPtr) =>
        withBuffer(psk, (kPtr) => exports.wg_session_create(pPtr, rPtr, kPtr))
      )
    );
    if (!handle) throw new Error('Failed to allocate WASM WireGuard session');

    let txBytes = 0;
    let rxBytes = 0;
    let txPackets = 0;
    let rxPackets = 0;
    let lastHandshakeAt = 0;

    const assertLive = () => {
      if (!handle) throw new Error('WireGuard session has been destroyed');
    };

    return {
      isEstablished() {
        return Boolean(handle && exports.wg_is_established(handle) === 1);
      },

      initiateHandshake({ ephemeralPrivateKey = randomBytes(32), senderIndex = randomU32(), timestamp = tai64nNow() } = {}) {
        assertLive();
        return withBuffer(toBytes(ephemeralPrivateKey), (ePtr) =>
          withBuffer(toBytes(timestamp), (tPtr) => {
            const outPtr = exports.wg_alloc(HANDSHAKE_INIT_LEN);
            try {
              const rc = exports.wg_initiate_handshake(handle, ePtr, senderIndex >>> 0, tPtr, outPtr, HANDSHAKE_INIT_LEN);
              if (rc !== HANDSHAKE_INIT_LEN) throw new Error(`wg_initiate_handshake failed (${rc})`);
              txPackets += 1;
              txBytes += rc;
              return new Uint8Array(exports.memory.buffer, outPtr, rc).slice();
            } finally {
              exports.wg_free(outPtr, HANDSHAKE_INIT_LEN);
            }
          })
        );
      },

      consumePacket(packetBytes, { responderEphemeralPrivateKey = randomBytes(32), responderIndex = randomU32() } = {}) {
        assertLive();
        const pkt = toBytes(packetBytes);
        const outCap = Math.max(HANDSHAKE_RESP_LEN, pkt.length);
        return withBuffer(pkt, (inPtr, inLen) =>
          withBuffer(toBytes(responderEphemeralPrivateKey), (ePtr) => {
            const outPtr = exports.wg_alloc(outCap);
            try {
              const rc = exports.wg_consume_packet(handle, inPtr, inLen, ePtr, responderIndex >>> 0, outPtr, outCap);
              if (rc === -1) {
                lastHandshakeAt = Date.now();
                rxPackets += 1;
                rxBytes += inLen;
                return { kind: 'handshake-established' };
              }
              if (rc < -1) {
                throw new Error(`WireGuard packet rejected by WASM engine (${rc})`);
              }
              rxPackets += 1;
              rxBytes += inLen;
              if ((rc & RESP_FLAG) !== 0) {
                const len = rc & ~RESP_FLAG;
                lastHandshakeAt = Date.now();
                txPackets += 1;
                txBytes += len;
                return {
                  kind: 'handshake-response',
                  packet: new Uint8Array(exports.memory.buffer, outPtr, len).slice()
                };
              }
              return {
                kind: 'transport-data',
                plaintext: new Uint8Array(exports.memory.buffer, outPtr, rc).slice()
              };
            } finally {
              exports.wg_free(outPtr, outCap);
            }
          })
        );
      },

      encryptTransport(plaintextBytes) {
        assertLive();
        const pt = toBytes(plaintextBytes);
        const outCap = pt.length + TRANSPORT_OVERHEAD;
        return withBuffer(pt, (inPtr, inLen) => {
          const outPtr = exports.wg_alloc(outCap);
          try {
            const rc = exports.wg_encrypt_transport(handle, inPtr, inLen, outPtr, outCap);
            if (rc < 0) throw new Error(`wg_encrypt_transport failed (${rc})`);
            txPackets += 1;
            txBytes += rc;
            return new Uint8Array(exports.memory.buffer, outPtr, rc).slice();
          } finally {
            exports.wg_free(outPtr, outCap);
          }
        });
      },

      getStats() {
        return {
          established: this.isEstablished(),
          txBytes,
          rxBytes,
          txPackets,
          rxPackets,
          lastHandshakeAt
        };
      },

      destroy() {
        if (handle) {
          exports.wg_session_destroy(handle);
          handle = 0;
        }
      }
    };
  }

  return {
    publicKeyFromPrivate,
    createPeerSession,
    /**
     * Multi-peer overlay interface routing by overlay IP (100.64.x.y / fd45:786f::...)
     * or peer X25519 public key hex, with strictly key-stripped telemetry.
     */
    createInterface({ localPrivateKey, overlayIpv4 = '100.64.0.1', overlayIpv6 = 'fd45:786f::1' }) {
      const priv = toBytes(localPrivateKey);
      const localPublicKey = publicKeyFromPrivate(priv);
      const localPublicKeyHex = bytesToHex(localPublicKey);
      const peersByPubHex = new Map();
      const routeByIp = new Map();

      function addPeer({ publicKey, presharedKey = null, allowedIps = [], endpointId = '', label = '' }) {
        const pub = toBytes(publicKey);
        const pubHex = bytesToHex(pub);
        removePeer(pubHex);
        const session = createPeerSession({ localPrivateKey: priv, remotePublicKey: pub, presharedKey });
        const record = {
          publicKeyHex: pubHex,
          allowedIps: [...allowedIps],
          endpointId,
          label: String(label || '').slice(0, 64),
          session
        };
        peersByPubHex.set(pubHex, record);
        for (const ip of record.allowedIps) {
          routeByIp.set(ip, record);
        }
        return record.publicKeyHex;
      }

      function removePeer(publicKeyOrHex) {
        const pubHex = typeof publicKeyOrHex === 'string' ? publicKeyOrHex : bytesToHex(toBytes(publicKeyOrHex));
        const existing = peersByPubHex.get(pubHex);
        if (!existing) return false;
        existing.session.destroy();
        peersByPubHex.delete(pubHex);
        for (const ip of existing.allowedIps) {
          if (routeByIp.get(ip) === existing) routeByIp.delete(ip);
        }
        return true;
      }

      function initiateHandshake(publicKeyOrHex) {
        const pubHex = typeof publicKeyOrHex === 'string' ? publicKeyOrHex : bytesToHex(toBytes(publicKeyOrHex));
        const peer = peersByPubHex.get(pubHex);
        if (!peer) throw new Error(`Unknown WireGuard peer ${pubHex}`);
        return {
          peerPublicKeyHex: pubHex,
          endpointId: peer.endpointId,
          packet: peer.session.initiateHandshake()
        };
      }

      function receiveUnderlayPacket(fromPeerPublicKeyOrHex, packetBytes) {
        const pubHex = typeof fromPeerPublicKeyOrHex === 'string'
          ? fromPeerPublicKeyOrHex
          : bytesToHex(toBytes(fromPeerPublicKeyOrHex));
        const peer = peersByPubHex.get(pubHex);
        if (!peer) throw new Error(`Unauthorized or revoked WireGuard peer ${pubHex}`);
        const outcome = peer.session.consumePacket(packetBytes);
        return {
          ...outcome,
          peerPublicKeyHex: pubHex,
          endpointId: peer.endpointId,
          overlayIp: peer.allowedIps[0] || ''
        };
      }

      function sendToOverlayIp(dstOverlayIp, payloadBytes) {
        const peer = routeByIp.get(dstOverlayIp);
        if (!peer) throw new Error(`No WireGuard route for overlay IP ${dstOverlayIp}`);
        return {
          peerPublicKeyHex: peer.publicKeyHex,
          endpointId: peer.endpointId,
          packet: peer.session.encryptTransport(payloadBytes)
        };
      }

      function getSanitizedStatus() {
        return {
          localPublicKeyHex,
          overlayIpv4,
          overlayIpv6,
          peers: [...peersByPubHex.values()].map((p) => ({
            publicKeyHex: p.publicKeyHex,
            label: p.label,
            endpointId: p.endpointId,
            allowedIps: [...p.allowedIps],
            ...p.session.getStats()
          }))
        };
      }

      function destroy() {
        for (const pubHex of [...peersByPubHex.keys()]) {
          removePeer(pubHex);
        }
      }

      return {
        localPublicKey,
        localPublicKeyHex,
        overlayIpv4,
        overlayIpv6,
        addPeer,
        removePeer,
        initiateHandshake,
        receiveUnderlayPacket,
        sendToOverlayIp,
        getSanitizedStatus,
        destroy
      };
    }
  };
}
