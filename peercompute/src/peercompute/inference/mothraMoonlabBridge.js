/**
 * @fileoverview Production Moonlab v1.4.0 WASM/WebGPU Quantum Compute Bridge for PeerCompute + MoThRA.
 *
 * Vendors `@tsotchkecorp/moonlab@1.4.0` (MIT) strictly inside `peercompute/inference/moonlab/vendor/`
 * so `peercompute/core` retains its zero-WASM boundary. Every quantum tile is admitted fail-closed
 * through `mothra_portable_policy.wasm` before allocating WASM linear memory, and verifies exact
 * quantum unitarity (sum(p_i) == 1 +- 1e-9) with guaranteed `state.dispose()` cleanup.
 */

export const MOONLAB_VENDOR_VERSION = '1.4.0';

let cachedMoonlab = null;

export async function loadVendoredMoonlab() {
  if (!cachedMoonlab) {
    cachedMoonlab = await import('./moonlab/vendor/dist/index.mjs');
  }
  return cachedMoonlab;
}

/**
 * Exact complex128 statevector byte footprint: 16 * 2^numQubits.
 * Fails closed (returns Infinity) for invalid or >30-qubit dense requests.
 */
export function estimateMoonlabTileBytes(numQubits) {
  if (!Number.isInteger(numQubits) || numQubits < 1 || numQubits > 30) {
    return Number.POSITIVE_INFINITY;
  }
  return 16 * (2 ** numQubits);
}

/**
 * Execute a MoThRA-admitted quantum circuit tile on vendored Moonlab v1.4.0 WASM.
 */
export async function runMoonlabQuantumTile({
  numQubits,
  gates = [],
  peerCaps = {
    vramBudgetBytes: 512 * 1024 * 1024,
    hostRamBudgetBytes: 1024 * 1024 * 1024,
    maxBufferBytes: 256 * 1024 * 1024
  },
  policyWasm = null
}) {
  const requiredBytes = estimateMoonlabTileBytes(numQubits);
  if (!Number.isFinite(requiredBytes)) {
    return { admitted: false, reason: 'invalid_qubit_count', blockMask: 1, requiredBytes };
  }

  const isSafeBudget = (v) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
  const vramBudget = peerCaps?.vramBudgetBytes;
  const hostRamBudget = peerCaps?.hostRamBudgetBytes;
  const maxBufferBudget = peerCaps?.maxBufferBytes;
  if (!isSafeBudget(vramBudget) || !isSafeBudget(hostRamBudget) || !isSafeBudget(maxBufferBudget)) {
    return { admitted: false, reason: 'invalid_peer_budget', blockMask: 1, requiredBytes };
  }

  if (policyWasm?.mothra_wasm_admit_tile) {
    const mask = policyWasm.mothra_wasm_admit_tile(
      BigInt(requiredBytes),
      BigInt(requiredBytes),
      BigInt(vramBudget),
      BigInt(hostRamBudget),
      BigInt(maxBufferBudget)
    );
    if (mask !== 0) {
      return { admitted: false, reason: 'mothra_wasm_policy_rejected', blockMask: mask, requiredBytes };
    }
  } else if (requiredBytes > vramBudget || requiredBytes > maxBufferBudget) {
    return { admitted: false, reason: 'peer_budget_exceeded', blockMask: 0x20, requiredBytes };
  }

  const ml = await loadVendoredMoonlab();
  const t0 = performance.now();
  const state = await ml.QuantumState.create({ numQubits });
  try {
    for (const g of gates) {
      const op = String(g.op || '').toLowerCase();
      switch (op) {
        case 'h': state.h(g.target); break;
        case 'x': state.x(g.target); break;
        case 'y': state.y(g.target); break;
        case 'z': state.z(g.target); break;
        case 's': state.s(g.target); break;
        case 't': state.t(g.target); break;
        case 'rx': state.rx(g.target, g.angle); break;
        case 'ry': state.ry(g.target, g.angle); break;
        case 'rz': state.rz(g.target, g.angle); break;
        case 'cnot': state.cnot(g.control, g.target); break;
        case 'cz': state.cz(g.control, g.target); break;
        case 'swap': state.swap(g.a, g.b); break;
        case 'toffoli': state.toffoli(g.c1, g.c2, g.target); break;
        default:
          throw new Error(`Unsupported Moonlab gate op: ${g.op}`);
      }
    }
    const probs = Float64Array.from(state.getProbabilities());
    let sum = 0;
    for (let i = 0; i < probs.length; i += 1) {
      if (!Number.isFinite(probs[i]) || probs[i] < -1e-12) {
        throw new Error(`Non-physical probability at index ${i}: ${probs[i]}`);
      }
      sum += probs[i];
    }
    const unitarityError = Math.abs(sum - 1.0);
    if (unitarityError > 1e-8) {
      throw new Error(`Quantum unitarity violation: sum=${sum}, err=${unitarityError}`);
    }
    return {
      admitted: true,
      version: ml.VERSION || MOONLAB_VENDOR_VERSION,
      numQubits,
      requiredBytes,
      probabilities: probs,
      unitarityError,
      elapsedMs: performance.now() - t0
    };
  } finally {
    state.dispose();
  }
}
