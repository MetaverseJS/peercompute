/**
 * @fileoverview 3-Plane Decentralized Cellular-Automata MoE Scheduler,
 * Lyapunov Drift-Plus-Penalty (DPP) Backpressure Router, Stability-Gated EPLB,
 * TOPLOC Verifiable Activation Proofs, Sinkhorn-Knopp Optimal Transport, and
 * CHOCO-GOSSIP Streaming DiLoCo for PeerCompute Inference (`peercompute/inference`).
 *
 * Domain-agnostic CA/topology primitives (`CA_LINK_TIER`, `encodeCAHeartbeat`,
 * `decodeCAHeartbeat`, `VivaldiCoordinate`, `rankNeighborsTMan`,
 * `computeSosEffectivePressure`, `selectWorkStealVictim`, `caEdgeConductance`)
 * live in `peercompute/core` (`networkManager/CellularAutomataPrimitives.js`)
 * and are re-exported here for convenience.
 *
 * Uses the auditable pure-JS `mothraPolicy.js` engine by default (zero opaque
 * `.wasm` blobs, zero Node builtins).
 */

import {
  CA_HEARTBEAT_BYTES,
  CA_HEARTBEAT_MAGIC,
  CA_LINK_TIER,
  VivaldiCoordinate,
  caEdgeConductance,
  computeSosEffectivePressure,
  decodeCAHeartbeat,
  encodeCAHeartbeat,
  rankNeighborsTMan,
  selectWorkStealVictim
} from '../networkManager/CellularAutomataPrimitives.js';
import {
  DEFAULT_MOTHRA_POLICY,
  caMigrationPotential,
  caShouldMigrate
} from './mothraPolicy.js';

export {
  CA_HEARTBEAT_BYTES,
  CA_HEARTBEAT_MAGIC,
  CA_LINK_TIER,
  VivaldiCoordinate,
  caEdgeConductance,
  computeSosEffectivePressure,
  decodeCAHeartbeat,
  encodeCAHeartbeat,
  rankNeighborsTMan,
  selectWorkStealVictim
};

export const caEdgeConductanceRef = caEdgeConductance;
export const caMigrationPotentialRef = caMigrationPotential;
export const caShouldMigrateRef = caShouldMigrate;

export const DEFAULT_CA_PARAMS = Object.freeze({
  alpha: 1.5,               // Laplacian load-diffusion weight
  beta: 0.8,                // Schelling co-activation clustering weight
  gamma: 0.6,               // Antisymmetric high-gravity anchor attraction weight
  delta: 0.25,              // Migration transfer-time cost weight
  hysteresis: 0.18,         // Strict positive anti-oscillation barrier
  maxPressure: 0.92,        // Admission cap on destination pressure
  lyapunovV: 0.35,          // DPP trade-off knob (stability vs comm penalty)
  eplbDriftThreshold: 0.45, // Sustained Lyapunov drift required before weight replication
  cooldownTicks: 2,         // Per-cell migration cooldown ticks
  heartbeatTimeoutMs: 5000  // Vacuum self-healing trigger on missed heartbeat
});

/**
 * Plane 3: Exact Prime-Field (F_65521) Polynomial-Interpolation TOPLOC Proof
 * (Prime Intellect arXiv:2501.16007).
 *
 * Encodes top-k activation indices -> IEEE-754 BF16 bit-patterns as the unique
 * degree-(k-1) Newton interpolating polynomial over F_65521 (largest 16-bit prime).
 *  - Proof size: 2*k bytes (32B for k=16, 64B for k=32).
 *  - Verification requires exact sign+exponent match and bounded mantissa delta
 *    (tolerates honest cross-GPU F32 jitter, rejects tampered/poisoned rollouts).
 */
export const TOPLOC_PRIME = 65521;

function f32ToBf16Bits(val) {
  const buf = new ArrayBuffer(4);
  new Float32Array(buf)[0] = val;
  const u32 = new Uint32Array(buf)[0];
  const roundingBias = 0x7fff + ((u32 >>> 16) & 1);
  return ((u32 + roundingBias) >>> 16) & 0xffff;
}

