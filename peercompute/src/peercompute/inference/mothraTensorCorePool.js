/**
 * @fileoverview MoThRA + TensorCore DiLoCo Single Resource Pool for PeerCompute (WebGPU + WASM).
 *
 * Unifies distributed oversized MoE inference (MoThRA WASM policy core + WebGPU WGSL shaders)
 * and dropout-tolerant DiLoCo outer-step training (TensorCore `tc_diloco_config` parity)
 * over a single shared WebGPU/libp2p/WebRTC browser peer pool.
 */

export const MOTHRA_TENSORCORE_POOL_SCHEMA = 'peercompute.mothra_tensorcore_pool.v1';
export const DILOCO_ROUND_RECEIPT_SCHEMA = 'peercompute.tensorcore_diloco_round.v1';

export const TC_DILOCO_COMPRESS = Object.freeze({
  NONE: 0,
  FP16: 1,
  FP8: 2,
  TOPK_1PCT: 3,
  TOPK_01PCT: 4,
  SIGNSGD: 6
});

export const TC_DILOCO_OUTER_OPTIMIZER = Object.freeze({
  SGD: 0,
  NESTEROV: 1,
  ADAM: 2
});

export const TC_DILOCO_QUORUM_FLOOR_DEFAULT = 2;
export const TC_DILOCO_MAX_TOLERANT_RANKS = 64;

export const FORBIDDEN_MODEL_FAMILIES = Object.freeze(
  new Set(['qwen', 'qwen3', 'qwen-lab', 'qllm-lab-9b', 'qllm-sciencelab-27b'])
);

export const WGSL_INT4_EXPERT_GEMV = /* wgsl */ `
struct GemvParams {
  out_dim: u32,
  in_dim: u32,
  group_size: u32,
  _pad: u32,
};

@group(0) @binding(0) var<uniform> params: GemvParams;
@group(0) @binding(1) var<storage, read> x_in: array<f32>;
@group(0) @binding(2) var<storage, read> w_q4: array<u32>;
@group(0) @binding(3) var<storage, read> scales: array<f32>;
@group(0) @binding(4) var<storage, read> biases: array<f32>;
@group(0) @binding(5) var<storage, read_write> y_out: array<f32>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let row = gid.x;
  if (row >= params.out_dim) {
    return;
  }
  let packed_per_row = params.in_dim / 8u;
  let groups_per_row = params.in_dim / params.group_size;
  var acc: f32 = 0.0;
  for (var p: u32 = 0u; p < packed_per_row; p = p + 1u) {
    let packed = w_q4[row * packed_per_row + p];
    let base_col = p * 8u;
    let g_idx = row * groups_per_row + (base_col / params.group_size);
    let s = scales[g_idx];
    let b = biases[g_idx];
    for (var nib: u32 = 0u; nib < 8u; nib = nib + 1u) {
      let q = f32((packed >> (nib * 4u)) & 0xFu);
      acc = acc + (q * s + b) * x_in[base_col + nib];
    }
  }
  y_out[row] = acc;
}
`;

export const WGSL_DILOCO_OUTER_NESTEROV = /* wgsl */ `
struct OuterParams {
  count: u32,
  outer_lr: f32,
  momentum: f32,
  _pad: u32,
};

@group(0) @binding(0) var<uniform> params: OuterParams;
@group(0) @binding(1) var<storage, read> delta_avg: array<f32>;
@group(0) @binding(2) var<storage, read_write> velocity: array<f32>;
@group(0) @binding(3) var<storage, read_write> theta_global: array<f32>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= params.count) {
    return;
  }
  let d = delta_avg[i];
  let v_new = params.momentum * velocity[i] + d;
  velocity[i] = v_new;
  theta_global[i] = theta_global[i] + params.outer_lr * (d + params.momentum * v_new);
}
`;

/**
 * Load the bundled 1.5 KiB freestanding MoThRA WASM policy core in browser or Node.js.
 */
