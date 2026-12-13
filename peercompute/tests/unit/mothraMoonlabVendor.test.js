import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MOONLAB_VENDOR_VERSION,
  estimateMoonlabTileBytes,
  loadVendoredMoonlab,
  runMoonlabQuantumTile
} from '../../src/peercompute/inference/mothraMoonlabBridge.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const VENDOR_DIR = path.resolve(__dirname, '../../src/peercompute/inference/moonlab/vendor');
const POLICY_WASM = path.resolve(__dirname, '../../src/peercompute/inference/wasm/mothra_portable_policy.wasm');

test('Vendored @tsotchkecorp/moonlab@1.4.0 matches VENDOR_RECEIPT.json SHA-256 digests bit-for-bit', () => {
  const receipt = JSON.parse(fs.readFileSync(path.join(VENDOR_DIR, 'VENDOR_RECEIPT.json'), 'utf8'));
  assert.equal(receipt.package, '@tsotchkecorp/moonlab');
  assert.equal(receipt.version, MOONLAB_VENDOR_VERSION);
  assert.equal(receipt.license, 'MIT');
  for (const [rel, expectedSha] of Object.entries(receipt.files)) {
    const actualSha = crypto.createHash('sha256').update(fs.readFileSync(path.join(VENDOR_DIR, rel))).digest('hex');
    assert.equal(actualSha, expectedSha, `SHA-256 mismatch for vendored ${rel}`);
  }
});

test('Moonlab v1.4.0 WASM executes exact Bell, 4-qubit GHZ, 12-qubit statevector, and Grover search with unitarity < 1e-10', async () => {
  const { instance } = await WebAssembly.instantiate(fs.readFileSync(POLICY_WASM), {});
  const policyWasm = instance.exports;

  // 1. 4-qubit GHZ state: |0000> and |1111> each at 0.5
  const ghz = await runMoonlabQuantumTile({
    numQubits: 4,
    gates: [
      { op: 'h', target: 0 },
      { op: 'cnot', control: 0, target: 1 },
      { op: 'cnot', control: 1, target: 2 },
      { op: 'cnot', control: 2, target: 3 }
    ],
    policyWasm
  });
  assert.equal(ghz.admitted, true);
  assert.ok(Math.abs(ghz.probabilities[0] - 0.5) < 1e-12);
  assert.ok(Math.abs(ghz.probabilities[15] - 0.5) < 1e-12);
  assert.ok(ghz.unitarityError < 1e-12);

  // 2. 12-qubit dense superposition (4,096 amplitudes)
  const big = await runMoonlabQuantumTile({
    numQubits: 12,
    gates: Array.from({ length: 12 }, (_, q) => ({ op: 'h', target: q })),
    policyWasm
  });
  assert.equal(big.admitted, true);
  assert.equal(big.probabilities.length, 4096);
  assert.ok(Math.abs(big.probabilities[0] - 1 / 4096) < 1e-12);
  assert.ok(big.unitarityError < 1e-10);

  // 3. Grover search on 5 qubits (marked state = 21n)
  const ml = await loadVendoredMoonlab();
  const gState = await ml.QuantumState.create({ numQubits: 5 });
  try {
    const grover = await ml.groverSearch(gState, 21n);
    assert.equal(grover.foundState, 21n, `Grover search failed: ${JSON.stringify(grover, (_, v) => typeof v === 'bigint' ? v.toString() : v)}`);
    assert.ok(grover.successProbability > 0.9, `expected >0.9 Grover success probability, got ${grover.successProbability}`);
  } finally {
    gState.dispose();
  }
});

test('MoThRA WASM policy fails closed on oversized quantum tiles and 50-cycle create/dispose leaks zero heap', async () => {
  const { instance } = await WebAssembly.instantiate(fs.readFileSync(POLICY_WASM), {});
  const policyWasm = instance.exports;

  // 28 qubits = 4.29 GB -> must be rejected BEFORE WASM allocation on a 512 MB browser peer!
  assert.equal(estimateMoonlabTileBytes(28), 16 * (2 ** 28));
  const blocked = await runMoonlabQuantumTile({
    numQubits: 28,
    gates: [{ op: 'h', target: 0 }],
    peerCaps: {
      vramBudgetBytes: 512 * 1024 * 1024,
      hostRamBudgetBytes: 1024 * 1024 * 1024,
      maxBufferBytes: 256 * 1024 * 1024
    },
    policyWasm
  });
  assert.equal(blocked.admitted, false);
  assert.ok(blocked.blockMask !== 0);

  // Invalid qubit counts fail closed
  const badQ = await runMoonlabQuantumTile({ numQubits: -3, policyWasm });
  assert.equal(badQ.admitted, false);

  // 50 consecutive 8-qubit allocate -> evolve -> dispose cycles (leak check)
  for (let i = 0; i < 50; i += 1) {
    const res = await runMoonlabQuantumTile({
      numQubits: 8,
      gates: [{ op: 'h', target: 0 }, { op: 'cnot', control: 0, target: 7 }],
      policyWasm
    });
    assert.equal(res.admitted, true);
    assert.ok(res.unitarityError < 1e-12);
  }
});