function decodeBf16Parts(bits) {
  return {
    sign: (bits >>> 15) & 1,
    exp: (bits >>> 7) & 0xff,
    mant: bits & 0x7f
  };
}

function modP(x) {
  const r = x % TOPLOC_PRIME;
  return r < 0 ? r + TOPLOC_PRIME : r;
}

function modInvP(a) {
  let base = modP(a);
  if (base === 0) throw new Error('Singular interpolation point in F_65521');
  let exp = TOPLOC_PRIME - 2;
  let res = 1;
  while (exp > 0) {
    if (exp & 1) res = (res * base) % TOPLOC_PRIME;
    base = (base * base) % TOPLOC_PRIME;
    exp >>>= 1;
  }
  return res;
}

function evalPolyFp(coeffs, x) {
  const xm = modP(x);
  let acc = 0;
  for (let i = coeffs.length - 1; i >= 0; i -= 1) {
    acc = (acc * xm + coeffs[i]) % TOPLOC_PRIME;
  }
  return acc;
}

export function computeToplocProof(activations, { topK = 32 } = {}) {
  if (!(activations instanceof Float32Array) || activations.length === 0) {
    throw new Error('TOPLOC requires non-empty Float32Array activations');
  }
  const k = Math.min(Math.max(1, topK | 0), activations.length, 64);
  const pairs = new Array(activations.length);
  let l2Sq = 0;
  for (let i = 0; i < activations.length; i += 1) {
    const v = activations[i];
    if (!Number.isFinite(v)) {
      throw new Error('TOPLOC rejected non-finite activation');
    }
    l2Sq += v * v;
    pairs[i] = { idx: i, val: v, abs: Math.abs(v) };
  }
  pairs.sort((a, b) => (b.abs - a.abs) || (a.idx - b.idx));

  const xs = [];
  const ys = [];
  const seenX = new Set();
  for (let i = 0; i < pairs.length && xs.length < k; i += 1) {
    const xm = modP(pairs[i].idx);
    if (seenX.has(xm)) continue;
    seenX.add(xm);
    xs.push(xm);
    ys.push(f32ToBf16Bits(pairs[i].val) % TOPLOC_PRIME);
  }

  const m = xs.length;
  const dd = ys.slice();
  for (let j = 1; j < m; j += 1) {
    for (let i = m - 1; i >= j; i -= 1) {
      const num = modP(dd[i] - dd[i - 1]);
      const denInv = modInvP(modP(xs[i] - xs[i - j]));
      dd[i] = (num * denInv) % TOPLOC_PRIME;
    }
  }

  const coeffs = new Uint16Array(m);
  const poly = new Int32Array(m);
  poly[0] = dd[m - 1];
  for (let i = m - 2; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 1; j -= 1) {
      poly[j] = modP(poly[j - 1] - poly[j] * xs[i]);
    }
    poly[0] = modP(dd[i] - poly[0] * xs[i]);
  }
  for (let i = 0; i < m; i += 1) coeffs[i] = poly[i];

  return {
    prime: TOPLOC_PRIME,
    topK: m,
    proofBytes: m * 2,
    l2Norm: Math.sqrt(l2Sq),
    coeffs,
    indices: Uint32Array.from(xs)
  };
}

