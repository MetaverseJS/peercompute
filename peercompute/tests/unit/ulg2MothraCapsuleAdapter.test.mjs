import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ULG2_WORLD_SCHEMA,
  ULG2_WORLD_ABI_VERSION,
  ULG2_WORLD_ABI_FINGERPRINT,
  ULG2_MOTHRA_CAPSULE_RESULT_SCHEMA,
  Ulg2MothraCapsuleRouter,
  UlgDispatchServiceHost,
  admitUlg2CapsuleTile,
  createUlg2MothraServiceManifest,
  decodeUlgWorldV2Capsule,
  encodeUlgWorldV2Capsule,
  loadMothraPolicyWasmModule
} from '../../src/peercompute/index.js';
import { ULG2_MOTHRA_BLOCK_BITS } from '../../src/peercompute/serviceOrchestration/Ulg2MothraCapsuleAdapter.js';

test('ulg.world.v2 Protobuf wire round-trip and fail-closed tamper rejection', () => {
  const enc = encodeUlgWorldV2Capsule({
    step: 42,
    simTimeS: 0.0125,
    particleCount: 2,
    materialCount: 1,
    posX: [0.1, 0.2],
    posY: [0.3, 0.4],
    posZ: [0.5, 0.6],
    mass: [1.5, 2.5],
    temperature: [300.0, 350.0],
    materialId: [0, 0],
    metadata: { domain: 'mpm', slabId: 'slab-0' }
  });
  assert.equal(enc.schema, ULG2_WORLD_SCHEMA);
  assert.ok(enc.wireBytes.byteLength > 64);

  const dec = decodeUlgWorldV2Capsule(enc.wireBytes);
  assert.equal(dec.abiVersion, ULG2_WORLD_ABI_VERSION);
  assert.equal(dec.abiFingerprint, ULG2_WORLD_ABI_FINGERPRINT);
  assert.equal(dec.step, 42n);
  assert.equal(dec.particleCount, 2);
  assert.deepEqual(Array.from(dec.posX), [0.1, 0.2]);
  assert.equal(dec.metadata.domain, 'mpm');
  assert.equal(dec.envelopeSha256Hex, enc.envelopeSha256Hex);

  // Flip 1 byte inside envelope_sha256 -> MUST fail closed on cryptographic verification
  const tamperedDigest = Uint8Array.from(enc.wireBytes);
  tamperedDigest[tamperedDigest.length - 1] ^= 0x01;
  assert.throws(() => decodeUlgWorldV2Capsule(tamperedDigest), /envelope_sha256/);

  // Flip 1 byte inside payload (ABI fingerprint) -> MUST fail closed
  const tamperedPayload = Uint8Array.from(enc.wireBytes);
  tamperedPayload[10] ^= 0x01;
  assert.throws(() => decodeUlgWorldV2Capsule(tamperedPayload), /envelope_sha256|mismatch/);
});

test('Live mothra_portable_policy.wasm admission accepts valid slab and fails closed on VRAM overflow', async () => {
  const wasm = await loadMothraPolicyWasmModule();
  const ok = await admitUlg2CapsuleTile({
    requiredVramBytes: 64 * 1024 * 1024,
    requiredBufferBytes: 32 * 1024 * 1024,
    peerCaps: {
      vramBudgetBytes: 512 * 1024 * 1024,
      hostRamBudgetBytes: 2048 * 1024 * 1024,
      maxBufferBytes: 256 * 1024 * 1024
    },
    policyWasm: wasm
  });
  assert.equal(ok.admitted, true);
  assert.equal(ok.blockMask, 0);

  const denied = await admitUlg2CapsuleTile({
    requiredVramBytes: 1024 * 1024 * 1024,
    requiredBufferBytes: 512 * 1024 * 1024,
    peerCaps: {
      vramBudgetBytes: 256 * 1024 * 1024,
      hostRamBudgetBytes: 2048 * 1024 * 1024,
      maxBufferBytes: 128 * 1024 * 1024
    },
    policyWasm: wasm
  });
  assert.equal(denied.admitted, false);
  assert.notEqual(denied.blockMask, 0);
  assert.ok(denied.reasons.length >= 1);
});

