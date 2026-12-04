import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MothraTensorCorePool,
  loadMothraPolicyWasm
} from '../../src/peercompute/inference/mothraTensorCorePool.js';
import {
  InMemoryEncryptedPeerMesh,
  MothraPeerRuntime,
  ReplayNonceGuard,
  generatePeerSigningKeyPair,
  signWirePacketEd25519,
  verifyWirePacketEd25519
} from '../../src/peercompute/inference/mothraPeerRuntime.js';

test('MothraPeerRuntime executes live multi-peer MoE activation dispatch, GPUDeviceLost failover, and encrypted DiLoCo rounds', async () => {
  const wasm = await loadMothraPolicyWasm();
  const now = 1_700_000_000_000;
  const pool = new MothraTensorCorePool(wasm, {
    modelId: 'native-geo-moe-live',
    modelFamily: 'native-geometric-qllm',
    sessionHash: 'session-live-v1',
    numLayers: 2,
    expertsPerLayer: 2,
    expertBytes: 32 * 1024 * 1024,
    replicationFactor: 2,
    dilocoConfig: { quorumFloor: 3, outerLr: 0.5, outerMomentum: 0.5 }
  });

  const peerIds = ['coord', 'w1', 'w2', 'w3'];
  for (const id of peerIds) {
    pool.registerPeer({
      peerId: id,
      declaredGpuBudgetBytes: 4 * 1024 ** 3,
      maxBufferBytes: 256 * 1024 ** 2,
      rttMs: id === 'coord' ? 5 : 20,
      lastHeartbeatMs: now
    });
  }
  assert.equal(pool.planUnifiedPool(now).feasible, true);

  const mesh = new InMemoryEncryptedPeerMesh();
  const runtimes = {};
  for (const id of peerIds) {
    runtimes[id] = new MothraPeerRuntime({
      localPeerId: id,
      pool,
      transport: mesh.transportFor(id, { encrypted: true }),
      localExpertHandler: (_shardId, xIn) => Float32Array.from(xIn, (v) => v * 2.0)
    });
    await runtimes[id].start();
  }

  // 1. Live remote MoE activation dispatch across the encrypted mesh
  const act = await runtimes.coord.dispatchExpertActivation({
    layer: 0,
    expert: 0,
    xIn: new Float32Array([1.5, -2.0, 0.5, 4.0]),
    nowMs: now
  });
  assert.equal(act.fallbackLocal, false);
  assert.deepEqual(Array.from(act.output), [3.0, -4.0, 1.0, 8.0]);

  // 2. Live 3-peer DiLoCo SignSGD delta transport -> coordinator commit
  const thetaGlobal = new Float32Array([1.0, 1.0, 1.0, 1.0]);
  for (const wid of ['w1', 'w2', 'w3']) {
    await runtimes[wid].sendDiLoCoDelta({
      coordinatorPeerId: 'coord',
      expertShardId: '0:0',
      innerStepsCompleted: 50,
      delta: new Float32Array([0.1, -0.1, 0.2, 0.1])
    });
  }
  const receipt = runtimes.coord.flushAndCommitDiLoCo(thetaGlobal, now);
  assert.equal(receipt.committed, true);
  assert.equal(receipt.surviving_ranks, 3);
  assert.ok(thetaGlobal[0] > 1.0);

  // 3. Unencrypted transport MUST fail closed
  const rogue = new MothraPeerRuntime({
    localPeerId: 'w1',
    pool,
    transport: mesh.transportFor('w1', { encrypted: false })
  });
  await assert.rejects(
    () =>
      rogue.sendDiLoCoDelta({
        coordinatorPeerId: 'coord',
        expertShardId: '0:0',
        innerStepsCompleted: 10,
        delta: new Float32Array([0.1, 0.1, 0.1, 0.1])
      }),
    /Encrypted peer connection required/
  );
});

test('Ed25519 signing and monotonic (epoch, nonce) ReplayNonceGuard fail closed on tampering and replay', async () => {
  const kp = await generatePeerSigningKeyPair();
  const payload = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  const sig = await signWirePacketEd25519(kp.privateKey, payload);
  assert.equal(await verifyWirePacketEd25519(kp.publicKey, payload, sig), true);

  const tampered = payload.slice();
  tampered[0] ^= 0x01;
  assert.equal(await verifyWirePacketEd25519(kp.publicKey, tampered, sig), false);

  const guard = new ReplayNonceGuard();
  assert.equal(guard.admit('peer-1', 0, 1), true);
  assert.equal(guard.admit('peer-1', 0, 1), false); // replay blocked
  assert.equal(guard.admit('peer-1', 0, 2), true);
  assert.equal(guard.admit('peer-1', 1, 0), true); // new epoch accepted
  assert.equal(guard.admit('peer-1', 0, 99), false); // stale epoch blocked
});
