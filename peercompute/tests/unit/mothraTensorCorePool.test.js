import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MothraTensorCorePool,
  TC_DILOCO_COMPRESS,
  WGSL_DILOCO_OUTER_NESTEROV,
  WGSL_INT4_EXPERT_GEMV,
  compressDeltaSignSGD,
  loadMothraPolicyWasm
} from '../../src/peercompute/inference/mothraTensorCorePool.js';

test('MothraTensorCorePool enforces Tsotchke-chan quorum=3, 3-sigma drift rejection, provenance, and browser-loss gates', async () => {
  const wasm = await loadMothraPolicyWasm();
  assert.ok(wasm.byteLength > 0 && wasm.byteLength < 8192);

  const now = 1_700_000_000_000;
  const pool = new MothraTensorCorePool(wasm, {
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

  // 8 heterogeneous consumer browsers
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
  // Low-WASM-memory peer must be skipped with peer_memory_insufficient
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

  // 1. Capability-based RoutingHint -> PeerAssignment + GPUDeviceLost failover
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

  // Tab backgrounding excludes peer from routing
  pool.reportVisibilityChange(assignFailover.peerId, 'hidden');
  const assignNone = pool.assignPeerForHint(
    { expertShardId: '0:0', priority: 'high', expectedLatencyMs: 200, requiredCapabilities: ['webgpu', 'wasm'] },
    now
  );
  assert.equal(assignNone, null); // fail-closed null -> caller falls back locally

  // Restore visibility for DiLoCo quorum test
  pool.reportVisibilityChange(assignFailover.peerId, 'visible');

  // 2. DiLoCo outer step: 3 honest peers + 1 Byzantine >3-sigma outlier + 1 stale sessionHash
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
  assert.ok(thetaGlobal[0] > 1.0 && thetaGlobal[0] < 2.0); // Outlier had zero effect!

  // 3. Fail-closed quorum enforcement: < 3 browser peers without trusted anchor MUST refuse commit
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

  // 4. Heartbeat timeout sweeps silent peers
  const evicted = pool.sweepStalePeers(now + 10_000);
  assert.ok(evicted.length >= 7);

  // 5. WebGPU WGSL shaders register cleanly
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

test('MothraTensorCorePool rejects forbidden Qwen replacement families', async () => {
  const wasm = await loadMothraPolicyWasm();
  assert.throws(() => {
    new MothraTensorCorePool(wasm, {
      modelId: 'bad-qwen',
      modelFamily: 'qllm-lab-9b',
      numLayers: 4,
      expertsPerLayer: 4,
      expertBytes: 64 * 1024 * 1024
    });
  });
});
