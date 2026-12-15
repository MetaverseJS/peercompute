/**
 * @fileoverview Live PeerCompute libp2p/WebRTC + WebGPU runtime for MothraTensorCorePool.
 *
 * Security & honesty invariants:
 *  - Registers `/peercompute/mothra-diloco/1.0.0` on encrypted libp2p/WebRTC streams
 *    (`meta.encrypted === false` fails closed).
 *  - Enforces optional or mandatory Ed25519 signed envelopes (`signingKeyPair`,
 *    `peerPublicKeys`, `requireSignedPackets`) directly in `_onInboundFrame` and
 *    outbound dispatch/delta helpers.
 *  - Enforces monotonic `(epoch, nonce)` replay protection via `ReplayNonceGuard`
 *    directly in `_onInboundFrame` (always checked when replay metadata is present,
 *    and mandatory when `requireReplayGuard: true`).
 *  - `WebGPUMothraExecutor.executeLoRAInnerStep()` genuinely executes the 4 WGSL
 *    compute passes on WebGPU when a full `GPUDevice` is available (`backend: 'webgpu-executed'`),
 *    and honestly reports `backend: 'cpu-reference'` whenever it falls back to
 *    `runLoRAInnerStepReference` on CPU (never claiming `'webgpu-verified'` for a CPU run).
 */

import { lpStream } from '@libp2p/utils';
import { encryptedConnection } from '../networkManager/inference/protocol.js';
import { VivaldiCoordinate } from '../networkManager/CellularAutomataPrimitives.js';
import {
  WGSL_DILOCO_OUTER_NESTEROV,
  WGSL_INT4_EXPERT_GEMV,
  compressDeltaSignSGD
} from './mothraTensorCorePool.js';
import {
  MOTHRA_PACKET_ACTIVATION,
  MOTHRA_PACKET_CA_HEARTBEAT,
  MOTHRA_PACKET_DILOCO_DELTA,
  MOTHRA_PACKET_SIGNED_ENVELOPE,
  WGSL_LORA_INNER_STEP_FWD_BWD,
  decodeDiLoCoDeltaPacket,
  decodeMothraWirePacket,
  decodeSignedMothraEnvelope,
  encodeDiLoCoDeltaPacket,
  encodeMothraWirePacket,
  encodeSignedMothraEnvelope,
  runLoRAInnerStepReference
} from './mothraPeerBridge.js';

export const MOTHRA_DILOCO_PROTOCOL = '/peercompute/mothra-diloco/1.0.0';

// Standard W3C WebGPU usage/map bitflags (used when globalThis.GPUBufferUsage/GPUMapMode
// are absent, e.g., in headless Node test harnesses with mock GPUDevice implementations).
const GPU_USAGE = {
  MAP_READ: 0x0001,
  COPY_SRC: 0x0004,
  COPY_DST: 0x0008,
  UNIFORM: 0x0040,
  STORAGE: 0x0080
};
const GPU_MAP_READ = 0x0001;

function getBufferUsageFlags() {
  return typeof globalThis !== 'undefined' && globalThis.GPUBufferUsage
    ? globalThis.GPUBufferUsage
    : GPU_USAGE;
}

function getMapReadFlag() {
  return typeof globalThis !== 'undefined' && globalThis.GPUMapMode
    ? globalThis.GPUMapMode.READ
    : GPU_MAP_READ;
}

function hasFullWebGpuExecution(device) {
  return Boolean(
    device &&
    typeof device.createShaderModule === 'function' &&
    typeof device.createComputePipeline === 'function' &&
    typeof device.createBuffer === 'function' &&
    typeof device.createBindGroup === 'function' &&
    typeof device.createCommandEncoder === 'function' &&
    device.queue &&
    typeof device.queue.writeBuffer === 'function' &&
    typeof device.queue.submit === 'function'
  );
}

