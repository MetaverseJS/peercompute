/**
 * @fileoverview ULG 2.0 MoThRA + `mothra_portable_policy.wasm` + `ulg.world.v2`
 * Protobuf Capsule Router for PeerCompute (`Ulg2MothraCapsuleAdapter.js`).
 *
 * Replaces the retired July v0.5 `UlgDispatchServiceAdapters` dispatch path with:
 *   1. Strict `ulg.world.v2.UlgWorldCheckpointV2` Protobuf wire-format codec
 *      matching `ulg-core/sdk/ulg_world_v2.proto` (fields 1..21, FIPS 180-4 SHA-256
 *      `envelope_sha256` authentication over fields 1..20, fail-closed verification).
 *   2. Fail-closed admission via compiled `mothra_portable_policy.wasm`
 *      (`mothra_wasm_admit_tile` + CA migration scoring).
 *   3. Domain routing across `moonlab` (quantum circuits), `eshkol` (Law-IR kernels),
 *      and `mpm`/`dft`/`continuum` spatial slabs with zero silent budget overflow.
 */

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getMoonlabQuantumTileExecutor } from '../runtime/extensionRegistry.js';

function estimateMoonlabTileBytes(numQubits) {
  if (!Number.isInteger(numQubits) || numQubits < 1 || numQubits > 30) {
    return Number.POSITIVE_INFINITY;
  }
  return 16 * (2 ** numQubits);
}

export const ULG2_WORLD_SCHEMA = 'ulg.world.v2';
export const ULG2_WORLD_ABI_VERSION = 0x00020000;
export const ULG2_WORLD_ABI_FINGERPRINT = 'ulg-world-v2:abi2h32s6a16';
export const ULG2_MOTHRA_CAPSULE_ADAPTER_SCHEMA = 'peercompute.ulg2.mothra-capsule-adapter.v2';
export const ULG2_MOTHRA_CAPSULE_RESULT_SCHEMA = 'peercompute.ulg2.mothra-capsule-result.v2';
export const ULG2_MOTHRA_CAPSULE_TELEMETRY_SCHEMA = 'peercompute.ulg2.mothra-capsule-telemetry.v2';

export const ULG2_MOTHRA_BLOCK_BITS = Object.freeze({
  1: 'INVALID_ARG',
  2: 'TARGET_UNCERTIFIED',
  4: 'ROLLBACK_INVALID',
  8: 'TPS_REGRESSION',
  16: 'FORGETTING_BREACH',
  32: 'VRAM_EXCEEDED',
  64: 'WEBGPU_BUFFER_EXCEEDED'
});

const EXPECTED_WIRE_TYPE_BY_FIELD = Object.freeze({
  1: 0,  // uint32 abi_version
  2: 2,  // string abi_fingerprint
  3: 0,  // uint64 step
  4: 1,  // double sim_time_s
  5: 0,  // uint32 particle_count
  6: 0,  // uint32 material_count
  7: 2,  // repeated double pos_x [packed]
  8: 2,  // repeated double pos_y [packed]
  9: 2,  // repeated double pos_z [packed]
  10: 2, // repeated double vel_x [packed]
  11: 2, // repeated double vel_y [packed]
  12: 2, // repeated double vel_z [packed]
  13: 2, // repeated double mass [packed]
  14: 2, // repeated double enthalpy [packed]
  15: 2, // repeated double temperature [packed]
  16: 2, // repeated double J [packed]
  17: 2, // repeated uint32 material_id [packed]
  18: 2, // repeated double apic_c [packed]
  19: 2, // string state_sha256
  20: 2, // bytes materials_blob
  21: 2  // bytes envelope_sha256
});

function isPositiveSafeByteCount(v) {
  return typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
}