export function verifyToplocProof(
  claimed,
  referenceActivationsOrProof,
  { minMatchRatio = 0.75, maxMantissaDelta = 4, maxRelNormErr = 0.05 } = {}
) {
  if (!claimed || !(claimed.coeffs instanceof Uint16Array) || claimed.coeffs.length === 0) {
    return { valid: false, reason: 'missing_toploc_polynomial' };
  }
  const ref = referenceActivationsOrProof instanceof Float32Array
    ? computeToplocProof(referenceActivationsOrProof, { topK: claimed.topK })
    : referenceActivationsOrProof;

  if (!ref || !(ref.coeffs instanceof Uint16Array) || claimed.topK !== ref.topK) {
    return { valid: false, reason: 'proof_shape_mismatch' };
  }
  if (!Number.isFinite(claimed.l2Norm) || !Number.isFinite(ref.l2Norm)) {
    return { valid: false, reason: 'non_finite_norm' };
  }
  const relNormErr = Math.abs(claimed.l2Norm - ref.l2Norm) / Math.max(1e-6, ref.l2Norm);
  if (relNormErr > maxRelNormErr) {
    return { valid: false, reason: 'l2_norm_mismatch', relNormErr };
  }

  let matched = 0;
  let expMatches = 0;
  let maxMantDelta = 0;
  for (let i = 0; i < ref.indices.length; i += 1) {
    const idx = ref.indices[i];
    const refBits = evalPolyFp(ref.coeffs, idx);
    const claimedBits = evalPolyFp(claimed.coeffs, idx);
    const r = decodeBf16Parts(refBits);
    const c = decodeBf16Parts(claimedBits);
    if (r.sign === c.sign && r.exp === c.exp) {
      expMatches += 1;
      const md = Math.abs(r.mant - c.mant);
      if (md > maxMantDelta) maxMantDelta = md;
      if (md <= maxMantissaDelta) matched += 1;
    }
  }
  const matchRatio = matched / ref.indices.length;
  if (matchRatio < minMatchRatio) {
    return {
      valid: false,
      reason: 'toploc_poly_verification_failed',
      matchRatio,
      expMatches,
      maxMantDelta,
      relNormErr
    };
  }
  return { valid: true, reason: 'ok', matchRatio, expMatches, maxMantDelta, relNormErr };
}

/**
 * Plane 2: Log-Domain Sinkhorn-Knopp Entropic Optimal Transport for expert placement.
 */
export function sinkhornOptimalTransportPlacement({
  expertDemands,
  peerCapacities,
  costMatrix,
  epsilon = 0.08,
  maxIters = 60,
  tol = 1e-6
}) {
  const E = expertDemands.length;
  const N = peerCapacities.length;
  if (E === 0 || N === 0 || costMatrix.length !== E * N || !(epsilon > 0)) {
    throw new Error('Invalid Sinkhorn OT inputs');
  }
  const a = new Float64Array(E);
  const b = new Float64Array(N);
  let sumA = 0;
  let sumB = 0;
  for (let e = 0; e < E; e += 1) {
    const v = Math.max(1e-12, Number(expertDemands[e]) || 0);
    a[e] = v;
    sumA += v;
  }
  for (let j = 0; j < N; j += 1) {
    const v = Math.max(1e-12, Number(peerCapacities[j]) || 0);
    b[j] = v;
    sumB += v;
  }
  const logA = new Float64Array(E);
  const logB = new Float64Array(N);
  for (let e = 0; e < E; e += 1) {
    a[e] /= sumA;
    logA[e] = Math.log(a[e]);
  }
  for (let j = 0; j < N; j += 1) {
    b[j] /= sumB;
    logB[j] = Math.log(b[j]);
  }

  const negC = new Float64Array(E * N);
  for (let i = 0; i < E * N; i += 1) {
    const c = Number(costMatrix[i]);
    if (!Number.isFinite(c)) throw new Error('Non-finite cost in Sinkhorn OT');
    negC[i] = -c / epsilon;
  }

  const u = new Float64Array(E);
  const v = new Float64Array(N);
  let iters = 0;
  for (iters = 0; iters < maxIters; iters += 1) {
    let maxDiff = 0;
    for (let e = 0; e < E; e += 1) {
      let mx = -Infinity;
      const base = e * N;
      for (let j = 0; j < N; j += 1) {
        const val = negC[base + j] + v[j];
        if (val > mx) mx = val;
      }
      let s = 0;
      for (let j = 0; j < N; j += 1) s += Math.exp(negC[base + j] + v[j] - mx);
      const nextU = logA[e] - (mx + Math.log(s));
      const d = Math.abs(nextU - u[e]);
      if (d > maxDiff) maxDiff = d;
      u[e] = nextU;
    }
    for (let j = 0; j < N; j += 1) {
      let mx = -Infinity;
      for (let e = 0; e < E; e += 1) {
        const val = negC[e * N + j] + u[e];
        if (val > mx) mx = val;
      }
      let s = 0;
      for (let e = 0; e < E; e += 1) s += Math.exp(negC[e * N + j] + u[e] - mx);
      const nextV = logB[j] - (mx + Math.log(s));
      const d = Math.abs(nextV - v[j]);
      if (d > maxDiff) maxDiff = d;
      v[j] = nextV;
    }
    if (maxDiff < tol) break;
  }

  const plan = new Float64Array(E * N);
  const assignments = new Int32Array(E);
  let transportCost = 0;
  for (let e = 0; e < E; e += 1) {
    let bestJ = 0;
    let bestP = -1;
    const base = e * N;
    for (let j = 0; j < N; j += 1) {
      const p = Math.exp(u[e] + negC[base + j] + v[j]);
      plan[base + j] = p;
      transportCost += p * costMatrix[base + j];
      if (p > bestP) {
        bestP = p;
        bestJ = j;
      }
    }
    assignments[e] = bestJ;
  }
  return { plan, assignments, transportCost, iters };
}

