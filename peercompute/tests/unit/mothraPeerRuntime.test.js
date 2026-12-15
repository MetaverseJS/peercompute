import test from 'node:test';
import assert from 'node:assert/strict';
import { MothraTensorCorePool, compressDeltaSignSGD } from '../../src/peercompute/inference/mothraTensorCorePool.js';
import {
  encodeDiLoCoDeltaPacket,
  encodeSignedMothraEnvelope,
  runLoRAInnerStepReference
} from '../../src/peercompute/inference/mothraPeerBridge.js';
import {
  InMemoryEncryptedPeerMesh,
  MOTHRA_DILOCO_PROTOCOL,
  MothraPeerRuntime,
  ReplayNonceGuard,
  WebGPUMothraExecutor,
  generatePeerSigningKeyPair,
  signWirePacketEd25519,
  verifyWirePacketEd25519
} from '../../src/peercompute/inference/mothraPeerRuntime.js';

function createMockWebGpuDevice() {
  const dispatchedEntries = [];
  const createdBuffers = [];
  let destroyedCount = 0;

  const createBuffer = ({ size, usage }) => {
    const data = new ArrayBuffer(size);
    const buf = {
      size,
      usage,
      _data: data,
      destroyed: false,
      async mapAsync() {},
      getMappedRange() {
        return data;
      },
      unmap() {},
      destroy() {
        if (!this.destroyed) {
          this.destroyed = true;
          destroyedCount += 1;
        }
      }
    };
    createdBuffers.push(buf);
    return buf;
  };

  return {
    dispatchedEntries,
    createdBuffers,
    get destroyedCount() {
      return destroyedCount;
    },
    createShaderModule({ code }) {
      return { code };
    },
    createComputePipeline({ compute }) {
      return {
        entryPoint: compute.entryPoint,
        getBindGroupLayout() {
          return { layoutOf: compute.entryPoint };
        }
      };
    },
    createBuffer,
    createBindGroup({ entries }) {
      return { entries };
    },
    createCommandEncoder() {
      const ops = [];
      return {
        beginComputePass() {
          let pipe = null;
          let bg = null;
          return {
            setPipeline(p) {
              pipe = p;
            },
            setBindGroup(_idx, group) {
              bg = group;
            },
            dispatchWorkgroups(wg) {
              ops.push({ kind: 'dispatch', entryPoint: pipe.entryPoint, wg, bg });
            },
            end() {}
          };
        },
        copyBufferToBuffer(src, srcOff, dst, dstOff, len) {
          ops.push({ kind: 'copy', src, srcOff, dst, dstOff, len });
        },
        finish() {
          return { ops };
        }
      };
    },
    queue: {
      writeBuffer(buf, offset, data) {
        const src = data instanceof ArrayBuffer
          ? new Uint8Array(data)
          : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
        new Uint8Array(buf._data, offset, src.byteLength).set(src);
      },
      submit(cmdBuffers) {
        for (const cb of cmdBuffers) {
          for (const op of cb.ops) {
            if (op.kind === 'dispatch') {
              dispatchedEntries.push(op.entryPoint);
              const byBinding = new Map(op.bg.entries.map((e) => [e.binding, e.resource.buffer]));
              const paramsDv = new DataView(byBinding.get(0)._data);
              const inDim = paramsDv.getUint32(0, true);
              const rank = paramsDv.getUint32(4, true);
              const outDim = paramsDv.getUint32(8, true);
              const lr = paramsDv.getFloat32(12, true);
              const xIn = new Float32Array(byBinding.get(1)._data, 0, inDim);
              const yTarget = new Float32Array(byBinding.get(2)._data, 0, outDim);
              const loraA = new Float32Array(byBinding.get(3)._data, 0, rank * inDim);
              const loraB = new Float32Array(byBinding.get(4)._data, 0, outDim * rank);
              const hiddenH = new Float32Array(byBinding.get(5)._data, 0, rank);
              const errOut = new Float32Array(byBinding.get(6)._data, 0, outDim);
              const gradH = new Float32Array(byBinding.get(7)._data, 0, rank);

              if (op.entryPoint === 'forward_a') {
                for (let r = 0; r < rank; r += 1) {
                  let acc = 0;
                  for (let i = 0; i < inDim; i += 1) acc += loraA[r * inDim + i] * xIn[i];
                  hiddenH[r] = acc;
                }
              } else if (op.entryPoint === 'forward_b') {
                for (let o = 0; o < outDim; o += 1) {
                  let pred = 0;
                  for (let r = 0; r < rank; r += 1) pred += loraB[o * rank + r] * hiddenH[r];
                  errOut[o] = pred - yTarget[o];
                }
              } else if (op.entryPoint === 'backward_grad_h_and_update_a') {
                const invOut = 2.0 / outDim;
                for (let r = 0; r < rank; r += 1) {
                  let gh = 0;
                  for (let o = 0; o < outDim; o += 1) gh += invOut * errOut[o] * loraB[o * rank + r];
                  gradH[r] = gh;
                  for (let i = 0; i < inDim; i += 1) loraA[r * inDim + i] -= lr * gh * xIn[i];
                }
              } else if (op.entryPoint === 'update_b') {
                const invOut = 2.0 / outDim;
                for (let o = 0; o < outDim; o += 1) {
                  const gOut = invOut * errOut[o];
                  for (let r = 0; r < rank; r += 1) loraB[o * rank + r] -= lr * gOut * hiddenH[r];
                }
              }
            } else if (op.kind === 'copy') {
              const src = new Uint8Array(op.src._data, op.srcOff, op.len);
              new Uint8Array(op.dst._data, op.dstOff, op.len).set(src);
            }
          }
        }
      },
      async onSubmittedWorkDone() {}
    }
  };
}

