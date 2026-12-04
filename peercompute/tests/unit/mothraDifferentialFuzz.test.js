import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MothraTensorCorePool,
  TC_DILOCO_COMPRESS,
  compressDeltaSignSGD,
  loadMothraPolicyWasm
} from '../../src/peercompute/inference/mothraTensorCorePool.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('1,000-case differential fuzz: compiled WASM policy core vs JS mathematical reference', async () => {
  const wasm = await loadMothraPolicyWasm();
  const rng = mulberry32(20261202);

  for (let i = 0; i < 1000; i += 1) {
    // 1. Differential max_experts_for_peer
    const vram = BigInt(Math.floor(rng() * 64)) * 1024n * 1024n * 1024n;
    const maxBuf = BigInt(Math.floor(rng() * 1024)) * 1024n * 1024n;
    const expBytes = BigInt(Math.floor(rng() * 512)) * 1024n * 1024n;
    const bps = Math.floor(rng() * 11000);

    const wasmSlots = wasm.maxExpertsForPeerRaw(vram, maxBuf, expBytes, bps);
    let refSlots = 0;
    if (vram > 0n && maxBuf > 0n && expBytes > 0n && bps > 0 && bps <= 10000 && expBytes <= maxBuf) {
      const usable = (vram / 10000n) * BigInt(bps);
      const raw = usable / expBytes;
      refSlots = raw > 0x7fffffffn ? 0x7fffffff : Number(raw);
    }
    assert.equal(wasmSlots, refSlots, `max_experts mismatch at i=${i}`);

    // 2. Differential select_best_peer
    const aOn = rng() < 0.7 ? 1 : 0;
    const bOn = rng() < 0.7 ? 1 : 0;
    const aRtt = Math.floor(rng() * 300);
    const bRtt = Math.floor(rng() * 300);
    const aQ = Math.floor(rng() * 20);
    const bQ = Math.floor(rng() * 20);
    const wasmBest = wasm.selectBestPeerRaw(aOn, aRtt, aQ, bOn, bRtt, bQ);
    let refBest = 0;
    if (aOn && !bOn) refBest = 1;
    else if (!aOn && bOn) refBest = 2;
    else if (aOn && bOn) refBest = aRtt + aQ * 12 <= bRtt + bQ * 12 ? 1 : 2;
    assert.equal(wasmBest, refBest, `select_best_peer mismatch at i=${i}`);

    // 3. Differential score_expert_eviction invariants (pinned > confirmed > speculative)
    const hits = Math.floor(rng() * 500);
    const tick = Math.floor(rng() * 10000);
    const scoreSpec = wasm.scoreExpertEvictionRaw(hits, tick, 0, 1);
    const scoreConf = wasm.scoreExpertEvictionRaw(hits, tick, 0, 0);
    const scorePin = wasm.scoreExpertEvictionRaw(hits, tick, 1, 0);
    assert.ok(BigInt.asUintN(64, scoreSpec) < BigInt.asUintN(64, scoreConf));
    assert.ok(BigInt.asUintN(64, scoreConf) < BigInt.asUintN(64, scorePin));
  }
});

test('200-round stochastic DiLoCo chaos fuzz: random churn, device loss, Byzantine attacks, strict invariants', async () => {
  const wasm = await loadMothraPolicyWasm();
  const rng = mulberry32(9912345);
  let now = 1_700_000_000_000;

  const pool = new MothraTensorCorePool(wasm, {
    modelId: 'chaos-geo-moe',
    modelFamily: 'native-geometric-qllm',
    sessionHash: 'chaos-v1',
    numLayers: 2,
    expertsPerLayer: 4,
    expertBytes: 32 * 1024 * 1024,
    replicationFactor: 2,
    dilocoConfig: { quorumFloor: 3, outerLr: 0.3, outerMomentum: 0.5, compress: TC_DILOCO_COMPRESS.SIGNSGD }
  });

  const peerIds = Array.from({ length: 12 }, (_, i) => `chaos-peer-${i}`);
  for (const id of peerIds) {
    pool.registerPeer({
      peerId: id,
      declaredGpuBudgetBytes: 4 * 1024 ** 3,
      maxBufferBytes: 256 * 1024 ** 2,
      lastHeartbeatMs: now
    });
  }

  const theta = new Float32Array(16).fill(1.0);
  let committedCount = 0;

  for (let round = 0; round < 200; round += 1) {
    now += 1000;
    const contribs = [];
    for (let p = 0; p < peerIds.length; p += 1) {
      const id = peerIds[p];
      // Random churn & visibility flips
      const online = rng() < 0.75;
      pool.setPeerStatus(id, { online, lastHeartbeatMs: now });
      pool.reportVisibilityChange(id, rng() < 0.9 ? 'visible' : 'hidden');
      if (!online) continue;

      const isByzantine = p >= 10 && rng() < 0.8;
      const isNaN = p === 9 && rng() < 0.3;
      const delta = new Float32Array(16);
      for (let k = 0; k < 16; k += 1) {
        if (isNaN) delta[k] = Number.NaN;
        else if (isByzantine) delta[k] = 5000.0 * (rng() - 0.5);
        else delta[k] = (rng() - 0.5) * 0.05;
      }
      contribs.push({
        peerId: id,
        sessionHash: rng() < 0.95 ? 'chaos-v1' : 'stale-v0',
        innerStepsCompleted: 10 + Math.floor(rng() * 50),
        delta
      });
    }

    const receipt = pool.commitDiLoCoOuterStep(theta, contribs, now);
    assert.equal(receipt.checkpoint_authority_promoted, false);
    if (receipt.committed) {
      committedCount += 1;
      assert.ok(receipt.surviving_ranks >= 3);
    }
    for (let k = 0; k < theta.length; k += 1) {
      assert.ok(Number.isFinite(theta[k]), `non-finite theta[${k}] at round ${round}`);
      assert.ok(Math.abs(theta[k]) < 50.0, `diverged theta[${k}]=${theta[k]} at round ${round}`);
    }
  }
  assert.ok(committedCount > 50, `expected >50 committed rounds under chaos, got ${committedCount}`);
});