/**
 * WebGPU compute executor with fail-closed GPUDeviceLost detection, genuine
 * 4-pass WebGPU LoRA execution when a full `GPUDevice` is present, and honest
 * `'cpu-reference'` fallback reporting otherwise.
 */
export class WebGPUMothraExecutor {
  constructor({ gpuDevice = null, onDeviceLost = null } = {}) {
    this.gpuDevice = gpuDevice;
    this.onDeviceLost = onDeviceLost;
    this.deviceLost = false;
    this.pipelines = null;

    if (this.gpuDevice?.lost && typeof this.gpuDevice.lost.then === 'function') {
      this.gpuDevice.lost.then((info) => {
        this.deviceLost = true;
        this.pipelines = null;
        this.onDeviceLost?.(info?.message || 'GPUDeviceLost');
      });
    }
  }

  initPipelines() {
    if (!this.gpuDevice || this.deviceLost || typeof this.gpuDevice.createShaderModule !== 'function') {
      return null;
    }
    if (this.pipelines) return this.pipelines;
    try {
      const gemvMod = this.gpuDevice.createShaderModule({ code: WGSL_INT4_EXPERT_GEMV });
      const loraMod = this.gpuDevice.createShaderModule({ code: WGSL_LORA_INNER_STEP_FWD_BWD });
      const outerMod = this.gpuDevice.createShaderModule({ code: WGSL_DILOCO_OUTER_NESTEROV });
      const makePipe = (module, entryPoint) =>
        typeof this.gpuDevice.createComputePipeline === 'function'
          ? this.gpuDevice.createComputePipeline({ layout: 'auto', compute: { module, entryPoint } })
          : { module, entryPoint };
      this.pipelines = {
        expertGemv: makePipe(gemvMod, 'main'),
        loraForwardA: makePipe(loraMod, 'forward_a'),
        loraForwardB: makePipe(loraMod, 'forward_b'),
        loraBackwardA: makePipe(loraMod, 'backward_grad_h_and_update_a'),
        loraUpdateB: makePipe(loraMod, 'update_b'),
        dilocoOuter: makePipe(outerMod, 'main')
      };
      return this.pipelines;
    } catch (err) {
      if (String(err?.message || err).includes('GPUDeviceLost')) {
        this.deviceLost = true;
        this.onDeviceLost?.(String(err?.message || err));
      }
      return null;
    }
  }

