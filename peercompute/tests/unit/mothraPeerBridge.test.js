import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MothraTensorCorePool,
  TC_DILOCO_COMPRESS,
  compressDeltaSignSGD,
  loadMothraPolicyWasm
} from '../../src/peercompute/inference/mothraTensorCorePool.js';
import {
  WGSL_LORA_INNER_STEP_FWD_BWD,
  buildMothraResidentLaneContract,
  createMothraThroughputScorers,
  decodeDiLoCoDeltaPacket,
  encodeDiLoCoDeltaPacket,
  runLoRAInnerStepReference
} from '../../src/peercompute/inference/mothraPeerBridge.js';

test('End-to-end multi-peer DiLoCo training over binary wire packets converges global LoRA weights while dropping Byzantine outlier', async () => {
  const wasm = await loadMothraPolicyWasm();
  const now = 1_700_000_000_000;
  const pool = new MothraTensorCorePool(wasm, {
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

  // Target linear task: y = [1.0, -0.5, 0.25, 0.75] for fixed x = [1, 0.5, -0.5, 1]
  const inDim = 4;
  const rank = 2;
  const outDim = 4;
  const xIn = new Float32Array([1.0, 0.5, -0.5, 1.0]);
  const yTarget = new Float32Array([1.0, -0.5, 0.25, 0.75]);

  // Global anchor parameters [loraA (8), loraB (8)]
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

  // Run 3 DiLoCo outer rounds across 4 honest browser peers + 1 Byzantine peer-4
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
        compressedDelta: compressed
      });
      packets.push(decodeDiLoCoDeltaPacket(wire));
    }

    // Add Byzantine >3-sigma outlier packet from peer-4
    const evilDelta = new Float32Array(16).fill(1000.0);
    const evilWire = encodeDiLoCoDeltaPacket({
      peerId: 'peer-4',
      sessionHash: 'session-bridge-v1',
      expertShardId: '0:0',
      innerStepsCompleted: 15,
      compressedDelta: compressDeltaSignSGD(evilDelta)
    });
    packets.push(decodeDiLoCoDeltaPacket(evilWire));

    const receipt = pool.commitDiLoCoOuterStep(thetaGlobal, packets, now);
    assert.equal(receipt.committed, true);
    assert.equal(receipt.surviving_ranks, 4);
    assert.ok(receipt.dropped.some((d) => d.reason === 'peer_drift' && d.peerId === 'peer-4'));
  }

  const finalLoss = evalLoss(thetaGlobal);
  assert.ok(finalLoss < initialLoss * 0.5, `expected DiLoCo loss to drop >50%: ${initialLoss} -> ${finalLoss}`);

  // Verify binary wire tamper detection
  const sampleWire = encodeDiLoCoDeltaPacket({
    peerId: 'peer-0',
    sessionHash: 'session-bridge-v1',
    expertShardId: '0:0',
    innerStepsCompleted: 10,
    compressedDelta: compressDeltaSignSGD(new Float32Array([0.1, -0.1, 0.2, -0.2]))
  });
  sampleWire[sampleWire.length - 1] ^= 0xff;
  assert.throws(() => decodeDiLoCoDeltaPacket(sampleWire), /checksum mismatch/);
});

test('GpuResidentLaneManager contract, ThroughputTopologyPolicy affinity scorer, and WGSL LoRA kernel', async () => {
  const wasm = await loadMothraPolicyWasm();
  const now = 1_700_000_000_000;
  const pool = new MothraTensorCorePool(wasm, {
    modelId: 'native-geo-moe-contract',
    modelFamily: 'native-geometric-qllm',
    sessionHash: 'session-contract-v1',
    numLayers: 2,
    expertsPerLayer: 2,
    expertBytes: 32 * 1024 * 1024,
    replicationFactor: 1
  });
  pool.registerPeer({ peerId: 'peer-a', declaredGpuBudgetBytes: 4 * 1024**3, maxBufferBytes: 256 * 1024**2, lastHeartbeatMs: now });
  pool.registerPeer({ peerId: 'peer-b', declaredGpuBudgetBytes: 4 * 1024**3, maxBufferBytes: 256 * 1024**2, lastHeartbeatMs: now });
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
  // Invariant: idle link (flow <= 0) MUST score 0
  assert.equal(scorers.scoreLink({ peerId: ownerOf00, flow: 0 }), 0);
  // Active link to co-activated expert owner scores higher than non-owner at equal flow & RTT
  assert.ok(
    scorers.scoreLink({ peerId: ownerOf00, flow: 10 }) >
      scorers.scoreLink({ peerId: otherPeer, flow: 10 })
  );
  assert.ok(WGSL_LORA_INNER_STEP_FWD_BWD.includes('fn forward_a'));
  assert.ok(WGSL_LORA_INNER_STEP_FWD_BWD.includes('fn forward_b'));
  assert.ok(WGSL_LORA_INNER_STEP_FWD_BWD.includes('fn backward_grad_h_and_update_a'));
  assert.ok(WGSL_LORA_INNER_STEP_FWD_BWD.includes('fn update_b'));
});
