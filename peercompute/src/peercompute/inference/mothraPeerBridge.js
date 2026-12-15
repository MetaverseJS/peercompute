/**
 * @fileoverview Bridge wiring MothraTensorCorePool into PeerCompute's NetworkManager
 * (binary activation, CA heartbeat & SignSGD delta packets with optional signed
 * envelopes), GpuResidentLaneManager (pass-DAG stage contracts), and
 * ThroughputTopologyPolicy (expert co-activation affinity).
 *
 * Also provides the WebGPU WGSL LoRA inner-step forward+backward kernel and its
 * Float32 mathematical reference.
 */

import { createThroughputProfileScorers } from '../networkManager/ThroughputTopologyPolicy.js';
import { TC_DILOCO_COMPRESS } from './mothraTensorCorePool.js';

export const MOTHRA_WIRE_MAGIC = 0x4d545241; // 'MTRA'
export const MOTHRA_PACKET_ACTIVATION = 1;
export const MOTHRA_PACKET_DILOCO_DELTA = 2;
export const MOTHRA_PACKET_CA_HEARTBEAT = 3;
export const MOTHRA_PACKET_TOPLOC_PROOF = 4;
export const MOTHRA_PACKET_SIGNED_ENVELOPE = 5;

/**
 * WebGPU WGSL LoRA/Adapter inner-step forward + backward SGD kernel (4-pass):
 *  1. `forward_a`: h = A * x
 *  2. `forward_b`: pred = B * h, err = pred - y_target
 *  3. `backward_grad_h_and_update_a`: grad_h = B^T * (2/out_dim * err), A -= lr * grad_h * x^T
 *     (uses pre-update B for exact parity with `runLoRAInnerStepReference`)
 *  4. `update_b`: B -= lr * (2/out_dim * err) * h^T
 */
export const WGSL_LORA_INNER_STEP_FWD_BWD = /* wgsl */ `
struct LoraParams {
  in_dim: u32,
  rank: u32,
  out_dim: u32,
  lr: f32,
};

@group(0) @binding(0) var<uniform> params: LoraParams;
@group(0) @binding(1) var<storage, read> x_in: array<f32>;
@group(0) @binding(2) var<storage, read> y_target: array<f32>;
@group(0) @binding(3) var<storage, read_write> lora_a: array<f32>; // [rank * in_dim]
@group(0) @binding(4) var<storage, read_write> lora_b: array<f32>; // [out_dim * rank]
@group(0) @binding(5) var<storage, read_write> hidden_h: array<f32>; // [rank]
@group(0) @binding(6) var<storage, read_write> err_out: array<f32>;  // [out_dim]
@group(0) @binding(7) var<storage, read_write> grad_h: array<f32>;   // [rank]

@compute @workgroup_size(64)
fn forward_a(@builtin(global_invocation_id) gid: vec3<u32>) {
  let r = gid.x;
  if (r >= params.rank) { return; }
  var acc: f32 = 0.0;
  for (var i: u32 = 0u; i < params.in_dim; i = i + 1u) {
    acc = acc + lora_a[r * params.in_dim + i] * x_in[i];
  }
  hidden_h[r] = acc;
}

@compute @workgroup_size(64)
fn forward_b(@builtin(global_invocation_id) gid: vec3<u32>) {
  let o = gid.x;
  if (o >= params.out_dim) { return; }
  var pred: f32 = 0.0;
  for (var r: u32 = 0u; r < params.rank; r = r + 1u) {
    pred = pred + lora_b[o * params.rank + r] * hidden_h[r];
  }
  err_out[o] = pred - y_target[o];
}

@compute @workgroup_size(64)
fn backward_grad_h_and_update_a(@builtin(global_invocation_id) gid: vec3<u32>) {
  let r = gid.x;
  if (r >= params.rank) { return; }
  let inv_out = 2.0 / f32(params.out_dim);
  var gh: f32 = 0.0;
  for (var o: u32 = 0u; o < params.out_dim; o = o + 1u) {
    gh = gh + (inv_out * err_out[o]) * lora_b[o * params.rank + r];
  }
  grad_h[r] = gh;
  for (var i: u32 = 0u; i < params.in_dim; i = i + 1u) {
    let idx = r * params.in_dim + i;
    lora_a[idx] = lora_a[idx] - params.lr * gh * x_in[i];
  }
}

@compute @workgroup_size(64)
fn update_b(@builtin(global_invocation_id) gid: vec3<u32>) {
  let o = gid.x;
  if (o >= params.out_dim) { return; }
  let g_out = (2.0 / f32(params.out_dim)) * err_out[o];
  for (var r: u32 = 0u; r < params.rank; r = r + 1u) {
    let idx = o * params.rank + r;
    lora_b[idx] = lora_b[idx] - params.lr * g_out * hidden_h[r];
  }
}
`;

