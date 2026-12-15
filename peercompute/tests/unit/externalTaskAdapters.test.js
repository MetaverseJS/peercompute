import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXTERNAL_ADAPTER_ADMISSION_SCHEMA,
  createMothraTileAdmitter,
  registerExternalEshkolAdapter,
  registerExternalMoonlabAdapter
} from '../../src/peercompute/inference/externalTaskAdapters.js';

test('createMothraTileAdmitter fails closed on invalid sizes, VRAM overflow, WebGPU buffer overflow, and ResourceLeaseBroker pressure', () => {
  const admit = createMothraTileAdmitter({
    peerCaps: {
      declaredGpuBudgetBytes: 1024 * 1024,
      hostRamBudgetBytes: 4 * 1024 * 1024,
      maxBufferBytes: 512 * 1024
    },
    resourceLeaseBroker: {
      getPressureSnapshot: () => ({ availableMemoryMb: 0.75 })
    }
  });

  const ok = admit({ estimatedBytes: 256 * 1024, requiredBufferBytes: 256 * 1024 });
  assert.equal(ok.schema, EXTERNAL_ADAPTER_ADMISSION_SCHEMA);
  assert.equal(ok.admitted, true);
  assert.equal(ok.blockMask, 0);

  const badArg = admit({ estimatedBytes: 0 });
  assert.equal(badArg.admitted, false);
  assert.deepEqual(badArg.reasons, ['INVALID_ARG']);

  const bufOver = admit({ estimatedBytes: 600 * 1024, requiredBufferBytes: 600 * 1024 });
  assert.equal(bufOver.admitted, false);
  assert.ok(bufOver.reasons.includes('WEBGPU_BUFFER_EXCEEDED'));

  const brokerOver = admit({ estimatedBytes: 900 * 1024, requiredBufferBytes: 400 * 1024 });
  assert.equal(brokerOver.admitted, false);
  assert.ok(brokerOver.reasons.includes('RESOURCE_LEASE_MEMORY_EXCEEDED'));
});

test('registerExternalMoonlabAdapter and registerExternalEshkolAdapter wire external packages into PeerCompute without vendoring binaries', async () => {
  const registered = new Map();
  const mockRegister = (name, loader) => {
    registered.set(name, loader);
  };

  // Mock shape matching @tsotchkecorp/moonlab/peercompute (tsotchke/moonlab#51)
  const mockMoonlabAdapter = {
    registerMoonlabWithPeerCompute({ registerBuiltinTaskModule, admitTile, moduleName = 'moonlab:quantum-tile' }) {
      registerBuiltinTaskModule(moduleName, async () => async ({ payload }) => {
        const decision = admitTile({ estimatedBytes: 16 * (2 ** payload.numQubits) });
        if (!decision.admitted) throw new Error(`Denied: ${decision.reasons.join(',')}`);
        return { admitted: true, numQubits: payload.numQubits };
      });
      return moduleName;
    }
  };

  // Mock shape matching @tsotchkecorp/eshkol-wasm/peercompute (tsotchke/eshkol#1020)
  const mockEshkolAdapter = {
    registerEshkolWithPeerCompute({ registerBuiltinTaskModule, admitCapsule, moduleName = 'eshkol:wasm-capsule' }) {
      registerBuiltinTaskModule(moduleName, async () => async ({ payload }) => {
        const decision = admitCapsule({ wasmByteLength: payload.wasmByteLength, maxMemoryBytes: payload.maxMemoryBytes });
        if (!decision.admitted) throw new Error(`Denied: ${decision.reasons.join(',')}`);
        return { admitted: true, ok: true };
      });
      return moduleName;
    }
  };

  const peerCaps = {
    declaredGpuBudgetBytes: 64 * 1024,
    hostRamBudgetBytes: 256 * 1024,
    maxBufferBytes: 32 * 1024
  };

  const moonName = registerExternalMoonlabAdapter({
    adapter: mockMoonlabAdapter,
    registerBuiltinTaskModule: mockRegister,
    peerCaps
  });
  const eshkolName = registerExternalEshkolAdapter({
    adapter: mockEshkolAdapter,
    registerBuiltinTaskModule: mockRegister,
    peerCaps
  });

  assert.equal(moonName, 'moonlab:quantum-tile');
  assert.equal(eshkolName, 'eshkol:wasm-capsule');

  const moonHandler = await registered.get(moonName)();
  assert.deepEqual(await moonHandler({ payload: { numQubits: 4 } }), { admitted: true, numQubits: 4 });
  await assert.rejects(() => moonHandler({ payload: { numQubits: 20 } }), /VRAM_EXCEEDED/);

  const eshkolHandler = await registered.get(eshkolName)();
  assert.deepEqual(await eshkolHandler({ payload: { wasmByteLength: 4096, maxMemoryBytes: 16384 } }), {
    admitted: true,
    ok: true
  });
  await assert.rejects(
    () => eshkolHandler({ payload: { wasmByteLength: 4096, maxMemoryBytes: 512 * 1024 } }),
    /VRAM_EXCEEDED/
  );
});
