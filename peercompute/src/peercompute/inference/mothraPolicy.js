/**
 * @fileoverview Auditable, browser-safe pure-ES6 MoThRA admission, certification,
 * eviction, peer selection, and Cellular Automata migration policy engine.
 *
 * Replaces opaque/sourceless compiled policy WASM binaries with transparent,
 * IEEE-754 NaN/Inf-hardened, BigInt-safe deterministic JavaScript functions that
 * run identically across browsers, Web Workers, and Node 24 with zero Node builtins.
 *
 * Exposes one unified policy engine (`createMothraPolicyEngine`) supporting both
 * clean JS method names (`admitTile`, `maxExpertsForPeer`, `caEdgeConductance`, ...)
 * and backward-compatible `*Raw` / `mothra_wasm_*` aliases so every caller shares
 * one consistent, auditable contract.
 */

import { caEdgeConductance } from '../networkManager/CellularAutomataPrimitives.js';

export { caEdgeConductance };

export const MOTHRA_BLOCK_BITS = Object.freeze({
  1: 'INVALID_ARG',
  2: 'TARGET_UNCERTIFIED',
  4: 'ROLLBACK_INVALID',
  8: 'TPS_REGRESSION',
  16: 'FORGETTING_BREACH',
  32: 'VRAM_EXCEEDED',
  64: 'WEBGPU_BUFFER_EXCEEDED'
});

export const DEFAULT_CA_POLICY_WEIGHTS = Object.freeze({
  alpha: 1.5,
  beta: 0.8,
  gamma: 0.6,
  delta: 0.25,
  hysteresis: 0.18,
  maxPressure: 0.92
});

const MAX_U64 = 0xffffffffffffffffn;
const MAX_I32 = 0x7fffffff;

function toNonNegativeBigInt(value) {
  if (typeof value === 'bigint') {
    return value >= 0n ? value : null;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) return null;
    return BigInt(Math.trunc(value));
  }
  return null;
}

/**
 * Decode a MoThRA policy admission/promotion bitmask into human-readable denial reasons.
 *
 * @param {number} mask
 * @returns {string[]}
 */
export function decodeMothraBlockMask(mask) {
  const num = Number(mask) >>> 0;
  if (num === 0) return [];
  const reasons = [];
  for (let bit = 0; bit < 32; bit += 1) {
    const flag = (1 << bit) >>> 0;
    if ((num & flag) !== 0) {
      reasons.push(MOTHRA_BLOCK_BITS[flag] || `BLOCK_BIT_${bit}`);
    }
  }
  return reasons;
}

/**
 * Fail-closed tile memory/buffer admission check.
 * Returns 0 when admitted, or a nonzero bitmask of `MOTHRA_BLOCK_BITS` denials.
 *
 * @param {bigint|number} vramReqBytes
 * @param {bigint|number} bufferReqBytes
 * @param {bigint|number} vramBudgetBytes
 * @param {bigint|number} hostRamBudgetBytes
 * @param {bigint|number} maxBufferBudgetBytes
 * @returns {number}
 */
export function admitTile(
  vramReqBytes,
  bufferReqBytes,
  vramBudgetBytes,
  hostRamBudgetBytes,
  maxBufferBudgetBytes
) {
  const vramReq = toNonNegativeBigInt(vramReqBytes);
  const bufReq = toNonNegativeBigInt(bufferReqBytes);
  const vramBudget = toNonNegativeBigInt(vramBudgetBytes);
  const hostRamBudget = toNonNegativeBigInt(hostRamBudgetBytes);
  const maxBufBudget = toNonNegativeBigInt(maxBufferBudgetBytes);

  if (
    vramReq === null ||
    bufReq === null ||
    vramBudget === null ||
    hostRamBudget === null ||
    maxBufBudget === null ||
    vramReq === 0n ||
    bufReq === 0n
  ) {
    return 1; // INVALID_ARG
  }

  let mask = 0;
  if (vramReq > vramBudget) {
    mask |= 32; // VRAM_EXCEEDED
  }
  if (bufReq > maxBufBudget) {
    mask |= 64; // WEBGPU_BUFFER_EXCEEDED
  }
  // If host RAM budget is explicitly positive but cannot even stage a single buffer transfer
  // when VRAM is zero, flag VRAM_EXCEEDED fail-closed.
  if (vramBudget === 0n && hostRamBudget < vramReq) {
    mask |= 32;
  }
  return mask >>> 0;
}

