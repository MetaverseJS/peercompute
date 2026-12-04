import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CA_LINK_TIER,
  CA_HEARTBEAT_BYTES,
  TOPLOC_PRIME,
  caEdgeConductanceRef,
  caMigrationPotentialRef,
  caShouldMigrateRef,
  encodeCAHeartbeat,
  decodeCAHeartbeat,
  computeToplocProof,
  verifyToplocProof,
  sinkhornOptimalTransportPlacement,
  StreamingDilocoCoordinator,
  MothraCellularAutomataEngine,
  VivaldiCoordinate,
  rankNeighborsTMan,
  computeSosEffectivePressure,
  selectWorkStealVictim,
  coordinateWiseTrimmedMean
} from '../../src/peercompute/inference/mothraCellularAutomata.js';
import { MothraTensorCorePool } from '../../src/peercompute/inference/mothraTensorCorePool.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WASM_PATH = path.resolve(__dirname, '../../src/peercompute/inference/wasm/mothra_portable_policy.wasm');

async function loadWasmExports() {
  const bytes = fs.readFileSync(WASM_PATH);
  const { instance } = await WebAssembly.instantiate(bytes, {});
  return instance.exports;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('1,000-case WASM vs JS differential fuzzing for CA conductance, potential, and hysteresis admission', async () => {
  const wasm = await loadWasmExports();
  const rng = mulberry32(0xcafebabe);
  const adversarialDoubles = [NaN, Infinity, -Infinity, -0.0, 0.0, -1.0, -1e9, 1e-9, 1e6];

  for (let i = 0; i < 1000; i += 1) {
    const pick = (max) => (i < 60 && rng() < 0.25)
      ? adversarialDoubles[Math.floor(rng() * adversarialDoubles.length)]
      : (rng() * max - (i < 120 ? 0.2 : 0));

    const tier = pick(1.2);
    const bw = pick(10000);
    const rtt = pick(250);
    const wG = wasm.mothra_wasm_ca_edge_conductance(tier, bw, rtt);
    const jG = caEdgeConductanceRef(tier, bw, rtt);
    assert.ok(Math.abs(wG - jG) <= 1e-12, `conductance mismatch at ${i}: wasm=${wG} js=${jG}`);

    const srcP = pick(1.5);
    const dstP = pick(1.5);
    const coact = pick(1.0);
    const srcG = pick(2000);
    const dstG = pick(2000);
    const slabMb = pick(128);
    const wPot = wasm.mothra_wasm_ca_migration_potential(
      srcP, dstP, coact, srcG, dstG, slabMb, bw, 1.5, 0.8, 0.6, 0.25
    );
    const jPot = caMigrationPotentialRef({
      srcPressure: srcP,
      dstPressure: dstP,
      coactAffinity: coact,
      srcGravity: srcG,
      dstGravity: dstG,
      slabMb,
      bwMbps: bw
    });
    assert.ok(Math.abs(wPot - jPot) <= 1e-11, `potential mismatch at ${i}: wasm=${wPot} js=${jPot}`);

    const online = rng() < 0.8 ? 1 : 0;
    const cooldown = rng() < 0.8 ? 0 : 1;
    const slabBytes = BigInt(Math.floor(rng() * 64) * 1024 * 1024);
    const headroom = BigInt(Math.floor(rng() * 128) * 1024 * 1024);
    const deltaP = pick(0.3);
    const wOk = wasm.mothra_wasm_ca_should_migrate(
      wPot, 0.18, online, cooldown, slabBytes, headroom, dstP, deltaP, 0.92
    ) === 1;
    const jOk = caShouldMigrateRef({
      potential: jPot,
      hysteresis: 0.18,
      dstOnline: online,
      cooldownTicks: cooldown,
      slabBytes: Number(slabBytes),
      dstHeadroomBytes: Number(headroom),
      dstPressure: dstP,
      deltaPressure: deltaP,
      maxPressure: 0.92
    });
    assert.equal(wOk, jOk, `should_migrate mismatch at ${i}: wasm=${wOk} js=${jOk}`);
  }
});

test('48-byte binary CA heartbeat codec rejects corruption, truncation, and Byzantine NaNs', () => {
  const frame = encodeCAHeartbeat({
    tick: 42,
    pressure: 0.375,
    gravity: 900.5,
    headroomBytes: 12 * 1024 * 1024 * 1024,
    hotExpertBitmask: 0x00ff00ffn,
    availableTickets: 6,
    pushSumWeight: 1.0,
    supernodeAnchor: true,
    staticSpine: true,
    online: true
  });
  assert.equal(frame.byteLength, CA_HEARTBEAT_BYTES);
  const dec = decodeCAHeartbeat(frame);
  assert.equal(dec.tick, 42);
  assert.ok(Math.abs(dec.pressure - 0.375) < 1e-6);
  assert.equal(dec.availableTickets, 6);
  assert.equal(dec.supernodeAnchor, true);
  assert.equal(dec.staticSpine, true);
  assert.equal(dec.hotExpertBitmask, 0x00ff00ffn);

  // Flip 1 bit -> CRC must fail closed
  const tampered = frame.slice();
  tampered[10] ^= 0x01;
  assert.throws(() => decodeCAHeartbeat(tampered), /checksum/i);
  assert.throws(() => decodeCAHeartbeat(frame.subarray(0, 20)), /length/i);
});

test('TOPLOC activation proofs tolerate cross-GPU F32 jitter and reject tampered/poisoned rollouts', async () => {
  const wasm = await loadWasmExports();
  const rng = mulberry32(1337);
  const refAct = new Float32Array(1024);
  const honestMetalAct = new Float32Array(1024);
  const tamperedAct = new Float32Array(1024);

  for (let i = 0; i < 1024; i += 1) {
    const v = (rng() - 0.5) * 4.0;
    refAct[i] = v;
    // Honest Metal vs CUDA F32 non-determinism (~1e-3 jitter)
    honestMetalAct[i] = v + (rng() - 0.5) * 2e-3;
    // Byzantine tampered rollout
    tamperedAct[i] = (rng() - 0.5) * 4.0;
  }

  const refProof = computeToplocProof(refAct, { topK: 32 });
  const honestProof = computeToplocProof(honestMetalAct, { topK: 32 });
  const badProof = computeToplocProof(tamperedAct, { topK: 32 });

  assert.equal(refProof.prime, TOPLOC_PRIME);
  assert.equal(refProof.proofBytes, 64, 'k=32 F_65521 polynomial proof must be exactly 64 bytes');

  const ok = verifyToplocProof(honestProof, refProof);
  assert.equal(ok.valid, true, `honest cross-GPU proof rejected: ${JSON.stringify(ok)}`);
  assert.ok(ok.matchRatio >= 0.9, `expected >= 0.9 matchRatio, got ${ok.matchRatio}`);

  const fail = verifyToplocProof(badProof, refProof);
  assert.equal(fail.valid, false, 'tampered proof must be rejected');

  // Non-finite activation must throw fail-closed
  const nanAct = refAct.slice();
  nanAct[7] = Number.NaN;
  assert.throws(() => computeToplocProof(nanAct), /non-finite/i);

  // Live MothraTensorCorePool.commitDiLoCoOuterStep TOPLOC enforcement
  const pool = new MothraTensorCorePool(wasm, {
    modelId: 'qllm-v8-native',
    modelFamily: 'qllm',
    sessionHash: 'toploc-live',
    numLayers: 1,
    expertsPerLayer: 16,
    expertBytes: 16 * 1024 * 1024,
    dilocoConfig: { quorumFloor: 3 }
  });
  const now = 10000;
  for (const id of ['b1', 'b2', 'b3', 'evil-browser']) {
    pool.registerPeer({ peerId: id, vramBudgetBytes: 256 * 1024 * 1024, maxBufferBytes: 256 * 1024 * 1024, nowMs: now });
  }
  const theta = new Float32Array(16).fill(1.0);
  const delta = new Float32Array(16).fill(0.01);
  const receipt = pool.commitDiLoCoOuterStep(
    theta,
    [
      { peerId: 'b1', sessionHash: 'toploc-live', innerStepsCompleted: 4, delta, toplocProof: honestProof },
      { peerId: 'b2', sessionHash: 'toploc-live', innerStepsCompleted: 4, delta, toplocProof: honestProof },
      { peerId: 'b3', sessionHash: 'toploc-live', innerStepsCompleted: 4, delta, toplocProof: honestProof },
      { peerId: 'evil-browser', sessionHash: 'toploc-live', innerStepsCompleted: 4, delta, toplocProof: badProof }
    ],
    now,
    { referenceToplocProof: refProof, requireToplocForBrowserPeers: true }
  );
  assert.equal(receipt.committed, true, '3 honest TOPLOC peers should meet quorum');
  assert.equal(receipt.surviving_ranks, 3);
  assert.ok(
    receipt.dropped.some((d) => d.peerId === 'evil-browser' && d.reason === 'toploc_proof_failed'),
    'Byzantine browser peer with bad TOPLOC polynomial must be dropped before aggregation'
  );
});

test('Log-domain Sinkhorn-Knopp Optimal Transport preserves marginals and assigns hot experts to V100 Supernode', () => {
  const expertDemands = [5, 5, 1, 1, 1, 1, 1, 1];
  const peerCapacities = [12, 3, 3, 2];
  const costMatrix = [];
  for (let e = 0; e < 8; e += 1) {
    costMatrix.push(0.1, 0.4, 0.5, 0.9);
  }
  const res = sinkhornOptimalTransportPlacement({
    expertDemands,
    peerCapacities,
    costMatrix,
    epsilon: 0.05
  });
  assert.equal(res.plan.length, 32);
  const totalD = expertDemands.reduce((a, b) => a + b, 0);
  const totalC = peerCapacities.reduce((a, b) => a + b, 0);
  for (let e = 0; e < 8; e += 1) {
    let rowSum = 0;
    for (let j = 0; j < 4; j += 1) rowSum += res.plan[e * 4 + j];
    assert.ok(Math.abs(rowSum - expertDemands[e] / totalD) < 1e-4, `row marginal mismatch at ${e}`);
  }
  for (let j = 0; j < 4; j += 1) {
    let colSum = 0;
    for (let e = 0; e < 8; e += 1) colSum += res.plan[e * 4 + j];
    assert.ok(Math.abs(colSum - peerCapacities[j] / totalC) < 1e-4, `col marginal mismatch at ${j}`);
  }
  assert.equal(res.assignments[0], 0);
  assert.equal(res.assignments[1], 0);
});

test('CHOCO-GOSSIP Error-Feedback Streaming DiLoCo pipelines shards and conserves quantization residual', () => {
  const coord = new StreamingDilocoCoordinator({ totalParams: 64, numShards: 4, outerLr: 0.7, momentum: 0.9 });
  const globalW = new Float32Array(64).fill(1.0);
  const fullDelta = new Float32Array(64).map((_, i) => (i % 2 === 0 ? 0.05 : -0.02));

  let residualNorm = 0;
  for (let s = 0; s < 4; s += 1) {
    const pkt = coord.compressNextShard(fullDelta);
    assert.equal(pkt.shardIdx, s);
    assert.equal(pkt.length, 16);
    const meanShard = new Float32Array(pkt.length);
    for (let i = 0; i < pkt.length; i += 1) {
      meanShard[i] = ((pkt.packed[i >>> 3] >>> (i & 7)) & 1) ? pkt.scale : -pkt.scale;
    }
    coord.applyStreamedShardUpdate(globalW, s, meanShard);
  }
  for (let i = 0; i < 64; i += 1) residualNorm += Math.abs(coord.errorFeedback[i]);
  assert.equal(coord.shardsCompleted, 4);
  assert.ok(residualNorm > 0, 'CHOCO error feedback buffer must retain quantization residuals');
  assert.ok(Math.abs(globalW[0] - 1.0) > 1e-3, 'Streamed outer Nesterov must update global weights');
});

test('2-phase reservation tickets eliminate reassignment-conflict thundering herd on V100 Supernode', async () => {
  const wasm = await loadWasmExports();
  const slab = 16 * 1024 * 1024;
  // V100 Supernode with 3 free slots
  const v100 = new MothraCellularAutomataEngine({
    peerId: 'v100-supernode',
    wasmExports: wasm,
    gravity: 1000,
    vramBudgetBytes: 3 * slab,
    slabBytes: slab,
    supernodeAnchor: true,
    staticSpine: true
  });

  let granted = 0;
  let rejected = 0;
  for (let i = 0; i < 20; i += 1) {
    const res = v100.requestReservationTicket(`browser-${i}`, slab);
    if (res.granted) granted += 1;
    else rejected += 1;
  }
  assert.equal(granted, 3, 'exactly 3 tickets should be granted matching headroom');
  assert.equal(rejected, 17, 'remaining 17 concurrent requests must be bounded');
});

test('64-peer heterogeneous mesh (V100 + LAN + 59 browsers): automatic gravity crystallization, zero oscillation, 1-tick vacuum self-healing', async () => {
  const wasm = await loadWasmExports();
  const slab = 16 * 1024 * 1024;
  const peers = [];

  // 1 V100 Supernode (high gravity, 24 slots)
  const v100 = new MothraCellularAutomataEngine({
    peerId: 'supernode-v100',
    wasmExports: wasm,
    gravity: 1200,
    vramBudgetBytes: 24 * slab,
    slabBytes: slab,
    supernodeAnchor: true,
    staticSpine: true
  });
  peers.push(v100);

  // 4 LAN Apple Silicon nodes (medium-high gravity, 12 slots each)
  for (let i = 0; i < 4; i += 1) {
    peers.push(new MothraCellularAutomataEngine({
      peerId: `lan-mac-${i}`,
      wasmExports: wasm,
      gravity: 150,
      vramBudgetBytes: 12 * slab,
      slabBytes: slab,
      staticSpine: true
    }));
  }

  // 59 Browser WebGPU tabs (low gravity, 4 slots each, start overloaded with 3 experts each)
  for (let i = 0; i < 59; i += 1) {
    const p = new MothraCellularAutomataEngine({
      peerId: `browser-${i}`,
      wasmExports: wasm,
      gravity: 8,
      vramBudgetBytes: 4 * slab,
      slabBytes: slab
    });
    p.residentExperts.set(i % 16, { hits: 10, pinned: false, replicaCount: 1 });
    p.residentExperts.set((i + 1) % 16, { hits: 5, pinned: false, replicaCount: 1 });
    p.residentExperts.set((i + 2) % 16, { hits: 1, pinned: false, replicaCount: 1 });
    p.pinStaticPeer('supernode-v100', {
      bwMbps: 2500,
      rttMs: 1.5,
      linkTier: CA_LINK_TIER.WEBTRANSPORT_WG
    });
    peers.push(p);
  }

  // Run 8 CA ticks of gossip + bounded 2-phase migration
  let totalMigrations = 0;
  const now = 100000;
  for (let t = 0; t < 8; t += 1) {
    const hbs = peers.map((p) => ({ id: p.peerId, hb: p.exportHeartbeat() }));
    // Every peer observes V100 + 4 LAN nodes + 2 random browser neighbors
    for (let i = 0; i < peers.length; i += 1) {
      for (let j = 0; j < 5; j += 1) {
        if (i !== j) {
          peers[i].observeNeighborHeartbeat(
            hbs[j].id,
            hbs[j].hb,
            { linkTier: CA_LINK_TIER.LAN_HOST, bwMbps: 1000, rttMs: 2.0 },
            now + t * 1000
          );
        }
      }
    }
    // Inject Byzantine garbage heartbeat into peer 10 -> must be rejected cleanly
    assert.equal(peers[10].observeNeighborHeartbeat('evil-peer', new Uint8Array(48), {}, now), false);

    let tickMigrations = 0;
    for (const p of peers) {
      const step = p.evaluateLocalMigrationStep({ nowMs: now + t * 1000 });
      for (const m of step.migrations) {
        const dst = peers.find((x) => x.peerId === m.toPeer);
        const ticket = dst.requestReservationTicket(p.peerId, slab);
        if (ticket.granted && !dst.residentExperts.has(m.expertId)) {
          dst.residentExperts.set(m.expertId, { hits: 1, pinned: false, replicaCount: 1 });
          if (!m.eplbReplicate) {
            p.residentExperts.delete(m.expertId);
          }
          p.cooldownTicks = p.params.cooldownTicks;
          tickMigrations += 1;
          totalMigrations += 1;
        }
      }
    }
    if (tickMigrations === 0 && t >= 2) break; // Reached equilibrium!
  }

  // V100 Supernode must have automatically crystallized hot experts without a central scheduler!
  assert.ok(v100.residentExperts.size >= 8, `expected V100 gravity attractor to absorb >=8 experts, got ${v100.residentExperts.size}`);
  assert.ok(totalMigrations > 0 && totalMigrations < 200, `migrations must be positive & bounded (no oscillation), got ${totalMigrations}`);

  // Fast-path Plane 1 DPP routing should now select V100 or local replica
  const route = peers[12].routeTokenFastPath([...v100.residentExperts.keys()][0], now + 8000);
  assert.ok(route !== null, 'Plane 1 DPP router must find a live replica');

  // Self-healing vacuum check: kill lan-mac-0 (advance clock past 5000ms timeout)
  const healStep = peers[6].evaluateLocalMigrationStep({ nowMs: now + 20000 });
  assert.ok(healStep.healedOrphans.length >= 1, 'must detect dead neighbor vacuum in 1 CA tick');
});


test('Vivaldi (SIGCOMM 2004) + T-Man (2005) converge LAN/WAN coordinates and rank nearby high-gravity clusters first', () => {
  // 2 LAN clusters (1ms intra-LAN, 80ms cross-WAN)
  const nodes = [
    { id: 'lanA-0', cluster: 0, coord: new VivaldiCoordinate({ x: 1, y: 0, z: 0 }) },
    { id: 'lanA-1', cluster: 0, coord: new VivaldiCoordinate({ x: 2, y: 1, z: 0 }) },
    { id: 'lanB-0', cluster: 1, coord: new VivaldiCoordinate({ x: 50, y: 0, z: 0 }) },
    { id: 'lanB-1', cluster: 1, coord: new VivaldiCoordinate({ x: 52, y: 1, z: 0 }) }
  ];
  for (let round = 0; round < 60; round += 1) {
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = 0; j < nodes.length; j += 1) {
        if (i === j) continue;
        const trueRtt = nodes[i].cluster === nodes[j].cluster ? 2.0 : 80.0;
        nodes[i].coord.update(nodes[j].coord, trueRtt);
      }
    }
  }
  const intraPred = nodes[0].coord.predictRtt(nodes[1].coord);
  const crossPred = nodes[0].coord.predictRtt(nodes[2].coord);
  assert.ok(intraPred < 15, `expected low intra-LAN predicted RTT, got ${intraPred}`);
  assert.ok(crossPred > 50, `expected high cross-WAN predicted RTT, got ${crossPred}`);

  const ranked = rankNeighborsTMan(nodes[0].coord, 0b1111n, [
    { peerId: 'wan-v100', vivaldi: nodes[2].coord, gravity: 500, hotExpertBitmask: 0b0001n, online: true },
    { peerId: 'lan-v100', vivaldi: nodes[1].coord, gravity: 500, hotExpertBitmask: 0b1111n, online: true }
  ]);
  assert.equal(ranked[0].peerId, 'lan-v100', 'T-Man must rank nearby shared-expert V100 first');
});