export async function loadMothraPolicyWasm(source) {
  let bytes;
  if (source instanceof Uint8Array) {
    bytes = source;
  } else if (source instanceof ArrayBuffer) {
    bytes = new Uint8Array(source);
  } else {
    const url =
      source instanceof URL
        ? source
        : typeof source === 'string'
        ? new URL(source, import.meta.url)
        : new URL('./wasm/mothra_portable_policy.wasm', import.meta.url);
    if (url.protocol === 'file:') {
      const { readFile } = await import('node:fs/promises');
      bytes = await readFile(url);
    } else {
      const resp = await fetch(url);
      if (!resp.ok) {
        throw new Error(`Failed to fetch MoThRA WASM (${resp.status}): ${url}`);
      }
      bytes = new Uint8Array(await resp.arrayBuffer());
    }
  }
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const ex = instance.exports;
  return Object.freeze({
    admitTileRaw: ex.mothra_wasm_admit_tile,
    sixGateCertCheckRaw: ex.mothra_wasm_six_gate_cert_check,
    upgradePromotionCheckRaw: ex.mothra_wasm_upgrade_promotion_check,
    maxExpertsForPeerRaw: ex.mothra_wasm_max_experts_for_peer,
    scoreExpertEvictionRaw: ex.mothra_wasm_score_expert_eviction,
    selectBestPeerRaw: ex.mothra_wasm_select_best_peer,
    byteLength: bytes.byteLength
  });
}

/**
 * Compress a parameter delta Float32Array using TensorCore SignSGD (1-bit + mean-|x| scale)
 * with error feedback buffer (32x wire reduction over WebRTC data channels).
 */
export function compressDeltaSignSGD(delta, errorFeedback = null) {
  const n = delta.length;
  const adjusted = new Float32Array(n);
  let sumAbs = 0;
  for (let i = 0; i < n; i += 1) {
    const v = delta[i] + (errorFeedback ? errorFeedback[i] : 0);
    adjusted[i] = v;
    sumAbs += Math.abs(v);
  }
  const scale = n > 0 ? sumAbs / n : 0;
  const packed = new Uint32Array(Math.ceil(n / 32));
  for (let i = 0; i < n; i += 1) {
    const positive = adjusted[i] >= 0;
    if (positive) {
      packed[i >>> 5] |= 1 << (i & 31);
    }
    if (errorFeedback) {
      const reconstructed = positive ? scale : -scale;
      errorFeedback[i] = adjusted[i] - reconstructed;
    }
  }
  return { compress: TC_DILOCO_COMPRESS.SIGNSGD, length: n, scale, packed };
}

export function decompressDeltaSignSGD({ length, scale, packed }) {
  const out = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    const bit = (packed[i >>> 5] >>> (i & 31)) & 1;
    out[i] = bit === 1 ? scale : -scale;
  }
  return out;
}

/**
 * Single Resource Pool unifying MoThRA distributed MoE inference + TensorCore DiLoCo training
 * across N browser WebGPU peers.
 */
export class MothraTensorCorePool {
  constructor(
    wasm,
    {
      modelId,
      modelFamily,
      numLayers,
      expertsPerLayer,
      expertBytes,
      inferenceMemoryShare = 0.65,
      trainingMemoryShare = 0.25,
      replicationFactor = 2,
      dilocoConfig = {}
    }
  ) {
    const fam = String(modelFamily ?? '').trim().toLowerCase();
    if (FORBIDDEN_MODEL_FAMILIES.has(fam)) {
      throw new Error(`Forbidden model family for MothraTensorCorePool: ${fam}`);
    }
    if (inferenceMemoryShare + trainingMemoryShare > 0.95) {
      throw new Error('inferenceMemoryShare + trainingMemoryShare must be <= 0.95');
    }
    this.wasm = wasm;
    this.modelId = modelId;
    this.modelFamily = fam;
    this.numLayers = numLayers;
    this.expertsPerLayer = expertsPerLayer;
    this.expertBytes = expertBytes;
    this.inferenceMemoryShare = inferenceMemoryShare;
    this.trainingMemoryShare = trainingMemoryShare;
    this.replicationFactor = replicationFactor;

    this.diloco = {
      innerSteps: dilocoConfig.innerSteps ?? 100,
      outerLr: dilocoConfig.outerLr ?? 0.7,
      outerMomentum: dilocoConfig.outerMomentum ?? 0.9,
      outerOptimizer: dilocoConfig.outerOptimizer ?? TC_DILOCO_OUTER_OPTIMIZER.NESTEROV,
      compress: dilocoConfig.compress ?? TC_DILOCO_COMPRESS.SIGNSGD,
      tolerateDropouts: dilocoConfig.tolerateDropouts ?? true,
      quorumFloor: dilocoConfig.quorumFloor ?? TC_DILOCO_QUORUM_FLOOR_DEFAULT
    };

    this.peers = new Map(); // peerId -> { vramBudgetBytes, maxBufferBytes, online, rttMs, queueDepth }
    this.expertAssignments = new Map(); // "layer:expert" -> string[] peerIds
    this.dilocoEpoch = 0;
    this.velocity = null;
  }

