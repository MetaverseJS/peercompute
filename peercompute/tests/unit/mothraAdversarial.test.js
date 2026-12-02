import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MothraTensorCorePool,
  TC_DILOCO_MAX_TOLERANT_RANKS,
  compressDeltaSignSGD,
  loadMothraPolicyWasm
} from '../../src/peercompute/inference/mothraTensorCorePool.js';
import {
  MOTHRA_PACKET_DILOCO_DELTA,
  decodeDiLoCoDeltaPacket,
  decodeMothraWirePacket,
  encodeDiLoCoDeltaPacket,
  encodeMothraWirePacket
} from '../../src/peercompute/inference/mothraPeerBridge.js';

test('Adversarial WASM boundary & IEEE-754 NaN/Inf fail-closed checks', async () => {
  const wasm = await loadMothraPolicyWasm();

  // Uint64 max / zero / out-of-range headroom_bps
  assert.equal(wasm.maxExpertsForPeerRaw(0n, 256n, 64n, 8500), 0);
  assert.equal(wasm.maxExpertsForPeerRaw(1024n, 0n, 64n, 8500), 0);
  assert.equal(wasm.maxExpertsForPeerRaw(1024n, 256n, 0n, 8500), 0);
  assert.equal(wasm.maxExpertsForPeerRaw(1024n, 256n, 64n, 0), 0);
  assert.equal(wasm.maxExpertsForPeerRaw(1024n, 256n, 64n, 10001), 0);
  assert.equal(wasm.maxExpertsForPeerRaw(1024n, 32n, 64n, 8500), 0); // expert > maxBufferBytes
  // Uint64 saturation clamp (must not wrap to 0)
  const huge = wasm.maxExpertsForPeerRaw(0xffffffffffffffffn, 0xffffffffffffffffn, 1n, 10000);
  assert.ok(huge > 0);

  // NaN / Infinity in upgrade promotion MUST fail closed (nonzero block mask)
  assert.notEqual(wasm.upgradePromotionCheckRaw(1, 1, Number.NaN, 100, 0.0, 0.95, 0.01), 0);
  assert.notEqual(wasm.upgradePromotionCheckRaw(1, 1, 100, Number.NaN, 0.0, 0.95, 0.01), 0);
  assert.notEqual(wasm.upgradePromotionCheckRaw(1, 1, 100, 100, Number.NaN, 0.95, 0.01), 0);
  assert.notEqual(wasm.upgradePromotionCheckRaw(1, 1, Number.POSITIVE_INFINITY, 100, 0.0, 0.95, 0.01), 0);
  assert.notEqual(wasm.upgradePromotionCheckRaw(1, 1, 100, 100, Number.NEGATIVE_INFINITY, 0.95, 0.01), 0);

  // Invalid gate counts (> 16 or 0) MUST fail closed
  assert.equal(wasm.sixGateCertCheckRaw(0x3f, 0x3f, 0, 6, 0, 1), 0);
  assert.equal(wasm.sixGateCertCheckRaw(0xffff, 0xffff, 17, 6, 0, 1), 0);
  assert.equal(wasm.sixGateCertCheckRaw(0x3f, 0x1f, 6, 6, 0, 1), 0);
});

