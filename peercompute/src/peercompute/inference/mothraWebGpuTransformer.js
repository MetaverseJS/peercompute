/**
 * @fileoverview Production Sharded WebGPU INT4 Transformer Runner for PeerCompute + MoThRA.
 *
 * Executes contiguous layer shards `[startLayer, endLayer)` of Qwen3 / Llama-style
 * GQA + QK-Norm + NeoX-RoPE + SwiGLU INT4-g64/g32 models directly on WebGPU (`GPUBuffer`
 * resident weights, coalesced 64-thread workgroup-per-row `WGSL_INT4_EXPERT_GEMV`, and
 * 2D-indexed chunked `lm_head` supporting vocabularies > 65,535 rows).
 *
 * Designed for distributed multi-browser / Supernode pipeline execution over
 * unordered WASM-WireGuard DataChannels or WebTransport datagrams.
 */

export const WGSL_INT4_GEMV_2D = /* wgsl */ `
struct GemvParams {
  out_dim: u32,
  in_dim: u32,
  group_size: u32,
  row_offset: u32,
};

@group(0) @binding(0) var<uniform> params: GemvParams;
@group(0) @binding(1) var<storage, read> x_in: array<f32>;
@group(0) @binding(2) var<storage, read> w_q4: array<u32>;
@group(0) @binding(3) var<storage, read> scales: array<f32>;
@group(0) @binding(4) var<storage, read> biases: array<f32>;
@group(0) @binding(5) var<storage, read_write> y_out: array<f32>;

var<workgroup> partials: array<f32, 64>;

@compute @workgroup_size(64)
fn main(
  @builtin(workgroup_id) wid: vec3<u32>,
  @builtin(local_invocation_id) lid: vec3<u32>
) {
  let local_row = wid.x;
  let row = params.row_offset + local_row;
  let tid = lid.x;
  if (row >= params.out_dim) {
    return;
  }

  let packed_per_row = params.in_dim / 8u;
  let groups_per_row = params.in_dim / params.group_size;
  let row_w_base = row * packed_per_row;
  let row_g_base = row * groups_per_row;

  var acc: f32 = 0.0;
  for (var p: u32 = tid; p < packed_per_row; p = p + 64u) {
    let packed = w_q4[row_w_base + p];
    let col = p * 8u;
    let g_idx = row_g_base + (col / params.group_size);
    let s = scales[g_idx];
    let b = biases[g_idx];

    let q0 = f32(packed & 0xFu);
    let q1 = f32((packed >> 4u) & 0xFu);
    let q2 = f32((packed >> 8u) & 0xFu);
    let q3 = f32((packed >> 12u) & 0xFu);
    let q4 = f32((packed >> 16u) & 0xFu);
    let q5 = f32((packed >> 20u) & 0xFu);
    let q6 = f32((packed >> 24u) & 0xFu);
    let q7 = f32((packed >> 28u) & 0xFu);

    let v0 = vec4<f32>(fma(q0, s, b), fma(q1, s, b), fma(q2, s, b), fma(q3, s, b));
    let x0 = vec4<f32>(x_in[col], x_in[col + 1u], x_in[col + 2u], x_in[col + 3u]);
    let v1 = vec4<f32>(fma(q4, s, b), fma(q5, s, b), fma(q6, s, b), fma(q7, s, b));
    let x1 = vec4<f32>(x_in[col + 4u], x_in[col + 5u], x_in[col + 6u], x_in[col + 7u]);

    acc = acc + dot(v0, x0) + dot(v1, x1);
  }

  partials[tid] = acc;
  workgroupBarrier();

  for (var stride: u32 = 32u; stride > 0u; stride = stride >> 1u) {
    if (tid < stride) {
      partials[tid] = partials[tid] + partials[tid + stride];
    }
    workgroupBarrier();
  }

  if (tid == 0u) {
    y_out[row] = partials[0];
  }
}
`;

export function rmsNormF32(x, weight, eps = 1e-6) {
  const n = x.length;
  let ss = 0;
  for (let i = 0; i < n; i += 1) ss += x[i] * x[i];
  const inv = 1.0 / Math.sqrt(ss / n + eps);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) out[i] = x[i] * inv * weight[i];
  return out;
}

export function applyPerHeadRmsNormInPlace(vec, numHeads, headDim, weight, eps = 1e-6) {
  for (let h = 0; h < numHeads; h += 1) {
    const off = h * headDim;
    let ss = 0;
    for (let i = 0; i < headDim; i += 1) {
      const v = vec[off + i];
      ss += v * v;
    }
    const inv = 1.0 / Math.sqrt(ss / headDim + eps);
    for (let i = 0; i < headDim; i += 1) {
      vec[off + i] = vec[off + i] * inv * weight[i];
    }
  }
}