  registerPeer({
    peerId,
    vramBudgetBytes,
    maxBufferBytes,
    online = true,
    rttMs = 20,
    queueDepth = 0
  }) {
    if (this.peers.size >= TC_DILOCO_MAX_TOLERANT_RANKS && !this.peers.has(peerId)) {
      throw new Error(`Peer pool exceeds TC_DILOCO_MAX_TOLERANT_RANKS (${TC_DILOCO_MAX_TOLERANT_RANKS})`);
    }
    this.peers.set(peerId, {
      peerId,
      vramBudgetBytes,
      maxBufferBytes,
      online: Boolean(online),
      rttMs,
      queueDepth
    });
  }

  setPeerStatus(peerId, { online, rttMs, queueDepth }) {
    const p = this.peers.get(peerId);
    if (!p) return;
    if (online !== undefined) p.online = Boolean(online);
    if (rttMs !== undefined) p.rttMs = rttMs;
    if (queueDepth !== undefined) p.queueDepth = queueDepth;
  }

  /**
   * Partition the unified WebGPU resource pool:
   * - `inferenceMemoryShare` of each peer's VRAM hosts pinned MoE expert shards (WASM-verified)
   * - `trainingMemoryShare` of each peer's VRAM hosts DiLoCo inner-step parameter & optimizer state
   */
  planUnifiedPool() {
    const infBps = Math.floor(this.inferenceMemoryShare * 10000);
    const peerCaps = [];
    for (const peer of this.peers.values()) {
      if (!peer.online) continue;
      const maxInfExperts = this.wasm.maxExpertsForPeerRaw(
        BigInt(Math.trunc(peer.vramBudgetBytes)),
        BigInt(Math.trunc(peer.maxBufferBytes)),
        BigInt(Math.trunc(this.expertBytes)),
        infBps
      );
      const trainingBudgetBytes = Math.floor(peer.vramBudgetBytes * this.trainingMemoryShare);
      peerCaps.push({ peer, maxInfExperts, trainingBudgetBytes, assigned: [] });
    }

    const totalNeeded = this.numLayers * this.expertsPerLayer * this.replicationFactor;
    const totalInfCap = peerCaps.reduce((s, p) => s + p.maxInfExperts, 0);
    if (totalInfCap < totalNeeded) {
      return {
        schema: MOTHRA_TENSORCORE_POOL_SCHEMA,
        feasible: false,
        reason: 'insufficient_unified_pool_inference_capacity',
        total_needed: totalNeeded,
        total_capacity: totalInfCap
      };
    }

    this.expertAssignments.clear();
    let cursor = 0;
    for (let layer = 0; layer < this.numLayers; layer += 1) {
      for (let expert = 0; expert < this.expertsPerLayer; expert += 1) {
        const key = `${layer}:${expert}`;
        const replicas = [];
        const used = new Set();
        for (let r = 0; r < this.replicationFactor; r += 1) {
          for (let step = 0; step < peerCaps.length; step += 1) {
            const c = peerCaps[(cursor + step) % peerCaps.length];
            if (c.assigned.length < c.maxInfExperts && !used.has(c.peer.peerId)) {
              c.assigned.push(key);
              used.add(c.peer.peerId);
              replicas.push(c.peer.peerId);
              cursor = (cursor + step + 1) % peerCaps.length;
              break;
            }
          }
        }
        this.expertAssignments.set(key, replicas);
      }
    }

    return {
      schema: MOTHRA_TENSORCORE_POOL_SCHEMA,
      feasible: true,
      model_id: this.modelId,
      model_family: this.modelFamily,
      online_peers: peerCaps.length,
      total_expert_instances: this.numLayers * this.expertsPerLayer,
      replication_factor: this.replicationFactor,
      total_training_budget_bytes: peerCaps.reduce((s, p) => s + p.trainingBudgetBytes, 0),
      diloco_quorum_floor: this.diloco.quorumFloor
    };
  }

