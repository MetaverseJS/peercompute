/**
 * @fileoverview MoThRA + TensorCore DiLoCo Single Resource Pool for PeerCompute (WebGPU + WASM).
 *
 * Unifies distributed oversized MoE inference (MoThRA WASM policy core + WebGPU WGSL shaders)
 * and dropout-tolerant DiLoCo outer-step training (TensorCore `tc_diloco_config` parity)
 * over a single shared WebGPU/libp2p/WebRTC browser peer pool.
 *
 * Incorporates Tsotchke-chan's burst-rank invariants (consult presence-2026-12-02-145718-2ddc):
 * - Browser peers are read-only contributors, NEVER checkpoint authorities (Xavier/coordinator owns promotion)
 * - Quorum >= 3 verified browser peers (or >= 1 trusted GPU anchor) + >3-sigma median drift outlier rejection (`peer_drift`)
 * - Strict provenance tagging (`peerId`, `sessionHash`, `expertShardId`)
 * - Capability-based `RoutingHint` -> `PeerAssignment | null` contract with TTL & fail-closed local fallback
 * - Fail-closed browser hostility gates: `GPUDeviceLost`, WASM linear-memory cap, tab `visibilityState`, and heartbeat TTL
 */

import { coordinateWiseTrimmedMean, verifyToplocProof } from './mothraCellularAutomata.js';

export const MOTHRA_TENSORCORE_POOL_SCHEMA = 'peercompute.mothra_tensorcore_pool.v1';
export const DILOCO_ROUND_RECEIPT_SCHEMA = 'peercompute.tensorcore_diloco_round.v1';
export const ROUTING_HINT_SCHEMA = 'peercompute.mothra_routing_hint.v1';
export const PEER_ASSIGNMENT_SCHEMA = 'peercompute.mothra_peer_assignment.v1';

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

export const TC_DILOCO_BROWSER_QUORUM_FLOOR = 3;
export const TC_DILOCO_MAX_TOLERANT_RANKS = 64;
export const DEFAULT_HEARTBEAT_TIMEOUT_MS = 5000;
export const DEFAULT_ASSIGNMENT_TTL_MS = 10000;

export const FORBIDDEN_MODEL_FAMILIES = Object.freeze(
  new Set(['qwen', 'qwen3', 'qwen-lab', 'qllm-lab-9b', 'qllm-sciencelab-27b'])
);

/**
 * World-class coalesced WebGPU WGSL quantized INT4-g32 affine expert GEMV compute shader.
 * Uses 1 workgroup (64 threads) per output row (`dispatchWorkgroups(out_dim)`):
 * - Adjacent threads `tid` and `tid+1` read contiguous `w_q4[row_w_base + p]` (100% coalesced!)
 * - Hardware `fma()` + `vec4<f32>` dot products with zero inner-loop branches
 * - Tree reduction in workgroup SRAM (`var<workgroup> partials: array<f32, 64>`)
 */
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

var<workgroup> partials: array<f32, 64>;