function isNonNegativeSafeByteCount(v) {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_MOTHRA_POLICY_WASM_PATH = path.resolve(
  __dirname,
  '../inference/wasm/mothra_portable_policy.wasm'
);

let cachedPolicyWasmPromise = null;

/**
 * Decode a MoThRA WASM admission bitmask into human-readable denial reasons.
 */
export function decodeMothraBlockMask(mask) {
  const num = Number(mask) >>> 0;
  if (num === 0) return [];
  const reasons = [];
  for (let bit = 0; bit < 32; bit += 1) {
    const flag = (1 << bit) >>> 0;
    if ((num & flag) !== 0) {
      reasons.push(ULG2_MOTHRA_BLOCK_BITS[flag] || `BLOCK_BIT_${bit}`);
    }
  }
  return reasons;
}

/**
 * Load and instantiate the compiled freestanding `mothra_portable_policy.wasm` binary.
 */
export async function loadMothraPolicyWasmModule(wasmPath = DEFAULT_MOTHRA_POLICY_WASM_PATH) {
  if (wasmPath === DEFAULT_MOTHRA_POLICY_WASM_PATH && cachedPolicyWasmPromise) {
    return cachedPolicyWasmPromise;
  }
  const loader = (async () => {
    const bytes = wasmPath instanceof Uint8Array
      ? wasmPath
      : await fs.readFile(wasmPath instanceof URL ? fileURLToPath(wasmPath) : String(wasmPath));
    const { instance } = await WebAssembly.instantiate(bytes, {});
    const exp = instance.exports;
    if (typeof exp.mothra_wasm_admit_tile !== 'function') {
      throw new Error('[Ulg2MothraCapsuleAdapter] mothra_portable_policy.wasm missing mothra_wasm_admit_tile export');
    }
    return Object.freeze({
      exports: exp,
      mothra_wasm_admit_tile: exp.mothra_wasm_admit_tile,
      mothra_wasm_ca_edge_conductance: exp.mothra_wasm_ca_edge_conductance,
      mothra_wasm_ca_migration_potential: exp.mothra_wasm_ca_migration_potential,
      mothra_wasm_ca_should_migrate: exp.mothra_wasm_ca_should_migrate
    });
  })();
  if (wasmPath === DEFAULT_MOTHRA_POLICY_WASM_PATH) {
    cachedPolicyWasmPromise = loader.catch((err) => {
      cachedPolicyWasmPromise = null;
      throw err;
    });
    return cachedPolicyWasmPromise;
  }
  return loader;
}

/* ── Strict Protobuf Wire Primitives matching ulg-core/sdk/ulg_world_v2.proto ── */

function encodeVarintBigInt(val) {
  let n = typeof val === 'bigint' ? val : BigInt(val);
  if (n < 0n) throw new RangeError('Protobuf unsigned varint must be non-negative');
  const out = [];
  while (n >= 0x80n) {
    out.push(Number((n & 0x7fn) | 0x80n));
    n >>= 7n;
  }
  out.push(Number(n));
  return Uint8Array.from(out);
}

function decodeVarintBigInt(buf, offset) {
  let result = 0n;
  let shift = 0n;
  let pos = offset;
  while (pos < buf.length) {
    const b = buf[pos];
    pos += 1;
    result |= BigInt(b & 0x7f) << shift;
    if ((b & 0x80) === 0) {
      return { value: result, nextOffset: pos };
    }
    shift += 7n;
    if (shift > 63n) {
      throw new Error('Malformed protobuf varint (> 64 bits)');
    }
  }
  throw new Error('Truncated protobuf varint');
}

function concatUint8Arrays(parts) {
  let total = 0;
  for (const p of parts) total += p.byteLength;
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.byteLength;
  }
  return out;
}

function encodeTag(fieldNumber, wireType) {
  return encodeVarintBigInt((BigInt(fieldNumber) << 3n) | BigInt(wireType));
}

function encodeFieldVarint(fieldNumber, val) {
  return concatUint8Arrays([encodeTag(fieldNumber, 0), encodeVarintBigInt(val)]);
}

function encodeFieldFixed64Double(fieldNumber, num) {
  const b = new ArrayBuffer(8);
  new DataView(b).setFloat64(0, Number(num), true);
  return concatUint8Arrays([encodeTag(fieldNumber, 1), new Uint8Array(b)]);
}

function encodeFieldBytes(fieldNumber, bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return concatUint8Arrays([encodeTag(fieldNumber, 2), encodeVarintBigInt(u8.byteLength), u8]);
}

function encodeFieldString(fieldNumber, str) {
  return encodeFieldBytes(fieldNumber, new TextEncoder().encode(String(str)));
}

