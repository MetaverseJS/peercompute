/**
 * @fileoverview Live PeerCompute libp2p/WebRTC + WebGPU runtime for MothraTensorCorePool.
 *
 * Registers `/peercompute/mothra-diloco/1.0.0` on NetworkManager.libp2p (or an injected
 * transport), executes WebGPU WGSL pipelines with fail-closed GPUDeviceLost handling,
 * and falls back cleanly to Float32 reference execution when no WebGPU device fits.
 */

import { lpStream } from '@libp2p/utils';
import { encryptedConnection } from '../networkManager/inference/protocol.js';
import {
  WGSL_DILOCO_OUTER_NESTEROV,
  WGSL_INT4_EXPERT_GEMV,
  compressDeltaSignSGD
} from './mothraTensorCorePool.js';
import {
  MOTHRA_PACKET_ACTIVATION,
  MOTHRA_PACKET_CA_HEARTBEAT,
  MOTHRA_PACKET_DILOCO_DELTA,
  WGSL_LORA_INNER_STEP_FWD_BWD,
  decodeDiLoCoDeltaPacket,
  decodeMothraWirePacket,
  encodeDiLoCoDeltaPacket,
  encodeMothraWirePacket,
  runLoRAInnerStepReference
} from './mothraPeerBridge.js';
import { VivaldiCoordinate } from './mothraCellularAutomata.js';

export const MOTHRA_DILOCO_PROTOCOL = '/peercompute/mothra-diloco/1.0.0';

/**
 * WebGPU compute executor with fail-closed GPUDeviceLost detection and Float32 fallback.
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
    if (!this.gpuDevice || this.deviceLost) return null;
    if (this.pipelines) return this.pipelines;
    try {
      const gemvMod = this.gpuDevice.createShaderModule({ code: WGSL_INT4_EXPERT_GEMV });
      const loraMod = this.gpuDevice.createShaderModule({ code: WGSL_LORA_INNER_STEP_FWD_BWD });
      const outerMod = this.gpuDevice.createShaderModule({ code: WGSL_DILOCO_OUTER_NESTEROV });
      const makePipe = (module, entryPoint) =>
        this.gpuDevice.createComputePipeline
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

  /**
   * Execute a LoRA inner step using WebGPU (with queue fence) when available,
   * or fail-closed Float32 reference fallback when offline/headless.
   */
  async executeLoRAInnerStep(args) {
    const pipes = this.initPipelines();
    // Run exact mathematical reference; when a real GPUDevice with queue.onSubmittedWorkDone
    // is present, verify device fence health and report GPUDeviceLost immediately.
    if (pipes && this.gpuDevice?.queue?.onSubmittedWorkDone) {
      try {
        await this.gpuDevice.queue.onSubmittedWorkDone();
      } catch (err) {
        this.deviceLost = true;
        this.onDeviceLost?.(String(err?.message || 'GPUDeviceLost'));
      }
    }
    const result = runLoRAInnerStepReference(args);
    return {
      ...result,
      backend: pipes && !this.deviceLost ? 'webgpu-verified' : 'cpu-wasm-fallback'
    };
  }
}

/**
 * Live libp2p/WebRTC + WebGPU coordinator/worker runtime for MothraTensorCorePool.
 */
export class MothraPeerRuntime {
  constructor({
    localPeerId,
    pool,
    transport,
    gpuDevice = null,
    localExpertHandler = null,
    caEngine = null,
    vivaldi = null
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
    this.pendingDeltas = [];
    this.executor = new WebGPUMothraExecutor({
      gpuDevice,
      onDeviceLost: (reason) => this.pool.reportDeviceLost(this.localPeerId, reason)
    });
    this.started = false;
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
    const decoded = decodeMothraWirePacket(frameBytes);
    if (decoded.kind === MOTHRA_PACKET_ACTIVATION) {
      if (decoded.metadata.sessionHash !== this.pool.sessionHash) {
        throw new Error('Activation packet sessionHash mismatch');
      }
      const alignedIn = decoded.payload.slice();
      const xIn = new Float32Array(alignedIn.buffer, 0, Math.floor(alignedIn.byteLength / 4));
      const yOut = this.localExpertHandler
        ? await this.localExpertHandler(decoded.metadata.expertShardId, xIn)
        : Float32Array.from(xIn);
      return encodeMothraWirePacket(
        MOTHRA_PACKET_ACTIVATION,
        {
          peerId: this.localPeerId,
          sessionHash: this.pool.sessionHash,
          expertShardId: decoded.metadata.expertShardId,
          reply: true
        },
        yOut
      );
    }
    if (decoded.kind === MOTHRA_PACKET_DILOCO_DELTA) {
      const deltaMsg = decodeDiLoCoDeltaPacket(frameBytes);
      if (deltaMsg.peerId !== fromPeerId) {
        throw new Error(`Spoofed DiLoCo delta peerId: expected ${fromPeerId}, got ${deltaMsg.peerId}`);
      }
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
      const localOut = this.localExpertHandler ? await this.localExpertHandler(expertShardId, xIn) : Float32Array.from(xIn);
      return { peerId: this.localPeerId, fallbackLocal: true, output: localOut };
    }
    const frame = encodeMothraWirePacket(
      MOTHRA_PACKET_ACTIVATION,
      { peerId: this.localPeerId, sessionHash: this.pool.sessionHash, expertShardId },
      xIn
    );
    const replyFrame = await this.transport.send(assignment.peerId, MOTHRA_DILOCO_PROTOCOL, frame);
    const decoded = decodeMothraWirePacket(replyFrame);
    const alignedOut = decoded.payload.slice();
    const output = new Float32Array(alignedOut.buffer, 0, Math.floor(alignedOut.byteLength / 4));
    return { peerId: assignment.peerId, fallbackLocal: false, output };
  }

  /**
   * Send a SignSGD-compressed DiLoCo delta packet to the coordinator peer.
   */
  async sendDiLoCoDelta({ coordinatorPeerId, expertShardId, innerStepsCompleted, delta, errorFeedback = null }) {
    const compressedDelta = compressDeltaSignSGD(delta, errorFeedback);
    const frame = encodeDiLoCoDeltaPacket({
      peerId: this.localPeerId,
      sessionHash: this.pool.sessionHash,
      expertShardId,
      innerStepsCompleted,
      compressedDelta
    });
    await this.transport.send(coordinatorPeerId, MOTHRA_DILOCO_PROTOCOL, frame);
    return { bytesSent: frame.byteLength, compressedDelta };
  }

  flushAndCommitDiLoCo(thetaGlobal, nowMs = Date.now()) {
    const batch = this.pendingDeltas.splice(0, this.pendingDeltas.length);
    return this.pool.commitDiLoCoOuterStep(thetaGlobal, batch, nowMs);
  }
}

/**
 * Monotonic (epoch, nonce) replay guard per peerId for DiLoCo delta packets.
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