function popcount32(v) {
  let x = v >>> 0;
  let c = 0;
  while (x !== 0) {
    x &= x - 1;
    c += 1;
  }
  return c;
}

/**
 * Six-gate (up to 16-gate) certification check.
 * Returns 1 iff gate count is in [1..16], artifact verification succeeded, every required
 * gate bit passed, and passed gate count meets `minRequired`.
 */
export function sixGateCertCheck(
  requiredMask,
  passedMask,
  numGates,
  minRequired,
  hasCriticalFailure = 0,
  artifactVerified = 0
) {
  const n = Number(numGates);
  const minReq = Number(minRequired);
  if (!Number.isInteger(n) || n <= 0 || n > 16) return 0;
  if (!Number.isInteger(minReq) || minReq < 0 || minReq > n) return 0;
  if (!artifactVerified) return 0;
  if (Number(hasCriticalFailure) < 0) return 0;

  const domainMask = ((1 << n) - 1) >>> 0;
  const req = (Number(requiredMask) >>> 0) & domainMask;
  const passed = (Number(passedMask) >>> 0) & domainMask;
  if (req === 0) return 0;
  if ((passed & req) !== req) return 0;
  if (popcount32(passed) < minReq) return 0;
  return 1;
}

/**
 * Fail-closed checkpoint upgrade / promotion gate.
 * Returns 0 when promotion is allowed, or nonzero `MOTHRA_BLOCK_BITS` bitmask.
 */
export function upgradePromotionCheck(
  targetCertified,
  rollbackValid,
  candidateTps,
  baselineTps,
  forgettingDelta,
  minTpsRatio,
  maxForgetting
) {
  const floats = [candidateTps, baselineTps, forgettingDelta, minTpsRatio, maxForgetting];
  for (let i = 0; i < floats.length; i += 1) {
    if (typeof floats[i] !== 'number' || !Number.isFinite(floats[i])) {
      return 1; // INVALID_ARG
    }
  }
  if (
    candidateTps < 0 ||
    baselineTps < 0 ||
    forgettingDelta < 0 ||
    !(minTpsRatio > 0) ||
    maxForgetting < 0
  ) {
    return 1; // INVALID_ARG
  }

  let mask = 0;
  if (!targetCertified) mask |= 2; // TARGET_UNCERTIFIED
  if (!rollbackValid) mask |= 4;   // ROLLBACK_INVALID
  if (!(baselineTps > 0) || candidateTps < baselineTps * minTpsRatio) {
    mask |= 8; // TPS_REGRESSION
  }
  if (forgettingDelta > maxForgetting) {
    mask |= 16; // FORGETTING_BREACH
  }
  return mask >>> 0;
}

/**
 * Compute maximum resident experts for a peer under declared GPU budget, WebGPU max buffer
 * size, per-expert byte size, and headroom basis points (1..10000).
 * Overflow-safe u64 arithmetic clamped to signed 32-bit max (`0x7fffffff`).
 */
export function maxExpertsForPeer(vramBytes, maxBufferBytes, expertBytes, headroomBps) {
  const vram = toNonNegativeBigInt(vramBytes);
  const maxBuf = toNonNegativeBigInt(maxBufferBytes);
  const expBytes = toNonNegativeBigInt(expertBytes);
  const bps = Number(headroomBps);

  if (
    vram === null ||
    maxBuf === null ||
    expBytes === null ||
    !Number.isInteger(bps) ||
    vram <= 0n ||
    maxBuf <= 0n ||
    expBytes <= 0n ||
    bps <= 0 ||
    bps > 10000 ||
    expBytes > maxBuf
  ) {
    return 0;
  }

  const clampedVram = vram > MAX_U64 ? MAX_U64 : vram;
  const usable = (clampedVram / 10000n) * BigInt(bps);
  const raw = usable / expBytes;
  return raw > BigInt(MAX_I32) ? MAX_I32 : Number(raw);
}