function encodePackedDoubles(fieldNumber, arr) {
  if (!arr || arr.length === 0) return new Uint8Array(0);
  const b = new ArrayBuffer(arr.length * 8);
  const dv = new DataView(b);
  for (let i = 0; i < arr.length; i += 1) {
    dv.setFloat64(i * 8, Number(arr[i]), true);
  }
  return encodeFieldBytes(fieldNumber, new Uint8Array(b));
}

function encodePackedUint32s(fieldNumber, arr) {
  if (!arr || arr.length === 0) return new Uint8Array(0);
  const parts = [];
  for (let i = 0; i < arr.length; i += 1) {
    parts.push(encodeVarintBigInt(arr[i] >>> 0));
  }
  return encodeFieldBytes(fieldNumber, concatUint8Arrays(parts));
}

function decodePackedDoubles(bytes) {
  if (bytes.byteLength % 8 !== 0) {
    throw new Error('Malformed packed double field length');
  }
  const count = bytes.byteLength / 8;
  const out = new Float64Array(count);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 0; i < count; i += 1) {
    out[i] = dv.getFloat64(i * 8, true);
  }
  return out;
}

function decodePackedUint32s(bytes) {
  const vals = [];
  let off = 0;
  while (off < bytes.byteLength) {
    const r = decodeVarintBigInt(bytes, off);
    vals.push(Number(r.value) >>> 0);
    off = r.nextOffset;
  }
  return Uint32Array.from(vals);
}

function sha256Bytes(bytes) {
  return new Uint8Array(crypto.createHash('sha256').update(bytes).digest());
}

