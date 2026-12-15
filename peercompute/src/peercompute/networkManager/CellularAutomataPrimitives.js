/**
 * @fileoverview Domain-agnostic decentralized Cellular Automata & topology primitives
 * for PeerCompute Core (`peercompute/core`).
 *
 * Pure browser-safe ES6 JavaScript (zero Node builtins, zero WASM, zero inference
 * or physics domain coupling). Feeds PeerCompute's Core Conjecture (throughput-driven
 * emergent compute topologies) across `ThroughputTopologyPolicy`, `WorkMesh`,
 * Keystone demos, and optional inference schedulers.
 *
 * Primitives included:
 *  - `CA_LINK_TIER` & `caEdgeConductance`: transport-tier edge conductance model
 *  - `encodeCAHeartbeat` / `decodeCAHeartbeat`: 48-byte binary neighbor heartbeat codec
 *    with FNV-1a32 integrity check and fail-closed non-finite telemetry guards
 *  - `VivaldiCoordinate`: 3D Euclidean + access-link height decentralized RTT coordinates
 *    (Dabek et al., ACM SIGCOMM 2004)
 *  - `rankNeighborsTMan`: T-Man gossip topology ranking by predicted RTT, compute gravity,
 *    and 64-bit resource/affinity mask overlap (Jelasity et al., 2005)
 *  - `computeSosEffectivePressure`: Second-Order Diffusive load balancing (Muthukrishnan
 *    et al., 1998)
 *  - `selectWorkStealVictim`: Cilk-style idle work-stealing neighbor selection (Blumofe &
 *    Leiserson, 1999)
 */

export const CA_LINK_TIER = Object.freeze({
  WEBTRANSPORT_WG: 1.0,     // Browser -> Native Supernode HTTP/3 QUIC datagram + WASM-WG
  LAN_HOST: 1.0,            // Direct same-subnet host <-> host / kernel wg0
  WEBRTC_UNORDERED_WG: 0.9, // Browser <-> Browser unordered RTCDataChannel + WASM-WG
  NAT_SRFLX: 0.65,          // STUN-punched direct UDP
  TURN_RELAY: 0.35,         // TURN UDP relay
  CIRCUIT_RELAY: 0.15       // libp2p circuit-relay v2 fallback
});

/**
 * Compact 48-byte binary CA neighbor heartbeat codec (CHOCO-GOSSIP / Push-Sum ready).
 * Layout (little-endian):
 *   [0..3]   u32 magic ('MCHA' = 0x4148434d)
 *   [4..7]   u32 tick
 *   [8..11]  f32 pressure (normalized virtual backlog)
 *   [12..15] f32 gravity (compute * bandwidth * anchor weight)
 *   [16..23] u64 headroomBytes
 *   [24..31] u64 hotExpertBitmask (64-bit hot resource / shard affinity bitmask)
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

/**
 * Compute transport-weighted edge conductance:
 *   G = (linkTierWeight * sqrt(bwMbps)) / (1 + 0.1 * rttMs)
 * Fails closed to 0 on NaN, Inf, or non-positive tier/bandwidth / negative RTT.
 */
export function caEdgeConductance(linkTierWeight, bwMbps, rttMs) {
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

export function encodeCAHeartbeat(state = {}) {
  const buf = new Uint8Array(CA_HEARTBEAT_BYTES);
  const dv = new DataView(buf.buffer);
  dv.setUint32(0, CA_HEARTBEAT_MAGIC, true);
  dv.setUint32(4, (state.tick >>> 0), true);
  dv.setFloat32(8, Number.isFinite(state.pressure) ? state.pressure : 1e6, true);
  dv.setFloat32(12, Number.isFinite(state.gravity) ? state.gravity : 0, true);
  dv.setBigUint64(16, BigInt(Math.max(0, Math.floor(Number(state.headroomBytes || 0)))), true);
  const maskSource = state.hotExpertBitmask ?? state.hotResourceBitmask ?? 0n;
  dv.setBigUint64(24, BigInt(maskSource) & 0xffffffffffffffffn, true);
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
  const bitmask = dv.getBigUint64(24, true);
  return {
    tick: dv.getUint32(4, true),
    pressure,
    gravity,
    headroomBytes: Number(dv.getBigUint64(16, true)),
    hotExpertBitmask: bitmask,
    hotResourceBitmask: bitmask,
    availableTickets: dv.getUint32(32, true),
    pushSumWeight,
    supernodeAnchor: (flags & 1) !== 0,
    staticSpine: (flags & 2) !== 0,
    online: (flags & 4) !== 0
  };
}

/**
 * Vivaldi Decentralized Network Coordinates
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
 * T-Man Gossip Topology Ranking (Jelasity, Montresor & Babaoglu, 2005).
 *
 * Ranks candidate peers into a self-organizing low-latency / high-gravity cluster view
 * using Vivaldi predicted RTT, compute gravity, and 64-bit resource/affinity mask overlap.
 */
export function rankNeighborsTMan(localCoord, localAffinityMask, candidates, { limit = 8 } = {}) {
  const scored = [];
  const localMask = BigInt(localAffinityMask || 0n);
  for (const c of candidates) {
    if (!c || c.online === false) continue;
    const predRtt = (localCoord && c.vivaldi)
      ? localCoord.predictRtt(c.vivaldi)
      : Math.max(0.1, Number(c.rttMs) || 50);
    const candidateMask = BigInt(c.hotExpertBitmask ?? c.hotResourceBitmask ?? 0n);
    let shared = localMask & candidateMask;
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
 * Second-Order Diffusive Load Balancing (SOS)
 * (Muthukrishnan, Ghosh & Schultz, SPAA / ToCS 1998).
 */
export function computeSosEffectivePressure(currentPressure, prevPressure, betaSos = 0.45) {
  if (!Number.isFinite(currentPressure) || !Number.isFinite(prevPressure)) return 0;
  const b = Math.min(0.85, Math.max(0, Number(betaSos) || 0));
  return Math.max(0, currentPressure + b * (currentPressure - prevPressure));
}

/**
 * Cilk Idle Work-Stealing victim selection (Blumofe & Leiserson, FOCS 1994 / JACM 1999).
 *
 * Allows an idle high-capacity peer to proactively steal work from its most congested
 * live neighbor weighted by edge conductance.
 */
export function selectWorkStealVictim(
  thiefEngine,
  { minVictimPressure = 0.65, maxThiefPressure = 0.35, nowMs = Date.now() } = {}
) {
  if (!thiefEngine || thiefEngine.pressure > maxThiefPressure || thiefEngine.availableTickets <= 0) {
    return null;
  }
  const timeoutMs = thiefEngine.params?.heartbeatTimeoutMs ?? 5000;
  let best = null;
  for (const [nid, entry] of thiefEngine.neighbors.entries()) {
    if (!entry.state?.online || (nowMs - entry.lastSeenMs) > timeoutMs) {
      continue;
    }
    if (entry.state.pressure < minVictimPressure) continue;
    const conductance = typeof thiefEngine.computeEdgeConductance === 'function'
      ? thiefEngine.computeEdgeConductance(entry.edge)
      : caEdgeConductance(entry.edge?.linkTier, entry.edge?.bwMbps, entry.edge?.rttMs);
    if (conductance <= 0) continue;
    const stealScore = (entry.state.pressure - thiefEngine.pressure) * conductance;
    if (!best || stealScore > best.stealScore) {
      best = { victimPeerId: nid, victimPressure: entry.state.pressure, stealScore };
    }
  }
  return best;
}
