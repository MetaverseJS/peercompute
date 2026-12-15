import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MothraTensorCorePool,
  TC_DILOCO_COMPRESS,
  TC_DILOCO_MAX_TOLERANT_RANKS,
  WGSL_DILOCO_OUTER_NESTEROV,
  WGSL_INT4_EXPERT_GEMV,
  compressDeltaSignSGD
} from '../../src/peercompute/inference/mothraTensorCorePool.js';
import { createMothraPolicyEngine } from '../../src/peercompute/inference/mothraPolicy.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('MothraTensorCorePool enforces quorum=3, 3-sigma drift rejection, provenance, and browser-loss gates', () => {
  const policy = createMothraPolicyEngine();
  const now = 1_700_000_000_000;
  const pool = new MothraTensorCorePool(policy, {
    modelId: 'native-geo-moe-128e',
    modelFamily: 'native-geometric-qllm',
    sessionHash: 'sha256-session-v1',
    numLayers: 4,
    expertsPerLayer: 8,
    expertBytes: 64 * 1024 * 1024,
    inferenceMemoryShare: 0.65,
    trainingMemoryShare: 0.25,
    replicationFactor: 2,
    heartbeatTimeoutMs: 5000,
    dilocoConfig: {
      innerSteps: 100,
      outerLr: 0.5,
      outerMomentum: 0.9,
      compress: TC_DILOCO_COMPRESS.SIGNSGD,
      tolerateDropouts: true,
      quorumFloor: 3
    }
  });

  for (let i = 0; i < 8; i += 1) {
    pool.registerPeer({
      peerId: `peer-${i}`,
      declaredGpuBudgetBytes: (i % 2 === 0 ? 4 : 8) * 1024 * 1024 * 1024,
      maxBufferBytes: (i % 2 === 0 ? 256 : 512) * 1024 * 1024,
      wasmMemoryBytes: 2 * 1024 * 1024 * 1024,
      rttMs: 15 + i * 5,
      lastHeartbeatMs: now
    });
  }
  pool.registerPeer({
    peerId: 'peer-low-wasm',
    declaredGpuBudgetBytes: 4 * 1024 * 1024 * 1024,
    maxBufferBytes: 256 * 1024 * 1024,
    wasmMemoryBytes: 16 * 1024 * 1024,
    lastHeartbeatMs: now
  });

  const plan = pool.planUnifiedPool(now);
  assert.equal(plan.feasible, true);
  assert.equal(plan.online_peers, 8);
  assert.ok(pool.events.some((e) => e.kind === 'peer_memory_insufficient'));

  // RoutingHint -> PeerAssignment + GPUDeviceLost failover + visibility gate
  const assign0 = pool.assignPeerForHint(
    { expertShardId: '0:0', priority: 'high', expectedLatencyMs: 200, requiredCapabilities: ['webgpu', 'wasm'] },
    now
  );
  assert.ok(assign0 && assign0.peerId);
  assert.ok(assign0.expiresAt > now);

  pool.reportDeviceLost(assign0.peerId, 'GPUDeviceLost');
  const assignFailover = pool.assignPeerForHint(
    { expertShardId: '0:0', priority: 'high', expectedLatencyMs: 200, requiredCapabilities: ['webgpu', 'wasm'] },
    now
  );
  assert.ok(assignFailover && assignFailover.peerId !== assign0.peerId);

  pool.reportVisibilityChange(assignFailover.peerId, 'hidden');
  assert.equal(
    pool.assignPeerForHint(
      { expertShardId: '0:0', priority: 'high', expectedLatencyMs: 200, requiredCapabilities: ['webgpu', 'wasm'] },
      now
    ),
    null
  );
  pool.reportVisibilityChange(assignFailover.peerId, 'visible');

  // DiLoCo outer step: 3 honest peers + 1 Byzantine >3-sigma outlier + 1 stale sessionHash
  const thetaGlobal = new Float32Array([1.0, -2.0, 0.5, 4.0]);
  const c1 = compressDeltaSignSGD(new Float32Array([0.1, 0.2, -0.1, 0.15]));
  const c2 = compressDeltaSignSGD(new Float32Array([0.12, 0.18, -0.11, 0.14]));
  const c3 = compressDeltaSignSGD(new Float32Array([0.09, 0.21, -0.09, 0.16]));
  const cDrift = compressDeltaSignSGD(new Float32Array([500.0, -500.0, 500.0, -500.0]));

  const round1 = pool.commitDiLoCoOuterStep(
    thetaGlobal,
    [
      { peerId: 'peer-1', sessionHash: 'sha256-session-v1', expertShardId: '0:0', innerStepsCompleted: 100, compressedDelta: c1 },
      { peerId: 'peer-2', sessionHash: 'sha256-session-v1', expertShardId: '0:0', innerStepsCompleted: 100, compressedDelta: c2 },
      { peerId: 'peer-3', sessionHash: 'sha256-session-v1', expertShardId: '0:0', innerStepsCompleted: 100, compressedDelta: c3 },
      { peerId: 'peer-4', sessionHash: 'sha256-session-v1', expertShardId: '0:0', innerStepsCompleted: 100, compressedDelta: cDrift },
      { peerId: 'peer-5', sessionHash: 'stale-session-v0', expertShardId: '0:0', innerStepsCompleted: 100, compressedDelta: c1 }
    ],
    now
  );
  assert.equal(round1.committed, true);
  assert.equal(round1.checkpoint_authority_promoted, false);
  assert.equal(round1.surviving_ranks, 3);
  assert.ok(round1.dropped.some((d) => d.reason === 'peer_drift' && d.peerId === 'peer-4'));
  assert.ok(round1.dropped.some((d) => d.reason === 'session_hash_mismatch' && d.peerId === 'peer-5'));
  assert.ok(thetaGlobal[0] > 1.0 && thetaGlobal[0] < 2.0);

  // Fail-closed quorum enforcement
  const before = Float32Array.from(thetaGlobal);
  const roundFail = pool.commitDiLoCoOuterStep(
    thetaGlobal,
    [
      { peerId: 'peer-1', sessionHash: 'sha256-session-v1', innerStepsCompleted: 100, compressedDelta: c1 },
      { peerId: 'peer-2', sessionHash: 'sha256-session-v1', innerStepsCompleted: 100, compressedDelta: c2 }
    ],
    now
  );
  assert.equal(roundFail.committed, false);
  assert.equal(roundFail.reason, 'quorum_floor_not_met');
  assert.deepEqual(thetaGlobal, before);

  // Heartbeat timeout sweep
  const evicted = pool.sweepStalePeers(now + 10_000);
  assert.ok(evicted.length >= 7);

  // WebGPU shader registration
  const shaders = [];
  const pipes = pool.initWebGPUPipelines({
    createShaderModule({ code }) {
      shaders.push(code);
      return { compiled: true };
    }
  });
  assert.ok(pipes.inferenceGemv.compiled && pipes.dilocoOuterNesterov.compiled);
  assert.equal(shaders.length, 2);
  assert.ok(WGSL_INT4_EXPERT_GEMV.includes('@compute @workgroup_size(64)'));
  assert.ok(WGSL_DILOCO_OUTER_NESTEROV.includes('@compute @workgroup_size(64)'));
});

