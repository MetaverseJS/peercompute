import test from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../../src/peercompute/core.js';
import * as inf from '../../src/peercompute/inference.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('Generic CA primitives are promoted to peercompute/core and work without importing inference/', () => {
  // 48-byte binary CA heartbeat codec from peercompute/core
  const frame = core.encodeCAHeartbeat({
    tick: 42,
    pressure: 0.375,
    gravity: 900.5,
    headroomBytes: 12 * 1024 * 1024 * 1024,
    hotResourceBitmask: 0x00ff00ffn,
    availableTickets: 6,
    pushSumWeight: 1.0,
    supernodeAnchor: true,
    staticSpine: true,
    online: true
  });
  assert.equal(frame.byteLength, core.CA_HEARTBEAT_BYTES);
  const dec = core.decodeCAHeartbeat(frame);
  assert.equal(dec.tick, 42);
  assert.ok(Math.abs(dec.pressure - 0.375) < 1e-6);
  assert.equal(dec.availableTickets, 6);
  assert.equal(dec.supernodeAnchor, true);
  assert.equal(dec.staticSpine, true);
  assert.equal(dec.hotResourceBitmask, 0x00ff00ffn);
  assert.equal(dec.hotExpertBitmask, 0x00ff00ffn);

  const tampered = frame.slice();
  tampered[10] ^= 0x01;
  assert.throws(() => core.decodeCAHeartbeat(tampered), /checksum/i);
  assert.throws(() => core.decodeCAHeartbeat(frame.subarray(0, 20)), /length/i);

  // Vivaldi + T-Man directly from peercompute/core
  const nodes = [
    { id: 'lanA-0', cluster: 0, coord: new core.VivaldiCoordinate({ x: 1, y: 0, z: 0 }) },
    { id: 'lanA-1', cluster: 0, coord: new core.VivaldiCoordinate({ x: 2, y: 1, z: 0 }) },
    { id: 'lanB-0', cluster: 1, coord: new core.VivaldiCoordinate({ x: 50, y: 0, z: 0 }) },
    { id: 'lanB-1', cluster: 1, coord: new core.VivaldiCoordinate({ x: 52, y: 1, z: 0 }) }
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
  assert.ok(nodes[0].coord.predictRtt(nodes[1].coord) < 15);
  assert.ok(nodes[0].coord.predictRtt(nodes[2].coord) > 50);

  const ranked = core.rankNeighborsTMan(nodes[0].coord, 0b1111n, [
    { peerId: 'wan-anchor', vivaldi: nodes[2].coord, gravity: 500, hotResourceBitmask: 0b0001n, online: true },
    { peerId: 'lan-anchor', vivaldi: nodes[1].coord, gravity: 500, hotResourceBitmask: 0b1111n, online: true }
  ]);
  assert.equal(ranked[0].peerId, 'lan-anchor');

  // SOS effective pressure from peercompute/core
  assert.ok(core.computeSosEffectivePressure(0.8, 0.4, 0.5) > 0.8);
  assert.equal(core.computeSosEffectivePressure(0.5, 0.5, 0.5), 0.5);
});