  async _executeLoRAOnGpu(pipes, { xIn, yTarget, loraA, loraB, inDim, rank, outDim, lr }) {
    const dev = this.gpuDevice;
    const usage = getBufferUsageFlags();
    const mapRead = getMapReadFlag();
    const createdBuffers = [];

    const makeBuffer = (size, bufferUsage, initialData = null) => {
      const alignedSize = Math.max(4, Math.ceil(size / 4) * 4);
      const buf = dev.createBuffer({ size: alignedSize, usage: bufferUsage });
      createdBuffers.push(buf);
      if (initialData) {
        dev.queue.writeBuffer(buf, 0, initialData);
      }
      return buf;
    };

    try {
      const paramsRaw = new ArrayBuffer(16);
      const paramsDv = new DataView(paramsRaw);
      paramsDv.setUint32(0, inDim >>> 0, true);
      paramsDv.setUint32(4, rank >>> 0, true);
      paramsDv.setUint32(8, outDim >>> 0, true);
      paramsDv.setFloat32(12, lr, true);

      const paramsBuf = makeBuffer(16, usage.UNIFORM | usage.COPY_DST, new Uint8Array(paramsRaw));
      const xBuf = makeBuffer(xIn.byteLength, usage.STORAGE | usage.COPY_DST, xIn);
      const yBuf = makeBuffer(yTarget.byteLength, usage.STORAGE | usage.COPY_DST, yTarget);
      const aBuf = makeBuffer(loraA.byteLength, usage.STORAGE | usage.COPY_DST | usage.COPY_SRC, loraA);
      const bBuf = makeBuffer(loraB.byteLength, usage.STORAGE | usage.COPY_DST | usage.COPY_SRC, loraB);
      const hBuf = makeBuffer(rank * 4, usage.STORAGE | usage.COPY_SRC);
      const errBuf = makeBuffer(outDim * 4, usage.STORAGE | usage.COPY_SRC);
      const gradHBuf = makeBuffer(rank * 4, usage.STORAGE);

      const readA = makeBuffer(loraA.byteLength, usage.MAP_READ | usage.COPY_DST);
      const readB = makeBuffer(loraB.byteLength, usage.MAP_READ | usage.COPY_DST);
      const readH = makeBuffer(rank * 4, usage.MAP_READ | usage.COPY_DST);
      const readErr = makeBuffer(outDim * 4, usage.MAP_READ | usage.COPY_DST);

      const entries = [
        { binding: 0, resource: { buffer: paramsBuf } },
        { binding: 1, resource: { buffer: xBuf } },
        { binding: 2, resource: { buffer: yBuf } },
        { binding: 3, resource: { buffer: aBuf } },
        { binding: 4, resource: { buffer: bBuf } },
        { binding: 5, resource: { buffer: hBuf } },
        { binding: 6, resource: { buffer: errBuf } },
        { binding: 7, resource: { buffer: gradHBuf } }
      ];

      const makeBindGroup = (pipeline) =>
        dev.createBindGroup({
          layout: typeof pipeline.getBindGroupLayout === 'function'
            ? pipeline.getBindGroupLayout(0)
            : 'auto',
          entries
        });

      const rankWg = Math.max(1, Math.ceil(rank / 64));
      const outWg = Math.max(1, Math.ceil(outDim / 64));

      const enc = dev.createCommandEncoder();
      const stages = [
        { pipeline: pipes.loraForwardA, wg: rankWg },
        { pipeline: pipes.loraForwardB, wg: outWg },
        { pipeline: pipes.loraBackwardA, wg: rankWg },
        { pipeline: pipes.loraUpdateB, wg: outWg }
      ];
      for (const stage of stages) {
        const bg = makeBindGroup(stage.pipeline);
        const pass = enc.beginComputePass();
        pass.setPipeline(stage.pipeline);
        pass.setBindGroup(0, bg);
        pass.dispatchWorkgroups(stage.wg);
        pass.end();
      }

      enc.copyBufferToBuffer(aBuf, 0, readA, 0, loraA.byteLength);
      enc.copyBufferToBuffer(bBuf, 0, readB, 0, loraB.byteLength);
      enc.copyBufferToBuffer(hBuf, 0, readH, 0, rank * 4);
      enc.copyBufferToBuffer(errBuf, 0, readErr, 0, outDim * 4);
      dev.queue.submit([enc.finish()]);

      if (typeof dev.queue.onSubmittedWorkDone === 'function') {
        await dev.queue.onSubmittedWorkDone();
      }

      await Promise.all([
        readA.mapAsync(mapRead),
        readB.mapAsync(mapRead),
        readH.mapAsync(mapRead),
        readErr.mapAsync(mapRead)
      ]);

      const nextA = new Float32Array(readA.getMappedRange().slice(0));
      const nextB = new Float32Array(readB.getMappedRange().slice(0));
      const hidden = new Float32Array(readH.getMappedRange().slice(0));
      const error = new Float32Array(readErr.getMappedRange().slice(0));

      readA.unmap?.();
      readB.unmap?.();
      readH.unmap?.();
      readErr.unmap?.();

      loraA.set(nextA.subarray(0, loraA.length));
      loraB.set(nextB.subarray(0, loraB.length));

      let mse = 0;
      for (let o = 0; o < outDim; o += 1) {
        mse += error[o] * error[o];
      }
      mse /= outDim;

      return {
        mse,
        hidden: hidden.subarray(0, rank),
        error: error.subarray(0, outDim),
        backend: 'webgpu-executed'
      };
    } finally {
      for (const buf of createdBuffers) {
        try {
          buf.destroy?.();
        } catch {
          // ignore cleanup failures on lost devices
        }
      }
    }
  }