test('Ulg2MothraCapsuleRouter executes local MoonLab Bell circuit and offloads >26q circuits', async () => {
  const router = new Ulg2MothraCapsuleRouter({ localMoonlabMaxQubits: 26 });

  const bellCapsule = encodeUlgWorldV2Capsule({
    step: 1,
    metadata: {
      domain: 'moonlab',
      numQubits: 2,
      gates: [
        { op: 'h', target: 0 },
        { op: 'cnot', control: 0, target: 1 }
      ]
    }
  });
  const localRes = await router.routeCapsule(bellCapsule.wireBytes);
  assert.equal(localRes.schema, ULG2_MOTHRA_CAPSULE_RESULT_SCHEMA);
  assert.equal(localRes.admitted, true);
  assert.equal(localRes.executionTarget, 'local-browser-wasm');
  assert.equal(localRes.execution.admitted, true);
  assert.ok(Math.abs(localRes.execution.probabilities[0] - 0.5) < 1e-6);
  assert.ok(Math.abs(localRes.execution.probabilities[3] - 0.5) < 1e-6);

  // 28-qubit dense statevector = 16 * 2^28 = 4 GiB -> cluster offload on high-VRAM peer
  const largeCapsule = encodeUlgWorldV2Capsule({
    step: 2,
    metadata: { domain: 'moonlab', numQubits: 28 }
  });
  const clusterRes = await router.routeCapsule(largeCapsule.wireBytes, {
    peerCaps: {
      vramBudgetBytes: 16 * 1024 * 1024 * 1024,
      hostRamBudgetBytes: 64 * 1024 * 1024 * 1024,
      maxBufferBytes: 8 * 1024 * 1024 * 1024
    }
  });
  assert.equal(clusterRes.admitted, true);
  assert.equal(clusterRes.executionTarget, 'cluster-mothra-offload');
});

test('UlgDispatchServiceHost compatibility shim routes ulg.world.v2 capsules through Ulg2MothraCapsuleServiceHost', async () => {
  const manifest = createUlg2MothraServiceManifest('mpm');
  const host = new UlgDispatchServiceHost(manifest);
  const events = [];
  host.addEventListener('message', (ev) => events.push(ev.data));
  host.postMessage({ type: 'init', workerId: 'w-ulg2', manifest });

  const cap = encodeUlgWorldV2Capsule({
    step: 7,
    particleCount: 4,
    posX: [0, 1, 2, 3],
    metadata: { domain: 'mpm', requiredVramBytes: 4 * 1024 * 1024 }
  });
  const resultPromise = new Promise((resolve, reject) => {
    host.addEventListener('message', (ev) => {
      if (ev.data.type === 'task-result') resolve(ev.data.result);
      if (ev.data.type === 'task-error') reject(new Error(ev.data.error));
    });
  });
  host.postMessage({
    type: 'submit-task',
    task: { rootTaskId: 'root-ulg2-1', wireBytes: cap.wireBytes, domain: 'mpm' }
  });
  const res = await resultPromise;
  assert.equal(res.schema, ULG2_MOTHRA_CAPSULE_RESULT_SCHEMA);
  assert.equal(res.admitted, true);
  assert.equal(res.execution.particleCount, 4);
  host.terminate();
});

test('CRIT-1 adversarial: trailing fields after field 21, duplicate field 21, unknown fields, and wrong wireType MUST fail closed', () => {
  const enc = encodeUlgWorldV2Capsule({
    step: 5,
    particleCount: 1,
    posX: [1.0],
    posY: [2.0],
    temperature: [300.0],
    metadata: { domain: 'mpm', requiredVramBytes: 1024 }
  });
  // Append forged field 5 (particle_count=999) AFTER envelope_sha256 (field 21)
  const trailingField5 = Uint8Array.from([0x28, 0xe7, 0x07]); // tag (5<<3)|0, varint 999
  const forged = new Uint8Array(enc.wireBytes.byteLength + trailingField5.byteLength);
  forged.set(enc.wireBytes, 0);
  forged.set(trailingField5, enc.wireBytes.byteLength);
  assert.throws(() => decodeUlgWorldV2Capsule(forged), /Trailing fields|field 21/);

  // Duplicate field 21 appended after field 21
  const dupEnv = new Uint8Array(enc.wireBytes.byteLength + 34);
  dupEnv.set(enc.wireBytes, 0);
  dupEnv[enc.wireBytes.byteLength] = (21 << 3) | 2;
  dupEnv[enc.wireBytes.byteLength + 1] = 32;
  assert.throws(() => decodeUlgWorldV2Capsule(dupEnv), /Trailing fields|field 21/);

  // Unknown field 99 prepended
  const unknownField = Uint8Array.from([0x98, 0x06, 0x01]); // field 99 varint 1
  const withUnknown = new Uint8Array(unknownField.byteLength + enc.wireBytes.byteLength);
  withUnknown.set(unknownField, 0);
  withUnknown.set(enc.wireBytes, unknownField.byteLength);
  assert.throws(() => decodeUlgWorldV2Capsule(withUnknown), /Unknown ulg\.world\.v2 protobuf field/);

  // Binary non-JSON materials_blob decodes cleanly without crashing JSON.parse
  const binBlob = Uint8Array.from([0x00, 0xff, 0xde, 0xad, 0xbe, 0xef]);
  const binCap = encodeUlgWorldV2Capsule({ step: 1, materialsBlob: binBlob });
  const binDec = decodeUlgWorldV2Capsule(binCap.wireBytes);
  assert.equal(binDec.metadata, null);
  assert.deepEqual(Array.from(binDec.materialsBlob), Array.from(binBlob));

  // Changing posY changes stateSha256 (not just posX!)
  const enc2 = encodeUlgWorldV2Capsule({
    step: 5,
    particleCount: 1,
    posX: [1.0],
    posY: [99.0],
    temperature: [300.0],
    metadata: { domain: 'mpm', requiredVramBytes: 1024 }
  });
  assert.notEqual(enc.stateSha256, enc2.stateSha256);
});