test('MothraTensorCorePool is model-family agnostic by default and honors caller-configured deniedModelFamilies', () => {
  // General-purpose PeerCompute allows Qwen3/QLLM/any model family unless caller opts into a denylist
  const qwenPool = new MothraTensorCorePool({
    modelId: 'qwen3-0.6b-int4',
    modelFamily: 'qwen3',
    numLayers: 2,
    expertsPerLayer: 2,
    expertBytes: 32 * 1024 * 1024
  });
  assert.equal(qwenPool.modelFamily, 'qwen3');

  // Caller-configured denylist fails closed
  assert.throws(
    () =>
      new MothraTensorCorePool({
        modelId: 'custom-denied',
        modelFamily: 'unverified-exp',
        deniedModelFamilies: ['unverified-exp'],
        numLayers: 2,
        expertsPerLayer: 2,
        expertBytes: 32 * 1024 * 1024
      }),
    /Denied model family/
  );
});

test('Adversarial Byzantine DiLoCo: NaN/Inf, wrong length, Sybil 40% attack, 64-rank cap, and 200-round chaos fuzz', () => {
  const now = 1_700_000_000_000;
  const pool = new MothraTensorCorePool({
    modelId: 'adv-geo-moe',
    modelFamily: 'native-geometric-qllm',
    sessionHash: 'adv-session-1',
    numLayers: 2,
    expertsPerLayer: 2,
    expertBytes: 32 * 1024 * 1024,
    replicationFactor: 2,
    dilocoConfig: { quorumFloor: 3, outerLr: 0.5, outerMomentum: 0.5 }
  });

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
      { peerId: 'p-3', sessionHash: 'adv-session-1', innerStepsCompleted: 50, delta: new Float32Array([Number.NaN, 0.1, 0.1, 0.1]) },
      { peerId: 'p-4', sessionHash: 'adv-session-1', innerStepsCompleted: 50, delta: new Float32Array([Number.POSITIVE_INFINITY, 0.1, 0.1, 0.1]) },
      { peerId: 'p-5', sessionHash: 'adv-session-1', innerStepsCompleted: 50, delta: new Float32Array([0.1, 0.1]) },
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

  // 200-round stochastic chaos fuzz
  const rng = mulberry32(9912345);
  let tNow = 1_700_000_000_000;
  const chaosPool = new MothraTensorCorePool({
    modelId: 'chaos-geo-moe',
    sessionHash: 'chaos-v1',
    numLayers: 2,
    expertsPerLayer: 4,
    expertBytes: 32 * 1024 * 1024,
    replicationFactor: 2,
    dilocoConfig: { quorumFloor: 3, outerLr: 0.3, outerMomentum: 0.5, compress: TC_DILOCO_COMPRESS.SIGNSGD }
  });
  const peerIds = Array.from({ length: 12 }, (_, i) => `chaos-peer-${i}`);
  for (const id of peerIds) {
    chaosPool.registerPeer({
      peerId: id,
      declaredGpuBudgetBytes: 4 * 1024 ** 3,
      maxBufferBytes: 256 * 1024 ** 2,
      lastHeartbeatMs: tNow
    });
  }
  const thetaChaos = new Float32Array(16).fill(1.0);
  let committedCount = 0;
  for (let round = 0; round < 200; round += 1) {
    tNow += 1000;
    const contribs = [];
    for (let p = 0; p < peerIds.length; p += 1) {
      const id = peerIds[p];
      const online = rng() < 0.75;
      chaosPool.setPeerStatus(id, { online, lastHeartbeatMs: tNow });
      chaosPool.reportVisibilityChange(id, rng() < 0.9 ? 'visible' : 'hidden');
      if (!online) continue;
      const isByzantine = p >= 10 && rng() < 0.8;
      const isNaN = p === 9 && rng() < 0.3;
      const delta = new Float32Array(16);
      for (let k = 0; k < 16; k += 1) {
        if (isNaN) delta[k] = Number.NaN;
        else if (isByzantine) delta[k] = 5000.0 * (rng() - 0.5);
        else delta[k] = (rng() - 0.5) * 0.05;
      }
      contribs.push({
        peerId: id,
        sessionHash: rng() < 0.95 ? 'chaos-v1' : 'stale-v0',
        innerStepsCompleted: 10 + Math.floor(rng() * 50),
        delta
      });
    }
    const receipt = chaosPool.commitDiLoCoOuterStep(thetaChaos, contribs, tNow);
    assert.equal(receipt.checkpoint_authority_promoted, false);
    if (receipt.committed) {
      committedCount += 1;
      assert.ok(receipt.surviving_ranks >= 3);
    }
    for (let k = 0; k < thetaChaos.length; k += 1) {
      assert.ok(Number.isFinite(thetaChaos[k]) && Math.abs(thetaChaos[k]) < 50.0);
    }
  }
  assert.ok(committedCount > 50);
});