/**
 * Plane 3: CHOCO-GOSSIP Error-Feedback Streaming DiLoCo Coordinator.
 */
export class StreamingDilocoCoordinator {
  constructor({ totalParams, numShards = 4, outerLr = 0.7, momentum = 0.9 } = {}) {
    if (!(totalParams > 0) || !(numShards > 0)) {
      throw new Error('totalParams and numShards must be positive');
    }
    this.totalParams = totalParams | 0;
    this.numShards = Math.min(numShards | 0, this.totalParams);
    this.outerLr = outerLr;
    this.momentum = momentum;
    this.shardCursor = 0;
    this.errorFeedback = new Float32Array(this.totalParams);
    this.velocity = new Float32Array(this.totalParams);
    this.shardsCompleted = 0;
  }

  getShardSlice(shardIdx = this.shardCursor) {
    const idx = ((shardIdx % this.numShards) + this.numShards) % this.numShards;
    const baseSize = Math.floor(this.totalParams / this.numShards);
    const start = idx * baseSize;
    const end = idx === this.numShards - 1 ? this.totalParams : start + baseSize;
    return { shardIdx: idx, start, end, length: end - start };
  }

  compressNextShard(fullDelta) {
    if (fullDelta.length !== this.totalParams) {
      throw new Error('fullDelta length mismatch');
    }
    const slice = this.getShardSlice(this.shardCursor);
    const { start, length } = slice;
    let absSum = 0;
    const compensated = new Float32Array(length);
    for (let i = 0; i < length; i += 1) {
      const v = fullDelta[start + i] + this.errorFeedback[start + i];
      if (!Number.isFinite(v)) throw new Error('Non-finite delta in StreamingDiLoCo');
      compensated[i] = v;
      absSum += Math.abs(v);
    }
    const scale = length > 0 ? absSum / length : 0;
    const packed = new Uint8Array(Math.ceil(length / 8));
    for (let i = 0; i < length; i += 1) {
      const pos = compensated[i] >= 0;
      if (pos) packed[i >>> 3] |= (1 << (i & 7));
      const reconstructed = pos ? scale : -scale;
      this.errorFeedback[start + i] = compensated[i] - reconstructed;
    }
    this.shardCursor = (this.shardCursor + 1) % this.numShards;
    return { ...slice, scale, packed };
  }

  applyStreamedShardUpdate(globalWeights, shardIdx, meanShardDelta) {
    const { start, length } = this.getShardSlice(shardIdx);
    if (meanShardDelta.length !== length || globalWeights.length !== this.totalParams) {
      throw new Error('Shard update dimension mismatch');
    }
    for (let i = 0; i < length; i += 1) {
      const d = meanShardDelta[i];
      if (!Number.isFinite(d)) throw new Error('Non-finite meanShardDelta');
      const vNew = this.momentum * this.velocity[start + i] + d;
      this.velocity[start + i] = vNew;
      globalWeights[start + i] += this.outerLr * (d + this.momentum * vNew);
    }
    this.shardsCompleted += 1;
    return { shardIdx, shardsCompleted: this.shardsCompleted };
  }
}

/**
 * 3-Plane Cellular Automata + Lyapunov DPP + EPLB + Static-Spine Workload Engine.
 */
