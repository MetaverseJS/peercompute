import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_MOTHRA_POLICY,
  MOTHRA_BLOCK_BITS,
  admitTile,
  caEdgeConductance,
  caMigrationPotential,
  caShouldMigrate,
  createMothraPolicyEngine,
  decodeMothraBlockMask,
  maxExpertsForPeer,
  scoreExpertEviction,
  selectBestPeer,
  sixGateCertCheck,
  upgradePromotionCheck
} from '../../src/peercompute/inference/mothraPolicy.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.resolve(__dirname, '../../src/peercompute');

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('createMothraPolicyEngine exposes one unified contract across canonical, *Raw, and mothra_wasm_* aliases', () => {
  const policy = createMothraPolicyEngine();
  assert.equal(policy.implementation, 'pure-js-auditable');
  assert.equal(policy.admitTile, policy.admitTileRaw);
  assert.equal(policy.admitTile, policy.mothra_wasm_admit_tile);
  assert.equal(policy.maxExpertsForPeer, policy.maxExpertsForPeerRaw);
  assert.equal(policy.maxExpertsForPeer, policy.mothra_wasm_max_experts_for_peer);
  assert.equal(policy.selectBestPeer, policy.selectBestPeerRaw);
  assert.equal(policy.selectBestPeer, policy.mothra_wasm_select_best_peer);
  assert.equal(policy.caEdgeConductance, policy.mothra_wasm_ca_edge_conductance);
  assert.equal(typeof policy.mothra_wasm_ca_migration_potential, 'function');
  assert.equal(typeof policy.mothra_wasm_ca_should_migrate, 'function');
  assert.equal(DEFAULT_MOTHRA_POLICY.implementation, 'pure-js-auditable');
});

test('admitTile, sixGateCertCheck, upgradePromotionCheck, and maxExpertsForPeer fail closed on invalid/NaN/Inf/overflow inputs', () => {
  // admitTile
  assert.equal(admitTile(100n, 100n, 1000n, 2000n, 500n), 0);
  assert.equal(admitTile(0n, 100n, 1000n, 2000n, 500n), 1);
  assert.equal(admitTile(100n, 0n, 1000n, 2000n, 500n), 1);
  assert.equal(admitTile(1200n, 100n, 1000n, 2000n, 500n), 32);
  assert.equal(admitTile(100n, 600n, 1000n, 2000n, 500n), 64);
  assert.equal(admitTile(1200n, 600n, 1000n, 2000n, 500n), 96);
  assert.deepEqual(decodeMothraBlockMask(96), [MOTHRA_BLOCK_BITS[32], MOTHRA_BLOCK_BITS[64]]);
  assert.deepEqual(decodeMothraBlockMask(0), []);

  // maxExpertsForPeer edge cases + u64 saturation clamp
  assert.equal(maxExpertsForPeer(0n, 256n, 64n, 8500), 0);
  assert.equal(maxExpertsForPeer(1024n, 0n, 64n, 8500), 0);
  assert.equal(maxExpertsForPeer(1024n, 256n, 0n, 8500), 0);
  assert.equal(maxExpertsForPeer(1024n, 256n, 64n, 0), 0);
  assert.equal(maxExpertsForPeer(1024n, 256n, 64n, 10001), 0);
  assert.equal(maxExpertsForPeer(1024n, 32n, 64n, 8500), 0);
  const huge = maxExpertsForPeer(0xffffffffffffffffn, 0xffffffffffffffffn, 1n, 10000);
  assert.equal(huge, 0x7fffffff);

  // upgradePromotionCheck fail-closed on NaN/Infinity and regressions
  assert.equal(upgradePromotionCheck(1, 1, 100, 100, 0.0, 0.95, 0.01), 0);
  assert.equal(upgradePromotionCheck(0, 1, 100, 100, 0.0, 0.95, 0.01), 2);
  assert.equal(upgradePromotionCheck(1, 0, 100, 100, 0.0, 0.95, 0.01), 4);
  assert.equal(upgradePromotionCheck(1, 1, 90, 100, 0.0, 0.95, 0.01), 8);
  assert.equal(upgradePromotionCheck(1, 1, 100, 100, 0.02, 0.95, 0.01), 16);
  assert.notEqual(upgradePromotionCheck(1, 1, Number.NaN, 100, 0.0, 0.95, 0.01), 0);
  assert.notEqual(upgradePromotionCheck(1, 1, 100, Number.NaN, 0.0, 0.95, 0.01), 0);
  assert.notEqual(upgradePromotionCheck(1, 1, 100, 100, Number.NaN, 0.95, 0.01), 0);
  assert.notEqual(upgradePromotionCheck(1, 1, Number.POSITIVE_INFINITY, 100, 0.0, 0.95, 0.01), 0);
  assert.notEqual(upgradePromotionCheck(1, 1, 100, 100, Number.NEGATIVE_INFINITY, 0.95, 0.01), 0);

  // sixGateCertCheck invalid gate counts (>16 or 0) or missing required gates fail closed
  assert.equal(sixGateCertCheck(0x3f, 0x3f, 6, 6, 0, 1), 1);
  assert.equal(sixGateCertCheck(0x3f, 0x3f, 6, 6, 0, 0), 0);
  assert.equal(sixGateCertCheck(0x3f, 0x3f, 0, 6, 0, 1), 0);
  assert.equal(sixGateCertCheck(0xffff, 0xffff, 17, 6, 0, 1), 0);
  assert.equal(sixGateCertCheck(0x3f, 0x1f, 6, 6, 0, 1), 0);
});