test('CRIT-2 adversarial: MoThRA WASM i64 wraparound (2**64+1024), NaN/Zero/negative/undefined fail closed & ULG2_MOTHRA_BLOCK_BITS exact', async () => {
  assert.deepEqual(ULG2_MOTHRA_BLOCK_BITS, {
    1: 'INVALID_ARG',
    2: 'TARGET_UNCERTIFIED',
    4: 'ROLLBACK_INVALID',
    8: 'TPS_REGRESSION',
    16: 'FORGETTING_BREACH',
    32: 'VRAM_EXCEEDED',
    64: 'WEBGPU_BUFFER_EXCEEDED'
  });

  const wasm = await loadMothraPolicyWasmModule();
  const goodCaps = {
    vramBudgetBytes: 512 * 1024 * 1024,
    hostRamBudgetBytes: 2048 * 1024 * 1024,
    maxBufferBytes: 256 * 1024 * 1024
  };
  for (const badSize of [2 ** 64 + 1024, Number.NaN, Number.POSITIVE_INFINITY, -10, 0, 'bad', undefined]) {
    const res = await admitUlg2CapsuleTile({
      requiredVramBytes: badSize,
      requiredBufferBytes: 1024,
      peerCaps: goodCaps,
      policyWasm: wasm
    });
    assert.equal(res.admitted, false, `expected fail-closed for requiredVramBytes=${String(badSize)}`);
    assert.equal(res.blockMask, 1);
    assert.deepEqual(res.reasons, ['INVALID_ARG']);
  }
  for (const badBudget of [2 ** 64 + 1024, Number.NaN, Number.POSITIVE_INFINITY, -1, 'bad', undefined]) {
    const res = await admitUlg2CapsuleTile({
      requiredVramBytes: 1024,
      requiredBufferBytes: 1024,
      peerCaps: { ...goodCaps, vramBudgetBytes: badBudget },
      policyWasm: wasm
    });
    assert.equal(res.admitted, false, `expected fail-closed for vramBudgetBytes=${String(badBudget)}`);
    assert.equal(res.blockMask, 1);
  }
});

test('LOW-16 peercompute host lifecycle: close/re-init and task.capsule/task.payload Uint8Array routing', async () => {
  const manifest = createUlg2MothraServiceManifest('mpm');
  const host = new UlgDispatchServiceHost(manifest);
  host.postMessage({ type: 'init', workerId: 'w-1', manifest });
  host.postMessage({ type: 'close' });
  assert.equal(host._ulg2Host.closed, true);
  // Re-init resets closed=false
  host.postMessage({ type: 'init', workerId: 'w-2', manifest });
  assert.equal(host._ulg2Host.closed, false);

  const cap = encodeUlgWorldV2Capsule({ step: 3, particleCount: 2, posX: [0, 1], metadata: { domain: 'mpm', requiredVramBytes: 1024 } });
  const resP = new Promise((resolve, reject) => {
    host.addEventListener('message', (ev) => {
      if (ev.data.type === 'task-result') resolve(ev.data.result);
      if (ev.data.type === 'task-error') reject(new Error(ev.data.error));
    });
  });
  host.postMessage({ type: 'submit-task', task: { rootTaskId: 'r-cap', capsule: cap.wireBytes, domain: 'mpm' } });
  const res = await resP;
  assert.equal(res.admitted, true);
  assert.equal(res.execution.particleCount, 2);
  host.terminate();
});