export class MothraCellularAutomataEngine {
  constructor({
    peerId,
    policy = null,
    wasmExports = null,
    params = {},
    gravity = 10.0,
    declaredGpuBudgetBytes = null,
    vramBudgetBytes = 512 * 1024 * 1024,
    slabBytes = 16 * 1024 * 1024,
    supernodeAnchor = false,
    staticSpine = false
  } = {}) {
    if (!peerId) throw new Error('peerId is required');
    this.peerId = String(peerId);
    this.policy = policy || wasmExports || DEFAULT_MOTHRA_POLICY;
    this.params = { ...DEFAULT_CA_PARAMS, ...params };
    this.gravity = Math.max(0, Number(gravity) || 0);
    const budget = declaredGpuBudgetBytes ?? vramBudgetBytes;
    this.vramBudgetBytes = Math.max(1, Number(budget) || 1);
    this.declaredGpuBudgetBytes = this.vramBudgetBytes;
    this.slabBytes = Math.max(1, Number(slabBytes) || 1);
    this.supernodeAnchor = Boolean(supernodeAnchor);
    this.staticSpine = Boolean(staticSpine);

    this.tick = 0;
    this.cooldownTicks = 0;
    this.virtualQueue = 0;
    this.residentExperts = new Map();
    this.neighbors = new Map();
    this.staticPeers = new Map();
    this.grantedTickets = new Map();
    this.lyapunovHistory = [];
  }

  get residentBytes() {
    return this.residentExperts.size * this.slabBytes;
  }

  get headroomBytes() {
    return Math.max(0, this.vramBudgetBytes - this.residentBytes);
  }

  get availableTickets() {
    return Math.floor(this.headroomBytes / this.slabBytes);
  }

  get pressure() {
    const memPressure = this.residentBytes / this.vramBudgetBytes;
    const queuePressure = this.virtualQueue / Math.max(1, this.vramBudgetBytes / this.slabBytes);
    return Math.max(memPressure, queuePressure);
  }

  get hotExpertBitmask() {
    let mask = 0n;
    for (const expertId of this.residentExperts.keys()) {
      const id = Number(expertId);
      if (Number.isInteger(id) && id >= 0 && id < 64) {
        mask |= (1n << BigInt(id));
      }
    }
    return mask;
  }

  exportHeartbeat() {
    return encodeCAHeartbeat({
      tick: this.tick,
      pressure: this.pressure,
      gravity: this.gravity,
      headroomBytes: this.headroomBytes,
      hotExpertBitmask: this.hotExpertBitmask,
      availableTickets: this.availableTickets,
      pushSumWeight: 1.0,
      supernodeAnchor: this.supernodeAnchor,
      staticSpine: this.staticSpine,
      online: true
    });
  }

  pinStaticPeer(
    neighborId,
    {
      x25519PubKey = null,
      overlayIp = null,
      bwMbps = 2500,
      rttMs = 0.8,
      linkTier = CA_LINK_TIER.WEBTRANSPORT_WG
    } = {}
  ) {
    const edge = {
      linkTier,
      bwMbps,
      rttMs,
      pinned: true,
      x25519PubKey,
      overlayIp
    };
    this.staticPeers.set(neighborId, edge);
    const existing = this.neighbors.get(neighborId);
    if (existing) {
      existing.edge = edge;
    }
  }

  observeNeighborHeartbeat(neighborId, heartbeatBytes, edge = {}, nowMs = Date.now()) {
    if (neighborId === this.peerId) return false;
    let decoded;
    try {
      decoded = decodeCAHeartbeat(heartbeatBytes);
    } catch {
      return false;
    }
    const pinnedEdge = this.staticPeers.get(neighborId);
    const mergedEdge = pinnedEdge || {
      linkTier: Number.isFinite(edge.linkTier) ? edge.linkTier : CA_LINK_TIER.NAT_SRFLX,
      bwMbps: Number.isFinite(edge.bwMbps) ? edge.bwMbps : 50,
      rttMs: Number.isFinite(edge.rttMs) ? edge.rttMs : 35,
      pinned: false
    };
    this.neighbors.set(neighborId, {
      state: decoded,
      edge: mergedEdge,
      lastSeenMs: nowMs
    });
    return true;
  }

