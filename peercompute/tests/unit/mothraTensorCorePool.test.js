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

test('MothraTensorCorePool runs simultaneous distributed MoE inference and dropout-tolerant DiLoCo training on one WebGPU pool', async () => {
  const wasm = await loadMothraPolicyWasm();
  assert.ok(wasm.byteLength > 0 && wasm.byteLength < 8192);

  const pool = new MothraTensorCorePool(wasm, {
    modelId: 'native-geo-moe-128e',
    modelFamily: 'native-geometric-qllm',
    numLayers: 8,
    expertsPerLayer: 8,
    expertBytes: 64 * 1024 * 1024,
    inferenceMemoryShare: 0.65,
    trainingMemoryShare: 0.25,
    replicationFactor: 2,
    dilocoConfig: {
      innerSteps: 100,
      outerLr: 0.5,
      outerMomentum: 0.9,
      compress: TC_DILOCO_COMPRESS.SIGNSGD,
      tolerateDropouts: true,
      quorumFloor: 2
    }
  });

  // 8 heterogeneous consumer browsers (4-8 GiB VRAM, 256-512 MiB WebGPU maxBufferSize)
  for (let i = 0; i < 8; i += 1) {
    pool.registerPeer({
      peerId: `peer-${i}`,
      vramBudgetBytes: (i % 2 === 0 ? 4 : 8) * 1024 * 1024 * 1024,
      maxBufferBytes: (i % 2 === 0 ? 256 : 512) * 1024 * 1024,
      rttMs: 15 + i * 5
    });
  }

  const plan = pool.planUnifiedPool();
  assert.equal(plan.feasible, true);
  assert.equal(plan.online_peers, 8);
  assert.equal(plan.total_expert_instances, 64);
  assert.ok(plan.total_training_budget_bytes > 0);

  // 1. Inference routing + mid-session browser tab dropout failover
  const route0 = pool.routeInferenceExpert(0, 0);
  assert.equal(route0.available, true);
  pool.setPeerStatus(route0.selected_peer_id, { online: false });
  const routeFailover = pool.routeInferenceExpert(0, 0);
  assert.equal(routeFailover.available, true);
  assert.notEqual(routeFailover.selected_peer_id, route0.selected_peer_id);

  // 2. TensorCore DiLoCo outer step with 1-bit SignSGD + error feedback + dropout survival
  const thetaGlobal = new Float32Array([1.0, -2.0, 0.5, 4.0]);
  const ef0 = new Float32Array(4);
  const ef1 = new Float32Array(4);
  const c0 = compressDeltaSignSGD(new Float32Array([0.1, 0.2, -0.1, 0.3]), ef0);
  const c1 = compressDeltaSignSGD(new Float32Array([0.2, 0.1, -0.2, 0.2]), ef1);
  const dropped = compressDeltaSignSGD(new Float32Array([-5.0, -5.0, -5.0, -5.0]));

  const round1 = pool.commitDiLoCoOuterStep(thetaGlobal, [
    { peerId: 'peer-1', innerStepsCompleted: 100, compressedDelta: c0 },
    { peerId: 'peer-2', innerStepsCompleted: 100, compressedDelta: c1 },
    { peerId: route0.selected_peer_id, innerStepsCompleted: 100, compressedDelta: dropped } // offline -> ignored
  ]);
  assert.equal(round1.committed, true);
  assert.equal(round1.surviving_ranks, 2);
  assert.equal(round1.epoch, 1);
  assert.ok(thetaGlobal[0] > 1.0); // moved positively with surviving consensus

  // 3. Fail-closed quorum enforcement: < quorumFloor MUST refuse commit
  const snapshotBefore = Float32Array.from(thetaGlobal);
  const roundFail = pool.commitDiLoCoOuterStep(thetaGlobal, [
    { peerId: 'peer-1', innerStepsCompleted: 100, compressedDelta: c0 }
  ]);
  assert.equal(roundFail.committed, false);
  assert.equal(roundFail.reason, 'quorum_floor_not_met');
  assert.deepEqual(thetaGlobal, snapshotBefore);

  // 4. WebGPU WGSL shaders compile/register cleanly on a GPUDevice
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