test('Adversarial Byzantine DiLoCo: NaN/Inf, wrong length, Sybil 40% attack, and 64-rank cap', async () => {
  const wasm = await loadMothraPolicyWasm();
  const now = 1_700_000_000_000;
  const pool = new MothraTensorCorePool(wasm, {
    modelId: 'adv-geo-moe',
    modelFamily: 'native-geometric-qllm',
    sessionHash: 'adv-session-1',
    numLayers: 2,
    expertsPerLayer: 2,
    expertBytes: 32 * 1024 * 1024,
    replicationFactor: 2,
    dilocoConfig: { quorumFloor: 3, outerLr: 0.5, outerMomentum: 0.5 }
  });

  // Register max 64 peers; 65th MUST fail closed
  for (let i = 0; i < TC_DILOCO_MAX_TOLERANT_RANKS; i += 1) {
    pool.registerPeer({
      peerId: `p-${i}`,
      declaredGpuBudgetBytes: 4 * 1024 ** 3,
      maxBufferBytes: 256 * 1024 ** 2,
      lastHeartbeatMs: now
    });
  }
  assert.throws(() =>
    pool.registerPeer({
      peerId: 'p-64-overflow',
      declaredGpuBudgetBytes: 4 * 1024 ** 3,
      maxBufferBytes: 256 * 1024 ** 2,
      lastHeartbeatMs: now
    })
  );

  const theta = new Float32Array([1.0, 2.0, 3.0, 4.0]);
  const res = pool.commitDiLoCoOuterStep(
    theta,
    [
      { peerId: 'p-0', sessionHash: 'adv-session-1', innerStepsCompleted: 50, delta: new Float32Array([0.1, 0.1, 0.1, 0.1]) },
      { peerId: 'p-1', sessionHash: 'adv-session-1', innerStepsCompleted: 50, delta: new Float32Array([0.11, 0.09, 0.1, 0.1]) },
      { peerId: 'p-2', sessionHash: 'adv-session-1', innerStepsCompleted: 50, delta: new Float32Array([0.09, 0.11, 0.1, 0.1]) },
      // NaN poison
      { peerId: 'p-3', sessionHash: 'adv-session-1', innerStepsCompleted: 50, delta: new Float32Array([Number.NaN, 0.1, 0.1, 0.1]) },
      // Infinity poison
      { peerId: 'p-4', sessionHash: 'adv-session-1', innerStepsCompleted: 50, delta: new Float32Array([Number.POSITIVE_INFINITY, 0.1, 0.1, 0.1]) },
      // Wrong length
      { peerId: 'p-5', sessionHash: 'adv-session-1', innerStepsCompleted: 50, delta: new Float32Array([0.1, 0.1]) },
      // 2 colluding Byzantine peers (40% of 5 finite peers)
      { peerId: 'p-6', sessionHash: 'adv-session-1', innerStepsCompleted: 50, delta: new Float32Array([9999, -9999, 9999, -9999]) },
      { peerId: 'p-7', sessionHash: 'adv-session-1', innerStepsCompleted: 50, delta: new Float32Array([8888, -8888, 8888, -8888]) }
    ],
    now
  );

  assert.equal(res.committed, true);
  assert.equal(res.surviving_ranks, 3);
  assert.ok(res.dropped.some((d) => d.reason === 'non_finite_delta' && d.peerId === 'p-3'));
  assert.ok(res.dropped.some((d) => d.reason === 'non_finite_delta' && d.peerId === 'p-4'));
  assert.ok(res.dropped.some((d) => d.reason === 'delta_length_mismatch' && d.peerId === 'p-5'));
  assert.equal(res.dropped.filter((d) => d.reason === 'peer_drift').length, 2);
  for (let i = 0; i < theta.length; i += 1) {
    assert.ok(Number.isFinite(theta[i]) && theta[i] < 10.0, `theta[${i}] poisoned: ${theta[i]}`);
  }
});

test('Adversarial binary wire fuzzer: truncation, forged lengths, and bit-flips at every offset', () => {
  const valid = encodeDiLoCoDeltaPacket({
    peerId: 'peer-fuzz',
    sessionHash: 'sess-1',
    expertShardId: '0:1',
    innerStepsCompleted: 10,
    compressedDelta: compressDeltaSignSGD(new Float32Array([0.1, -0.2, 0.3, -0.4]))
  });

  // Truncation at every prefix length
  for (let len = 0; len < valid.byteLength; len += 1) {
    assert.throws(() => decodeDiLoCoDeltaPacket(valid.subarray(0, len)));
  }

  // Single-bit flip at every byte offset must be caught by magic/length/CRC
  for (let pos = 0; pos < valid.byteLength; pos += 1) {
    const mutated = valid.slice();
    mutated[pos] ^= 0x01;
    assert.throws(() => decodeDiLoCoDeltaPacket(mutated), `bit flip at byte ${pos} was not rejected!`);
  }

  // Forged huge metaLen/payloadLen
  const forged = valid.slice();
  const dv = new DataView(forged.buffer);
  dv.setUint32(8, 0xffffffff, true);
  assert.throws(() => decodeMothraWirePacket(forged));

  // Wrong packet kind
  const wrongKind = encodeMothraWirePacket(MOTHRA_PACKET_DILOCO_DELTA + 99, { a: 1 }, new Uint8Array([1, 2]));
  assert.throws(() => decodeDiLoCoDeltaPacket(wrongKind));
});