/**
 * Pure Float32 reference implementation of the LoRA inner-step forward + backward SGD pass.
 */
export function runLoRAInnerStepReference({
  xIn,
  yTarget,
  loraA,
  loraB,
  inDim,
  rank,
  outDim,
  lr
}) {
  const h = new Float32Array(rank);
  for (let r = 0; r < rank; r += 1) {
    let acc = 0;
    for (let i = 0; i < inDim; i += 1) {
      acc += loraA[r * inDim + i] * xIn[i];
    }
    h[r] = acc;
  }

  const err = new Float32Array(outDim);
  let mse = 0;
  for (let o = 0; o < outDim; o += 1) {
    let pred = 0;
    for (let r = 0; r < rank; r += 1) {
      pred += loraB[o * rank + r] * h[r];
    }
    const diff = pred - yTarget[o];
    err[o] = diff;
    mse += diff * diff;
  }
  mse /= outDim;

  const gradH = new Float32Array(rank);
  const invOut = 2.0 / outDim;
  for (let o = 0; o < outDim; o += 1) {
    const gOut = invOut * err[o];
    for (let r = 0; r < rank; r += 1) {
      gradH[r] += gOut * loraB[o * rank + r];
      loraB[o * rank + r] -= lr * gOut * h[r];
    }
  }
  for (let r = 0; r < rank; r += 1) {
    for (let i = 0; i < inDim; i += 1) {
      loraA[r * inDim + i] -= lr * gradH[r] * xIn[i];
    }
  }
  return { mse, hidden: h, error: err };
}