test('MothraPeerRuntime executes live multi-peer MoE activation dispatch, encrypted DiLoCo rounds, and wired Ed25519 + ReplayNonceGuard enforcement', async () => {
  const now = 1_700_000_000_000;
  const pool = new MothraTensorCorePool({
    modelId: 'native-geo-moe-live',
    sessionHash: 'session-live-v1',
    numLayers: 2,
    expertsPerLayer: 2,
    expertBytes: 32 * 1024 * 1024,
    replicationFactor: 2,
    dilocoConfig: { quorumFloor: 3, outerLr: 0.5, outerMomentum: 0.5 }
  });

  const peerIds = ['coord', 'w1', 'w2', 'w3'];
  const keyPairs = {};
  const peerPublicKeys = new Map();
  for (const id of peerIds) {
    keyPairs[id] = await generatePeerSigningKeyPair();
    peerPublicKeys.set(id, keyPairs[id].publicKey);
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
      localExpertHandler: (_shardId, xIn) => Float32Array.from(xIn, (v) => v * 2.0),
      signingKeyPair: keyPairs[id],
      peerPublicKeys,
      requireSignedPackets: true,
      requireReplayGuard: true
    });
    await runtimes[id].start();
  }

  // 1. Live signed & replay-guarded MoE activation dispatch across the encrypted mesh
  const act = await runtimes.coord.dispatchExpertActivation({
    layer: 0,
    expert: 0,
    xIn: new Float32Array([1.5, -2.0, 0.5, 4.0]),
    nowMs: now
  });
  assert.equal(act.fallbackLocal, false);
  assert.deepEqual(Array.from(act.output), [3.0, -4.0, 1.0, 8.0]);

  // 2. Live signed & replay-guarded 3-peer DiLoCo SignSGD delta transport -> coordinator commit
  const thetaGlobal = new Float32Array([1.0, 1.0, 1.0, 1.0]);
  for (const wid of ['w1', 'w2', 'w3']) {
    const sent = await runtimes[wid].sendDiLoCoDelta({
      coordinatorPeerId: 'coord',
      expertShardId: '0:0',
      innerStepsCompleted: 50,
      delta: new Float32Array([0.1, -0.1, 0.2, 0.1])
    });
    assert.equal(sent.epoch, 0);
    assert.equal(sent.nonce, 1);
  }
  const receipt = runtimes.coord.flushAndCommitDiLoCo(thetaGlobal, now);
  assert.equal(receipt.committed, true);
  assert.equal(receipt.surviving_ranks, 3);
  assert.ok(thetaGlobal[0] > 1.0);

  // 3. Replaying an already-seen (epoch=0, nonce=1) signed delta packet MUST be rejected by wired ReplayNonceGuard!
  const replayedInner = encodeDiLoCoDeltaPacket({
    peerId: 'w1',
    sessionHash: 'session-live-v1',
    expertShardId: '0:0',
    innerStepsCompleted: 50,
    compressedDelta: compressDeltaSignSGD(new Float32Array([0.1, 0.1, 0.1, 0.1])),
    epoch: 0,
    nonce: 1
  });
  const replayedSigned = encodeSignedMothraEnvelope({
    signerPeerId: 'w1',
    signatureBytes: await signWirePacketEd25519(keyPairs.w1.privateKey, replayedInner),
    innerFrameBytes: replayedInner
  });
  await assert.rejects(
    () => mesh.transportFor('w1', { encrypted: true }).send('coord', MOTHRA_DILOCO_PROTOCOL, replayedSigned),
    /Replay or stale/
  );

  // 4. Unsigned packet to a requireSignedPackets=true runtime MUST fail closed!
  const unsignedInner = encodeDiLoCoDeltaPacket({
    peerId: 'w1',
    sessionHash: 'session-live-v1',
    expertShardId: '0:0',
    innerStepsCompleted: 10,
    compressedDelta: compressDeltaSignSGD(new Float32Array([0.1, 0.1, 0.1, 0.1])),
    epoch: 1,
    nonce: 99
  });
  await assert.rejects(
    () => mesh.transportFor('w1', { encrypted: true }).send('coord', MOTHRA_DILOCO_PROTOCOL, unsignedInner),
    /Ed25519 signature required/
  );

  // 5. Wrong signing key (w2 signing as w1) MUST fail closed!
  const forgedSigned = encodeSignedMothraEnvelope({
    signerPeerId: 'w1',
    signatureBytes: await signWirePacketEd25519(keyPairs.w2.privateKey, unsignedInner),
    innerFrameBytes: unsignedInner
  });
  await assert.rejects(
    () => mesh.transportFor('w1', { encrypted: true }).send('coord', MOTHRA_DILOCO_PROTOCOL, forgedSigned),
    /Invalid Ed25519 signature/
  );

  // 6. Unencrypted transport MUST fail closed!
  const rogue = new MothraPeerRuntime({
    localPeerId: 'w1',
    pool,
    transport: mesh.transportFor('w1', { encrypted: false }),
    signingKeyPair: keyPairs.w1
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

test('WebGPUMothraExecutor reports cpu-reference honestly when not dispatching on GPU, and webgpu-executed with exact parity when GPU dispatches', async () => {
  const baseArgs = () => ({
    xIn: new Float32Array([1.0, 0.5, -0.5, 1.0]),
    yTarget: new Float32Array([1.0, -0.5, 0.25, 0.75]),
    loraA: new Float32Array([0.1, -0.1, 0.05, 0.1, -0.05, 0.1, 0.1, -0.05]),
    loraB: new Float32Array([0.1, 0.1, -0.1, 0.05, 0.05, -0.1, 0.1, 0.05]),
    inDim: 4,
    rank: 2,
    outDim: 4,
    lr: 0.05
  });

  // Case 1: No GPU device -> honest cpu-reference
  const cpuExec = new WebGPUMothraExecutor({ gpuDevice: null });
  const cpuArgs = baseArgs();
  const cpuRes = await cpuExec.executeLoRAInnerStep(cpuArgs);
  assert.equal(cpuRes.backend, 'cpu-reference');

  // Case 2: Minimal stub with only createShaderModule + queue.onSubmittedWorkDone (cannot dispatch compute!)
  // MUST NOT lie and claim webgpu-verified — MUST honestly report cpu-reference!
  const stubExec = new WebGPUMothraExecutor({
    gpuDevice: {
      createShaderModule: ({ code }) => ({ code }),
      queue: { onSubmittedWorkDone: async () => {} }
    }
  });
  const stubRes = await stubExec.executeLoRAInnerStep(baseArgs());
  assert.equal(stubRes.backend, 'cpu-reference');

  // Case 3: Full WebGPU device -> genuinely dispatches all 4 passes, cleans up buffers, matches reference bit-for-bit
  const mockGpu = createMockWebGpuDevice();
  const gpuExec = new WebGPUMothraExecutor({ gpuDevice: mockGpu });
  const gpuArgs = baseArgs();
  const gpuRes = await gpuExec.executeLoRAInnerStep(gpuArgs);
  assert.equal(gpuRes.backend, 'webgpu-executed');
  assert.deepEqual(mockGpu.dispatchedEntries, [
    'forward_a',
    'forward_b',
    'backward_grad_h_and_update_a',
    'update_b'
  ]);
  assert.equal(mockGpu.destroyedCount, mockGpu.createdBuffers.length);

  // Verify exact mathematical parity against pure Float32 reference
  const refArgs = baseArgs();
  const refRes = runLoRAInnerStepReference(refArgs);
  assert.ok(Math.abs(gpuRes.mse - refRes.mse) < 1e-6);
  for (let i = 0; i < refArgs.loraA.length; i += 1) {
    assert.ok(Math.abs(gpuArgs.loraA[i] - refArgs.loraA[i]) < 1e-6);
  }
  for (let i = 0; i < refArgs.loraB.length; i += 1) {
    assert.ok(Math.abs(gpuArgs.loraB[i] - refArgs.loraB[i]) < 1e-6);
  }
});

test('Ed25519 helpers and ReplayNonceGuard unit behavior', async () => {
  const kp = await generatePeerSigningKeyPair();
  const payload = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  const sig = await signWirePacketEd25519(kp.privateKey, payload);
  assert.equal(await verifyWirePacketEd25519(kp.publicKey, payload, sig), true);

  const tampered = payload.slice();
  tampered[0] ^= 0x01;
  assert.equal(await verifyWirePacketEd25519(kp.publicKey, tampered, sig), false);

  const guard = new ReplayNonceGuard();
  assert.equal(guard.admit('peer-1', 0, 1), true);
  assert.equal(guard.admit('peer-1', 0, 1), false);
  assert.equal(guard.admit('peer-1', 0, 2), true);
  assert.equal(guard.admit('peer-1', 1, 0), true);
  assert.equal(guard.admit('peer-1', 0, 99), false);
});