test('TOPLOC F_65521 proofs tolerate cross-GPU jitter, reject tampered rollouts, and enforce in commitDiLoCoOuterStep', () => {
  const rng = mulberry32(1337);
  const refAct = new Float32Array(1024);
  const honestMetalAct = new Float32Array(1024);
  const tamperedAct = new Float32Array(1024);
  for (let i = 0; i < 1024; i += 1) {
    const v = (rng() - 0.5) * 4.0;
    refAct[i] = v;
    honestMetalAct[i] = v + (rng() - 0.5) * 2e-3;
    tamperedAct[i] = (rng() - 0.5) * 4.0;
  }

  const refProof = inf.computeToplocProof(refAct, { topK: 32 });
  const honestProof = inf.computeToplocProof(honestMetalAct, { topK: 32 });
  const badProof = inf.computeToplocProof(tamperedAct, { topK: 32 });
  assert.equal(refProof.prime, inf.TOPLOC_PRIME);
  assert.equal(refProof.proofBytes, 64);

  const ok = inf.verifyToplocProof(honestProof, refProof);
  assert.equal(ok.valid, true);
  assert.ok(ok.matchRatio >= 0.9);
  assert.equal(inf.verifyToplocProof(badProof, refProof).valid, false);

  const nanAct = refAct.slice();
  nanAct[7] = Number.NaN;
  assert.throws(() => inf.computeToplocProof(nanAct), /non-finite/i);

  const pool = new inf.MothraTensorCorePool({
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
    pool.registerPeer({ peerId: id, declaredGpuBudgetBytes: 256 * 1024 * 1024, maxBufferBytes: 256 * 1024 * 1024, nowMs: now });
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
  assert.equal(receipt.committed, true);
  assert.equal(receipt.surviving_ranks, 3);
  assert.ok(receipt.dropped.some((d) => d.peerId === 'evil-browser' && d.reason === 'toploc_proof_failed'));
});

test('Sinkhorn-Knopp Optimal Transport, CHOCO-GOSSIP Streaming DiLoCo, and Yin-2018 Trimmed Mean sign-flip defense', () => {
  const expertDemands = [5, 5, 1, 1, 1, 1, 1, 1];
  const peerCapacities = [12, 3, 3, 2];
  const costMatrix = [];
  for (let e = 0; e < 8; e += 1) costMatrix.push(0.1, 0.4, 0.5, 0.9);
  const ot = inf.sinkhornOptimalTransportPlacement({ expertDemands, peerCapacities, costMatrix, epsilon: 0.05 });
  assert.equal(ot.assignments[0], 0);
  assert.equal(ot.assignments[1], 0);

  const coord = new inf.StreamingDilocoCoordinator({ totalParams: 64, numShards: 4, outerLr: 0.7, momentum: 0.9 });
  const globalW = new Float32Array(64).fill(1.0);
  const fullDelta = new Float32Array(64).map((_, i) => (i % 2 === 0 ? 0.05 : -0.02));
  for (let s = 0; s < 4; s += 1) {
    const pkt = coord.compressNextShard(fullDelta);
    const meanShard = new Float32Array(pkt.length);
    for (let i = 0; i < pkt.length; i += 1) {
      meanShard[i] = ((pkt.packed[i >>> 3] >>> (i & 7)) & 1) ? pkt.scale : -pkt.scale;
    }
    coord.applyStreamedShardUpdate(globalW, s, meanShard);
  }
  assert.equal(coord.shardsCompleted, 4);
  assert.ok(Math.abs(globalW[0] - 1.0) > 1e-3);

  // 5-peer sign-flip attack defeated automatically by Yin-2018 coordinate-wise trimmed mean
  const pool = new inf.MothraTensorCorePool({
    modelId: 'trim-test',
    sessionHash: 'trim-live',
    numLayers: 1,
    expertsPerLayer: 8,
    expertBytes: 16 * 1024 * 1024,
    dilocoConfig: { quorumFloor: 3, outerLr: 1.0, outerMomentum: 0.0 }
  });
  const now = 20000;
  for (const id of ['h1', 'h2', 'h3', 'h4', 'sign-flip-byz']) {
    pool.registerPeer({ peerId: id, declaredGpuBudgetBytes: 256 * 1024 * 1024, maxBufferBytes: 256 * 1024 * 1024, nowMs: now });
  }
  const theta = new Float32Array(16).fill(0.0);
  const honestD = new Float32Array(16).fill(0.1);
  const evilD = new Float32Array(16).fill(-0.1);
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
  assert.ok(Math.abs(theta[0] - 0.1) < 1e-5);
});

test('64-peer heterogeneous CA mesh: 2-phase tickets, gravity crystallization, Cilk work-stealing, and 1-tick vacuum self-healing', () => {
  const slab = 16 * 1024 * 1024;
  const v100 = new inf.MothraCellularAutomataEngine({
    peerId: 'supernode-v100',
    gravity: 1200,
    declaredGpuBudgetBytes: 24 * slab,
    slabBytes: slab,
    supernodeAnchor: true,
    staticSpine: true
  });

  // 2-phase reservation tickets bound concurrent migrations cleanly
  const ticketTarget = new inf.MothraCellularAutomataEngine({
    peerId: 'bounded-node',
    gravity: 1000,
    declaredGpuBudgetBytes: 3 * slab,
    slabBytes: slab
  });
  let granted = 0;
  for (let i = 0; i < 20; i += 1) {
    if (ticketTarget.requestReservationTicket(`b-${i}`, slab).granted) granted += 1;
  }
  assert.equal(granted, 3);

  const peers = [v100];
  for (let i = 0; i < 4; i += 1) {
    peers.push(
      new inf.MothraCellularAutomataEngine({
        peerId: `lan-mac-${i}`,
        gravity: 150,
        declaredGpuBudgetBytes: 12 * slab,
        slabBytes: slab,
        staticSpine: true
      })
    );
  }
  for (let i = 0; i < 59; i += 1) {
    const p = new inf.MothraCellularAutomataEngine({
      peerId: `browser-${i}`,
      gravity: 8,
      declaredGpuBudgetBytes: 4 * slab,
      slabBytes: slab
    });
    p.residentExperts.set(i % 16, { hits: 10, pinned: false, replicaCount: 1 });
    p.residentExperts.set((i + 1) % 16, { hits: 5, pinned: false, replicaCount: 1 });
    p.residentExperts.set((i + 2) % 16, { hits: 1, pinned: false, replicaCount: 1 });
    p.pinStaticPeer('supernode-v100', { bwMbps: 2500, rttMs: 1.5, linkTier: core.CA_LINK_TIER.WEBTRANSPORT_WG });
    peers.push(p);
  }

  let totalMigrations = 0;
  const now = 100000;
  for (let t = 0; t < 8; t += 1) {
    const hbs = peers.map((p) => ({ id: p.peerId, hb: p.exportHeartbeat() }));
    for (let i = 0; i < peers.length; i += 1) {
      for (let j = 0; j < 5; j += 1) {
        if (i !== j) {
          peers[i].observeNeighborHeartbeat(hbs[j].id, hbs[j].hb, { linkTier: core.CA_LINK_TIER.LAN_HOST, bwMbps: 1000, rttMs: 2.0 }, now + t * 1000);
        }
      }
    }
    // Byzantine garbage heartbeat rejected fail-closed
    assert.equal(peers[10].observeNeighborHeartbeat('evil-peer', new Uint8Array(48), {}, now), false);

    let tickMigrations = 0;
    for (const p of peers) {
      const step = p.evaluateLocalMigrationStep({ nowMs: now + t * 1000 });
      for (const m of step.migrations) {
        const dst = peers.find((x) => x.peerId === m.toPeer);
        const ticket = dst.requestReservationTicket(p.peerId, slab);
        if (ticket.granted && !dst.residentExperts.has(m.expertId)) {
          dst.residentExperts.set(m.expertId, { hits: 1, pinned: false, replicaCount: 1 });
          if (!m.eplbReplicate) p.residentExperts.delete(m.expertId);
          p.cooldownTicks = p.params.cooldownTicks;
          tickMigrations += 1;
          totalMigrations += 1;
        }
      }
    }
    if (tickMigrations === 0 && t >= 2) break;
  }

  assert.ok(v100.residentExperts.size >= 8);
  assert.ok(totalMigrations > 0 && totalMigrations < 200);

  const route = peers[12].routeTokenFastPath([...v100.residentExperts.keys()][0], now + 8000);
  assert.ok(route !== null);

  // 1-tick vacuum self-healing
  const healStep = peers[6].evaluateLocalMigrationStep({ nowMs: now + 20000 });
  assert.ok(healStep.healedOrphans.length >= 1);

  // Cilk work-stealing via peercompute/core helper
  const thief = new inf.MothraCellularAutomataEngine({ peerId: 'idle-anchor', gravity: 1000, declaredGpuBudgetBytes: 16 * slab, slabBytes: slab });
  thief.observeNeighborHeartbeat('browser-0', peers[5].exportHeartbeat(), { linkTier: core.CA_LINK_TIER.WEBTRANSPORT_WG, bwMbps: 1000, rttMs: 2.0 }, now);
  peers[5].residentExperts.set(9, { hits: 10, pinned: false, replicaCount: 1 });
  peers[5].residentExperts.set(10, { hits: 10, pinned: false, replicaCount: 1 });
  peers[5].residentExperts.set(11, { hits: 10, pinned: false, replicaCount: 1 });
  thief.observeNeighborHeartbeat('browser-0', peers[5].exportHeartbeat(), { linkTier: core.CA_LINK_TIER.WEBTRANSPORT_WG, bwMbps: 1000, rttMs: 2.0 }, now);
  const victim = core.selectWorkStealVictim(thief, { nowMs: now });
  assert.equal(victim?.victimPeerId, 'browser-0');
});

test('WebTransportWireGuardBridge QUIC datagrams, ordered RTCDataChannel fail-closed rejection, and transformer math', async () => {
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

  const badBridge = new inf.WebTransportWireGuardBridge({
    wgInterface: mockWg,
    remotePublicKeyHex: 'aa'.repeat(32),
    remoteOverlayIp: '100.64.0.2',
    fallbackDataChannel: { ordered: true }
  });
  await assert.rejects(() => badBridge.connect(), /unordered/i);

  const normed = inf.rmsNormF32(new Float32Array([3, 4]), new Float32Array([1, 1]), 0);
  const expectedNorm = Math.sqrt(25 / 2);
  assert.ok(Math.abs(normed[0] - 3 / expectedNorm) < 1e-5);
});