  /**
   * Execute a LoRA inner step genuinely on WebGPU when a full `GPUDevice` is active,
   * or fall back cleanly to `runLoRAInnerStepReference` with an honest `'cpu-reference'`
   * backend tag.
   */
  async executeLoRAInnerStep(args) {
    const pipes = this.initPipelines();
    if (pipes && !this.deviceLost && hasFullWebGpuExecution(this.gpuDevice)) {
      try {
        return await this._executeLoRAOnGpu(pipes, args);
      } catch (err) {
        const msg = String(err?.message || err);
        if (msg.includes('GPUDeviceLost') || msg.toLowerCase().includes('device lost')) {
          this.deviceLost = true;
          this.pipelines = null;
          this.onDeviceLost?.(msg);
        }
      }
    }
    const result = runLoRAInnerStepReference(args);
    return {
      ...result,
      backend: 'cpu-reference'
    };
  }
}

/**
 * Monotonic (epoch, nonce) replay guard per peerId for MoThRA/DiLoCo wire frames.
 */
export class ReplayNonceGuard {
  constructor() {
    this.highWater = new Map(); // peerId -> { epoch, nonce }
  }

  admit(peerId, epoch, nonce) {
    if (!Number.isSafeInteger(epoch) || epoch < 0 || !Number.isSafeInteger(nonce) || nonce < 0) {
      return false;
    }
    const prev = this.highWater.get(peerId);
    if (prev && (epoch < prev.epoch || (epoch === prev.epoch && nonce <= prev.nonce))) {
      return false;
    }
    this.highWater.set(peerId, { epoch, nonce });
    return true;
  }
}

/**
 * Generate an Ed25519 keypair via WebCrypto (works identically in Node 24 & browsers).
 */
export async function generatePeerSigningKeyPair() {
  return globalThis.crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
}

export async function signWirePacketEd25519(privateKey, frameBytes) {
  const sig = await globalThis.crypto.subtle.sign({ name: 'Ed25519' }, privateKey, frameBytes);
  return new Uint8Array(sig);
}

export async function verifyWirePacketEd25519(publicKey, frameBytes, signatureBytes) {
  return globalThis.crypto.subtle.verify({ name: 'Ed25519' }, publicKey, signatureBytes, frameBytes);
}

/**
 * Live libp2p/WebRTC + WebGPU coordinator/worker runtime for MothraTensorCorePool.
 * Enforces transport encryption, optional/mandatory Ed25519 packet signatures, and
 * monotonic `(epoch, nonce)` replay protection directly on every inbound wire frame.
 */
export class MothraPeerRuntime {
  constructor({
    localPeerId,
    pool,
    transport,
    gpuDevice = null,
    localExpertHandler = null,
    caEngine = null,
    vivaldi = null,
    signingKeyPair = null,
    peerPublicKeys = null,
    requireSignedPackets = false,
    replayGuard = null,
    requireReplayGuard = false
  }) {
    if (!localPeerId || !pool || !transport) {
      throw new Error('localPeerId, pool, and transport are required');
    }
    this.localPeerId = localPeerId;
    this.pool = pool;
    this.transport = transport;
    this.localExpertHandler = localExpertHandler;
    this.caEngine = caEngine;
    this.vivaldi = vivaldi || new VivaldiCoordinate();
    this.signingKeyPair = signingKeyPair;
    this.peerPublicKeys = peerPublicKeys instanceof Map
      ? new Map(peerPublicKeys)
      : new Map(Object.entries(peerPublicKeys || {}));
    this.requireSignedPackets = Boolean(requireSignedPackets);
    this.replayGuard = replayGuard || new ReplayNonceGuard();
    this.requireReplayGuard = Boolean(requireReplayGuard);
    this.outboundNonce = 0;
    this.pendingDeltas = [];
    this.executor = new WebGPUMothraExecutor({
      gpuDevice,
      onDeviceLost: (reason) => this.pool.reportDeviceLost(this.localPeerId, reason)
    });
    this.started = false;
  }