/**
 * Compute monotonic u64 eviction priority score for an expert slot:
 *   pinned (UINT64_MAX) > confirmed (1<<32 | hits<<16 | tick&0xffff) > speculative (tick)
 * Lower scores are evicted first.
 */
export function scoreExpertEviction(hits, lastTick, pinned, speculative) {
  if (pinned) {
    return MAX_U64;
  }
  const tick32 = BigInt((Number(lastTick) || 0) >>> 0);
  if (speculative) {
    return tick32;
  }
  const hits16 = BigInt(Math.min(0xffff, Math.max(0, Math.trunc(Number(hits) || 0))));
  const tick16 = tick32 & 0xffffn;
  return (1n << 32n) | (hits16 << 16n) | tick16;
}

/**
 * Select the better of two candidate peers by online state, RTT, and queue depth.
 * Returns 0 (neither online), 1 (peer A), or 2 (peer B).
 */
export function selectBestPeer(aOnline, aRttMs, aQueue, bOnline, bRttMs, bQueue) {
  const aOn = Boolean(aOnline);
  const bOn = Boolean(bOnline);
  if (!aOn && !bOn) return 0;
  if (aOn && !bOn) return 1;
  if (!aOn && bOn) return 2;

  const scoreA =
    (Number.isFinite(aRttMs) && aRttMs >= 0 ? aRttMs : Number.POSITIVE_INFINITY) +
    (Number.isFinite(aQueue) && aQueue >= 0 ? aQueue * 12 : Number.POSITIVE_INFINITY);
  const scoreB =
    (Number.isFinite(bRttMs) && bRttMs >= 0 ? bRttMs : Number.POSITIVE_INFINITY) +
    (Number.isFinite(bQueue) && bQueue >= 0 ? bQueue * 12 : Number.POSITIVE_INFINITY);

  if (!Number.isFinite(scoreA) && !Number.isFinite(scoreB)) return 0;
  return scoreA <= scoreB ? 1 : 2;
}

/**
 * Cellular Automata migration potential combining Laplacian load diffusion,
 * Schelling co-activation affinity, antisymmetric compute-gravity attraction,
 * and bandwidth-weighted slab transfer cost.
 * Fails closed to `-1e9` on NaN, Inf, or invalid parameters.
 */
