/**
 * @fileoverview Compatibility shim for retired July v0.5 `UlgDispatchServiceAdapters.js`.
 *
 * All ULG 2.0 workloads (`ulg.world.v2` Protobuf capsules) route directly through
 * `Ulg2MothraCapsuleAdapter.js` (`mothra_portable_policy.wasm` admission + Protobuf
 * wire verification). Legacy v0.5 fixture tasks delegate to `legacy/UlgDispatchLegacyCompat.js`
 * so existing v0.5 orchestration tests continue to pass without regression.
 */

import {
  ULG_DISPATCH_SERVICE_ADAPTER_SCHEMA,
  ULG_DISPATCH_SERVICE_ARTIFACT_SCHEMA,
  ULG_DISPATCH_SERVICE_HANDLER_CONTEXT_SCHEMA,
  ULG_DISPATCH_SERVICE_RESULT_SCHEMA,
  ULG_DISPATCH_SERVICE_TELEMETRY_SCHEMA,
  UlgDispatchServiceHost as LegacyUlgDispatchServiceHost,
  createUlgDispatchServiceManifests as createLegacyUlgDispatchServiceManifests,
  createUlgEshkolDispatchServiceManifest as createLegacyUlgEshkolDispatchServiceManifest,
  createUlgMoonLabDispatchServiceManifest as createLegacyUlgMoonLabDispatchServiceManifest
} from './legacy/UlgDispatchLegacyCompat.js';

import {
  ULG2_WORLD_SCHEMA,
  ULG2_WORLD_ABI_VERSION,
  ULG2_WORLD_ABI_FINGERPRINT,
  ULG2_MOTHRA_CAPSULE_ADAPTER_SCHEMA,
  ULG2_MOTHRA_CAPSULE_RESULT_SCHEMA,
  ULG2_MOTHRA_CAPSULE_TELEMETRY_SCHEMA,
  Ulg2MothraCapsuleRouter,
  Ulg2MothraCapsuleServiceHost,
  admitUlg2CapsuleTile,
  createUlg2MothraCapsuleHostFactory,
  createUlg2MothraServiceManifest,
  decodeMothraBlockMask,
  decodeUlgWorldV2Capsule,
  encodeUlgWorldV2Capsule,
  loadMothraPolicyWasmModule
} from './Ulg2MothraCapsuleAdapter.js';

export {
  ULG_DISPATCH_SERVICE_ADAPTER_SCHEMA,
  ULG_DISPATCH_SERVICE_ARTIFACT_SCHEMA,
  ULG_DISPATCH_SERVICE_HANDLER_CONTEXT_SCHEMA,
  ULG_DISPATCH_SERVICE_RESULT_SCHEMA,
  ULG_DISPATCH_SERVICE_TELEMETRY_SCHEMA,
  ULG2_WORLD_SCHEMA,
  ULG2_WORLD_ABI_VERSION,
  ULG2_WORLD_ABI_FINGERPRINT,
  ULG2_MOTHRA_CAPSULE_ADAPTER_SCHEMA,
  ULG2_MOTHRA_CAPSULE_RESULT_SCHEMA,
  ULG2_MOTHRA_CAPSULE_TELEMETRY_SCHEMA,
  Ulg2MothraCapsuleRouter,
  Ulg2MothraCapsuleServiceHost,
  admitUlg2CapsuleTile,
  createUlg2MothraCapsuleHostFactory,
  createUlg2MothraServiceManifest,
  decodeMothraBlockMask,
  decodeUlgWorldV2Capsule,
  encodeUlgWorldV2Capsule,
  loadMothraPolicyWasmModule
};

export function createUlgMoonLabDispatchServiceManifest(options = {}) {
  return createLegacyUlgMoonLabDispatchServiceManifest(options);
}

export function createUlgEshkolDispatchServiceManifest(options = {}) {
  return createLegacyUlgEshkolDispatchServiceManifest(options);
}

export function createUlgDispatchServiceManifests(options = {}) {
  return createLegacyUlgDispatchServiceManifests(options);
}

function isUlg2CapsuleTask(task = {}) {
  if (!task || typeof task !== 'object') return false;
  if (task.wireBytes instanceof Uint8Array) return true;
  if (task.capsule instanceof Uint8Array || task.capsule?.wireBytes instanceof Uint8Array) return true;
  if (task.payload instanceof Uint8Array || task.payload?.wireBytes instanceof Uint8Array) return true;
  if (task.ulg2Capsule || task.schema === ULG2_WORLD_SCHEMA) return true;
  if (task.artifactPayload?.schema === ULG2_WORLD_SCHEMA) return true;
  return false;
}

/**
 * Compatibility facade over `Ulg2MothraCapsuleServiceHost` (ULG 2.0) and
 * `legacy/UlgDispatchLegacyCompat.js` (v0.5 fixtures).
 */
export class UlgDispatchServiceHost {
  constructor(manifest, options = {}) {
    this.manifest = manifest;
    this.options = options;
    this._ulg2Host = new Ulg2MothraCapsuleServiceHost(manifest, options);
    this._legacyHost = new LegacyUlgDispatchServiceHost(manifest, options);
    this._listeners = { message: new Set(), error: new Set() };
    this._legacyHost.addEventListener('message', (ev) => this.#forward('message', ev));
    this._legacyHost.addEventListener('error', (ev) => this.#forward('error', ev));
    this._ulg2Host.addEventListener('message', (ev) => {
      // Avoid duplicate init ready/heartbeat when both hosts initialize; forward task events
      const t = ev?.data?.type;
      if (t !== 'ready' && t !== 'heartbeat') {
        this.#forward('message', ev);
      }
    });
    this._ulg2Host.addEventListener('error', (ev) => this.#forward('error', ev));
  }

  addEventListener(type, listener) {
    this._listeners[type]?.add(listener);
  }

  removeEventListener(type, listener) {
    this._listeners[type]?.delete(listener);
  }

  postMessage(message = {}) {
    if (message.type === 'init') {
      this._ulg2Host.postMessage(message);
      this._legacyHost.postMessage(message);
      return;
    }
    if (message.type === 'close' || message.type === 'terminate') {
      this._ulg2Host.postMessage(message);
      this._legacyHost.postMessage(message);
      return;
    }
    if (message.type === 'submit-task' && isUlg2CapsuleTask(message.task)) {
      this._ulg2Host.postMessage(message);
      return;
    }
    this._legacyHost.postMessage(message);
  }

  terminate() {
    this._ulg2Host.terminate();
    this._legacyHost.terminate();
  }

  #forward(type, ev) {
    for (const listener of this._listeners[type] || []) {
      listener(ev);
    }
  }
}

export function createUlgDispatchServiceHostFactory(options = {}) {
  return function createUlgDispatchServiceHost(manifest) {
    return new UlgDispatchServiceHost(manifest, options);
  };
}