@compute @workgroup_size(64)
fn main(
  @builtin(workgroup_id) wid: vec3<u32>,
  @builtin(local_invocation_id) lid: vec3<u32>
) {
  let row = wid.x;
  let tid = lid.x;
  if (row >= params.out_dim) {
    return;
  }

  let packed_per_row = params.in_dim / 8u;
  let groups_per_row = params.in_dim / params.group_size;
  let row_w_base = row * packed_per_row;
  let row_g_base = row * groups_per_row;

  var acc: f32 = 0.0;
  for (var p: u32 = tid; p < packed_per_row; p = p + 64u) {
    let packed = w_q4[row_w_base + p];
    let col = p * 8u;
    let g_idx = row_g_base + (col / params.group_size);
    let s = scales[g_idx];
    let b = biases[g_idx];

    let q0 = f32(packed & 0xFu);
    let q1 = f32((packed >> 4u) & 0xFu);
    let q2 = f32((packed >> 8u) & 0xFu);
    let q3 = f32((packed >> 12u) & 0xFu);
    let q4 = f32((packed >> 16u) & 0xFu);
    let q5 = f32((packed >> 20u) & 0xFu);
    let q6 = f32((packed >> 24u) & 0xFu);
    let q7 = f32((packed >> 28u) & 0xFu);

    let v0 = vec4<f32>(fma(q0, s, b), fma(q1, s, b), fma(q2, s, b), fma(q3, s, b));
    let x0 = vec4<f32>(x_in[col], x_in[col + 1u], x_in[col + 2u], x_in[col + 3u]);
    let v1 = vec4<f32>(fma(q4, s, b), fma(q5, s, b), fma(q6, s, b), fma(q7, s, b));
    let x1 = vec4<f32>(x_in[col + 4u], x_in[col + 5u], x_in[col + 6u], x_in[col + 7u]);

    acc = acc + dot(v0, x0) + dot(v1, x1);
  }

  partials[tid] = acc;
  workgroupBarrier();

  for (var stride: u32 = 32u; stride > 0u; stride = stride >> 1u) {
    if (tid < stride) {
      partials[tid] = partials[tid] + partials[tid + stride];
    }
    workgroupBarrier();
  }

  if (tid == 0u) {
    y_out[row] = partials[0];
  }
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

function l2Norm(vec) {
  let s = 0;
  for (let i = 0; i < vec.length; i += 1) {
    s += vec[i] * vec[i];
  }
  return Math.sqrt(s);
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Single Resource Pool unifying MoThRA distributed MoE inference + TensorCore DiLoCo training
 * across N browser WebGPU peers with Tsotchke-chan's fail-closed burst-rank invariants.
 */
export class MothraTensorCorePool {
  constructor(
    wasm,
    {
      modelId,
      modelFamily,
      sessionHash = 'session-default',
      numLayers,
      expertsPerLayer,
      expertBytes,
      inferenceMemoryShare = 0.65,
      trainingMemoryShare = 0.25,
      replicationFactor = 2,
      heartbeatTimeoutMs = DEFAULT_HEARTBEAT_TIMEOUT_MS,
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
    this.sessionHash = String(sessionHash);
    this.numLayers = numLayers;
    this.expertsPerLayer = expertsPerLayer;
    this.expertBytes = expertBytes;
    this.inferenceMemoryShare = inferenceMemoryShare;
    this.trainingMemoryShare = trainingMemoryShare;
    this.replicationFactor = replicationFactor;
    this.heartbeatTimeoutMs = heartbeatTimeoutMs;

    this.diloco = {
      innerSteps: dilocoConfig.innerSteps ?? 100,
      outerLr: dilocoConfig.outerLr ?? 0.7,
      outerMomentum: dilocoConfig.outerMomentum ?? 0.9,
      outerOptimizer: dilocoConfig.outerOptimizer ?? TC_DILOCO_OUTER_OPTIMIZER.NESTEROV,
      compress: dilocoConfig.compress ?? TC_DILOCO_COMPRESS.SIGNSGD,
      tolerateDropouts: dilocoConfig.tolerateDropouts ?? true,
      quorumFloor: dilocoConfig.quorumFloor ?? TC_DILOCO_BROWSER_QUORUM_FLOOR,
      driftSigmaLimit: dilocoConfig.driftSigmaLimit ?? 3.0
    };

    this.peers = new Map();
    this.expertAssignments = new Map();
    this.dilocoEpoch = 0;
    this.velocity = null;
    this.events = [];
  }

  _logEvent(kind, detail) {
    this.events.push({ kind, ...detail });
  }

  /**
   * Register a browser or trusted-anchor peer.
   * Note: `declaredGpuBudgetBytes` is a declared scheduling cap (never claimed as measured physical VRAM
   * for browsers per PeerCompute plan.md). Browser peers ALWAYS have `checkpointAuthority: false`.
   */
  registerPeer({
    peerId,
    declaredGpuBudgetBytes,
    vramBudgetBytes,
    maxBufferBytes,
    wasmMemoryBytes = 2 * 1024 * 1024 * 1024,
    capabilities = ['webgpu', 'wasm'],
    trustedGpuAnchor = false,
    online = true,
    visibilityState = 'visible',
    deviceLost = false,
    rttMs = 20,
    queueDepth = 0,
    lastHeartbeatMs = Date.now()
  }) {
    if (this.peers.size >= TC_DILOCO_MAX_TOLERANT_RANKS && !this.peers.has(peerId)) {
      throw new Error(`Peer pool exceeds TC_DILOCO_MAX_TOLERANT_RANKS (${TC_DILOCO_MAX_TOLERANT_RANKS})`);
    }
    const budget = declaredGpuBudgetBytes ?? vramBudgetBytes;
    this.peers.set(peerId, {
      peerId,
      declaredGpuBudgetBytes: budget,
      maxBufferBytes,
      wasmMemoryBytes,
      capabilities: new Set(capabilities),
      trustedGpuAnchor: Boolean(trustedGpuAnchor),
      checkpointAuthority: false, // Browser burst ranks NEVER hold checkpoint authority
      online: Boolean(online),
      visibilityState,
      deviceLost: Boolean(deviceLost),
      rttMs,
      queueDepth,
      lastHeartbeatMs
    });
  }

  isPeerEligible(peer, nowMs = Date.now()) {
    if (!peer || !peer.online || peer.deviceLost) return false;
    if (peer.visibilityState !== 'visible') return false;
    if (nowMs - peer.lastHeartbeatMs > this.heartbeatTimeoutMs) return false;
    return true;
  }

  /**
   * Gate 1 (WebGPU Context Loss): immediately drop peer from quorum & log loss.
   */
  reportDeviceLost(peerId, reason = 'GPUDeviceLost') {
    const p = this.peers.get(peerId);
    if (!p) return;
    p.deviceLost = true;
    p.online = false;
    this._logEvent('gpu_device_lost', { peerId, reason });
  }

  /**
   * Gate 2 (Tab Backgrounding): mark peer inactive when visibilityState !== 'visible'.
   */
  reportVisibilityChange(peerId, visibilityState) {
    const p = this.peers.get(peerId);
    if (!p) return;
    p.visibilityState = visibilityState;
    if (visibilityState !== 'visible') {
      this._logEvent('peer_backgrounded', { peerId, visibilityState });
    }
  }

  /**
   * Gate 3 (Heartbeat Timeout): evict stale peers whose heartbeat exceeded `heartbeatTimeoutMs`.
   */
  sweepStalePeers(nowMs = Date.now()) {
    const evicted = [];
    for (const p of this.peers.values()) {
      if (p.online && nowMs - p.lastHeartbeatMs > this.heartbeatTimeoutMs) {
        p.online = false;
        evicted.push(p.peerId);
        this._logEvent('peer_heartbeat_timeout', { peerId: p.peerId });
      }
    }
    return evicted;
  }

  setPeerStatus(peerId, { online, rttMs, queueDepth, lastHeartbeatMs }) {
    const p = this.peers.get(peerId);
    if (!p) return;
    if (online !== undefined) p.online = Boolean(online);
    if (rttMs !== undefined) p.rttMs = rttMs;
    if (queueDepth !== undefined) p.queueDepth = queueDepth;
    if (lastHeartbeatMs !== undefined) p.lastHeartbeatMs = lastHeartbeatMs;
  }

  planUnifiedPool(nowMs = Date.now()) {
    const infBps = Math.floor(this.inferenceMemoryShare * 10000);
    const peerCaps = [];
    for (const peer of this.peers.values()) {
      if (!this.isPeerEligible(peer, nowMs)) continue;
      // Gate 4 (WASM linear memory exhaustion): refuse shard if peer WASM memory < expertBytes
      if (peer.wasmMemoryBytes < this.expertBytes) {
        this._logEvent('peer_memory_insufficient', {
          peerId: peer.peerId,
          wasmMemoryBytes: peer.wasmMemoryBytes,
          expertBytes: this.expertBytes
        });
        continue;
      }
      const maxInfExperts = this.wasm.maxExpertsForPeerRaw(
        BigInt(Math.trunc(peer.declaredGpuBudgetBytes)),
        BigInt(Math.trunc(peer.maxBufferBytes)),
        BigInt(Math.trunc(this.expertBytes)),
        infBps
      );
      const trainingBudgetBytes = Math.floor(peer.declaredGpuBudgetBytes * this.trainingMemoryShare);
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
      session_hash: this.sessionHash,
      online_peers: peerCaps.length,
      total_expert_instances: this.numLayers * this.expertsPerLayer,
      replication_factor: this.replicationFactor,
      total_training_budget_bytes: peerCaps.reduce((s, p) => s + p.trainingBudgetBytes, 0),
      diloco_quorum_floor: this.diloco.quorumFloor
    };
  }

  /**
   * Tsotchke-chan's capability-based RoutingHint -> PeerAssignment | null contract
   * between MoThRA and PeerCompute's ThroughputTopologyPolicy.
   */
  assignPeerForHint(
    {
      expertShardId,
      priority = 'normal',
      expectedLatencyMs = 100,
      requiredCapabilities = ['webgpu', 'wasm']
    },
    nowMs = Date.now()
  ) {
    const replicas = this.expertAssignments.get(expertShardId) ?? [];
    let best = null;
    for (const peerId of replicas) {
      const p = this.peers.get(peerId);
      if (!this.isPeerEligible(p, nowMs)) continue;
      if (p.rttMs > expectedLatencyMs) continue;
      if (!requiredCapabilities.every((cap) => p.capabilities.has(cap))) continue;
      if (!best) {
        best = p;
        continue;
      }
      const choice = this.wasm.selectBestPeerRaw(
        1,
        best.rttMs,
        best.queueDepth,
        1,
        p.rttMs,
        p.queueDepth
      );
      if (choice === 2) best = p;
    }
    if (!best) return null;
    return {
      schema: PEER_ASSIGNMENT_SCHEMA,
      peerId: best.peerId,
      expertShardId,
      priority,
      assignedAt: nowMs,
      expiresAt: nowMs + DEFAULT_ASSIGNMENT_TTL_MS
    };
  }

  routeInferenceExpert(layer, expert, nowMs = Date.now()) {
    const key = `${layer}:${expert}`;
    const assignment = this.assignPeerForHint(
      { expertShardId: key, expectedLatencyMs: 5000, requiredCapabilities: ['webgpu'] },
      nowMs
    );
    return {
      expert_key: key,
      selected_peer_id: assignment ? assignment.peerId : null,
      available: assignment !== null,
      expires_at: assignment ? assignment.expiresAt : null
    };
  }

  /**
   * Execute a dropout-tolerant, provenance-verified, 3-sigma drift-filtered TensorCore
   * DiLoCo outer step into the coordinator's staging buffer (never directly mutating
   * Xavier's canonical checkpoint).
   */
  commitDiLoCoOuterStep(
    thetaGlobal,
    contributions,
    nowMs = Date.now(),
    {
      referenceToplocProof = null,
      requireToplocForBrowserPeers = false,
      useTrimmedMean = null,
      trimFraction = 0.2
    } = {}
  ) {
    const accepted = [];
    const droppedReasons = [];

    for (const c of contributions) {
      const peer = this.peers.get(c.peerId);
      if (!this.isPeerEligible(peer, nowMs)) {
        droppedReasons.push({ peerId: c.peerId, reason: 'peer_ineligible_or_offline' });
        continue;
      }
      if (c.sessionHash !== undefined && c.sessionHash !== this.sessionHash) {
        droppedReasons.push({ peerId: c.peerId, reason: 'session_hash_mismatch' });
        this._logEvent('session_hash_mismatch', { peerId: c.peerId, got: c.sessionHash });
        continue;
      }
      if ((c.innerStepsCompleted ?? 0) <= 0) {
        droppedReasons.push({ peerId: c.peerId, reason: 'zero_inner_steps' });
        continue;
      }
      // Tsotchke-chan directive (presence-2026-12-02-233156-2717):
      // Require TOPLOC F_65521 polynomial activation-hash proof on untrusted browser peers
      // whenever a reference proof is supplied or TOPLOC enforcement is enabled.
      const enforceToploc = Boolean(
        !peer.trustedGpuAnchor && (requireToplocForBrowserPeers || referenceToplocProof)
      );
      if (enforceToploc) {
        const check = verifyToplocProof(c.toplocProof, referenceToplocProof);
        if (!check.valid) {
          droppedReasons.push({ peerId: c.peerId, reason: 'toploc_proof_failed', detail: check.reason });
          this._logEvent('toploc_proof_failed', { peerId: c.peerId, detail: check.reason });
          continue;
        }
      }
      const vec = c.compressedDelta
        ? decompressDeltaSignSGD(c.compressedDelta)
        : c.delta;
      if (!vec || vec.length !== thetaGlobal.length) {
        droppedReasons.push({ peerId: c.peerId, reason: 'delta_length_mismatch' });
        this._logEvent('delta_length_mismatch', { peerId: c.peerId });
        continue;
      }
      let allFinite = true;
      for (let i = 0; i < vec.length; i += 1) {
        if (!Number.isFinite(vec[i])) {
          allFinite = false;
          break;
        }
      }
      if (!allFinite) {
        droppedReasons.push({ peerId: c.peerId, reason: 'non_finite_delta' });
        this._logEvent('non_finite_delta', { peerId: c.peerId });
        continue;
      }
      accepted.push({ ...c, peer, vec, norm: l2Norm(vec) });
    }

    // 3-sigma robust outlier rejection against median norm (`peer_drift`)
    let filtered = accepted;
    if (accepted.length >= 3) {
      const norms = accepted.map((a) => a.norm);
      const med = median(norms);
      const mad = median(norms.map((x) => Math.abs(x - med)));
      // Consistent estimator for std from MAD (1.4826 * MAD), with small floor to avoid div-by-0
      const sigma = Math.max(1.4826 * mad, 1e-6 * Math.max(med, 1.0));
      filtered = [];
      for (const item of accepted) {
        if (Math.abs(item.norm - med) > this.diloco.driftSigmaLimit * sigma) {
          droppedReasons.push({ peerId: item.peerId, reason: 'peer_drift', norm: item.norm, median: med });
          this._logEvent('peer_drift', { peerId: item.peerId, norm: item.norm, median: med });
        } else {
          filtered.push(item);
        }
      }
    }

    const hasTrustedAnchor = filtered.some((f) => f.peer.trustedGpuAnchor);
    if (!hasTrustedAnchor && filtered.length < this.diloco.quorumFloor) {
      return {
        schema: DILOCO_ROUND_RECEIPT_SCHEMA,
        committed: false,
        checkpoint_authority_promoted: false,
        epoch: this.dilocoEpoch,
        surviving_ranks: filtered.length,
        quorum_floor: this.diloco.quorumFloor,
        dropped: droppedReasons,
        reason: 'quorum_floor_not_met'
      };
    }

    const n = thetaGlobal.length;
    if (!this.velocity || this.velocity.length !== n) {
      this.velocity = new Float32Array(n);
    }

    const totalWeight = filtered.reduce((s, c) => s + c.innerStepsCompleted, 0);
    const applyTrimmedMean = useTrimmedMean === true || (useTrimmedMean !== false && filtered.length >= 5);
    let avgDelta;
    if (applyTrimmedMean) {
      avgDelta = coordinateWiseTrimmedMean(filtered.map((c) => c.vec), trimFraction);
    } else {
      avgDelta = new Float32Array(n);
      for (const c of filtered) {
        const w = c.innerStepsCompleted / totalWeight;
        for (let i = 0; i < n; i += 1) {
          avgDelta[i] += w * c.vec[i];
        }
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
      checkpoint_authority_promoted: false, // Coordinator must separately certify & promote to Xavier
      epoch: this.dilocoEpoch,
      session_hash: this.sessionHash,
      surviving_ranks: filtered.length,
      quorum_floor: this.diloco.quorumFloor,
      total_inner_steps: totalWeight,
      compress: this.diloco.compress,
      dropped: droppedReasons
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
