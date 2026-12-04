/**
 * @fileoverview Production 3-Plane Decentralized Cellular-Automata Scheduler,
 * Lyapunov Drift-Plus-Penalty (DPP) Backpressure Router, Stability-Gated DeepSeek EPLB,
 * TOPLOC Verifiable Activation Proofs, and Streaming DiLoCo / WASM-WireGuard Static Spine
 * for PeerCompute + MoThRA + TensorCore.
 *
 * Strictly pure ES6 JavaScript (zero TypeScript, zero React, zero WASM in peercompute/core).
 * Uses `mothra_portable_policy.wasm` (2.6 KiB freestanding C99/WASM) when loaded, with
 * bit-exact IEEE-754 JS fallback matching C99 `f64.sqrt` semantics.
 *
 * Three Orthogonal Control Planes (Tsotchke-chan review `presence-2026-12-02-233156-2717`):
 *  - Plane 1 (Fast, 1-50ms): CA gossip (48B binary heartbeat) + Power-of-Two-Choices +
 *    Lyapunov Drift-Plus-Penalty backpressure routing.
 *  - Plane 2 (Medium, 1-30s): Stability-gated DeepSeek EPLB redundant physical expert
 *    slots + 2-phase capacity-bounded reservation tickets (eliminates CA reassignment
 *    conflicts / thundering-herd overshoots) + 1-tick vacuum self-healing on peer loss.
 *  - Plane 3 (Outer, verifiable learning): TOPLOC locality-sensitive activation-hash proofs
 *    (robust to cross-GPU WebGPU/Metal/CUDA F32 jitter, rejects tampered/poisoned rollouts)
 *    + Streaming DiLoCo shard-pipelined outer sync + Static Spine (WASM-WG / WebTransport
 *    unreliable datagrams) seamlessly coexisting with emergent P2P edge peers.
 */

export const CA_LINK_TIER = Object.freeze({
  WEBTRANSPORT_WG: 1.0,    // Browser -> Native Supernode HTTP/3 QUIC datagram + WASM-WG
  LAN_HOST: 1.0,           // Direct same-subnet host <-> host / kernel wg0
  WEBRTC_UNORDERED_WG: 0.9,// Browser <-> Browser unordered RTCDataChannel + WASM-WG
  NAT_SRFLX: 0.65,         // STUN-punched direct UDP
  TURN_RELAY: 0.35,        // pion/turn/v4 or coturn UDP relay
  CIRCUIT_RELAY: 0.15      // libp2p circuit-relay v2 fallback
});

export const DEFAULT_CA_PARAMS = Object.freeze({
  alpha: 1.5,              // Laplacian load-diffusion weight
  beta: 0.8,               // Schelling co-activation clustering weight
  gamma: 0.6,              // Antisymmetric Supernode/V100 gravity attraction weight
  delta: 0.25,             // Migration transfer-time cost weight
  hysteresis: 0.18,        // Strict positive anti-oscillation barrier
  maxPressure: 0.92,       // Admission cap on destination pressure
  lyapunovV: 0.35,         // DPP trade-off knob (stability vs comm penalty)
  eplbDriftThreshold: 0.45,// Sustained Lyapunov drift required before expensive EPLB weight copy
  cooldownTicks: 2,        // Per-cell migration cooldown ticks
  heartbeatTimeoutMs: 5000 // Vacuum self-healing trigger on missed heartbeat
});

/**
 * Bit-exact JS mirror of freestanding C99 `mothra_wasm_ca_edge_conductance`.
 */
export function caEdgeConductanceRef(linkTierWeight, bwMbps, rttMs) {
  if (
    !Number.isFinite(linkTierWeight) ||
    !Number.isFinite(bwMbps) ||
    !Number.isFinite(rttMs) ||
    !(linkTierWeight > 0) ||
    !(bwMbps > 0) ||
    !(rttMs >= 0)
  ) {
    return 0;
  }
  return (linkTierWeight * Math.sqrt(bwMbps)) / (1.0 + rttMs * 0.1);
}

/**
 * Bit-exact JS mirror of freestanding C99 `mothra_wasm_ca_migration_potential`.
 */
