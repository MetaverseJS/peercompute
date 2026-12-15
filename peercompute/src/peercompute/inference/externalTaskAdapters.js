/**
 * @fileoverview Zero-vendor external compute task adapter helpers for PeerCompute.
 *
 * Bridges external domain runtime packages — such as `@tsotchkecorp/moonlab/peercompute`
 * (quantum circuit tiles) and `@tsotchkecorp/eshkol-wasm/peercompute` (compiled WASM
 * closures & WebGPU-JSPI VM capsules) — directly into PeerCompute's domain-agnostic
 * `registerBuiltinTaskModule` registry and `mothraPolicy.admitTile` / `ResourceLeaseBroker`
 * budget enforcement without vendoring third-party binaries or domain physics schemas
 * into PeerCompute's source tree or npm tarball.
 */

import { registerBuiltinTaskModule as defaultRegisterBuiltinTaskModule } from '../runtime/extensionRegistry.js';
import { DEFAULT_MOTHRA_POLICY, decodeMothraBlockMask } from './mothraPolicy.js';

export const EXTERNAL_ADAPTER_ADMISSION_SCHEMA = 'peercompute.external_adapter_admission.v1';

/**
 * Create a fail-closed MoThRA admission callback compatible with both:
 *  - `@tsotchkecorp/moonlab/peercompute` (`admitTile({ estimatedBytes, requiredBufferBytes, ... })`)
 *  - `@tsotchkecorp/eshkol-wasm/peercompute` (`admitCapsule({ wasmByteLength, maxMemoryBytes, ... })`)
 *
 * Optionally consults a PeerCompute `ResourceLeaseBroker` capacity check when provided.
 */
export function createMothraTileAdmitter({
  policy = DEFAULT_MOTHRA_POLICY,
  peerCaps = {},
  resourceLeaseBroker = null
} = {}) {
  const declaredGpuBudgetBytes =
    peerCaps.declaredGpuBudgetBytes ?? peerCaps.vramBudgetBytes ?? 256 * 1024 * 1024;
  const hostRamBudgetBytes = peerCaps.hostRamBudgetBytes ?? 1024 * 1024 * 1024;
  const maxBufferBytes = peerCaps.maxBufferBytes ?? 128 * 1024 * 1024;

  return function admitExternalTile(req = {}) {
    const requiredBytes =
      req.estimatedBytes ??
      req.requiredVramBytes ??
      req.maxMemoryBytes ??
      req.wasmByteLength ??
      0;
    const requiredBufferBytes =
      req.requiredBufferBytes ??
      req.wasmByteLength ??
      requiredBytes;

    if (!Number.isFinite(requiredBytes) || requiredBytes <= 0) {
      return {
        schema: EXTERNAL_ADAPTER_ADMISSION_SCHEMA,
        admitted: false,
        blockMask: 1,
        reasons: ['INVALID_ARG']
      };
    }

    const mask = policy.admitTile(
      BigInt(Math.trunc(requiredBytes)),
      BigInt(Math.trunc(Math.max(1, requiredBufferBytes))),
      BigInt(Math.max(0, Math.trunc(declaredGpuBudgetBytes))),
      BigInt(Math.max(0, Math.trunc(hostRamBudgetBytes))),
      BigInt(Math.max(0, Math.trunc(maxBufferBytes)))
    );

    if (mask !== 0) {
      return {
        schema: EXTERNAL_ADAPTER_ADMISSION_SCHEMA,
        admitted: false,
        blockMask: mask,
        reasons: decodeMothraBlockMask(mask)
      };
    }

    if (resourceLeaseBroker && typeof resourceLeaseBroker.getPressureSnapshot === 'function') {
      const pressure = resourceLeaseBroker.getPressureSnapshot();
      const availMemMb = pressure?.availableMemoryMb;
      const needMb = requiredBytes / (1024 * 1024);
      if (Number.isFinite(availMemMb) && needMb > availMemMb) {
        return {
          schema: EXTERNAL_ADAPTER_ADMISSION_SCHEMA,
          admitted: false,
          blockMask: 32,
          reasons: ['RESOURCE_LEASE_MEMORY_EXCEEDED']
        };
      }
    }

    return {
      schema: EXTERNAL_ADAPTER_ADMISSION_SCHEMA,
      admitted: true,
      blockMask: 0,
      reasons: []
    };
  };
}

/**
 * Register an externally installed `@tsotchkecorp/moonlab/peercompute` module with
 * PeerCompute's built-in task registry under fail-closed MoThRA tile admission.
 */
export function registerExternalMoonlabAdapter({
  adapter,
  registerBuiltinTaskModule = defaultRegisterBuiltinTaskModule,
  policy = DEFAULT_MOTHRA_POLICY,
  peerCaps = {},
  resourceLeaseBroker = null,
  moduleName = undefined,
  maxQubits = undefined,
  backendFactory = undefined
} = {}) {
  if (!adapter || typeof adapter.registerMoonlabWithPeerCompute !== 'function') {
    throw new TypeError(
      'adapter must be a loaded @tsotchkecorp/moonlab/peercompute module exporting registerMoonlabWithPeerCompute()'
    );
  }
  const admitTile = createMothraTileAdmitter({ policy, peerCaps, resourceLeaseBroker });
  return adapter.registerMoonlabWithPeerCompute({
    registerBuiltinTaskModule,
    ...(moduleName ? { moduleName } : {}),
    ...(maxQubits !== undefined ? { maxQubits } : {}),
    ...(backendFactory ? { backendFactory } : {}),
    admitTile
  });
}

/**
 * Register an externally installed `@tsotchkecorp/eshkol-wasm/peercompute` module with
 * PeerCompute's built-in task registry under fail-closed MoThRA capsule admission.
 */
export function registerExternalEshkolAdapter({
  adapter,
  registerBuiltinTaskModule = defaultRegisterBuiltinTaskModule,
  policy = DEFAULT_MOTHRA_POLICY,
  peerCaps = {},
  resourceLeaseBroker = null,
  moduleName = undefined,
  defaultMaxMemoryBytes = undefined,
  defaultMaxDurationMs = undefined,
  vmBridge = undefined
} = {}) {
  if (!adapter || typeof adapter.registerEshkolWithPeerCompute !== 'function') {
    throw new TypeError(
      'adapter must be a loaded @tsotchkecorp/eshkol-wasm/peercompute module exporting registerEshkolWithPeerCompute()'
    );
  }
  const admitCapsule = createMothraTileAdmitter({ policy, peerCaps, resourceLeaseBroker });
  return adapter.registerEshkolWithPeerCompute({
    registerBuiltinTaskModule,
    ...(moduleName ? { moduleName } : {}),
    ...(defaultMaxMemoryBytes !== undefined ? { defaultMaxMemoryBytes } : {}),
    ...(defaultMaxDurationMs !== undefined ? { defaultMaxDurationMs } : {}),
    ...(vmBridge ? { vmBridge } : {}),
    admitCapsule
  });
}