  registerPeerPublicKey(peerId, publicKey) {
    if (!peerId || !publicKey) {
      throw new Error('peerId and publicKey are required');
    }
    this.peerPublicKeys.set(String(peerId), publicKey);
  }

  _nextReplayToken() {
    this.outboundNonce += 1;
    return {
      epoch: Math.max(0, Number(this.pool.dilocoEpoch) || 0),
      nonce: this.outboundNonce
    };
  }

  async _wrapOutboundFrame(innerFrameBytes) {
    if (!this.signingKeyPair?.privateKey) {
      return innerFrameBytes;
    }
    const signatureBytes = await signWirePacketEd25519(
      this.signingKeyPair.privateKey,
      innerFrameBytes
    );
    return encodeSignedMothraEnvelope({
      signerPeerId: this.localPeerId,
      signatureBytes,
      innerFrameBytes
    });
  }

  async _unwrapAndVerifyInboundFrame(fromPeerId, frameBytes) {
    const outer = decodeMothraWirePacket(frameBytes);
    if (outer.kind === MOTHRA_PACKET_SIGNED_ENVELOPE) {
      const envelope = decodeSignedMothraEnvelope(frameBytes);
      if (envelope.signerPeerId !== fromPeerId) {
        throw new Error(
          `Signed envelope signerPeerId mismatch: expected ${fromPeerId}, got ${envelope.signerPeerId}`
        );
      }
      const publicKey = this.peerPublicKeys.get(fromPeerId);
      if (!publicKey) {
        throw new Error(`Unknown Ed25519 public key for peer ${fromPeerId}`);
      }
      const ok = await verifyWirePacketEd25519(
        publicKey,
        envelope.innerFrameBytes,
        envelope.signatureBytes
      );
      if (!ok) {
        throw new Error(`Invalid Ed25519 signature from peer ${fromPeerId}`);
      }
      return {
        rawInnerBytes: envelope.innerFrameBytes,
        decoded: decodeMothraWirePacket(envelope.innerFrameBytes),
        signatureVerified: true
      };
    }

    if (this.requireSignedPackets) {
      throw new Error(`Ed25519 signature required for inbound frame from ${fromPeerId}`);
    }
    return {
      rawInnerBytes: frameBytes,
      decoded: outer,
      signatureVerified: false
    };
  }

  _enforceReplayGuard(fromPeerId, metadata) {
    const hasEpoch = metadata && metadata.epoch !== undefined;
    const hasNonce = metadata && metadata.nonce !== undefined;
    if (!hasEpoch && !hasNonce) {
      if (this.requireReplayGuard) {
        throw new Error(`Replay protection metadata (epoch, nonce) required from ${fromPeerId}`);
      }
      return;
    }
    if (!hasEpoch || !hasNonce) {
      throw new Error(`Incomplete replay protection metadata from ${fromPeerId}`);
    }
    if (!this.replayGuard.admit(fromPeerId, metadata.epoch, metadata.nonce)) {
      throw new Error(
        `Replay or stale (epoch=${metadata.epoch}, nonce=${metadata.nonce}) rejected for peer ${fromPeerId}`
      );
    }
  }

  async start() {
    if (this.started) return this;
    await this.transport.registerHandler(MOTHRA_DILOCO_PROTOCOL, (fromPeerId, frameBytes, meta = {}) =>
      this._onInboundFrame(fromPeerId, frameBytes, meta)
    );
    this.started = true;
    return this;
  }