test('1,000-case deterministic fuzz on policy arithmetic, eviction ordering, and CA hysteresis guards', () => {
  const rng = mulberry32(20261202);
  const policy = createMothraPolicyEngine();
  const adversarial = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -0.0, 0.0, -1.0];

  for (let i = 0; i < 1000; i += 1) {
    const vram = BigInt(Math.floor(rng() * 64)) * 1024n * 1024n * 1024n;
    const maxBuf = BigInt(Math.floor(rng() * 1024)) * 1024n * 1024n;
    const expBytes = BigInt(Math.floor(rng() * 512)) * 1024n * 1024n;
    const bps = Math.floor(rng() * 11000);
    const slots = maxExpertsForPeer(vram, maxBuf, expBytes, bps);
    let expected = 0;
    if (vram > 0n && maxBuf > 0n && expBytes > 0n && bps > 0 && bps <= 10000 && expBytes <= maxBuf) {
      const raw = ((vram / 10000n) * BigInt(bps)) / expBytes;
      expected = raw > 0x7fffffffn ? 0x7fffffff : Number(raw);
    }
    assert.equal(slots, expected);

    const aOn = rng() < 0.7 ? 1 : 0;
    const bOn = rng() < 0.7 ? 1 : 0;
    const aRtt = Math.floor(rng() * 300);
    const bRtt = Math.floor(rng() * 300);
    const aQ = Math.floor(rng() * 20);
    const bQ = Math.floor(rng() * 20);
    const best = selectBestPeer(aOn, aRtt, aQ, bOn, bRtt, bQ);
    let refBest = 0;
    if (aOn && !bOn) refBest = 1;
    else if (!aOn && bOn) refBest = 2;
    else if (aOn && bOn) refBest = aRtt + aQ * 12 <= bRtt + bQ * 12 ? 1 : 2;
    assert.equal(best, refBest);

    // Eviction hierarchy: pinned > confirmed > speculative
    const hits = Math.floor(rng() * 500);
    const tick = Math.floor(rng() * 10000);
    const sSpec = scoreExpertEviction(hits, tick, 0, 1);
    const sConf = scoreExpertEviction(hits, tick, 0, 0);
    const sPin = scoreExpertEviction(hits, tick, 1, 0);
    assert.ok(sSpec < sConf && sConf < sPin);

    // CA conductance/potential/shouldMigrate parity with positional alias
    const pick = (max) =>
      i < 60 && rng() < 0.25 ? adversarial[Math.floor(rng() * adversarial.length)] : rng() * max;
    const tier = pick(1.2);
    const bw = pick(5000);
    const rtt = pick(250);
    const g = caEdgeConductance(tier, bw, rtt);
    assert.equal(g, policy.mothra_wasm_ca_edge_conductance(tier, bw, rtt));
    assert.ok(Number.isFinite(g) && g >= 0);

    const srcP = pick(1.5);
    const dstP = pick(1.5);
    const coact = pick(1.0);
    const srcG = pick(2000);
    const dstG = pick(2000);
    const slabMb = pick(128);
    const pot = caMigrationPotential({
      srcPressure: srcP,
      dstPressure: dstP,
      coactAffinity: coact,
      srcGravity: srcG,
      dstGravity: dstG,
      slabMb,
      bwMbps: bw
    });
    assert.equal(
      pot,
      policy.mothra_wasm_ca_migration_potential(srcP, dstP, coact, srcG, dstG, slabMb, bw, 1.5, 0.8, 0.6, 0.25)
    );
    assert.ok(Number.isFinite(pot));

    const ok = caShouldMigrate({
      potential: pot,
      dstOnline: 1,
      cooldownTicks: 0,
      slabBytes: 16 * 1024 * 1024,
      dstHeadroomBytes: 32 * 1024 * 1024,
      dstPressure: dstP,
      deltaPressure: 0.1
    });
    assert.equal(
      ok ? 1 : 0,
      policy.mothra_wasm_ca_should_migrate(
        pot,
        0.18,
        1,
        0,
        16n * 1024n * 1024n,
        32n * 1024n * 1024n,
        dstP,
        0.1,
        0.92
      )
    );
  }
});

test('all MoThRA, external-adapter, and core CA source files are 100% browser-safe (zero node:*, Buffer., or .wasm files)', () => {
  const files = [
    'networkManager/CellularAutomataPrimitives.js',
    'inference/mothraPolicy.js',
    'inference/mothraCellularAutomata.js',
    'inference/mothraTensorCorePool.js',
    'inference/mothraPeerBridge.js',
    'inference/mothraPeerRuntime.js',
    'inference/mothraWebGpuTransformer.js',
    'inference/mothraWebTransportWg.js',
    'inference/externalTaskAdapters.js'
  ];

  for (const rel of files) {
    const abs = path.join(srcRoot, rel);
    const src = fs.readFileSync(abs, 'utf8');
    const codeOnly = src
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:\\])\/\/.*$/gm, '$1');
    assert.doesNotMatch(codeOnly, /["']node:/, `${rel} must not import node:* builtins`);
    assert.doesNotMatch(codeOnly, /\bBuffer\./, `${rel} must not depend on Node Buffer`);
    assert.doesNotMatch(codeOnly, /(["'`])[^\r\n"'`]*\.wasm\1/, `${rel} must not embed .wasm file paths`);
  }

  // Confirm no sourceless policy wasm or vendored moonlab directory exists in src/peercompute/inference
  assert.equal(fs.existsSync(path.join(srcRoot, 'inference/wasm')), false);
  assert.equal(fs.existsSync(path.join(srcRoot, 'inference/moonlab')), false);
});