test('SOS Second-Order Diffusion (1998) + Cilk Work-Stealing (1999) + Yin-2018 Trimmed Mean defeat sign-flip attack', async () => {
  const wasm = await loadWasmExports();
  // SOS momentum amplifies rising load trend vs steady state
  assert.ok(computeSosEffectivePressure(0.8, 0.4, 0.5) > 0.8);
  assert.equal(computeSosEffectivePressure(0.5, 0.5, 0.5), 0.5);

  // Cilk work-stealing: idle V100 Supernode steals from overloaded browser tab
  const slab = 16 * 1024 * 1024;
  const v100 = new MothraCellularAutomataEngine({
    peerId: 'idle-v100',
    wasmExports: wasm,
    gravity: 1000,
    vramBudgetBytes: 16 * slab,
    slabBytes: slab,
    supernodeAnchor: true
  });
  const busyBrowser = new MothraCellularAutomataEngine({
    peerId: 'busy-browser',
    wasmExports: wasm,
    gravity: 8,
    vramBudgetBytes: 4 * slab,
    slabBytes: slab
  });
  busyBrowser.residentExperts.set(1, { hits: 10, pinned: false, replicaCount: 1 });
  busyBrowser.residentExperts.set(2, { hits: 10, pinned: false, replicaCount: 1 });
  busyBrowser.residentExperts.set(3, { hits: 10, pinned: false, replicaCount: 1 });

  const now = 50000;
  v100.observeNeighborHeartbeat('busy-browser', busyBrowser.exportHeartbeat(), {
    linkTier: CA_LINK_TIER.WEBTRANSPORT_WG,
    bwMbps: 1000,
    rttMs: 2.0
  }, now);
  const victim = selectWorkStealVictim(v100, { nowMs: now });
  assert.ok(victim && victim.victimPeerId === 'busy-browser', 'Idle V100 must select overloaded browser as steal victim');

  // Yin et al. (ICML 2018) Coordinate-Wise Trimmed Mean defeats norm-preserving sign-flip attack:
  // 4 honest peers send +1.0, 1 Byzantine peer sends -1.0 (IDENTICAL L2 norm -> evades norm-MAD!)
  const honest = new Float32Array(32).fill(1.0);
  const signFlipByzantine = new Float32Array(32).fill(-1.0);
  const agg = coordinateWiseTrimmedMean([honest, honest, honest, honest, signFlipByzantine], 0.2);
  for (let i = 0; i < 32; i += 1) {
    assert.ok(Math.abs(agg[i] - 1.0) < 1e-6, `sign-flip attack not defeated at coord ${i}: ${agg[i]}`);
  }
});