function bytesEqual(a, b) {
  if (!a || !b || a.byteLength !== b.byteLength) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/**
 * Encode a canonical `ulg.world.v2.UlgWorldCheckpointV2` Protobuf wire capsule
 * with FIPS 180-4 SHA-256 `envelope_sha256` (field 21) authenticating fields 1..20.
 */
export function encodeUlgWorldV2Capsule(capsule = {}) {
  const abiVersion = Number(capsule.abiVersion ?? ULG2_WORLD_ABI_VERSION) >>> 0;
  const abiFingerprint = String(capsule.abiFingerprint ?? ULG2_WORLD_ABI_FINGERPRINT);
  const step = BigInt(capsule.step ?? 0);
  const simTimeS = Number(capsule.simTimeS ?? 0.0);
  const posX = capsule.posX ? Float64Array.from(capsule.posX) : new Float64Array(0);
  const posY = capsule.posY ? Float64Array.from(capsule.posY) : new Float64Array(0);
  const posZ = capsule.posZ ? Float64Array.from(capsule.posZ) : new Float64Array(0);
  const velX = capsule.velX ? Float64Array.from(capsule.velX) : new Float64Array(0);
  const velY = capsule.velY ? Float64Array.from(capsule.velY) : new Float64Array(0);
  const velZ = capsule.velZ ? Float64Array.from(capsule.velZ) : new Float64Array(0);
  const mass = capsule.mass ? Float64Array.from(capsule.mass) : new Float64Array(0);
  const enthalpy = capsule.enthalpy ? Float64Array.from(capsule.enthalpy) : new Float64Array(0);
  const temperature = capsule.temperature ? Float64Array.from(capsule.temperature) : new Float64Array(0);
  const J = capsule.J ? Float64Array.from(capsule.J) : new Float64Array(0);
  const materialId = capsule.materialId ? Uint32Array.from(capsule.materialId) : new Uint32Array(0);
  const apicC = capsule.apicC ? Float64Array.from(capsule.apicC) : new Float64Array(0);
  const particleCount = Number(capsule.particleCount ?? posX.length) >>> 0;
  const materialCount = Number(capsule.materialCount ?? 0) >>> 0;

  let materialsBlob;
  if (capsule.materialsBlob instanceof Uint8Array) {
    materialsBlob = capsule.materialsBlob;
  } else if (capsule.metadata !== undefined) {
    materialsBlob = new TextEncoder().encode(JSON.stringify(capsule.metadata));
  } else {
    materialsBlob = new Uint8Array(0);
  }

  const typedArrayBytes = (ta) => new Uint8Array(ta.buffer, ta.byteOffset, ta.byteLength);
  const stateDigestInput = concatUint8Arrays([
    new TextEncoder().encode(`${abiVersion}|${abiFingerprint}|${step}|${simTimeS}|${particleCount}|${materialCount}|`),
    typedArrayBytes(posX),
    typedArrayBytes(posY),
    typedArrayBytes(posZ),
    typedArrayBytes(velX),
    typedArrayBytes(velY),
    typedArrayBytes(velZ),
    typedArrayBytes(mass),
    typedArrayBytes(enthalpy),
    typedArrayBytes(temperature),
    typedArrayBytes(J),
    typedArrayBytes(materialId),
    typedArrayBytes(apicC),
    materialsBlob
  ]);
  const stateSha256 = String(
    capsule.stateSha256 || crypto.createHash('sha256').update(stateDigestInput).digest('hex')
  );

  const bodyParts = [
    encodeFieldVarint(1, abiVersion),
    encodeFieldString(2, abiFingerprint),
    encodeFieldVarint(3, step),
    encodeFieldFixed64Double(4, simTimeS),
    encodeFieldVarint(5, particleCount),
    encodeFieldVarint(6, materialCount),
    encodePackedDoubles(7, posX),
    encodePackedDoubles(8, posY),
    encodePackedDoubles(9, posZ),
    encodePackedDoubles(10, velX),
    encodePackedDoubles(11, velY),
    encodePackedDoubles(12, velZ),
    encodePackedDoubles(13, mass),
    encodePackedDoubles(14, enthalpy),
    encodePackedDoubles(15, temperature),
    encodePackedDoubles(16, J),
    encodePackedUint32s(17, materialId),
    encodePackedDoubles(18, apicC),
    encodeFieldString(19, stateSha256),
    materialsBlob.byteLength > 0 ? encodeFieldBytes(20, materialsBlob) : new Uint8Array(0)
  ];

  const body = concatUint8Arrays(bodyParts);
  const envelopeSha256 = sha256Bytes(body);
  const envelopeField = encodeFieldBytes(21, envelopeSha256);
  return {
    schema: ULG2_WORLD_SCHEMA,
    wireBytes: concatUint8Arrays([body, envelopeField]),
    stateSha256,
    envelopeSha256Hex: Buffer.from(envelopeSha256).toString('hex')
  };
}

/**
 * Decode and cryptographically verify a `ulg.world.v2.UlgWorldCheckpointV2`
 * Protobuf wire capsule. Fails closed on ABI mismatch, truncation, or SHA-256 tamper.
 */
export function decodeUlgWorldV2Capsule(wireBytes) {
  const buf = wireBytes instanceof Uint8Array ? wireBytes : new Uint8Array(wireBytes);
  if (buf.byteLength === 0) {
    throw new Error('[Ulg2MothraCapsuleAdapter] Empty ulg.world.v2 protobuf capsule');
  }

  const out = {
    schema: ULG2_WORLD_SCHEMA,
    abiVersion: 0,
    abiFingerprint: '',
    step: 0n,
    simTimeS: 0,
    particleCount: 0,
    materialCount: 0,
    posX: new Float64Array(0),
    posY: new Float64Array(0),
    posZ: new Float64Array(0),
    velX: new Float64Array(0),
    velY: new Float64Array(0),
    velZ: new Float64Array(0),
    mass: new Float64Array(0),
    enthalpy: new Float64Array(0),
    temperature: new Float64Array(0),
    J: new Float64Array(0),
    materialId: new Uint32Array(0),
    apicC: new Float64Array(0),
    stateSha256: '',
    materialsBlob: new Uint8Array(0),
    metadata: null,
    envelopeSha256: null,
    envelopeSha256Hex: null
  };

  let pos = 0;
  let envelopeFieldStart = -1;
  let seenEnvelope = false;
  const textDec = new TextDecoder('utf-8', { fatal: true });

  while (pos < buf.byteLength) {
    if (seenEnvelope) {
      throw new Error(
        '[Ulg2MothraCapsuleAdapter] Trailing fields/bytes after envelope_sha256 (field 21) are forbidden'
      );
    }
    const fieldStart = pos;
    const tagRes = decodeVarintBigInt(buf, pos);
    pos = tagRes.nextOffset;
    const fieldNumberBig = tagRes.value >> 3n;
    if (fieldNumberBig < 1n || fieldNumberBig > 21n) {
      throw new Error(`[Ulg2MothraCapsuleAdapter] Unknown ulg.world.v2 protobuf field ${fieldNumberBig}`);
    }
    const fieldNumber = Number(fieldNumberBig);
    const wireType = Number(tagRes.value & 7n);
    const expectedWireType = EXPECTED_WIRE_TYPE_BY_FIELD[fieldNumber];
    if (expectedWireType === undefined || wireType !== expectedWireType) {
      throw new Error(
        `[Ulg2MothraCapsuleAdapter] Invalid protobuf wireType=${wireType} on field ${fieldNumber} (expected ${expectedWireType})`
      );
    }

    if (wireType === 0) {
      const valRes = decodeVarintBigInt(buf, pos);
      pos = valRes.nextOffset;
      if (fieldNumber === 1) out.abiVersion = Number(valRes.value) >>> 0;
      else if (fieldNumber === 3) out.step = valRes.value;
      else if (fieldNumber === 5) out.particleCount = Number(valRes.value) >>> 0;
      else if (fieldNumber === 6) out.materialCount = Number(valRes.value) >>> 0;
    } else if (wireType === 1) {
      if (pos + 8 > buf.byteLength) throw new Error('Truncated fixed64 field');
      const dv = new DataView(buf.buffer, buf.byteOffset + pos, 8);
      if (fieldNumber === 4) out.simTimeS = dv.getFloat64(0, true);
      pos += 8;
    } else if (wireType === 2) {
      const lenRes = decodeVarintBigInt(buf, pos);
      const len = Number(lenRes.value);
      pos = lenRes.nextOffset;
      if (!Number.isSafeInteger(len) || len < 0 || pos + len > buf.byteLength) {
        throw new Error(`Truncated length-delimited field ${fieldNumber}`);
      }
      const slice = buf.subarray(pos, pos + len);
      pos += len;
      switch (fieldNumber) {
        case 2: out.abiFingerprint = textDec.decode(slice); break;
        case 7: out.posX = decodePackedDoubles(slice); break;
        case 8: out.posY = decodePackedDoubles(slice); break;
        case 9: out.posZ = decodePackedDoubles(slice); break;
        case 10: out.velX = decodePackedDoubles(slice); break;
        case 11: out.velY = decodePackedDoubles(slice); break;
        case 12: out.velZ = decodePackedDoubles(slice); break;
        case 13: out.mass = decodePackedDoubles(slice); break;
        case 14: out.enthalpy = decodePackedDoubles(slice); break;
        case 15: out.temperature = decodePackedDoubles(slice); break;
        case 16: out.J = decodePackedDoubles(slice); break;
        case 17: out.materialId = decodePackedUint32s(slice); break;
        case 18: out.apicC = decodePackedDoubles(slice); break;
        case 19: out.stateSha256 = textDec.decode(slice); break;
        case 20:
          out.materialsBlob = Uint8Array.from(slice);
          try {
            out.metadata = JSON.parse(textDec.decode(slice));
          } catch {
            out.metadata = null;
          }
          break;
        case 21:
          seenEnvelope = true;
          envelopeFieldStart = fieldStart;
          out.envelopeSha256 = Uint8Array.from(slice);
          out.envelopeSha256Hex = Buffer.from(slice).toString('hex');
          break;
        default:
          throw new Error(`[Ulg2MothraCapsuleAdapter] Unknown ulg.world.v2 protobuf field ${fieldNumber}`);
      }
    }
  }

  if (out.abiVersion !== ULG2_WORLD_ABI_VERSION) {
    throw new Error(
      `[Ulg2MothraCapsuleAdapter] ABI version mismatch: got 0x${out.abiVersion.toString(16)}, expected 0x${ULG2_WORLD_ABI_VERSION.toString(16)}`
    );
  }
  if (out.abiFingerprint !== ULG2_WORLD_ABI_FINGERPRINT) {
    throw new Error(
      `[Ulg2MothraCapsuleAdapter] ABI fingerprint mismatch: got ${out.abiFingerprint}`
    );
  }
  if (!out.envelopeSha256 || out.envelopeSha256.byteLength !== 32 || envelopeFieldStart < 0) {
    throw new Error('[Ulg2MothraCapsuleAdapter] Missing 32-byte envelope_sha256 (field 21)');
  }
  const computed = sha256Bytes(buf.subarray(0, envelopeFieldStart));
  if (!bytesEqual(computed, out.envelopeSha256)) {
    throw new Error('[Ulg2MothraCapsuleAdapter] envelope_sha256 verification failed (corrupted or tampered capsule)');
  }
  return out;
}

/**
 * Admit a ULG 2.0 compute tile on a target peer using live `mothra_portable_policy.wasm`.
 * Fail-closed: returns `admitted: true` ONLY when `mothra_wasm_admit_tile(...) === 0`.
 */
export async function admitUlg2CapsuleTile({
  requiredVramBytes,
  requiredBufferBytes = requiredVramBytes,
  peerCaps = {},
  policyWasm = null,
  wasmPath = DEFAULT_MOTHRA_POLICY_WASM_PATH
} = {}) {
  const wasm = policyWasm || await loadMothraPolicyWasmModule(wasmPath);
  const rawVramBudget = peerCaps && typeof peerCaps === 'object'
    ? (peerCaps.vramBudgetBytes ?? peerCaps.vram_budget_bytes)
    : undefined;
  const rawHostRamBudget = peerCaps && typeof peerCaps === 'object'
    ? (peerCaps.hostRamBudgetBytes ?? peerCaps.host_ram_budget_bytes)
    : undefined;
  const rawMaxBufBudget = peerCaps && typeof peerCaps === 'object'
    ? (peerCaps.maxBufferBytes ?? peerCaps.max_buffer_bytes)
    : undefined;

  if (
    !isPositiveSafeByteCount(requiredVramBytes) ||
    !isPositiveSafeByteCount(requiredBufferBytes) ||
    !isNonNegativeSafeByteCount(rawVramBudget) ||
    !isNonNegativeSafeByteCount(rawHostRamBudget) ||
    !isNonNegativeSafeByteCount(rawMaxBufBudget)
  ) {
    const invalidMask = 1; // MOTHRA_BLOCK_BITS.INVALID_ARG
    return {
      admitted: false,
      blockMask: invalidMask,
      reasons: decodeMothraBlockMask(invalidMask),
      requiredVramBytes: isPositiveSafeByteCount(requiredVramBytes) ? requiredVramBytes : null,
      requiredBufferBytes: isPositiveSafeByteCount(requiredBufferBytes) ? requiredBufferBytes : null,
      peerCaps: {
        vramBudgetBytes: isNonNegativeSafeByteCount(rawVramBudget) ? rawVramBudget : null,
        hostRamBudgetBytes: isNonNegativeSafeByteCount(rawHostRamBudget) ? rawHostRamBudget : null,
        maxBufferBytes: isNonNegativeSafeByteCount(rawMaxBufBudget) ? rawMaxBufBudget : null
      }
    };
  }

  const vramReq = BigInt(requiredVramBytes);
  const bufReq = BigInt(requiredBufferBytes);
  const vramBudget = BigInt(rawVramBudget);
  const hostRamBudget = BigInt(rawHostRamBudget);
  const maxBufBudget = BigInt(rawMaxBufBudget);

  const rawMask = Number(
    wasm.mothra_wasm_admit_tile(vramReq, bufReq, vramBudget, hostRamBudget, maxBufBudget)
  ) >>> 0;

  return {
    admitted: rawMask === 0,
    blockMask: rawMask,
    reasons: decodeMothraBlockMask(rawMask),
    requiredVramBytes,
    requiredBufferBytes,
    peerCaps: {
      vramBudgetBytes: rawVramBudget,
      hostRamBudgetBytes: rawHostRamBudget,
      maxBufferBytes: rawMaxBufBudget
    }
  };
}

/**
 * Live ULG 2.0 MoThRA + Protobuf Capsule Router.
 */
export class Ulg2MothraCapsuleRouter {
  constructor(options = {}) {
    this.policyWasm = options.policyWasm || null;
    this.wasmPath = options.wasmPath || DEFAULT_MOTHRA_POLICY_WASM_PATH;
    this.defaultPeerCaps = {
      vramBudgetBytes: options.defaultPeerCaps?.vramBudgetBytes ?? 2 * 1024 * 1024 * 1024,
      hostRamBudgetBytes: options.defaultPeerCaps?.hostRamBudgetBytes ?? 8 * 1024 * 1024 * 1024,
      maxBufferBytes: options.defaultPeerCaps?.maxBufferBytes ?? 1 * 1024 * 1024 * 1024
    };
    this.handlers = options.handlers || {};
    this.localMoonlabMaxQubits = Number(options.localMoonlabMaxQubits ?? 26);
    this.moonlabExecutor = typeof options.moonlabExecutor === 'function' ? options.moonlabExecutor : null;
  }

  async ensurePolicyWasm() {
    if (!this.policyWasm) {
      this.policyWasm = await loadMothraPolicyWasmModule(this.wasmPath);
    }
    return this.policyWasm;
  }

  /**
   * Decode, verify, MoThRA-admit, and route a `ulg.world.v2` Protobuf capsule.
   */
  async routeCapsule(input, options = {}) {
    const wasm = await this.ensurePolicyWasm();
    const wireBytes = input instanceof Uint8Array
      ? input
      : (input?.wireBytes instanceof Uint8Array
          ? input.wireBytes
          : encodeUlgWorldV2Capsule(input).wireBytes);

    const decoded = decodeUlgWorldV2Capsule(wireBytes);
    const meta = decoded.metadata || {};
    const domain = String(options.domain || meta.domain || 'mpm').toLowerCase();
    const peerCaps = { ...this.defaultPeerCaps, ...(options.peerCaps || {}) };

    let requiredVramBytes;
    let requiredBufferBytes;
    let executionTarget = 'mothra-peer-local';
    let validatedNumQubits = null;

    if (domain === 'moonlab') {
      const rawQubits = meta.numQubits !== undefined ? meta.numQubits : 2;
      const qBytes = typeof rawQubits === 'number' ? estimateMoonlabTileBytes(rawQubits) : Number.POSITIVE_INFINITY;
      if (!Number.isFinite(qBytes)) {
        return {
          schema: ULG2_MOTHRA_CAPSULE_RESULT_SCHEMA,
          admitted: false,
          ready: false,
          domain,
          executionTarget: 'rejected',
          blockers: ['invalid_qubit_count'],
          capsuleDigest: decoded.envelopeSha256Hex
        };
      }
      validatedNumQubits = rawQubits;
      requiredVramBytes = qBytes;
      requiredBufferBytes = qBytes;
      executionTarget = validatedNumQubits <= this.localMoonlabMaxQubits ? 'local-browser-wasm' : 'cluster-mothra-offload';
    } else {
      const particleBytes = Math.max(decoded.particleCount, 1) * 32 * 8;
      const fallbackBytes = Math.max(particleBytes, wireBytes.byteLength);
      requiredVramBytes = meta.requiredVramBytes !== undefined ? meta.requiredVramBytes : fallbackBytes;
      requiredBufferBytes = meta.requiredBufferBytes !== undefined ? meta.requiredBufferBytes : requiredVramBytes;
      executionTarget = meta.offloadTarget || (requiredVramBytes > peerCaps.maxBufferBytes ? 'cluster-mothra-offload' : 'mothra-peer-local');
    }

    const admission = await admitUlg2CapsuleTile({
      requiredVramBytes,
      requiredBufferBytes,
      peerCaps,
      policyWasm: wasm
    });

    if (!admission.admitted) {
      return {
        schema: ULG2_MOTHRA_CAPSULE_RESULT_SCHEMA,
        admitted: false,
        ready: false,
        domain,
        executionTarget: 'rejected',
        admission,
        blockers: ['mothra-wasm-admission-denied', ...admission.reasons],
        capsuleDigest: decoded.envelopeSha256Hex,
        stateSha256: decoded.stateSha256
      };
    }

    let execution = null;
    if (domain === 'moonlab' && meta.executeLocal !== false && executionTarget === 'local-browser-wasm' && Array.isArray(meta.gates)) {
      const moonlabExec =
        typeof options.moonlabExecutor === 'function'
          ? options.moonlabExecutor
          : (this.moonlabExecutor || getMoonlabQuantumTileExecutor());
      if (typeof moonlabExec !== 'function') {
        throw new Error(
          'MoonLab quantum tile executor is not registered; import peercompute/inference or supply options.moonlabExecutor'
        );
      }
      execution = await moonlabExec({
        numQubits: validatedNumQubits,
        gates: meta.gates,
        peerCaps,
        policyWasm: wasm
      });
    } else if (typeof this.handlers[domain] === 'function') {
      execution = await this.handlers[domain]({ decoded, meta, admission, peerCaps });
    } else {
      execution = {
        routed: true,
        domain,
        executionTarget,
        particleCount: decoded.particleCount,
        step: decoded.step.toString(),
        simTimeS: decoded.simTimeS
      };
    }

    return {
      schema: ULG2_MOTHRA_CAPSULE_RESULT_SCHEMA,
      admitted: true,
      ready: true,
      domain,
      executionTarget,
      admission,
      blockers: [],
      capsuleDigest: decoded.envelopeSha256Hex,
      stateSha256: decoded.stateSha256,
      execution
    };
  }
}

export function createUlg2MothraServiceManifest(domain = 'mpm', options = {}) {
  const normDomain = String(domain || 'mpm').toLowerCase();
  return {
    schema: ULG2_MOTHRA_CAPSULE_ADAPTER_SCHEMA,
    serviceId: options.serviceId || `ulg2-mothra-${normDomain}-service`,
    version: options.version || '2.0.0',
    workerModule: options.workerModule || `peercompute://service/ulg2-mothra-${normDomain}.worker.js`,
    childWorkerModule: options.childWorkerModule || `peercompute://service/ulg2-mothra-${normDomain}-child.worker.js`,
    contract: {
      inputSchemas: [ULG2_WORLD_SCHEMA],
      outputSchemas: [ULG2_MOTHRA_CAPSULE_RESULT_SCHEMA],
      policyWasm: 'mothra_portable_policy.wasm',
      failClosedAdmission: true
    },
    metadata: {
      ...(options.metadata || {}),
      domain: normDomain,
      ulgVersion: '2.0',
      mothraAdmission: true
    }
  };
}

/**
 * Worker-protocol compatible ULG 2.0 MoThRA Capsule Service Host.
 */
export class Ulg2MothraCapsuleServiceHost {
  constructor(manifest, options = {}) {
    this.manifest = manifest || createUlg2MothraServiceManifest();
    this.options = options;
    this.router = options.router || new Ulg2MothraCapsuleRouter(options);
    this.listeners = { message: new Set(), error: new Set() };
    this.workerId = null;
    this.closed = false;
  }

  addEventListener(type, listener) {
    this.listeners[type]?.add(listener);
  }

  removeEventListener(type, listener) {
    this.listeners[type]?.delete(listener);
  }

  postMessage(message = {}) {
    if (this.closed && message.type !== 'init') return;
    if (message.type === 'init') {
      this.closed = false;
      this.workerId = message.workerId;
      this.manifest = message.manifest || this.manifest;
      this.#emit({
        type: 'ready',
        workerId: this.workerId,
        serviceId: this.manifest.serviceId
      });
      this.#emit({
        type: 'heartbeat',
        telemetry: {
          schema: ULG2_MOTHRA_CAPSULE_TELEMETRY_SCHEMA,
          serviceId: this.manifest.serviceId,
          status: 'ready',
          domain: this.manifest.metadata?.domain || 'mpm'
        }
      });
      return;
    }
    if (message.type === 'submit-task') {
      const task = message.task || {};
      const capsuleInput = task.wireBytes || task.ulg2Capsule || task.capsule || task.payload;
      this.router.routeCapsule(capsuleInput, {
        domain: task.domain || this.manifest.metadata?.domain,
        peerCaps: task.peerCaps || this.options.peerCaps
      }).then((result) => {
        this.#emit({
          type: 'task-result',
          rootTaskId: task.rootTaskId,
          result
        });
      }).catch((error) => {
        this.#emit({
          type: 'task-error',
          rootTaskId: task.rootTaskId,
          error: error?.message || String(error)
        });
      });
      return;
    }
    if (message.type === 'close' || message.type === 'terminate') {
      this.closed = true;
    }
  }

  terminate() {
    this.closed = true;
  }

  #emit(data) {
    for (const listener of this.listeners.message) {
      listener({ data });
    }
  }
}

export function createUlg2MothraCapsuleHostFactory(options = {}) {
  return function createUlg2MothraCapsuleHost(manifest) {
    return new Ulg2MothraCapsuleServiceHost(manifest, options);
  };
}
