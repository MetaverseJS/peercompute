#!/usr/bin/env node
/**
 * Full 28-Layer Autoregressive Distributed Browser Inference on REAL Qwen3-0.6B-4bit!
 *
 * - Tab A (Chrome Apple Silicon Metal WebGPU): Layers 0..13 (14 Qwen3 layers)
 * - Tab B (Chrome Apple Silicon Metal WebGPU): Layers 14..27 + model.norm + 151,936x1,024 lm_head
 * - Inter-tab transport: Real Rust WASM WireGuard (`exopute_wireguard.wasm`, Noise_IKpsk2 +
 *   ChaCha20-Poly1305) over unordered RTCDataChannel (`ordered: false, maxRetransmits: 0`),
 *   carrying the 4,096-byte hidden state + 64-byte F_65521 polynomial TOPLOC proof per token!
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');
const SRC_ROOT = path.join(REPO_ROOT, 'peercompute/src/peercompute');
const MODEL_DIR = path.join(os.homedir(), '.cache/icc-models/qwen3-0.6b-4bit');
const SAFETENSORS_PATH = path.join(MODEL_DIR, 'model.safetensors');
const VOCAB_PATH = path.join(MODEL_DIR, 'vocab.json');

function bf16ToF32(buf) {
  const n = buf.byteLength >>> 1;
  const out = new Float32Array(n);
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const tmp = new ArrayBuffer(4);
  const u32 = new Uint32Array(tmp);
  const f32 = new Float32Array(tmp);
  for (let i = 0; i < n; i += 1) {
    u32[0] = dv.getUint16(i * 2, true) << 16;
    out[i] = f32[0];
  }
  return out;
}

function readSafetensorsIndex(fd) {
  const lenBuf = Buffer.alloc(8);
  fs.readSync(fd, lenBuf, 0, 8, 0);
  const hLen = Number(lenBuf.readBigUInt64LE(0));
  const hBuf = Buffer.alloc(hLen);
  fs.readSync(fd, hBuf, 0, hLen, 8);
  return { dataStart: 8 + hLen, header: JSON.parse(hBuf.toString('utf8')) };
}

function readTensor(fd, dataStart, meta) {
  const [s, e] = meta.data_offsets;
  const buf = Buffer.alloc(e - s);
  fs.readSync(fd, buf, 0, e - s, dataStart + s);
  return buf;
}

function packQuantProj(fd, dataStart, header, prefix) {
  const wM = header[`${prefix}.weight`];
  const sM = header[`${prefix}.scales`];
  const bM = header[`${prefix}.biases`];
  const wBuf = readTensor(fd, dataStart, wM);
  const sF32 = bf16ToF32(readTensor(fd, dataStart, sM));
  const bF32 = bf16ToF32(readTensor(fd, dataStart, bM));
  const outDim = wM.shape[0];
  const inDim = wM.shape[1] * 8;
  const groupSize = inDim / sM.shape[1];
  const hdr = new Uint32Array([outDim, inDim, groupSize, 0]);
  return Buffer.concat([
    Buffer.from(hdr.buffer),
    wBuf,
    Buffer.from(sF32.buffer),
    Buffer.from(bF32.buffer),
  ]);
}

function packLayerRange(fd, dataStart, header, startLayer, endLayer) {
  const chunks = [Buffer.from(new Uint32Array([endLayer - startLayer]).buffer)];
  for (let l = startLayer; l < endLayer; l += 1) {
    const p = `model.layers.${l}`;
    const inNorm = bf16ToF32(readTensor(fd, dataStart, header[`${p}.input_layernorm.weight`]));
    const postNorm = bf16ToF32(readTensor(fd, dataStart, header[`${p}.post_attention_layernorm.weight`]));
    const qNorm = bf16ToF32(readTensor(fd, dataStart, header[`${p}.self_attn.q_norm.weight`]));
    const kNorm = bf16ToF32(readTensor(fd, dataStart, header[`${p}.self_attn.k_norm.weight`]));
    chunks.push(
      Buffer.from(inNorm.buffer),
      Buffer.from(postNorm.buffer),
      Buffer.from(qNorm.buffer),
      Buffer.from(kNorm.buffer),
    );
    for (const projName of [
      `${p}.self_attn.q_proj`,
      `${p}.self_attn.k_proj`,
      `${p}.self_attn.v_proj`,
      `${p}.self_attn.o_proj`,
      `${p}.mlp.gate_proj`,
      `${p}.mlp.up_proj`,
      `${p}.mlp.down_proj`,
    ]) {
      chunks.push(packQuantProj(fd, dataStart, header, projName));
    }
  }
  return Buffer.concat(chunks);
}

function dequantEmbedRow(fd, dataStart, header, tokId) {
  const wM = header['model.embed_tokens.weight'];
  const sM = header['model.embed_tokens.scales'];
  const bM = header['model.embed_tokens.biases'];
  const inDim = wM.shape[1] * 8;
  const groups = sM.shape[1];
  const gSize = inDim / groups;
  const wBytes = wM.shape[1] * 4;
  const sBytes = groups * 2;
  const wBuf = Buffer.alloc(wBytes);
  const sBuf = Buffer.alloc(sBytes);
  const bBuf = Buffer.alloc(sBytes);
  fs.readSync(fd, wBuf, 0, wBytes, dataStart + wM.data_offsets[0] + tokId * wBytes);
  fs.readSync(fd, sBuf, 0, sBytes, dataStart + sM.data_offsets[0] + tokId * sBytes);
  fs.readSync(fd, bBuf, 0, sBytes, dataStart + bM.data_offsets[0] + tokId * sBytes);
  const w = new Uint32Array(wBuf.buffer, wBuf.byteOffset, wM.shape[1]);
  const s = bf16ToF32(sBuf);
  const b = bf16ToF32(bBuf);
  const out = new Float32Array(inDim);
  for (let p = 0; p < w.length; p += 1) {
    const packed = w[p];
    const col = p * 8;
    const g = Math.floor(col / gSize);
    for (let k = 0; k < 8; k += 1) {
      out[col + k] = (((packed >>> (4 * k)) & 0xf) * s[g]) + b[g];
    }
  }
  return out;
}

async function main() {
  assert.ok(fs.existsSync(SAFETENSORS_PATH), `Missing ${SAFETENSORS_PATH}`);
  const vocab = JSON.parse(fs.readFileSync(VOCAB_PATH, 'utf8'));
  const idToTok = new Map();
  for (const [tok, id] of Object.entries(vocab)) idToTok.set(id, tok);
  const decodeTok = (id) => (idToTok.get(id) || `<${id}>`).replace(/Ġ/g, ' ').replace(/Ċ/g, '\n');

  // Exact Qwen3 BPE tokens for "The capital of France is"
  const promptTokens = [vocab['The'], vocab['Ġcapital'], vocab['Ġof'], vocab['ĠFrance'], vocab['Ġis']];
  assert.ok(promptTokens.every((t) => Number.isInteger(t)), `Unexpected vocab tokens: ${promptTokens}`);
  console.log(`[qwen3-28L] Prompt tokens: ${promptTokens.join(',')} -> "${promptTokens.map(decodeTok).join('')}"`);

  // Extract Colin's @exopute/wireguard-wasm into tmpdir
  const tmpWg = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-wg-28L-'));
  execSync(`git -C "${REPO_ROOT}" archive origin/research/exopute-networking-supernodes-wg packages/exopute-wireguard-wasm | tar -x -C "${tmpWg}"`);
  const wgRoot = path.join(tmpWg, 'packages/exopute-wireguard-wasm');

  console.log('[qwen3-28L] Packing Layer 0..13 (Tab A) and Layer 14..27 + lm_head (Tab B) from model.safetensors...');
  const tPack = performance.now();
  const fd = fs.openSync(SAFETENSORS_PATH, 'r');
  const { dataStart, header } = readSafetensorsIndex(fd);
  const shardABuf = packLayerRange(fd, dataStart, header, 0, 14);
  const shardBBuf = packLayerRange(fd, dataStart, header, 14, 28);
  const finalNormBuf = Buffer.from(bf16ToF32(readTensor(fd, dataStart, header['model.norm.weight'])).buffer);
  const lmHeadBuf = packQuantProj(fd, dataStart, header, 'model.embed_tokens');
  console.log(
    `[qwen3-28L] Packed in ${(performance.now() - tPack).toFixed(0)}ms | ` +
    `Tab A=${(shardABuf.byteLength / 1e6).toFixed(1)}MB, ` +
    `Tab B=${((shardBBuf.byteLength + lmHeadBuf.byteLength) / 1e6).toFixed(1)}MB`,
  );

  const queues = { A: [], B: [] };
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (u.pathname === '/send') {
      const to = u.searchParams.get('to');
      let b = '';
      req.on('data', (c) => { b += c; });
      req.on('end', () => { queues[to].push(JSON.parse(b)); res.end('ok'); });
      return;
    }
    if (u.pathname === '/poll') {
      const me = u.searchParams.get('me');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(queues[me].splice(0)));
      return;
    }
    if (u.pathname === '/embed') {
      const id = Number(u.searchParams.get('id'));
      const vec = dequantEmbedRow(fd, dataStart, header, id);
      res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
      res.end(Buffer.from(vec.buffer));
      return;
    }
    if (u.pathname === '/shardA.bin') { res.writeHead(200); res.end(shardABuf); return; }
    if (u.pathname === '/shardB.bin') { res.writeHead(200); res.end(shardBBuf); return; }
    if (u.pathname === '/finalNorm.bin') { res.writeHead(200); res.end(finalNormBuf); return; }
    if (u.pathname === '/lmHead.bin') { res.writeHead(200); res.end(lmHeadBuf); return; }
    if (u.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<!doctype html><html><body><h1>Qwen3-0.6B 28-Layer Distributed WebGPU</h1></body></html>');
      return;
    }
    if (u.pathname.startsWith('/wg/')) {
      const full = path.join(wgRoot, u.pathname.slice(4));
      res.writeHead(200, { 'Content-Type': full.endsWith('.wasm') ? 'application/wasm' : 'application/javascript' });
      res.end(fs.readFileSync(full));
      return;
    }
    const full = path.join(SRC_ROOT, u.pathname.slice(1));
    if (full.startsWith(SRC_ROOT) && fs.existsSync(full)) {
      res.writeHead(200, { 'Content-Type': full.endsWith('.wasm') ? 'application/wasm' : 'application/javascript' });
      res.end(fs.readFileSync(full));
      return;
    }
    res.writeHead(404);
    res.end('nf');
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({
    headless: true,
    channel: 'chrome',
    args: ['--headless=new', '--enable-unsafe-webgpu', '--use-angle=metal', '--disable-gpu-sandbox', '--no-sandbox'],
  });

  try {
    const cA = await browser.newContext();
    const cB = await browser.newContext();
    const pA = await cA.newPage();
    const pB = await cB.newPage();
    pA.on('pageerror', (e) => console.error('[Tab A]', e));
    pB.on('pageerror', (e) => console.error('[Tab B]', e));
    await Promise.all([pA.goto(baseUrl), pB.goto(baseUrl)]);

    const GEN_TOKENS = 6;
    const runTab = (page, role) =>
      page.evaluate(async ({ role, baseUrl, promptTokens, genTokens }) => {
        const tfMod = await import(`${baseUrl}/inference/mothraWebGpuTransformer.js`);
        const caMod = await import(`${baseUrl}/inference/mothraCellularAutomata.js`);
        const wgMod = await import(`${baseUrl}/wg/src/wireguardWasm.js`);

        const adapter = await navigator.gpu.requestAdapter();
        const device = await adapter.requestDevice({
          requiredLimits: {
            maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize,
            maxBufferSize: adapter.limits.maxBufferSize,
          },
        });
        const shard = new tfMod.MothraWebGpuLayerShard(device, {
          hiddenSize: 1024,
          intermediateSize: 3072,
          numHeads: 16,
          numKvHeads: 8,
          headDim: 128,
          rmsNormEps: 1e-6,
          ropeTheta: 1000000,
          maxSeqLen: 64,
        });

        const unpackProj = (ab, off) => {
          const hdr = new Uint32Array(ab, off, 4);
          const outDim = hdr[0], inDim = hdr[1], groupSize = hdr[2];
          let cur = off + 16;
          const wLen = outDim * (inDim >>> 3);
          const gLen = outDim * (inDim / groupSize);
          const wQ4 = new Uint32Array(ab, cur, wLen); cur += wLen * 4;
          const scales = new Float32Array(ab, cur, gLen); cur += gLen * 4;
          const biases = new Float32Array(ab, cur, gLen); cur += gLen * 4;
          return { proj: { outDim, inDim, groupSize, wQ4, scales, biases }, nextOff: cur };
        };

        const loadShardBin = async (url) => {
          const ab = await (await fetch(url)).arrayBuffer();
          const numLayers = new Uint32Array(ab, 0, 1)[0];
          let off = 4;
          for (let l = 0; l < numLayers; l += 1) {
            const inNorm = new Float32Array(ab, off, 1024); off += 1024 * 4;
            const postNorm = new Float32Array(ab, off, 1024); off += 1024 * 4;
            const qNorm = new Float32Array(ab, off, 128); off += 128 * 4;
            const kNorm = new Float32Array(ab, off, 128); off += 128 * 4;
            const q = unpackProj(ab, off); off = q.nextOff;
            const k = unpackProj(ab, off); off = k.nextOff;
            const v = unpackProj(ab, off); off = v.nextOff;
            const o = unpackProj(ab, off); off = o.nextOff;
            const g = unpackProj(ab, off); off = g.nextOff;
            const u = unpackProj(ab, off); off = u.nextOff;
            const d = unpackProj(ab, off); off = d.nextOff;
            shard.addLayer({
              inNorm, postNorm, qNorm, kNorm,
              qProj: q.proj, kProj: k.proj, vProj: v.proj, oProj: o.proj,
              gateProj: g.proj, upProj: u.proj, downProj: d.proj,
            });
          }
        };

        if (role === 'A') {
          await loadShardBin(`${baseUrl}/shardA.bin`);
        } else {
          await loadShardBin(`${baseUrl}/shardB.bin`);
          const fnAb = await (await fetch(`${baseUrl}/finalNorm.bin`)).arrayBuffer();
          const lmAb = await (await fetch(`${baseUrl}/lmHead.bin`)).arrayBuffer();
          shard.setFinalHead(new Float32Array(fnAb), unpackProj(lmAb, 0).proj);
        }

        // Establish WASM WireGuard over unordered RTCDataChannel
        const wgBytes = new Uint8Array(await (await fetch(`${baseUrl}/wg/dist/exopute_wireguard.wasm`)).arrayBuffer());
        const wgEngine = await wgMod.loadWireGuardWasm({ wasmBytes: wgBytes });
        const myIp = role === 'A' ? '100.64.0.1' : '100.64.0.2';
        const peerIp = role === 'A' ? '100.64.0.2' : '100.64.0.1';
        const iface = wgEngine.createInterface({
          localPrivateKey: new Uint8Array(32).fill(role === 'A' ? 0x21 : 0x42),
          overlayIpv4: myIp,
        });
        const other = role === 'A' ? 'B' : 'A';
        const sendSig = (m) => fetch(`${baseUrl}/send?to=${other}`, { method: 'POST', body: JSON.stringify(m) });
        const pollSig = async () => (await fetch(`${baseUrl}/poll?me=${role}`)).json();

        const pc = new RTCPeerConnection({ iceServers: [] });
        pc.onicecandidate = (e) => { if (e.candidate) sendSig({ type: 'ice', candidate: e.candidate.toJSON() }); };
        let dc;
        const inbox = [], waiters = [];
        const push = (b) => (waiters.length ? waiters.shift()(b) : inbox.push(b));
        const nextRaw = () => (inbox.length ? Promise.resolve(inbox.shift()) : new Promise((r) => waiters.push(r)));
        const dcOpen = new Promise((resolve) => {
          const bind = (ch) => {
            dc = ch; dc.binaryType = 'arraybuffer';
            dc.onopen = () => resolve();
            dc.onmessage = (ev) => push(new Uint8Array(ev.data));
          };
          if (role === 'A') bind(pc.createDataChannel('qwen3-wg', { ordered: false, maxRetransmits: 0 }));
          else pc.ondatachannel = (e) => bind(e.channel);
        });

        let peerPubHex = null;
        let polling = true;
        const loop = (async () => {
          while (polling) {
            for (const m of await pollSig()) {
              if (m.type === 'wg-pub') {
                peerPubHex = m.pubHex;
                iface.addPeer({
                  publicKey: Uint8Array.from(m.pub),
                  presharedKey: new Uint8Array(32).fill(0xcd),
                  allowedIps: [peerIp],
                  endpointId: `webrtc-${other}`,
                  label: other,
                });
              } else if (m.type === 'offer') {
                await pc.setRemoteDescription(m.sdp);
                const ans = await pc.createAnswer(); await pc.setLocalDescription(ans);
                await sendSig({ type: 'answer', sdp: pc.localDescription.toJSON() });
              } else if (m.type === 'answer') await pc.setRemoteDescription(m.sdp);
              else if (m.type === 'ice') { try { await pc.addIceCandidate(m.candidate); } catch {} }
            }
            await new Promise((r) => setTimeout(r, 15));
          }
        })();

        await sendSig({ type: 'wg-pub', pub: Array.from(iface.localPublicKey), pubHex: iface.localPublicKeyHex });
        if (role === 'A') {
          const off = await pc.createOffer(); await pc.setLocalDescription(off);
          await sendSig({ type: 'offer', sdp: pc.localDescription.toJSON() });
        }
        await dcOpen;
        while (!peerPubHex) await new Promise((r) => setTimeout(r, 10));
        polling = false; await loop;

        if (role === 'A') {
          dc.send(iface.initiateHandshake(peerPubHex).packet);
          const done = iface.receiveUnderlayPacket(peerPubHex, await nextRaw());
          if (done.kind !== 'handshake-established') throw new Error('WG handshake failed');
        } else {
          const resp = iface.receiveUnderlayPacket(peerPubHex, await nextRaw());
          dc.send(resp.packet);
        }

        const sendWg = (u8) => dc.send(iface.sendToOverlayIp(peerIp, u8).packet);
        const recvWg = async () => iface.receiveUnderlayPacket(peerPubHex, await nextRaw()).plaintext;

        // Autoregressive prefill + decode loop across Tab A (L0..13) -> WASM-WG -> Tab B (L14..27 + lm_head)
        const totalSteps = promptTokens.length + genTokens - 1;
        const generated = [];
        let curToken = promptTokens[0];
        let toplocVerifiedCount = 0;
        const tStart = performance.now();

        for (let pos = 0; pos < totalSteps; pos += 1) {
          if (role === 'A') {
            if (pos < promptTokens.length) curToken = promptTokens[pos];
            const emb = new Float32Array(await (await fetch(`${baseUrl}/embed?id=${curToken}`)).arrayBuffer());
            const { hidden } = await shard.forwardShard(emb, pos);
            const proof = caMod.computeToplocProof(hidden, { topK: 16 });
            // Pack hidden (4096B) + l2Norm (8B) + 16-coeff F_65521 TOPLOC poly (32B) = 4136B
            const frame = new Uint8Array(hidden.byteLength + 8 + proof.coeffs.byteLength);
            frame.set(new Uint8Array(hidden.buffer), 0);
            new DataView(frame.buffer).setFloat64(hidden.byteLength, proof.l2Norm, true);
            frame.set(new Uint8Array(proof.coeffs.buffer), hidden.byteLength + 8);
            sendWg(frame);

            const reply = await recvWg();
            const dv = new DataView(reply.buffer, reply.byteOffset, reply.byteLength);
            const nextTok = dv.getUint32(0, true);
            if (dv.getUint32(4, true) === 1) toplocVerifiedCount += 1;
            if (pos >= promptTokens.length - 1) {
              generated.push(nextTok);
              curToken = nextTok;
            }
          } else {
            const frame = await recvWg();
            const hidden = new Float32Array(frame.slice(0, 4096).buffer);
            const l2Norm = new DataView(frame.buffer, frame.byteOffset + 4096, 8).getFloat64(0, true);
            const coeffs = new Uint16Array(frame.slice(4104).buffer);
            const check = caMod.verifyToplocProof({ topK: 16, l2Norm, coeffs }, hidden);
            const { tokenId } = await shard.forwardShard(hidden, pos);
            const ack = new Uint8Array(8);
            new DataView(ack.buffer).setUint32(0, tokenId, true);
            new DataView(ack.buffer).setUint32(4, check.valid ? 1 : 0, true);
            sendWg(ack);
            if (check.valid) toplocVerifiedCount += 1;
            if (pos >= promptTokens.length - 1) generated.push(tokenId);
          }
        }

        const totalMs = performance.now() - tStart;
        iface.destroy();
        pc.close();
        return {
          role,
          totalSteps,
          generated,
          toplocVerifiedCount,
          totalMs: Number(totalMs.toFixed(1)),
          msPerToken: Number((totalMs / totalSteps).toFixed(1)),
          tokPerSec: Number((totalSteps / (totalMs / 1000)).toFixed(2)),
        };
      }, { role, baseUrl, promptTokens, genTokens: GEN_TOKENS });

    const [resA, resB] = await Promise.all([runTab(pA, 'A'), runTab(pB, 'B')]);
    const text = resA.generated.map(decodeTok).join('');
    console.log('\n[28-LAYER DISTRIBUTED QWEN3-0.6B RESULT]');
    console.log('  Prompt:    ', JSON.stringify(promptTokens.map(decodeTok).join('')));
    console.log('  Generated: ', JSON.stringify(text), `(ids=${resA.generated.join(',')})`);
    console.log('  Tab A (L0..13):', JSON.stringify(resA));
    console.log('  Tab B (L14..27+LM):', JSON.stringify(resB));

    assert.equal(resA.toplocVerifiedCount, resA.totalSteps, 'every inter-tab activation must pass F_65521 TOPLOC');
    assert.ok(text.toLowerCase().includes('paris'), `Expected coherent "Paris" completion, got: ${JSON.stringify(text)}`);
    console.log('\nALL 28-LAYER DISTRIBUTED CHROME WEBGPU + WASM-WIREGUARD + F_65521 TOPLOC CHECKS PASSED!');
  } finally {
    await browser.close();
    server.close();
    fs.closeSync(fd);
    fs.rmSync(tmpWg, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