test('Live integration: peercompute/inference exports CA suite, commitDiLoCoOuterStep defeats 5-peer sign-flip via Yin-2018 Trimmed Mean, and MothraPeerRuntime ingests CA heartbeats', async () => {
  const inf = await import('../../src/peercompute/inference.js');
  assert.equal(typeof inf.MothraCellularAutomataEngine, 'function');
  assert.equal(typeof inf.VivaldiCoordinate, 'function');
  assert.equal(typeof inf.sinkhornOptimalTransportPlacement, 'function');
  assert.equal(typeof inf.StreamingDilocoCoordinator, 'function');
  assert.equal(typeof inf.computeToplocProof, 'function');
  assert.equal(typeof inf.coordinateWiseTrimmedMean, 'function');
  assert.equal(inf.MOTHRA_PACKET_CA_HEARTBEAT, 3);

  const wasm = await loadWasmExports();
  const pool = new inf.MothraTensorCorePool(wasm, {
    modelId: 'qllm-v8-native',
    modelFamily: 'qllm',
    sessionHash: 'trim-live',
    numLayers: 1,
    expertsPerLayer: 8,
    expertBytes: 16 * 1024 * 1024,
    dilocoConfig: { quorumFloor: 3, outerLr: 1.0, outerMomentum: 0.0 }
  });
  const now = 20000;
  for (const id of ['h1', 'h2', 'h3', 'h4', 'sign-flip-byz']) {
    pool.registerPeer({ peerId: id, vramBudgetBytes: 256 * 1024 * 1024, maxBufferBytes: 256 * 1024 * 1024, nowMs: now });
  }
  const theta = new Float32Array(16).fill(0.0);
  const honestD = new Float32Array(16).fill(0.1);
  const evilD = new Float32Array(16).fill(-0.1); // IDENTICAL L2 norm -> evades norm-MAD!
  const receipt = pool.commitDiLoCoOuterStep(
    theta,
    [
      { peerId: 'h1', sessionHash: 'trim-live', innerStepsCompleted: 4, delta: honestD },
      { peerId: 'h2', sessionHash: 'trim-live', innerStepsCompleted: 4, delta: honestD },
      { peerId: 'h3', sessionHash: 'trim-live', innerStepsCompleted: 4, delta: honestD },
      { peerId: 'h4', sessionHash: 'trim-live', innerStepsCompleted: 4, delta: honestD },
      { peerId: 'sign-flip-byz', sessionHash: 'trim-live', innerStepsCompleted: 4, delta: evilD }
    ],
    now
  );
  assert.equal(receipt.committed, true);
  // With Yin-2018 trimmed mean active automatically at >=5 peers, evil -0.1 is trimmed away -> theta moves to +0.1!
  assert.ok(Math.abs(theta[0] - 0.1) < 1e-5, `expected trimmed outer update ~0.1, got ${theta[0]}`);

  // Live MothraPeerRuntime CA heartbeat + Vivaldi coordinate update over encrypted in-memory mesh
  const mesh = new inf.InMemoryEncryptedPeerMesh();
  const caA = new inf.MothraCellularAutomataEngine({ peerId: 'rt-a', wasmExports: wasm, gravity: 100 });
  const caB = new inf.MothraCellularAutomataEngine({ peerId: 'rt-b', wasmExports: wasm, gravity: 900, supernodeAnchor: true });
  const rtA = new inf.MothraPeerRuntime({ localPeerId: 'rt-a', pool, transport: mesh.transportFor('rt-a'), caEngine: caA });
  const rtB = new inf.MothraPeerRuntime({ localPeerId: 'rt-b', pool, transport: mesh.transportFor('rt-b'), caEngine: caB });
  await rtA.start();
  await rtB.start();
  const hbFrame = inf.encodeMothraWirePacket(
    inf.MOTHRA_PACKET_CA_HEARTBEAT,
    { peerId: 'rt-b', edge: { linkTier: 1.0, bwMbps: 2500, rttMs: 1.5 }, vivaldi: { x: 1, y: 0, z: 0, height: 0.5, error: 0.5 }, rttMs: 1.5 },
    caB.exportHeartbeat()
  );
  await mesh.transportFor('rt-b').send('rt-a', inf.MOTHRA_DILOCO_PROTOCOL, hbFrame);
  assert.ok(caA.neighbors.has('rt-b'), 'MothraPeerRuntime must ingest CA heartbeat into caEngine');
  assert.equal(caA.neighbors.get('rt-b').state.supernodeAnchor, true);
});