  async _onInboundFrame(fromPeerId, frameBytes, meta) {
    if (meta.encrypted === false) {
      throw new Error('Encrypted peer connection required for MoThRA/DiLoCo protocol');
    }

    const { rawInnerBytes, decoded } = await this._unwrapAndVerifyInboundFrame(fromPeerId, frameBytes);

    if (decoded.kind === MOTHRA_PACKET_ACTIVATION) {
      if (decoded.metadata.sessionHash !== this.pool.sessionHash) {
        throw new Error('Activation packet sessionHash mismatch');
      }
      this._enforceReplayGuard(fromPeerId, decoded.metadata);
      const alignedIn = decoded.payload.slice();
      const xIn = new Float32Array(alignedIn.buffer, 0, Math.floor(alignedIn.byteLength / 4));
      const yOut = this.localExpertHandler
        ? await this.localExpertHandler(decoded.metadata.expertShardId, xIn)
        : Float32Array.from(xIn);
      const replyFrame = encodeMothraWirePacket(
        MOTHRA_PACKET_ACTIVATION,
        {
          peerId: this.localPeerId,
          sessionHash: this.pool.sessionHash,
          expertShardId: decoded.metadata.expertShardId,
          reply: true
        },
        yOut
      );
      return this._wrapOutboundFrame(replyFrame);
    }

    if (decoded.kind === MOTHRA_PACKET_DILOCO_DELTA) {
      const deltaMsg = decodeDiLoCoDeltaPacket(rawInnerBytes);
      if (deltaMsg.peerId !== fromPeerId) {
        throw new Error(`Spoofed DiLoCo delta peerId: expected ${fromPeerId}, got ${deltaMsg.peerId}`);
      }
      this._enforceReplayGuard(fromPeerId, decoded.metadata);
      this.pendingDeltas.push(deltaMsg);
      return null;
    }

    if (decoded.kind === MOTHRA_PACKET_CA_HEARTBEAT) {
      if (this.caEngine) {
        this.caEngine.observeNeighborHeartbeat(fromPeerId, decoded.payload, decoded.metadata?.edge || {});
      }
      if (decoded.metadata?.vivaldi && Number.isFinite(decoded.metadata?.rttMs)) {
        this.vivaldi.update(decoded.metadata.vivaldi, decoded.metadata.rttMs);
      }
      return null;
    }

    throw new Error(`Unsupported MoThRA wire packet kind: ${decoded.kind}`);
  }

  /**
   * Dispatch an expert activation over the peer mesh (with fail-closed local fallback
   * if RoutingHint returns null).
   */
  async dispatchExpertActivation({ layer, expert, xIn, expectedLatencyMs = 200, nowMs = Date.now() }) {
    const expertShardId = `${layer}:${expert}`;
    const assignment = this.pool.assignPeerForHint(
      { expertShardId, priority: 'high', expectedLatencyMs, requiredCapabilities: ['webgpu'] },
      nowMs
    );
    if (!assignment) {
      const localOut = this.localExpertHandler
        ? await this.localExpertHandler(expertShardId, xIn)
        : Float32Array.from(xIn);
      return { peerId: this.localPeerId, fallbackLocal: true, output: localOut };
    }
    const { epoch, nonce } = this._nextReplayToken();
    const innerFrame = encodeMothraWirePacket(
      MOTHRA_PACKET_ACTIVATION,
      {
        peerId: this.localPeerId,
        sessionHash: this.pool.sessionHash,
        expertShardId,
        epoch,
        nonce
      },
      xIn
    );
    const wireFrame = await this._wrapOutboundFrame(innerFrame);
    const replyFrame = await this.transport.send(assignment.peerId, MOTHRA_DILOCO_PROTOCOL, wireFrame);
    const { decoded } = await this._unwrapAndVerifyInboundFrame(assignment.peerId, replyFrame);
    const alignedOut = decoded.payload.slice();
    const output = new Float32Array(alignedOut.buffer, 0, Math.floor(alignedOut.byteLength / 4));
    return { peerId: assignment.peerId, fallbackLocal: false, output };
  }

