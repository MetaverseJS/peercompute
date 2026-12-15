import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MothraTensorCorePool,
  TC_DILOCO_COMPRESS,
  compressDeltaSignSGD
} from '../../src/peercompute/inference/mothraTensorCorePool.js';
import {
  MOTHRA_PACKET_DILOCO_DELTA,
  WGSL_LORA_INNER_STEP_FWD_BWD,
  buildMothraResidentLaneContract,
  createMothraThroughputScorers,
  decodeDiLoCoDeltaPacket,
  decodeMothraWirePacket,
  decodeSignedMothraEnvelope,
  encodeDiLoCoDeltaPacket,
  encodeMothraWirePacket,
  encodeSignedMothraEnvelope,
  runLoRAInnerStepReference
} from '../../src/peercompute/inference/mothraPeerBridge.js';

test('End-to-end multi-peer DiLoCo training over binary wire packets converges global LoRA weights while dropping Byzantine outlier', () => {
  const now = 1_700_000_000_000;
  const pool = new MothraTensorCorePool({
    modelId: 'native-geo-moe-bridge',
    modelFamily: 'native-geometric-qllm',
    sessionHash: 'session-bridge-v1',
    numLayers: 2,
    expertsPerLayer: 4,
    expertBytes: 32 * 1024 * 1024,
    replicationFactor: 2,
    dilocoConfig: {
      innerSteps: 20,
      outerLr: 0.6,
      outerMomentum: 0.5,
      compress: TC_DILOCO_COMPRESS.SIGNSGD,
      quorumFloor: 3
    }
  });

  for (let i = 0; i < 5; i += 1) {
    pool.registerPeer({
      peerId: `peer-${i}`,
      declaredGpuBudgetBytes: 4 * 1024 * 1024 * 1024,
      maxBufferBytes: 256 * 1024 * 1024,
      rttMs: 20 + i * 5,
      lastHeartbeatMs: now
    });
  }
  assert.equal(pool.planUnifiedPool(now).feasible, true);

  const inDim = 4;
  const rank = 2;
  const outDim = 4;
  const xIn = new Float32Array([1.0, 0.5, -0.5, 1.0]);
  const yTarget = new Float32Array([1.0, -0.5, 0.25, 0.75]);
  const thetaGlobal = new Float32Array([
    0.1, -0.1, 0.05, 0.1, -0.05, 0.1, 0.1, -0.05,
    0.1, 0.1, -0.1, 0.05, 0.05, -0.1, 0.1, 0.05
  ]);

  const evalLoss = (theta) => {
    const a = Float32Array.from(theta.subarray(0, 8));
    const b = Float32Array.from(theta.subarray(8, 16));
    return runLoRAInnerStepReference({ xIn, yTarget, loraA: a, loraB: b, inDim, rank, outDim, lr: 0 }).mse;
  };

  const initialLoss = evalLoss(thetaGlobal);
  const errorFeedbacks = Array.from({ length: 4 }, () => new Float32Array(16));

  for (let round = 0; round < 3; round += 1) {
    const packets = [];
    for (let p = 0; p < 4; p += 1) {
      const a = Float32Array.from(thetaGlobal.subarray(0, 8));
      const b = Float32Array.from(thetaGlobal.subarray(8, 16));
      for (let step = 0; step < 15; step += 1) {
        runLoRAInnerStepReference({ xIn, yTarget, loraA: a, loraB: b, inDim, rank, outDim, lr: 0.05 });
      }
      const delta = new Float32Array(16);
      for (let k = 0; k < 8; k += 1) delta[k] = a[k] - thetaGlobal[k];
      for (let k = 0; k < 8; k += 1) delta[8 + k] = b[k] - thetaGlobal[8 + k];

      const compressed = compressDeltaSignSGD(delta, errorFeedbacks[p]);
      const wire = encodeDiLoCoDeltaPacket({
        peerId: `peer-${p}`,
        sessionHash: 'session-bridge-v1',
        expertShardId: '0:0',
        innerStepsCompleted: 15,
        compressedDelta: compressed,
        epoch: round,
        nonce: round + 1
      });
      const decoded = decodeDiLoCoDeltaPacket(wire);
      assert.equal(decoded.epoch, round);
      assert.equal(decoded.nonce, round + 1);
      packets.push(decoded);
    }

    const evilWire = encodeDiLoCoDeltaPacket({
      peerId: 'peer-4',
      sessionHash: 'session-bridge-v1',
      expertShardId: '0:0',
      innerStepsCompleted: 15,
      compressedDelta: compressDeltaSignSGD(new Float32Array(16).fill(1000.0))
    });
    packets.push(decodeDiLoCoDeltaPacket(evilWire));

    const receipt = pool.commitDiLoCoOuterStep(thetaGlobal, packets, now);
    assert.equal(receipt.committed, true);
    assert.equal(receipt.surviving_ranks, 4);
    assert.ok(receipt.dropped.some((d) => d.reason === 'peer_drift' && d.peerId === 'peer-4'));
  }

  const finalLoss = evalLoss(thetaGlobal);
  assert.ok(finalLoss < initialLoss * 0.5, `expected DiLoCo loss to drop >50%: ${initialLoss} -> ${finalLoss}`);
});