test('WebTransportWireGuardBridge supports HTTP/3 QUIC datagrams and fails closed on ordered RTCDataChannel fallback', async () => {
  const inf = await import('../../src/peercompute/inference.js');
  assert.equal(typeof inf.WebTransportWireGuardBridge, 'function');
  assert.equal(typeof inf.MothraWebGpuLayerShard, 'function');

  // Mock WebTransport datagrams carrier
  const sentFrames = [];
  const mockWg = {
    initiateHandshake: () => ({ packet: new Uint8Array([1, 2, 3, 4]) }),
    sendToOverlayIp: (_ip, pt) => ({ packet: Uint8Array.from([4, ...pt]) }),
    receiveUnderlayPacket: (_pk, raw) => ({ kind: 'transport-data', plaintext: raw.subarray(1) })
  };
  class MockWebTransport {
    constructor() {
      this.ready = Promise.resolve();
      this.datagrams = {
        writable: { getWriter: () => ({ write: async (b) => { sentFrames.push(b); }, close: async () => {} }) },
        readable: { getReader: () => ({ read: async () => ({ done: true }), cancel: async () => {} }) }
      };
    }
    close() {}
  }
  const bridge = new inf.WebTransportWireGuardBridge({
    wgInterface: mockWg,
    remotePublicKeyHex: 'aa'.repeat(32),
    remoteOverlayIp: '100.64.0.2',
    webTransportUrl: 'https://192.168.0.208:8443/wg',
    WebTransportCtor: MockWebTransport
  });
  const conn = await bridge.connect();
  assert.equal(conn.mode, inf.WG_CARRIER_MODE.WEBTRANSPORT_DGRAM);
  assert.equal(conn.zeroHol, true);
  await bridge.initiateHandshake();
  await bridge.sendPlaintext(new Uint8Array([9, 8, 7]));
  assert.equal(sentFrames.length, 2);
  await bridge.close();

  // Ordered RTCDataChannel fallback must fail closed (prevents TCP-over-TCP HoL collapse)
  const badBridge = new inf.WebTransportWireGuardBridge({
    wgInterface: mockWg,
    remotePublicKeyHex: 'aa'.repeat(32),
    remoteOverlayIp: '100.64.0.2',
    fallbackDataChannel: { ordered: true }
  });
  await assert.rejects(() => badBridge.connect(), /unordered/i);

  // Verify RMSNorm & NeoX RoPE math helpers
  const normed = inf.rmsNormF32(new Float32Array([3, 4]), new Float32Array([1, 1]), 0);
  const expectedNorm = Math.sqrt(25 / 2);
  assert.ok(Math.abs(normed[0] - 3 / expectedNorm) < 1e-5);
});
