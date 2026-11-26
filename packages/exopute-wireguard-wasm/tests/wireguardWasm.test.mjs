import test from 'node:test';
import assert from 'node:assert/strict';
import { loadWireGuardWasm } from '../src/wireguardWasm.js';

test('compiled Rust WASM WireGuard executes full Noise_IKpsk2 handshake, overlay IP routing, replay defense, and key-stripped stats', async () => {
  const engine = await loadWireGuardWasm();

  const alicePriv = new Uint8Array(32).fill(0x19);
  const bobPriv = new Uint8Array(32).fill(0x73);
  const psk = new Uint8Array(32).fill(0xab);

  const aliceIf = engine.createInterface({ localPrivateKey: alicePriv, overlayIpv4: '100.64.0.1' });
  const bobIf = engine.createInterface({ localPrivateKey: bobPriv, overlayIpv4: '100.64.0.2' });

  try {
    aliceIf.addPeer({
      publicKey: bobIf.localPublicKey,
      presharedKey: psk,
      allowedIps: ['100.64.0.2'],
      endpointId: 'webrtc-bob',
      label: 'bob'
    });
    bobIf.addPeer({
      publicKey: aliceIf.localPublicKey,
      presharedKey: psk,
      allowedIps: ['100.64.0.1'],
      endpointId: 'webrtc-alice',
      label: 'alice'
    });

    // 1. Alice initiates 148-byte WireGuard Type 1 Handshake Initiation
    const init = aliceIf.initiateHandshake(bobIf.localPublicKeyHex);
    assert.equal(init.packet.length, 148);
    assert.equal(init.packet[0], 1);

    // 2. Bob consumes Type 1 -> emits 92-byte WireGuard Type 2 Handshake Response
    const resp = bobIf.receiveUnderlayPacket(aliceIf.localPublicKeyHex, init.packet);
    assert.equal(resp.kind, 'handshake-response');
    assert.equal(resp.packet.length, 92);
    assert.equal(resp.packet[0], 2);

    // 3. Alice consumes Type 2 -> session established!
    const done = aliceIf.receiveUnderlayPacket(bobIf.localPublicKeyHex, resp.packet);
    assert.equal(done.kind, 'handshake-established');

    // 4. Encrypted overlay IP transport Alice -> Bob and Bob -> Alice
    const msgA = new TextEncoder().encode('big dog WASM WireGuard tunnel is LIVE');
    const pktA = aliceIf.sendToOverlayIp('100.64.0.2', msgA);
    assert.equal(pktA.packet[0], 4);
    assert.equal(pktA.packet.length, msgA.length + 32);

    const decA = bobIf.receiveUnderlayPacket(aliceIf.localPublicKeyHex, pktA.packet);
    assert.equal(decA.kind, 'transport-data');
    assert.equal(new TextDecoder().decode(decA.plaintext), 'big dog WASM WireGuard tunnel is LIVE');

    // 5. Replay attack fails closed
    assert.throws(() => bobIf.receiveUnderlayPacket(aliceIf.localPublicKeyHex, pktA.packet));

    // 6. Reverse direction Bob -> Alice
    const pktB = bobIf.sendToOverlayIp('100.64.0.1', new TextEncoder().encode('copy that over WG'));
    const decB = aliceIf.receiveUnderlayPacket(bobIf.localPublicKeyHex, pktB.packet);
    assert.equal(new TextDecoder().decode(decB.plaintext), 'copy that over WG');

    // 7. Sanitized status never exposes private or preshared keys
    const statusJson = JSON.stringify(aliceIf.getSanitizedStatus());
    assert.ok(!statusJson.includes('19191919'), 'private key leaked into status');
    assert.ok(!statusJson.includes('abababab'), 'preshared key leaked into status');
    assert.equal(aliceIf.getSanitizedStatus().peers[0].established, true);

    // 8. Removing peer revokes routing immediately
    assert.equal(bobIf.removePeer(aliceIf.localPublicKeyHex), true);
    const pktAfterRevoke = aliceIf.sendToOverlayIp('100.64.0.2', new TextEncoder().encode('should fail'));
    assert.throws(() => bobIf.receiveUnderlayPacket(aliceIf.localPublicKeyHex, pktAfterRevoke.packet));
  } finally {
    aliceIf.destroy();
    bobIf.destroy();
  }
});