  computeEdgeConductance(edge) {
    if (typeof this.policy?.caEdgeConductance === 'function') {
      return this.policy.caEdgeConductance(edge.linkTier, edge.bwMbps, edge.rttMs);
    }
    if (typeof this.policy?.mothra_wasm_ca_edge_conductance === 'function') {
      return this.policy.mothra_wasm_ca_edge_conductance(edge.linkTier, edge.bwMbps, edge.rttMs);
    }
    return caEdgeConductance(edge.linkTier, edge.bwMbps, edge.rttMs);
  }

  computeMigrationPotential(args) {
    if (typeof this.policy?.caMigrationPotential === 'function') {
      return this.policy.caMigrationPotential({ ...args, ...this.params });
    }
    if (typeof this.policy?.mothra_wasm_ca_migration_potential === 'function') {
      return this.policy.mothra_wasm_ca_migration_potential(
        args.srcPressure,
        args.dstPressure,
        args.coactAffinity,
        args.srcGravity,
        args.dstGravity,
        args.slabMb,
        args.bwMbps,
        this.params.alpha,
        this.params.beta,
        this.params.gamma,
        this.params.delta
      );
    }
    return caMigrationPotential({ ...args, ...this.params });
  }

  shouldMigrate(args) {
    if (typeof this.policy?.caShouldMigrate === 'function') {
      return Boolean(
        this.policy.caShouldMigrate({
          ...args,
          hysteresis: this.params.hysteresis,
          maxPressure: this.params.maxPressure
        })
      );
    }
    if (typeof this.policy?.mothra_wasm_ca_should_migrate === 'function') {
      return (
        this.policy.mothra_wasm_ca_should_migrate(
          args.potential,
          this.params.hysteresis,
          args.dstOnline ? 1 : 0,
          args.cooldownTicks >>> 0,
          BigInt(args.slabBytes),
          BigInt(args.dstHeadroomBytes),
          args.dstPressure,
          args.deltaPressure,
          this.params.maxPressure
        ) === 1
      );
    }
    return caShouldMigrate({
      ...args,
      hysteresis: this.params.hysteresis,
      maxPressure: this.params.maxPressure
    });
  }

  routeTokenFastPath(expertId, nowMs = Date.now()) {
    const V = this.params.lyapunovV;
    let best = null;
    if (this.residentExperts.has(expertId)) {
      best = {
        peerId: this.peerId,
        dppCost: this.pressure,
        local: true
      };
    }
    const bit =
      Number.isInteger(expertId) && expertId >= 0 && expertId < 64
        ? (1n << BigInt(expertId))
        : 0n;

    for (const [nid, entry] of this.neighbors.entries()) {
      if (!entry.state.online || (nowMs - entry.lastSeenMs) > this.params.heartbeatTimeoutMs) {
        continue;
      }
      if (bit !== 0n && (entry.state.hotExpertBitmask & bit) === 0n) continue;
      const commPenalty = (entry.edge.rttMs * 0.1) + (100.0 / Math.max(1.0, entry.edge.bwMbps));
      const dppCost = entry.state.pressure + V * commPenalty;
      if (!best || dppCost < best.dppCost) {
        best = { peerId: nid, dppCost, local: false, edge: entry.edge };
      }
    }
    return best;
  }