  /**
   * Route an inference activation to the lowest-cost online replica via WASM.
   */
  routeInferenceExpert(layer, expert) {
    const key = `${layer}:${expert}`;
    const replicas = this.expertAssignments.get(key) ?? [];
    let best = null;
    for (const peerId of replicas) {
      const p = this.peers.get(peerId);
      if (!p || !p.online) continue;
      if (!best) {
        best = p;
        continue;
      }
      const choice = this.wasm.selectBestPeerRaw(
        best.online ? 1 : 0,
        best.rttMs,
        best.queueDepth,
        p.online ? 1 : 0,
        p.rttMs,
        p.queueDepth
      );
      if (choice === 2) best = p;
    }
    return {
      expert_key: key,
      selected_peer_id: best ? best.peerId : null,
      available: best !== null
    };
  }

  /**
   * Execute a dropout-tolerant TensorCore DiLoCo outer step across surviving peers.
   * Each contribution is `{ peerId, innerStepsCompleted, delta | compressedDelta }`.
   */
  commitDiLoCoOuterStep(thetaGlobal, contributions) {
    const surviving = contributions.filter((c) => {
      const peer = this.peers.get(c.peerId);
      return peer && peer.online && (c.innerStepsCompleted ?? 0) > 0;
    });

    if (surviving.length < this.diloco.quorumFloor) {
      return {
        schema: DILOCO_ROUND_RECEIPT_SCHEMA,
        committed: false,
        epoch: this.dilocoEpoch,
        surviving_ranks: surviving.length,
        quorum_floor: this.diloco.quorumFloor,
        reason: 'quorum_floor_not_met'
      };
    }

    const n = thetaGlobal.length;
    if (!this.velocity || this.velocity.length !== n) {
      this.velocity = new Float32Array(n);
    }

    // Inner-step weighted average of surviving parameter deltas (matching tc_diloco_config)
    const totalWeight = surviving.reduce((s, c) => s + c.innerStepsCompleted, 0);
    const avgDelta = new Float32Array(n);
    for (const c of surviving) {
      const w = c.innerStepsCompleted / totalWeight;
      const vec = c.compressedDelta
        ? decompressDeltaSignSGD(c.compressedDelta)
        : c.delta;
      for (let i = 0; i < n; i += 1) {
        avgDelta[i] += w * vec[i];
      }
    }

    const lr = this.diloco.outerLr;
    const mom = this.diloco.outerMomentum;
    for (let i = 0; i < n; i += 1) {
      if (this.diloco.outerOptimizer === TC_DILOCO_OUTER_OPTIMIZER.NESTEROV) {
        const vNew = mom * this.velocity[i] + avgDelta[i];
        this.velocity[i] = vNew;
        thetaGlobal[i] += lr * (avgDelta[i] + mom * vNew);
      } else {
        thetaGlobal[i] += lr * avgDelta[i];
      }
    }

    this.dilocoEpoch += 1;
    return {
      schema: DILOCO_ROUND_RECEIPT_SCHEMA,
      committed: true,
      epoch: this.dilocoEpoch,
      surviving_ranks: surviving.length,
      quorum_floor: this.diloco.quorumFloor,
      total_inner_steps: totalWeight,
      compress: this.diloco.compress
    };
  }

  initWebGPUPipelines(gpuDevice) {
    if (!gpuDevice?.createShaderModule) {
      throw new Error('WebGPU GPUDevice with createShaderModule() is required');
    }
    return {
      inferenceGemv: gpuDevice.createShaderModule({ code: WGSL_INT4_EXPERT_GEMV }),
      dilocoOuterNesterov: gpuDevice.createShaderModule({ code: WGSL_DILOCO_OUTER_NESTEROV })
    };
  }
}