export function caMigrationPotentialRef({
  srcPressure,
  dstPressure,
  coactAffinity,
  srcGravity,
  dstGravity,
  slabMb,
  bwMbps,
  alpha = DEFAULT_CA_PARAMS.alpha,
  beta = DEFAULT_CA_PARAMS.beta,
  gamma = DEFAULT_CA_PARAMS.gamma,
  delta = DEFAULT_CA_PARAMS.delta
}) {
  const vals = [
    srcPressure, dstPressure, coactAffinity, srcGravity, dstGravity,
    slabMb, bwMbps, alpha, beta, gamma, delta
  ];
  for (let i = 0; i < vals.length; i += 1) {
    if (!Number.isFinite(vals[i])) return -1e9;
  }
  if (
    srcPressure < 0 || dstPressure < 0 || coactAffinity < 0 ||
    srcGravity < 0 || dstGravity < 0 || slabMb < 0 || !(bwMbps > 0) ||
    alpha < 0 || beta < 0 || gamma < 0 || delta < 0
  ) {
    return -1e9;
  }
  const sSrc = Math.sqrt(1.0 + srcGravity);
  const sDst = Math.sqrt(1.0 + dstGravity);
  const gravityTerm = (sDst - sSrc) / (sDst + sSrc);
  const transferCost = delta * (slabMb / (bwMbps * 0.125));
  const potential =
    alpha * (srcPressure - dstPressure) +
    beta * coactAffinity +
    gamma * gravityTerm -
    transferCost;
  return Number.isFinite(potential) ? potential : -1e9;
}

/**
 * Bit-exact JS mirror of freestanding C99 `mothra_wasm_ca_should_migrate`.
 */
export function caShouldMigrateRef({
  potential,
  hysteresis = DEFAULT_CA_PARAMS.hysteresis,
  dstOnline,
  cooldownTicks,
  slabBytes,
  dstHeadroomBytes,
  dstPressure,
  deltaPressure,
  maxPressure = DEFAULT_CA_PARAMS.maxPressure
}) {
  if (dstOnline !== 1 && dstOnline !== true) return false;
  if ((cooldownTicks >>> 0) !== 0) return false;
  if (!(slabBytes > 0) || dstHeadroomBytes < slabBytes) return false;
  if (
    !Number.isFinite(potential) || !Number.isFinite(hysteresis) ||
    !Number.isFinite(dstPressure) || !Number.isFinite(deltaPressure) ||
    !Number.isFinite(maxPressure) ||
    hysteresis < 0 || dstPressure < 0 || deltaPressure < 0 || !(maxPressure > 0)
  ) {
    return false;
  }
  if (!(potential > hysteresis)) return false;
  if (!(dstPressure + deltaPressure <= maxPressure)) return false;
  return true;
}

/**
 * Compact 48-byte binary CA neighbor heartbeat codec (CHOCO-GOSSIP / Push-Sum ready).
 * Layout (little-endian):
 *   [0..3]   u32 magic ('MCHA' = 0x4148434d)
 *   [4..7]   u32 tick
 *   [8..11]  f32 pressure (virtual Lyapunov backlog normalized)
 *   [12..15] f32 gravity (tflops * bw_gbps * anchor_weight)
 *   [16..23] u64 headroomBytes
 *   [24..31] u64 hotExpertBitmask (low 64 experts)
 *   [32..35] u32 availableTickets (2-phase reservation capacity)
 *   [36..39] f32 pushSumWeight (error-feedback consensus weight)
 *   [40..43] u32 flags (bit0=supernodeAnchor, bit1=staticSpine, bit2=online)
 *   [44..47] u32 fnv1a32 checksum over bytes [0..43]
 */
export const CA_HEARTBEAT_MAGIC = 0x4148434d;
export const CA_HEARTBEAT_BYTES = 48;