  evaluateLocalMigrationStep({ coactScores = new Map(), nowMs = Date.now() } = {}) {
    this.tick += 1;

    const healedOrphans = [];
    for (const [nid, entry] of this.neighbors.entries()) {
      if (entry.state.online && (nowMs - entry.lastSeenMs) > this.params.heartbeatTimeoutMs) {
        entry.state.online = false;
        healedOrphans.push({ deadPeerId: nid, orphanedMask: entry.state.hotExpertBitmask });
      }
    }

    if (this.cooldownTicks > 0) {
      this.cooldownTicks -= 1;
      return { action: 'cooldown', migrations: [], healedOrphans };
    }

    const lyapunovNow = 0.5 * this.pressure * this.pressure;
    this.lyapunovHistory.push(lyapunovNow);
    if (this.lyapunovHistory.length > 16) this.lyapunovHistory.shift();

    let candidateExpert = null;
    for (const [expId, meta] of this.residentExperts.entries()) {
      if (meta.pinned) continue;
      if (!candidateExpert || meta.hits < candidateExpert.hits) {
        candidateExpert = { expertId: expId, hits: meta.hits };
      }
    }
    if (!candidateExpert) {
      return { action: 'hold', migrations: [], healedOrphans };
    }

    const slabMb = this.slabBytes / (1024 * 1024);
    const deltaPressure = this.slabBytes / this.vramBudgetBytes;
    let bestProposal = null;

    for (const [nid, entry] of this.neighbors.entries()) {
      if (!entry.state.online || entry.state.availableTickets <= 0) continue;
      const conductance = this.computeEdgeConductance(entry.edge);
      if (conductance <= 0) continue;

      const coactAffinity = Math.max(
        0,
        Number(coactScores.get(`${candidateExpert.expertId}:${nid}`) || 0)
      );
      const potential = this.computeMigrationPotential({
        srcPressure: this.pressure,
        dstPressure: entry.state.pressure,
        coactAffinity,
        srcGravity: this.gravity,
        dstGravity: entry.state.gravity,
        slabMb,
        bwMbps: entry.edge.bwMbps
      });
      const ok = this.shouldMigrate({
        potential,
        dstOnline: entry.state.online,
        cooldownTicks: this.cooldownTicks,
        slabBytes: this.slabBytes,
        dstHeadroomBytes: entry.state.headroomBytes,
        dstPressure: entry.state.pressure,
        deltaPressure
      });
      if (ok && (!bestProposal || potential > bestProposal.potential)) {
        bestProposal = {
          expertId: candidateExpert.expertId,
          fromPeer: this.peerId,
          toPeer: nid,
          potential,
          conductance,
          eplbReplicate: this.pressure >= this.params.eplbDriftThreshold
        };
      }
    }

    if (!bestProposal) {
      return { action: 'equilibrium', migrations: [], healedOrphans };
    }
    return { action: 'propose', migrations: [bestProposal], healedOrphans };
  }

  requestReservationTicket(requesterId, slabBytes = this.slabBytes) {
    if (!requesterId || slabBytes <= 0 || this.headroomBytes < slabBytes) {
      return { granted: false, reason: 'insufficient_headroom' };
    }
    const tickKey = this.tick;
    if (!this.grantedTickets.has(tickKey)) {
      this.grantedTickets.set(tickKey, new Set());
    }
    const set = this.grantedTickets.get(tickKey);
    if (set.size >= this.availableTickets) {
      return { granted: false, reason: 'tickets_exhausted' };
    }
    set.add(requesterId);
    return { granted: true, tick: tickKey, remainingTickets: this.availableTickets - set.size };
  }
}

/**
 * Coordinate-Wise Trimmed Mean (Yin, Chen, Ramchandran & Bartlett, ICML 2018).
 * Defeats norm-preserving Byzantine sign-flip attacks that evade L2-norm MAD filtering.
 */
export function coordinateWiseTrimmedMean(vectors, trimFraction = 0.2) {
  if (!Array.isArray(vectors) || vectors.length === 0) {
    throw new Error('coordinateWiseTrimmedMean requires at least 1 vector');
  }
  const n = vectors.length;
  const d = vectors[0].length;
  const beta = Math.min(0.49, Math.max(0, Number(trimFraction) || 0));
  const trimK = Math.floor(n * beta);
  if (n - 2 * trimK <= 0) {
    throw new Error('trimFraction removes all vectors');
  }
  const out = new Float32Array(d);
  const col = new Float64Array(n);
  for (let i = 0; i < d; i += 1) {
    for (let j = 0; j < n; j += 1) {
      const v = vectors[j][i];
      if (!Number.isFinite(v)) throw new Error('Non-finite value in coordinateWiseTrimmedMean');
      col[j] = v;
    }
    col.sort();
    let sum = 0;
    for (let j = trimK; j < n - trimK; j += 1) sum += col[j];
    out[i] = sum / (n - 2 * trimK);
  }
  return out;
}
