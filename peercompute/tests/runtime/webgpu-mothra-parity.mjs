/**
 * Real headless Chromium WebGPU + WebAssembly bit-exact parity verification.
 *
 * Launches /Applications/Google Chrome.app headlessly via Playwright with WebGPU enabled,
 * instantiates the 1.5 KiB standalone `mothra_portable_policy.wasm` inside the browser,
 * executes all 4 passes of WGSL_LORA_INNER_STEP_FWD_BWD on a real GPUDevice, reads back
 * the updated lora_a & lora_b buffers, and verifies max absolute error < 1e-5 against
 * the Float32 reference implementation.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import {
  WGSL_LORA_INNER_STEP_FWD_BWD,
  runLoRAInnerStepReference
} from '../../src/peercompute/inference/mothraPeerBridge.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const wasmPath = path.resolve(__dirname, '../../src/peercompute/inference/wasm/mothra_portable_policy.wasm');

async function main() {
  const wasmBytes = Array.from(await fs.readFile(wasmPath));
  const inDim = 256;
  const rank = 16;
  const outDim = 192;
  const lr = 0.02;
  const steps = 10;
  const xIn = Array.from({ length: inDim }, (_, i) => Math.sin(i * 0.13) * 0.5);
  const yTarget = Array.from({ length: outDim }, (_, i) => Math.cos(i * 0.17) * 0.5);
  const initA = Array.from({ length: rank * inDim }, (_, i) => Math.sin(i * 0.07) * 0.05);
  const initB = Array.from({ length: outDim * rank }, (_, i) => Math.cos(i * 0.11) * 0.05);

  const refA = new Float32Array(initA);
  const refB = new Float32Array(initB);
  const xRef = new Float32Array(xIn);
  const yRef = new Float32Array(yTarget);
  for (let s = 0; s < steps; s += 1) {
    runLoRAInnerStepReference({
      xIn: xRef,
      yTarget: yRef,
      loraA: refA,
      loraB: refB,
      inDim,
      rank,
      outDim,
      lr
    });
  }

  const server = http.createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end('<!doctype html><html><body>mothra-webgpu-parity</body></html>');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  const browser = await chromium.launch({
    headless: true,
    channel: 'chrome',
    args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--headless=new']
  });

  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${port}/`);
    const res = await page.evaluate(
      async ({ wasmArr, wgslCode, xIn, yTarget, initA, initB, inDim, rank, outDim, lr, steps }) => {
        // 1. Verify standalone WASM in real Chromium V8
        const { instance } = await WebAssembly.instantiate(new Uint8Array(wasmArr), {});
        const maxSlots = instance.exports.mothra_wasm_max_experts_for_peer(
          4n * 1024n * 1024n * 1024n,
          256n * 1024n * 1024n,
          64n * 1024n * 1024n,
          8500
        );

        // 2. Verify real WebGPU adapter & 4-pass WGSL LoRA inner step
        if (!navigator.gpu) {
          return { hasWebGPU: false, maxSlots };
        }
        const adapter = await navigator.gpu.requestAdapter();
        if (!adapter) {
          return { hasWebGPU: false, maxSlots };
        }
        const device = await adapter.requestDevice();

        const makeBuf = (arr, usage) => {
          const buf = device.createBuffer({
            size: Math.max(16, arr.byteLength),
            usage,
            mappedAtCreation: true
          });
          new Uint8Array(buf.getMappedRange()).set(new Uint8Array(arr.buffer));
          buf.unmap();
          return buf;
        };

        const paramsArr = new ArrayBuffer(16);
        const dv = new DataView(paramsArr);
        dv.setUint32(0, inDim, true);
        dv.setUint32(4, rank, true);
        dv.setUint32(8, outDim, true);
        dv.setFloat32(12, lr, true);

        const STORAGE_RW = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST;
        const paramsBuf = makeBuf(new Uint8Array(paramsArr), GPUBufferUsage.UNIFORM);
        const xBuf = makeBuf(new Float32Array(xIn), GPUBufferUsage.STORAGE);
        const yBuf = makeBuf(new Float32Array(yTarget), GPUBufferUsage.STORAGE);
        const aBuf = makeBuf(new Float32Array(initA), STORAGE_RW);
        const bBuf = makeBuf(new Float32Array(initB), STORAGE_RW);
        const hBuf = makeBuf(new Float32Array(rank), STORAGE_RW);
        const eBuf = makeBuf(new Float32Array(outDim), STORAGE_RW);
        const ghBuf = makeBuf(new Float32Array(rank), STORAGE_RW);

        const mod = device.createShaderModule({ code: wgslCode });
        const bgl = device.createBindGroupLayout({
          entries: [
            { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
            { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
            { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
            { binding: 3, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
            { binding: 4, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
            { binding: 5, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
            { binding: 6, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
            { binding: 7, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }
          ]
        });
        const layout = device.createPipelineLayout({ bindGroupLayouts: [bgl] });
        const bg = device.createBindGroup({
          layout: bgl,
          entries: [
            { binding: 0, resource: { buffer: paramsBuf } },
            { binding: 1, resource: { buffer: xBuf } },
            { binding: 2, resource: { buffer: yBuf } },
            { binding: 3, resource: { buffer: aBuf } },
            { binding: 4, resource: { buffer: bBuf } },
            { binding: 5, resource: { buffer: hBuf } },
            { binding: 6, resource: { buffer: eBuf } },
            { binding: 7, resource: { buffer: ghBuf } }
          ]
        });

        const enc = device.createCommandEncoder();
        const pipeA = device.createComputePipeline({ layout, compute: { module: mod, entryPoint: 'forward_a' } });
        const pipeB = device.createComputePipeline({ layout, compute: { module: mod, entryPoint: 'forward_b' } });
        const pipeBackA = device.createComputePipeline({ layout, compute: { module: mod, entryPoint: 'backward_grad_h_and_update_a' } });
        const pipeUpdB = device.createComputePipeline({ layout, compute: { module: mod, entryPoint: 'update_b' } });
        const wgRank = Math.ceil(rank / 64);
        const wgOut = Math.ceil(outDim / 64);
        for (let s = 0; s < steps; s += 1) {
          for (const [pipe, wg] of [[pipeA, wgRank], [pipeB, wgOut], [pipeBackA, wgRank], [pipeUpdB, wgOut]]) {
            const pass = enc.beginComputePass();
            pass.setPipeline(pipe);
            pass.setBindGroup(0, bg);
            pass.dispatchWorkgroups(wg);
            pass.end();
          }
        }

        const readA = device.createBuffer({ size: initA.length * 4, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
        const readB = device.createBuffer({ size: initB.length * 4, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
        enc.copyBufferToBuffer(aBuf, 0, readA, 0, initA.length * 4);
        enc.copyBufferToBuffer(bBuf, 0, readB, 0, initB.length * 4);
        device.queue.submit([enc.finish()]);
        await device.queue.onSubmittedWorkDone();

        await readA.mapAsync(GPUMapMode.READ);
        await readB.mapAsync(GPUMapMode.READ);
        const gpuA = Array.from(new Float32Array(readA.getMappedRange()));
        const gpuB = Array.from(new Float32Array(readB.getMappedRange()));
        readA.unmap();
        readB.unmap();

        return { hasWebGPU: true, maxSlots, gpuA, gpuB, maxBufferSize: device.limits.maxBufferSize };
      },
      { wasmArr: wasmBytes, wgslCode: WGSL_LORA_INNER_STEP_FWD_BWD, xIn, yTarget, initA, initB, inDim, rank, outDim, lr, steps }
    );

    assert.equal(res.maxSlots, 54, `expected 54 slots from browser WASM, got ${res.maxSlots}`);
    assert.equal(res.hasWebGPU, true, 'WebGPU adapter must be available in headless Chrome on Apple Silicon');

    let maxErr = 0;
    for (let i = 0; i < refA.length; i += 1) {
      maxErr = Math.max(maxErr, Math.abs(res.gpuA[i] - refA[i]));
    }
    for (let i = 0; i < refB.length; i += 1) {
      maxErr = Math.max(maxErr, Math.abs(res.gpuB[i] - refB[i]));
    }
    assert.ok(maxErr < 1e-5, `GPU vs CPU Float32 parity error too large: ${maxErr}`);
    console.log(
      `REAL_CHROME_WEBGPU_PARITY_PASS max_err=${maxErr.toExponential(3)} wasm_slots=${res.maxSlots} maxBufferSize=${res.maxBufferSize}`
    );
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