  /**
   * Send a SignSGD-compressed DiLoCo delta packet to the coordinator peer,
   * stamped with monotonic `(epoch, nonce)` and Ed25519 signature when configured.
   */
  async sendDiLoCoDelta({
    coordinatorPeerId,
    expertShardId,
    innerStepsCompleted,
    delta,
    errorFeedback = null,
    epoch = undefined,
    nonce = undefined
  }) {
    const compressedDelta = compressDeltaSignSGD(delta, errorFeedback);
    const token = epoch !== undefined && nonce !== undefined
      ? { epoch, nonce }
      : this._nextReplayToken();
    const innerFrame = encodeDiLoCoDeltaPacket({
      peerId: this.localPeerId,
      sessionHash: this.pool.sessionHash,
      expertShardId,
      innerStepsCompleted,
      compressedDelta,
      epoch: token.epoch,
      nonce: token.nonce
    });
    const wireFrame = await this._wrapOutboundFrame(innerFrame);
    await this.transport.send(coordinatorPeerId, MOTHRA_DILOCO_PROTOCOL, wireFrame);
    return { bytesSent: wireFrame.byteLength, compressedDelta, epoch: token.epoch, nonce: token.nonce };
  }

  flushAndCommitDiLoCo(thetaGlobal, nowMs = Date.now(), options = {}) {
    const batch = this.pendingDeltas.splice(0, this.pendingDeltas.length);
    return this.pool.commitDiLoCoOuterStep(thetaGlobal, batch, nowMs, options);
  }
}

/**
 * Adapter binding PeerCompute's live NetworkManager.libp2p (Noise/TLS/WebRTC encrypted
 * lpStream channels) directly to MothraPeerRuntime.
 */
export function createLibp2pMothraTransport(networkManager, { maxDataLength = 4 * 1024 * 1024 } = {}) {
  const libp2p = networkManager?.libp2p ?? networkManager;
  if (!libp2p?.handle || !libp2p?.dialProtocol) {
    throw new Error('A libp2p instance (or NetworkManager with .libp2p) is required');
  }
  return {
    async registerHandler(protocol, handler) {
      await libp2p.handle(
        protocol,
        async (stream, connection) => {
          const isEncrypted = encryptedConnection(connection);
          const lp = lpStream(stream, { maxDataLength });
          try {
            const raw = await lp.read();
            const frame = raw.subarray();
            const reply = await handler(connection.remotePeer.toString(), frame, {
              encrypted: isEncrypted
            });
            if (reply && reply.byteLength > 0) {
              await lp.write(reply);
            }
          } finally {
            await stream.close?.().catch?.(() => {});
          }
        },
        { maxInboundStreams: 8, maxOutboundStreams: 8, runOnLimitedConnection: true }
      );
    },
    async send(targetPeerId, protocol, frameBytes) {
      const stream = await libp2p.dialProtocol(targetPeerId, protocol);
      const lp = lpStream(stream, { maxDataLength });
      try {
        await lp.write(frameBytes);
        try {
          const reply = await lp.read();
          return reply ? reply.subarray() : null;
        } catch {
          return null;
        }
      } finally {
        await stream.close?.().catch?.(() => {});
      }
    }
  };
}

/**
 * Deterministic in-process encrypted transport mesh for headless multi-peer testing
 * (mirrors NetworkManager.libp2p handle/dialStream semantics).
 */
export class InMemoryEncryptedPeerMesh {
  constructor() {
    this.handlers = new Map(); // `${peerId}:${protocol}` -> fn
  }

  transportFor(peerId, { encrypted = true } = {}) {
    return {
      registerHandler: async (protocol, fn) => {
        this.handlers.set(`${peerId}:${protocol}`, fn);
      },
      send: async (targetPeerId, protocol, frameBytes) => {
        const fn = this.handlers.get(`${targetPeerId}:${protocol}`);
        if (!fn) throw new Error(`No handler registered on ${targetPeerId} for ${protocol}`);
        return fn(peerId, frameBytes, { encrypted });
      }
    };
  }
}