export function applyNeoXRoPEInPlace(vec, numHeads, headDim, pos, ropeTheta = 1000000) {
  const half = headDim >>> 1;
  for (let i = 0; i < half; i += 1) {
    const freq = 1.0 / Math.pow(ropeTheta, (2 * i) / headDim);
    const angle = pos * freq;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (let h = 0; h < numHeads; h += 1) {
      const base = h * headDim;
      const x0 = vec[base + i];
      const x1 = vec[base + i + half];
      vec[base + i] = x0 * cos - x1 * sin;
      vec[base + i + half] = x1 * cos + x0 * sin;
    }
  }
}

export class MothraWebGpuLayerShard {
  constructor(gpuDevice, config) {
    this.device = gpuDevice;
    this.config = {
      hiddenSize: config.hiddenSize || 1024,
      intermediateSize: config.intermediateSize || 3072,
      numHeads: config.numHeads || 16,
      numKvHeads: config.numKvHeads || 8,
      headDim: config.headDim || 128,
      rmsNormEps: config.rmsNormEps || 1e-6,
      ropeTheta: config.ropeTheta || 1000000,
      maxSeqLen: config.maxSeqLen || 256
    };
    const mod = this.device.createShaderModule({ code: WGSL_INT4_GEMV_2D });
    this.pipeline = this.device.createComputePipeline({
      layout: 'auto',
      compute: { module: mod, entryPoint: 'main' }
    });
    this.bgl = this.pipeline.getBindGroupLayout(0);
    this.layers = [];
    this.finalNorm = null;
    this.lmHead = null;
  }

  _uploadStorage(typed) {
    const size = Math.max(4, Math.ceil(typed.byteLength / 4) * 4);
    const buf = this.device.createBuffer({
      size,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
    });
    this.device.queue.writeBuffer(buf, 0, typed);
    return buf;
  }

  _uploadProj(proj) {
    return {
      outDim: proj.outDim,
      inDim: proj.inDim,
      groupSize: proj.groupSize,
      wBuf: this._uploadStorage(proj.wQ4),
      sBuf: this._uploadStorage(proj.scales),
      bBuf: this._uploadStorage(proj.biases)
    };
  }

  addLayer(layerWeights) {
    const kvDim = this.config.numKvHeads * this.config.headDim;
    this.layers.push({
      inNorm: layerWeights.inNorm,
      postNorm: layerWeights.postNorm,
      qNorm: layerWeights.qNorm || null,
      kNorm: layerWeights.kNorm || null,
      qProj: this._uploadProj(layerWeights.qProj),
      kProj: this._uploadProj(layerWeights.kProj),
      vProj: this._uploadProj(layerWeights.vProj),
      oProj: this._uploadProj(layerWeights.oProj),
      gateProj: this._uploadProj(layerWeights.gateProj),
      upProj: this._uploadProj(layerWeights.upProj),
      downProj: this._uploadProj(layerWeights.downProj),
      kCache: new Float32Array(this.config.maxSeqLen * kvDim),
      vCache: new Float32Array(this.config.maxSeqLen * kvDim)
    });
  }

  setFinalHead(finalNorm, lmHeadProj) {
    this.finalNorm = finalNorm;
    this.lmHead = this._uploadProj(lmHeadProj);
  }

  async _gemv(x, gpuProj) {
    const { outDim, inDim, groupSize, wBuf, sBuf, bBuf } = gpuProj;
    const xBuf = this._uploadStorage(x);
    const yBuf = this.device.createBuffer({
      size: outDim * 4,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC
    });
    const readBuf = this.device.createBuffer({
      size: outDim * 4,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST
    });

    const MAX_WG = 32768;
    const enc = this.device.createCommandEncoder();
    const paramBufs = [];
    for (let rowOff = 0; rowOff < outDim; rowOff += MAX_WG) {
      const chunk = Math.min(MAX_WG, outDim - rowOff);
      const pBuf = this.device.createBuffer({
        size: 16,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
      });
      this.device.queue.writeBuffer(pBuf, 0, new Uint32Array([outDim, inDim, groupSize, rowOff]));
      paramBufs.push(pBuf);
      const bg = this.device.createBindGroup({
        layout: this.bgl,
        entries: [
          { binding: 0, resource: { buffer: pBuf } },
          { binding: 1, resource: { buffer: xBuf } },
          { binding: 2, resource: { buffer: wBuf } },
          { binding: 3, resource: { buffer: sBuf } },
          { binding: 4, resource: { buffer: bBuf } },
          { binding: 5, resource: { buffer: yBuf } }
        ]
      });
      const pass = enc.beginComputePass();
      pass.setPipeline(this.pipeline);
      pass.setBindGroup(0, bg);
      pass.dispatchWorkgroups(chunk);
      pass.end();
    }
    enc.copyBufferToBuffer(yBuf, 0, readBuf, 0, outDim * 4);
    this.device.queue.submit([enc.finish()]);
    await readBuf.mapAsync(GPUMapMode.READ);
    const out = new Float32Array(readBuf.getMappedRange().slice(0));
    readBuf.unmap();
    xBuf.destroy();
    yBuf.destroy();
    readBuf.destroy();
    for (const pb of paramBufs) pb.destroy();
    return out;
  }