function fnv1a32(bytes) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i += 1) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex) {
  if (typeof hex !== 'string' || hex.length === 0 || (hex.length & 1) !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
    throw new Error('Invalid hex signature encoding');
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/**
 * Encode a compact binary MoThRA wire frame:
 * [magic:u32][kind:u32][metaLen:u32][payloadLen:u32][crc32:u32][metaUtf8][payloadBytes]
 */
export function encodeMothraWirePacket(kind, metadata, payloadBytes) {
  const encoder = new TextEncoder();
  const metaBytes = encoder.encode(JSON.stringify(metadata));
  const payload = payloadBytes instanceof Uint8Array
    ? payloadBytes
    : new Uint8Array(payloadBytes.buffer, payloadBytes.byteOffset, payloadBytes.byteLength);

  const headerSize = 20;
  const out = new Uint8Array(headerSize + metaBytes.length + payload.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, MOTHRA_WIRE_MAGIC, true);
  view.setUint32(4, kind, true);
  view.setUint32(8, metaBytes.length, true);
  view.setUint32(12, payload.length, true);
  out.set(metaBytes, headerSize);
  out.set(payload, headerSize + metaBytes.length);
  const checksum = fnv1a32(out.subarray(headerSize));
  view.setUint32(16, checksum, true);
  return out;
}

export function decodeMothraWirePacket(frameBytes) {
  if (!(frameBytes instanceof Uint8Array) || frameBytes.byteLength < 20) {
    throw new Error('Malformed MoThRA wire frame: too short');
  }
  const view = new DataView(frameBytes.buffer, frameBytes.byteOffset, frameBytes.byteLength);
  const magic = view.getUint32(0, true);
  if (magic !== MOTHRA_WIRE_MAGIC) {
    throw new Error(`Invalid MoThRA wire magic: 0x${magic.toString(16)}`);
  }
  const kind = view.getUint32(4, true);
  const metaLen = view.getUint32(8, true);
  const payloadLen = view.getUint32(12, true);
  const expectedCrc = view.getUint32(16, true);
  if (20 + metaLen + payloadLen !== frameBytes.byteLength) {
    throw new Error('Malformed MoThRA wire frame: length mismatch');
  }
  const body = frameBytes.subarray(20);
  const actualCrc = fnv1a32(body);
  if (actualCrc !== expectedCrc) {
    throw new Error('Corrupted MoThRA wire frame: checksum mismatch');
  }
  const metaBytes = body.subarray(0, metaLen);
  const payload = body.subarray(metaLen, metaLen + payloadLen);
  const metadata = JSON.parse(new TextDecoder().decode(metaBytes));
  return { kind, metadata, payload };
}

/**
 * Wrap an inner MoThRA wire frame with an Ed25519 signature envelope.
 */
export function encodeSignedMothraEnvelope({ signerPeerId, signatureBytes, innerFrameBytes }) {
  if (!signerPeerId || !(signatureBytes instanceof Uint8Array) || !(innerFrameBytes instanceof Uint8Array)) {
    throw new Error('signerPeerId, signatureBytes, and innerFrameBytes are required');
  }
  return encodeMothraWirePacket(
    MOTHRA_PACKET_SIGNED_ENVELOPE,
    {
      alg: 'Ed25519',
      signerPeerId: String(signerPeerId),
      signatureHex: bytesToHex(signatureBytes)
    },
    innerFrameBytes
  );
}

/**
 * Decode a signed MoThRA envelope back to `{ signerPeerId, signatureBytes, innerFrameBytes }`.
 */
export function decodeSignedMothraEnvelope(frameBytes) {
  const { kind, metadata, payload } = decodeMothraWirePacket(frameBytes);
  if (kind !== MOTHRA_PACKET_SIGNED_ENVELOPE) {
    throw new Error(`Expected MOTHRA_PACKET_SIGNED_ENVELOPE, got ${kind}`);
  }
  if (metadata?.alg !== 'Ed25519' || typeof metadata?.signerPeerId !== 'string') {
    throw new Error('Malformed signed MoThRA envelope metadata');
  }
  return {
    alg: metadata.alg,
    signerPeerId: metadata.signerPeerId,
    signatureBytes: hexToBytes(metadata.signatureHex),
    innerFrameBytes: payload
  };
}

export function encodeDiLoCoDeltaPacket({
  peerId,
  sessionHash,
  expertShardId,
  innerStepsCompleted,
  compressedDelta,
  epoch = undefined,
  nonce = undefined
}) {
  const metadata = {
    peerId,
    sessionHash,
    expertShardId,
    innerStepsCompleted,
    compress: compressedDelta.compress,
    length: compressedDelta.length,
    scale: compressedDelta.scale
  };
  if (epoch !== undefined) metadata.epoch = epoch;
  if (nonce !== undefined) metadata.nonce = nonce;
  return encodeMothraWirePacket(MOTHRA_PACKET_DILOCO_DELTA, metadata, compressedDelta.packed);
}

export function decodeDiLoCoDeltaPacket(frameBytes) {
  const { kind, metadata, payload } = decodeMothraWirePacket(frameBytes);
  if (kind !== MOTHRA_PACKET_DILOCO_DELTA) {
    throw new Error(`Expected MOTHRA_PACKET_DILOCO_DELTA, got ${kind}`);
  }
  const aligned = new Uint32Array(Math.ceil(payload.byteLength / 4));
  new Uint8Array(aligned.buffer).set(payload);
  return {
    peerId: metadata.peerId,
    sessionHash: metadata.sessionHash,
    expertShardId: metadata.expertShardId,
    innerStepsCompleted: metadata.innerStepsCompleted,
    ...(metadata.epoch !== undefined ? { epoch: metadata.epoch } : {}),
    ...(metadata.nonce !== undefined ? { nonce: metadata.nonce } : {}),
    compressedDelta: {
      compress: metadata.compress ?? TC_DILOCO_COMPRESS.SIGNSGD,
      length: metadata.length,
      scale: metadata.scale,
      packed: aligned
    }
  };
}

/**
 * Build a GpuResidentLaneManager-compatible pass-DAG contract for a single browser peer
 * executing both MoThRA MoE inference stages and DiLoCo inner-step training on one lane.
 */
export function buildMothraResidentLaneContract(pool, peerId) {
  return {
    schema: 'peercompute.compute.gpu-resident-lane-contract.v0',
    status: 'ready',
    laneId: `mothra-diloco-lane:${peerId}`,
    stateKey: `mothra:${pool.modelId}:${pool.sessionHash}`,
    domainKey: 'mothra-unified-pool',
    queueFencePolicy: 'queue.onSubmittedWorkDone-before-readback-map',
    sequenceMode: 'unified-inference-training',
    sequenceRunnable: true,
    defaultEnabled: true,
    stageDependencyMode: 'explicit-stage-dependencies',
    parallelStageExecution: true,
    passDagStages: [
      {
        id: 'router_topk',
        runtimeTarget: 'js-policy',
        dependsOn: [],
        reads: ['hidden_state'],
        writes: ['expert_routing_hints']
      },
      {
        id: 'expert_gemv_dispatch',
        runtimeTarget: 'webgpu-compute',
        dependsOn: ['router_topk'],
        reads: ['hidden_state', 'expert_routing_hints', 'expert_weights_q4'],
        writes: ['expert_outputs']
      },
      {
        id: 'weighted_accum',
        runtimeTarget: 'webgpu-compute',
        dependsOn: ['expert_gemv_dispatch'],
        reads: ['expert_outputs'],
        writes: ['next_hidden_state']
      },
      {
        id: 'diloco_inner_step',
        runtimeTarget: 'webgpu-compute',
        dependsOn: ['weighted_accum'],
        reads: ['next_hidden_state', 'lora_adapter_state'],
        writes: ['lora_adapter_state', 'diloco_delta_buffer']
      }
    ]
  };
}

/**
 * Wrap PeerCompute's ThroughputTopologyPolicy scorers with MoThRA expert co-activation
 * affinity while strictly preserving `scoreLink(flow <= 0) === 0`.
 */
export function createMothraThroughputScorers(
  pool,
  {
    profile = 'low-latency',
    getPeerInfo = null,
    coActivatedExperts = [],
    affinityBonus = 0.35,
    options = {}
  } = {}
) {
  const base = createThroughputProfileScorers(profile, getPeerInfo, options);
  const coSet = new Set(coActivatedExperts);

  const peerAffinity = (peerId) => {
    if (!coSet.size) return 0;
    let hits = 0;
    for (const key of coSet) {
      const owners = pool.expertAssignments.get(key);
      if (owners && owners.includes(peerId)) hits += 1;
    }
    return (hits / coSet.size) * affinityBonus;
  };

  return {
    profile: `mothra:${base.profile}`,
    scoreLink(link) {
      const flow = Number.isFinite(link?.flow) ? link.flow : 0;
      if (flow <= 0) return 0;
      const baseScore = base.scoreLink ? base.scoreLink(link) : flow;
      return baseScore * (1 + peerAffinity(link.peerId));
    },
    scoreCandidate(peerId, fallback = 0) {
      const baseScore = base.scoreCandidate ? base.scoreCandidate(peerId, fallback) : fallback;
      return baseScore + peerAffinity(peerId);
    }
  };
}