export function caMigrationPotential({
  srcPressure,
  dstPressure,
  coactAffinity,
  srcGravity,
  dstGravity,
  slabMb,
  bwMbps,
  alpha = DEFAULT_CA_POLICY_WEIGHTS.alpha,
  beta = DEFAULT_CA_POLICY_WEIGHTS.beta,
  gamma = DEFAULT_CA_POLICY_WEIGHTS.gamma,
  delta = DEFAULT_CA_POLICY_WEIGHTS.delta
}) {
  const vals = [
    srcPressure,
    dstPressure,
    coactAffinity,
    srcGravity,
    dstGravity,
    slabMb,
    bwMbps,
    alpha,
    beta,
    gamma,
    delta
  ];
  for (let i = 0; i < vals.length; i += 1) {
    if (!Number.isFinite(vals[i])) return -1e9;
  }
  if (
    srcPressure < 0 ||
    dstPressure < 0 ||
    coactAffinity < 0 ||
    srcGravity < 0 ||
    dstGravity < 0 ||
    slabMb < 0 ||
    !(bwMbps > 0) ||
    alpha < 0 ||
    beta < 0 ||
    gamma < 0 ||
    delta < 0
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
 * Hysteresis-gated Cellular Automata migration admission check.
 * Returns boolean `true` only when destination is online, cooldown is zero,
 * headroom suffices, potential strictly exceeds hysteresis, and projected
 * destination pressure stays within `maxPressure`.
 */
export function caShouldMigrate({
  potential,
  hysteresis = DEFAULT_CA_POLICY_WEIGHTS.hysteresis,
  dstOnline,
  cooldownTicks,
  slabBytes,
  dstHeadroomBytes,
  dstPressure,
  deltaPressure,
  maxPressure = DEFAULT_CA_POLICY_WEIGHTS.maxPressure
}) {
  if (dstOnline !== 1 && dstOnline !== true) return false;
  if ((cooldownTicks >>> 0) !== 0) return false;
  const slab = toNonNegativeBigInt(slabBytes);
  const headroom = toNonNegativeBigInt(dstHeadroomBytes);
  if (slab === null || headroom === null || slab === 0n || headroom < slab) return false;
  if (
    !Number.isFinite(potential) ||
    !Number.isFinite(hysteresis) ||
    !Number.isFinite(dstPressure) ||
    !Number.isFinite(deltaPressure) ||
    !Number.isFinite(maxPressure) ||
    hysteresis < 0 ||
    dstPressure < 0 ||
    deltaPressure < 0 ||
    !(maxPressure > 0)
  ) {
    return false;
  }
  if (!(potential > hysteresis)) return false;
  if (!(dstPressure + deltaPressure <= maxPressure)) return false;
  return true;
}

/**
 * Create the unified auditable pure-JS MoThRA policy engine.
 * Exposes canonical camelCase functions plus `*Raw` and positional `mothra_wasm_*`
 * aliases so every PeerCompute inference module shares one consistent contract.
 */
export function createMothraPolicyEngine() {
  const caMigrationPotentialPositional = (
    srcPressure,
    dstPressure,
    coactAffinity,
    srcGravity,
    dstGravity,
    slabMb,
    bwMbps,
    alpha,
    beta,
    gamma,
    delta
  ) =>
    caMigrationPotential({
      srcPressure,
      dstPressure,
      coactAffinity,
      srcGravity,
      dstGravity,
      slabMb,
      bwMbps,
      alpha,
      beta,
      gamma,
      delta
    });

  const caShouldMigratePositional = (
    potential,
    hysteresis,
    dstOnline,
    cooldownTicks,
    slabBytes,
    dstHeadroomBytes,
    dstPressure,
    deltaPressure,
    maxPressure
  ) =>
    caShouldMigrate({
      potential,
      hysteresis,
      dstOnline,
      cooldownTicks,
      slabBytes,
      dstHeadroomBytes,
      dstPressure,
      deltaPressure,
      maxPressure
    })
      ? 1
      : 0;

  return Object.freeze({
    implementation: 'pure-js-auditable',
    admitTile,
    sixGateCertCheck,
    upgradePromotionCheck,
    maxExpertsForPeer,
    scoreExpertEviction,
    selectBestPeer,
    caEdgeConductance,
    caMigrationPotential,
    caShouldMigrate,
    decodeMothraBlockMask,

    // Unified compatibility aliases (zero wrapper name mismatch across callers)
    admitTileRaw: admitTile,
    sixGateCertCheckRaw: sixGateCertCheck,
    upgradePromotionCheckRaw: upgradePromotionCheck,
    maxExpertsForPeerRaw: maxExpertsForPeer,
    scoreExpertEvictionRaw: scoreExpertEviction,
    selectBestPeerRaw: selectBestPeer,
    mothra_wasm_admit_tile: admitTile,
    mothra_wasm_six_gate_cert_check: sixGateCertCheck,
    mothra_wasm_upgrade_promotion_check: upgradePromotionCheck,
    mothra_wasm_max_experts_for_peer: maxExpertsForPeer,
    mothra_wasm_score_expert_eviction: scoreExpertEviction,
    mothra_wasm_select_best_peer: selectBestPeer,
    mothra_wasm_ca_edge_conductance: caEdgeConductance,
    mothra_wasm_ca_migration_potential: caMigrationPotentialPositional,
    mothra_wasm_ca_should_migrate: caShouldMigratePositional
  });
}

export const DEFAULT_MOTHRA_POLICY = createMothraPolicyEngine();