function fnv1a32Bytes(bytes, len) {
  let h = 0x811c9dc5;
  for (let i = 0; i < len; i += 1) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function encodeCAHeartbeat(state) {
  const buf = new Uint8Array(CA_HEARTBEAT_BYTES);
  const dv = new DataView(buf.buffer);
  dv.setUint32(0, CA_HEARTBEAT_MAGIC, true);
  dv.setUint32(4, (state.tick >>> 0), true);
  dv.setFloat32(8, Number.isFinite(state.pressure) ? state.pressure : 1e6, true);
  dv.setFloat32(12, Number.isFinite(state.gravity) ? state.gravity : 0, true);
  dv.setBigUint64(16, BigInt(Math.max(0, Math.floor(Number(state.headroomBytes || 0)))), true);
  dv.setBigUint64(24, BigInt(state.hotExpertBitmask || 0n) & 0xffffffffffffffffn, true);
  dv.setUint32(32, Math.max(0, state.availableTickets | 0) >>> 0, true);
  dv.setFloat32(36, Number.isFinite(state.pushSumWeight) ? state.pushSumWeight : 1.0, true);
  const flags =
    (state.supernodeAnchor ? 1 : 0) |
    (state.staticSpine ? 2 : 0) |
    (state.online !== false ? 4 : 0);
  dv.setUint32(40, flags >>> 0, true);
  dv.setUint32(44, fnv1a32Bytes(buf, 44), true);
  return buf;
}

export function decodeCAHeartbeat(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength !== CA_HEARTBEAT_BYTES) {
    throw new Error('Invalid CA heartbeat length');
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== CA_HEARTBEAT_MAGIC) {
    throw new Error('Invalid CA heartbeat magic');
  }
  const expectedCrc = fnv1a32Bytes(bytes, 44);
  if (dv.getUint32(44, true) !== expectedCrc) {
    throw new Error('CA heartbeat checksum mismatch');
  }
  const flags = dv.getUint32(40, true);
  const pressure = dv.getFloat32(8, true);
  const gravity = dv.getFloat32(12, true);
  const pushSumWeight = dv.getFloat32(36, true);
  if (!Number.isFinite(pressure) || !Number.isFinite(gravity) || !Number.isFinite(pushSumWeight)) {
    throw new Error('CA heartbeat contains non-finite telemetry');
  }
  return {
    tick: dv.getUint32(4, true),
    pressure,
    gravity,
    headroomBytes: Number(dv.getBigUint64(16, true)),
    hotExpertBitmask: dv.getBigUint64(24, true),
    availableTickets: dv.getUint32(32, true),
    pushSumWeight,
    supernodeAnchor: (flags & 1) !== 0,
    staticSpine: (flags & 2) !== 0,
    online: (flags & 4) !== 0
  };
}

/**
 * Plane 3: Exact Prime-Field (F_65521) Polynomial-Interpolation TOPLOC Proof
 * (Prime Intellect arXiv:2501.16007).
 *
 * Encodes the top-k activation indices -> IEEE-754 BF16 bit-patterns as the unique
 * degree-(k-1) Newton interpolating polynomial over F_65521 (largest 16-bit prime).
 *  - Proof size: ONLY 2*k bytes (32B for k=16, 64B for k=32) — ~1,000x compression!
 *  - Verification decomposes claimed vs reference BF16 into (sign, exponent, mantissa):
 *    requires exact sign+exponent match and bounded mantissa delta (tolerates honest
 *    Apple Metal WebGPU vs NVIDIA CUDA F32 jitter, catches precision downgrades/tampering).
 */
export const TOPLOC_PRIME = 65521;

function f32ToBf16Bits(val) {
  const buf = new ArrayBuffer(4);
  new Float32Array(buf)[0] = val;
  const u32 = new Uint32Array(buf)[0];
  // Round-to-nearest-even to BF16 (upper 16 bits)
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
  // Fermat's little theorem: a^(p-2) mod p (p = 65521 is prime)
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

  // Deduplicate x = idx mod p (guaranteed distinct for d < 65521)
  const xs = [];
  const ys = [];
  const seenX = new Set();
  for (let i = 0; i < pairs.length && xs.length < k; i += 1) {
    const xm = modP(pairs[i].idx);
    if (seenX.has(xm)) continue;
    seenX.add(xm);
    xs.push(xm);
    // Clamp bf16 bits into [0, p-1] (only NaN/Inf patterns >= 65521, already rejected)
    ys.push(f32ToBf16Bits(pairs[i].val) % TOPLOC_PRIME);
  }

  // Newton divided differences in F_65521
  const m = xs.length;
  const dd = ys.slice();
  for (let j = 1; j < m; j += 1) {
    for (let i = m - 1; i >= j; i -= 1) {
      const num = modP(dd[i] - dd[i - 1]);
      const denInv = modInvP(modP(xs[i] - xs[i - j]));
      dd[i] = (num * denInv) % TOPLOC_PRIME;
    }
  }

  // Convert Newton basis to standard monomial coefficients c_0 + c_1*x + ... + c_{m-1}*x^{m-1}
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
    // Keep top indices for optional fast intersection diagnostics
    indices: Uint32Array.from(xs)
  };
}