test('Adversarial binary wire fuzzer: truncation, forged lengths, bit-flips at every offset, and signed envelope round-trip', () => {
  const valid = encodeDiLoCoDeltaPacket({
    peerId: 'peer-fuzz',
    sessionHash: 'sess-1',
    expertShardId: '0:1',
    innerStepsCompleted: 10,
    compressedDelta: compressDeltaSignSGD(new Float32Array([0.1, -0.2, 0.3, -0.4]))
  });

  for (let len = 0; len < valid.byteLength; len += 1) {
    assert.throws(() => decodeDiLoCoDeltaPacket(valid.subarray(0, len)));
  }

  for (let pos = 0; pos < valid.byteLength; pos += 1) {
    const mutated = valid.slice();
    mutated[pos] ^= 0x01;
    assert.throws(() => decodeDiLoCoDeltaPacket(mutated), `bit flip at byte ${pos} was not rejected`);
  }

  const forged = valid.slice();
  new DataView(forged.buffer).setUint32(8, 0xffffffff, true);
  assert.throws(() => decodeMothraWirePacket(forged));

  const wrongKind = encodeMothraWirePacket(MOTHRA_PACKET_DILOCO_DELTA + 99, { a: 1 }, new Uint8Array([1, 2]));
  assert.throws(() => decodeDiLoCoDeltaPacket(wrongKind));

  const sig = new Uint8Array(64).fill(0xab);
  const env = encodeSignedMothraEnvelope({
    signerPeerId: 'peer-fuzz',
    signatureBytes: sig,
    innerFrameBytes: valid
  });
  const decEnv = decodeSignedMothraEnvelope(env);
  assert.equal(decEnv.signerPeerId, 'peer-fuzz');
  assert.deepEqual(decEnv.signatureBytes, sig);
  assert.deepEqual(decEnv.innerFrameBytes, valid);
});

test('GpuResidentLaneManager contract, ThroughputTopologyPolicy affinity scorer, and WGSL LoRA kernel', () => {
  const now = 1_700_000_000_000;
  const pool = new MothraTensorCorePool({
    modelId: 'native-geo-moe-contract',
    sessionHash: 'session-contract-v1',
    numLayers: 2,
    expertsPerLayer: 2,
    expertBytes: 32 * 1024 * 1024,
    replicationFactor: 1
  });
  pool.registerPeer({ peerId: 'peer-a', declaredGpuBudgetBytes: 4 * 1024 ** 3, maxBufferBytes: 256 * 1024 ** 2, lastHeartbeatMs: now });
  pool.registerPeer({ peerId: 'peer-b', declaredGpuBudgetBytes: 4 * 1024 ** 3, maxBufferBytes: 256 * 1024 ** 2, lastHeartbeatMs: now });
  assert.equal(pool.planUnifiedPool(now).feasible, true);

  const contract = buildMothraResidentLaneContract(pool, 'peer-a');
  assert.equal(contract.sequenceRunnable, true);
  assert.equal(contract.passDagStages.length, 4);
  assert.equal(contract.queueFencePolicy, 'queue.onSubmittedWorkDone-before-readback-map');

  const ownerOf00 = pool.expertAssignments.get('0:0')[0];
  const otherPeer = ownerOf00 === 'peer-a' ? 'peer-b' : 'peer-a';
  const scorers = createMothraThroughputScorers(pool, {
    profile: 'low-latency',
    getPeerInfo: () => ({ rttMs: 20 }),
    coActivatedExperts: ['0:0']
  });
  assert.equal(scorers.scoreLink({ peerId: ownerOf00, flow: 0 }), 0);
  assert.ok(scorers.scoreLink({ peerId: ownerOf00, flow: 10 }) > scorers.scoreLink({ peerId: otherPeer, flow: 10 }));
  assert.ok(WGSL_LORA_INNER_STEP_FWD_BWD.includes('fn forward_a'));
  assert.ok(WGSL_LORA_INNER_STEP_FWD_BWD.includes('fn forward_b'));
  assert.ok(WGSL_LORA_INNER_STEP_FWD_BWD.includes('fn backward_grad_h_and_update_a'));
  assert.ok(WGSL_LORA_INNER_STEP_FWD_BWD.includes('fn update_b'));
});