  async forwardShard(hiddenIn, pos) {
    const { numHeads, numKvHeads, headDim, rmsNormEps, ropeTheta } = this.config;
    const kvDim = numKvHeads * headDim;
    const groupRatio = numHeads / numKvHeads;
    const invScale = 1.0 / Math.sqrt(headDim);
    let h = new Float32Array(hiddenIn);

    for (let l = 0; l < this.layers.length; l += 1) {
      const layer = this.layers[l];
      const norm1 = rmsNormF32(h, layer.inNorm, rmsNormEps);
      const [q, k, v] = await Promise.all([
        this._gemv(norm1, layer.qProj),
        this._gemv(norm1, layer.kProj),
        this._gemv(norm1, layer.vProj)
      ]);
      if (layer.qNorm) applyPerHeadRmsNormInPlace(q, numHeads, headDim, layer.qNorm, rmsNormEps);
      if (layer.kNorm) applyPerHeadRmsNormInPlace(k, numKvHeads, headDim, layer.kNorm, rmsNormEps);
      applyNeoXRoPEInPlace(q, numHeads, headDim, pos, ropeTheta);
      applyNeoXRoPEInPlace(k, numKvHeads, headDim, pos, ropeTheta);

      layer.kCache.set(k, pos * kvDim);
      layer.vCache.set(v, pos * kvDim);

      // Exact GQA attention over [0..pos]
      const attnOut = new Float32Array(numHeads * headDim);
      const seqLen = pos + 1;
      const scores = new Float32Array(seqLen);
      for (let head = 0; head < numHeads; head += 1) {
        const kvHead = Math.floor(head / groupRatio);
        const qBase = head * headDim;
        const kvHeadBase = kvHead * headDim;
        let maxS = -Infinity;
        for (let t = 0; t < seqLen; t += 1) {
          let dot = 0;
          const kOff = t * kvDim + kvHeadBase;
          for (let d = 0; d < headDim; d += 1) dot += q[qBase + d] * layer.kCache[kOff + d];
          const s = dot * invScale;
          scores[t] = s;
          if (s > maxS) maxS = s;
        }
        let sumExp = 0;
        for (let t = 0; t < seqLen; t += 1) {
          const e = Math.exp(scores[t] - maxS);
          scores[t] = e;
          sumExp += e;
        }
        const invSum = 1.0 / sumExp;
        for (let t = 0; t < seqLen; t += 1) {
          const w = scores[t] * invSum;
          const vOff = t * kvDim + kvHeadBase;
          for (let d = 0; d < headDim; d += 1) attnOut[qBase + d] += w * layer.vCache[vOff + d];
        }
      }

      const oOut = await this._gemv(attnOut, layer.oProj);
      for (let i = 0; i < h.length; i += 1) h[i] += oOut[i];

      const norm2 = rmsNormF32(h, layer.postNorm, rmsNormEps);
      const [gate, up] = await Promise.all([
        this._gemv(norm2, layer.gateProj),
        this._gemv(norm2, layer.upProj)
      ]);
      const swiglu = new Float32Array(gate.length);
      for (let i = 0; i < gate.length; i += 1) {
        const g = gate[i];
        swiglu[i] = (g / (1.0 + Math.exp(-g))) * up[i];
      }
      const down = await this._gemv(swiglu, layer.downProj);
      for (let i = 0; i < h.length; i += 1) h[i] += down[i];
    }

    if (!this.lmHead) {
      return { hidden: h, tokenId: null };
    }
    const finalH = rmsNormF32(h, this.finalNorm, rmsNormEps);
    const logits = await this._gemv(finalH, this.lmHead);
    let bestId = 0;
    let bestVal = -Infinity;
    for (let i = 0; i < logits.length; i += 1) {
      if (logits[i] > bestVal) {
        bestVal = logits[i];
        bestId = i;
      }
    }
    return { hidden: h, tokenId: bestId, maxLogit: bestVal };
  }
}