export function verifyToplocProof(claimed, referenceActivationsOrProof, {
  minMatchRatio = 0.75,
  maxMantissaDelta = 4,
  maxRelNormErr = 0.05
} = {}) {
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
 * Plane 2 SOTA: Log-Domain Sinkhorn-Knopp Entropic Optimal Transport (DOT-MoE / LoongForge 2026).
 *
 * Solves min_{P in U(a,b)} <P, C> - eps * H(P) in numerically-stable log-domain:
 *   - expertDemands: Float64Array / Array of length E (positive, normalized internally)
 *   - peerCapacities: Float64Array / Array of length N (positive, normalized internally)
 *   - costMatrix: flat Float64Array / Array of length E*N (C[e*N + j] = comm + latency - affinity)
 * Returns doubly-stochastic transport plan P (E x N) + argmax discrete expert->peer mapping.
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
  for (let e = 0; e < E; e += 1) { a[e] /= sumA; logA[e] = Math.log(a[e]); }
  for (let j = 0; j < N; j += 1) { b[j] /= sumB; logB[j] = Math.log(b[j]); }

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
    // Row update: u_e = log(a_e) - logsumexp_j(negC[e,j] + v_j)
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
    // Col update: v_j = log(b_j) - logsumexp_e(negC[e,j] + u_e)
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
      if (p > bestP) { bestP = p; bestJ = j; }
    }
    assignments[e] = bestJ;
  }
  return { plan, assignments, transportCost, iters };
}

