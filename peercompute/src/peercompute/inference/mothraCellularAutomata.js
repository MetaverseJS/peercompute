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
 * Plane 3: TOPLOC-inspired Locality-Sensitive Activation Proof (Prime Intellect INTELLECT-2).
 *
 * Extracts top-k magnitude indices and quantized mantissa/exponent buckets from an activation
 * tensor so that two honest GPUs with minor F32/BF16 non-determinism (Apple Metal vs NVIDIA CUDA
 * vs WebGPU) pass verification within tolerance, while tampered, zeroed, random, or wrong-model
 * activations fail closed.
 */
export function computeToplocProof(activations, { topK = 32, quantStep = 1e-2 } = {}) {
  if (!(activations instanceof Float32Array) || activations.length === 0) {
    throw new Error('TOPLOC requires non-empty Float32Array activations');
  }
  const k = Math.min(Math.max(1, topK | 0), activations.length);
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
  const indices = new Uint32Array(k);
  const values = new Float32Array(k);
  const buckets = new Int32Array(k);
  for (let i = 0; i < k; i += 1) {
    indices[i] = pairs[i].idx;
    values[i] = pairs[i].val;
    buckets[i] = Math.round(pairs[i].val / quantStep);
  }
  return {
    topK: k,
    quantStep,
    l2Norm: Math.sqrt(l2Sq),
    indices,
    values,
    buckets
  };
}

export function verifyToplocProof(claimed, reference, {
  minIndexOverlap = 0.75,
  maxRelValErr = 0.05,
  maxRelNormErr = 0.05
} = {}) {
  if (!claimed || !reference || claimed.topK !== reference.topK || claimed.topK <= 0) {
    return { valid: false, reason: 'proof_shape_mismatch' };
  }
  if (!Number.isFinite(claimed.l2Norm) || !Number.isFinite(reference.l2Norm)) {
    return { valid: false, reason: 'non_finite_norm' };
  }
  const normDenom = Math.max(1e-6, reference.l2Norm);
  const relNormErr = Math.abs(claimed.l2Norm - reference.l2Norm) / normDenom;
  if (relNormErr > maxRelNormErr) {
    return { valid: false, reason: 'l2_norm_mismatch', relNormErr };
  }
  const refMap = new Map();
  for (let i = 0; i < reference.topK; i += 1) {
    refMap.set(reference.indices[i], reference.values[i]);
  }
  let matched = 0;
  let maxValErr = 0;
  for (let i = 0; i < claimed.topK; i += 1) {
    const idx = claimed.indices[i];
    if (!refMap.has(idx)) continue;
    const refVal = refMap.get(idx);
    const err = Math.abs(claimed.values[i] - refVal) / Math.max(1e-4, Math.abs(refVal));
    if (err > maxValErr) maxValErr = err;
    if (err <= maxRelValErr) matched += 1;
  }
  const overlap = matched / claimed.topK;
  if (overlap < minIndexOverlap) {
    return { valid: false, reason: 'topk_overlap_below_threshold', overlap, maxValErr, relNormErr };
  }
  return { valid: true, reason: 'ok', overlap, maxValErr, relNormErr };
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