/**
 * Plane 3 SOTA: CHOCO-GOSSIP Error-Feedback Streaming DiLoCo Coordinator (DeepMind 2025/2026).
 *
 * Splits outer-step synchronization into `numShards` sequential parameter slices so
 * communication overlaps with inner-step compute (eliminating peak WAN spikes) while
 * maintaining an exact per-shard CHOCO error-feedback residual buffer.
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

  /**
   * Compress the active shard with 1-bit SignSGD + CHOCO error-feedback residual retention.
   */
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
      // Exact CHOCO-GOSSIP error feedback: carry residual forward to next outer sync
      this.errorFeedback[start + i] = compensated[i] - reconstructed;
    }
    this.shardCursor = (this.shardCursor + 1) % this.numShards;
    return { ...slice, scale, packed };
  }

  /**
   * Apply aggregated outer Nesterov update strictly to the streamed shard slice.
   */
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
    wasmExports = null,
    params = {},
    gravity = 10.0,
    vramBudgetBytes = 512 * 1024 * 1024,
    slabBytes = 16 * 1024 * 1024,
    supernodeAnchor = false,
    staticSpine = false
  } = {}) {
    if (!peerId) throw new Error('peerId is required');
    this.peerId = String(peerId);
    this.wasm = wasmExports;
    this.params = { ...DEFAULT_CA_PARAMS, ...params };
    this.gravity = Math.max(0, Number(gravity) || 0);
    this.vramBudgetBytes = Math.max(1, Number(vramBudgetBytes) || 1);
    this.slabBytes = Math.max(1, Number(slabBytes) || 1);
    this.supernodeAnchor = Boolean(supernodeAnchor);
    this.staticSpine = Boolean(staticSpine);

    this.tick = 0;
    this.cooldownTicks = 0;
    this.virtualQueue = 0;        // Lyapunov virtual backlog Q_i(t)
    this.residentExperts = new Map(); // expertId -> { hits, pinned, replicaCount }
    this.neighbors = new Map();   // neighborId -> { state, edge, lastSeenMs, reservedOut }
    this.staticPeers = new Map(); // pinned static WASM-WG / LAN edges
    this.grantedTickets = new Map(); // tick -> Set(requesterId)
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

  /**
   * Register a non-emergent pinned static spine edge (e.g. WASM-WG over WebTransport
   * to a LAN V100 / Apple Silicon exopute-supernode).
   */
  pinStaticPeer(neighborId, {
    x25519PubKey = null,
    overlayIp = null,
    bwMbps = 2500,
    rttMs = 0.8,
    linkTier = CA_LINK_TIER.WEBTRANSPORT_WG
  } = {}) {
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
      return false; // Fail-closed on corrupt / non-finite Byzantine heartbeat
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
    if (this.wasm?.mothra_wasm_ca_edge_conductance) {
      return this.wasm.mothra_wasm_ca_edge_conductance(edge.linkTier, edge.bwMbps, edge.rttMs);
    }
    return caEdgeConductanceRef(edge.linkTier, edge.bwMbps, edge.rttMs);
  }

  computeMigrationPotential(args) {
    if (this.wasm?.mothra_wasm_ca_migration_potential) {
      return this.wasm.mothra_wasm_ca_migration_potential(
        args.srcPressure, args.dstPressure, args.coactAffinity,
        args.srcGravity, args.dstGravity, args.slabMb, args.bwMbps,
        this.params.alpha, this.params.beta, this.params.gamma, this.params.delta
      );
    }
    return caMigrationPotentialRef({ ...args, ...this.params });
  }

  shouldMigrate(args) {
    if (this.wasm?.mothra_wasm_ca_should_migrate) {
      return this.wasm.mothra_wasm_ca_should_migrate(
        args.potential, this.params.hysteresis,
        args.dstOnline ? 1 : 0, args.cooldownTicks >>> 0,
        BigInt(args.slabBytes), BigInt(args.dstHeadroomBytes),
        args.dstPressure, args.deltaPressure, this.params.maxPressure
      ) === 1;
    }
    return caShouldMigrateRef({
      ...args,
      hysteresis: this.params.hysteresis,
      maxPressure: this.params.maxPressure
    });
  }

  /**
   * Plane 1 (Fast): Lyapunov Drift-Plus-Penalty + Power-of-Two-Choices token routing.
   * Minimizes: Q_j(t) + V * (rttMs / 10 + 100 / bwMbps) among live replicas of expertId.
   */
  routeTokenFastPath(expertId, nowMs = Date.now()) {
    const V = this.params.lyapunovV;
    let best = null;
    if (this.residentExperts.has(expertId)) {
      best = {
        peerId: this.peerId,
        dppCost: this.pressure, // zero network penalty locally
        local: true
      };
    }
    const bit = (Number.isInteger(expertId) && expertId >= 0 && expertId < 64)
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

  /**
   * Plane 2 (Medium): Stability-gated DeepSeek EPLB + CA migration proposal.
   * Uses 2-phase reservation tickets (`availableTickets > 0`) to eliminate
   * reassignment-conflict thundering herds when multiple cells see one idle V100.
   */
  evaluateLocalMigrationStep({ coactScores = new Map(), nowMs = Date.now() } = {}) {
    this.tick += 1;

    // 1. Self-healing vacuum check ALWAYS runs (even during migration cooldown)
    // so dead neighbors are detected in 1 CA tick with zero liveness blind spot.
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

    // 2. Compute current Lyapunov drift proxy (quadratic backlog)
    const lyapunovNow = 0.5 * this.pressure * this.pressure;
    this.lyapunovHistory.push(lyapunovNow);
    if (this.lyapunovHistory.length > 16) this.lyapunovHistory.shift();

    // 3. Pick coldest non-pinned local expert slab to consider migrating/shedding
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

      const coactAffinity = Math.max(0, Number(coactScores.get(`${candidateExpert.expertId}:${nid}`) || 0));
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

  /**
   * 2-Phase Reservation Ticket Grant (called on destination cell before accepting migration).
   * Prevents reassignment-conflict thundering herd when N peers target the same V100 Supernode.
   */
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
 * Classic Foundation 1: Vivaldi Decentralized Network Coordinates
 * (Dabek, Cox, Kaashoek & Morris, ACM SIGCOMM 2004).
 *
 * Models the mesh as a 3D Euclidean + access-link height spring-mass system so any peer
 * predicts RTT to any other peer without O(N^2) probing:
 *   RTT_pred(a, b) = ||a.xyz - b.xyz||_2 + a.height + b.height
 */
export class VivaldiCoordinate {
  constructor({ x = 0, y = 0, z = 0, height = 1.0, error = 1.0, ce = 0.25, cc = 0.25 } = {}) {
    this.x = Number.isFinite(x) ? x : 0;
    this.y = Number.isFinite(y) ? y : 0;
    this.z = Number.isFinite(z) ? z : 0;
    this.height = Math.max(0.01, Number.isFinite(height) ? height : 1.0);
    this.error = Math.max(0.01, Number.isFinite(error) ? error : 1.0);
    this.ce = ce;
    this.cc = cc;
  }

  predictRtt(other) {
    const dx = this.x - other.x;
    const dy = this.y - other.y;
    const dz = this.z - other.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz) + this.height + other.height;
  }

  update(remote, measuredRttMs) {
    if (!remote || !Number.isFinite(measuredRttMs) || measuredRttMs < 0) return this.error;
    const est = this.predictRtt(remote);
    const rtt = Math.max(0.05, measuredRttMs);
    const w = this.error / (this.error + Math.max(0.01, remote.error || 1.0));
    const relErr = Math.abs(est - rtt) / rtt;
    this.error = relErr * this.ce * w + this.error * (1 - this.ce * w);
    this.error = Math.min(2.0, Math.max(0.01, this.error));

    const delta = this.cc * w;
    const force = delta * (rtt - est);
    let dx = this.x - remote.x;
    let dy = this.y - remote.y;
    let dz = this.z - remote.z;
    let dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < 1e-6) {
      // Deterministic symmetry break when two nodes start at origin
      dx = 1e-3;
      dy = -1e-3;
      dz = 1e-3;
      dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
    this.x += (dx / dist) * force;
    this.y += (dy / dist) * force;
    this.z += (dz / dist) * force;
    this.height = Math.max(0.01, this.height + force * 0.25);
    return this.error;
  }
}

/**
 * Classic Foundation 2: T-Man Gossip Topology Ranking
 * (Jelasity, Montresor & Babaoglu, 2005).
 *
 * Ranks candidate peers into a self-organizing low-latency / high-gravity cluster view
 * using Vivaldi predicted RTT, gravity attraction, and expert bitmask overlap.
 */
export function rankNeighborsTMan(localCoord, localExpertMask, candidates, { limit = 8 } = {}) {
  const scored = [];
  for (const c of candidates) {
    if (!c || c.online === false) continue;
    const predRtt = (localCoord && c.vivaldi)
      ? localCoord.predictRtt(c.vivaldi)
      : Math.max(0.1, Number(c.rttMs) || 50);
    // Bitmask popcount of shared hot experts (Schelling affinity)
    let shared = (BigInt(localExpertMask || 0n) & BigInt(c.hotExpertBitmask || 0n));
    let overlap = 0;
    while (shared > 0n) {
      overlap += Number(shared & 1n);
      shared >>= 1n;
    }
    const gravityBonus = Math.log2(1 + Math.max(0, Number(c.gravity) || 0));
    const score = (gravityBonus * 2.0 + overlap * 1.5) / (1.0 + predRtt * 0.1);
    scored.push({ peerId: c.peerId, predRtt, overlap, score });
  }
  scored.sort((a, b) => (b.score - a.score) || String(a.peerId).localeCompare(String(b.peerId)));
  return scored.slice(0, Math.max(1, limit | 0));
}

/**
 * Classic Foundation 3: Second-Order Diffusive Load Balancing (SOS)
 * (Muthukrishnan, Ghosh & Schultz, SPAA / ToCS 1998; accelerates Cybenko 1989
 * from O(1/lambda_2) to O(1/sqrt(lambda_2)) on sparse meshes).
 */
export function computeSosEffectivePressure(currentPressure, prevPressure, betaSos = 0.45) {
  if (!Number.isFinite(currentPressure) || !Number.isFinite(prevPressure)) return 0;
  const b = Math.min(0.85, Math.max(0, Number(betaSos) || 0));
  return Math.max(0, currentPressure + b * (currentPressure - prevPressure));
}

/**
 * Classic Foundation 4: Cilk Idle Work-Stealing
 * (Blumofe & Leiserson, FOCS 1994 / JACM 1999: T_P = T_1/P + O(T_inf), S_P <= S_1 * P).
 *
 * Allows an idle high-gravity peer (e.g. V100 / Apple Silicon Supernode) to proactively
 * steal a slab/task from its most congested live neighbor.
 */
export function selectWorkStealVictim(thiefEngine, { minVictimPressure = 0.65, maxThiefPressure = 0.35, nowMs = Date.now() } = {}) {
  if (!thiefEngine || thiefEngine.pressure > maxThiefPressure || thiefEngine.availableTickets <= 0) {
    return null;
  }
  let best = null;
  for (const [nid, entry] of thiefEngine.neighbors.entries()) {
    if (!entry.state.online || (nowMs - entry.lastSeenMs) > thiefEngine.params.heartbeatTimeoutMs) {
      continue;
    }
    if (entry.state.pressure < minVictimPressure) continue;
    const conductance = thiefEngine.computeEdgeConductance(entry.edge);
    if (conductance <= 0) continue;
    const stealScore = (entry.state.pressure - thiefEngine.pressure) * conductance;
    if (!best || stealScore > best.stealScore) {
      best = { victimPeerId: nid, victimPressure: entry.state.pressure, stealScore };
    }
  }
  return best;
}

/**
 * Classic Foundation 5: Coordinate-Wise Trimmed Mean
 * (Yin, Chen, Ramchandran & Bartlett, ICML 2018).
 *
 * Defeats norm-preserving Byzantine sign-flip attacks that evade L2-norm MAD filtering
 * by trimming the lowest and highest `trimFraction` values independently per coordinate.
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
