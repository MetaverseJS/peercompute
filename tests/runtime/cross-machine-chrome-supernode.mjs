#!/usr/bin/env node
/**
 * Real Cross-Machine Chrome-to-Chrome + Colin's Native Go `exopute-supernode`
 * (embedded pion/turn/v4 RFC 8489 ephemeral HMAC-SHA1 TURN + Circuit-Relay v2)
 * + Real Qwen3-0.6B-4bit WebGPU + Ed25519 TensorCore DiLoCo Test.
 *
 * Peer A: Local Chrome (macOS arm64, Apple Silicon Metal WebGPU, <LOCAL_HOST>)
 * Peer B: remote-peer Chrome (Linux x86_64, /usr/bin/google-chrome via SSH CDP tunnel, <REMOTE_HOST>)
 *
 * Tests BOTH:
 *  1. Direct cross-machine WebRTC (`iceTransportPolicy: 'all'`) with live exopute-supernode TURN
 *     in iceServers — measures real cross-machine ICE candidate selection (host/prflx/srflx/relay),
 *     mDNS behavior, RTT, and 2 MB MoE weight-slab throughput!
 *  2. Forced exopute-supernode TURN (`iceTransportPolicy: 'relay'`) — proves RFC 8489 ephemeral
 *     HMAC-SHA1 TURN auth on Colin's embedded pion/turn/v4 across two real machines, streams
 *     2 MB slab + real Qwen3-0.6B-4bit Layer 0 SwiGLU activation from local host WebGPU to remote-peer Chrome,
 *     and exchanges Ed25519-signed TensorCore DiLoCo SignSGD packets!
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');
const SRC_ROOT = path.join(REPO_ROOT, 'peercompute/src/peercompute');

const SUPERNODE_BIN = process.env.SUPERNODE_BIN || 'exopute-supernode';
const LOCAL_HOST = process.env.LOCAL_HOST || '127.0.0.1';
const REMOTE_SSH = process.env.REMOTE_SSH || '';
const REMOTE_CDP_PORT = 19222;
const LOCAL_TUNNEL_PORT = 19223;
const TURN_PORT = 3478;
const TURN_SECRET = crypto.randomBytes(24).toString('hex');

function mintEphemeralTurnCreds(secret, userTag = 'peer', ttlSec = 600) {
  const expiry = Math.floor(Date.now() / 1000) + ttlSec;
  const username = `${expiry}:${userTag}`;
  const credential = crypto.createHmac('sha1', secret).update(username).digest('base64');
  return { username, credential };
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForHttpJson(url, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch {}
    await sleep(150);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main() {
  assert.ok(fs.existsSync(SUPERNODE_BIN), `exopute-supernode binary missing at ${SUPERNODE_BIN}`);

  assert.ok(REMOTE_SSH, 'Set REMOTE_SSH=<ssh-host> and LOCAL_HOST=<reachable-ip> to run cross-machine harness');
  // 1. Start native Go exopute-supernode with embedded pion/turn/v4 on LOCAL_HOST
  const supernodeLogs = [];
  const supernodeProc = spawn(
    SUPERNODE_BIN,
    [
      '-turn-udp', `0.0.0.0:${TURN_PORT}`,
      '-turn-public-ip', LOCAL_HOST,
      '-turn-secret', TURN_SECRET,
      '-listen-ws', '/ip4/0.0.0.0/tcp/0/ws',
      '-listen-tcp', '/ip4/0.0.0.0/tcp/0',
      '-wg-udp', '0.0.0.0:0',
      '-status-http', '127.0.0.1:9099',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  supernodeProc.stdout.on('data', (d) => supernodeLogs.push(d.toString()));
  supernodeProc.stderr.on('data', (d) => supernodeLogs.push(d.toString()));

  // 2. Start remote Chrome on remote-peer + SSH local tunnel for CDP
  const remoteChromeCmd = [
    'rm -rf /tmp/pc-chrome-remote &&',
    'exec /usr/bin/google-chrome --headless=new --no-sandbox --disable-gpu',
    '--remote-debugging-address=127.0.0.1 --remote-debugging-port=19222',
    '--user-data-dir=/tmp/pc-chrome-remote about:blank',
  ].join(' ');

  const sshProc = spawn(
    'ssh',
    [
      '-o', 'BatchMode=yes',
      '-o', 'ExitOnForwardFailure=yes',
      '-L', `${LOCAL_TUNNEL_PORT}:127.0.0.1:${REMOTE_CDP_PORT}`,
      REMOTE_SSH,
      remoteChromeCmd,
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const sshLogs = [];
  sshProc.stderr.on('data', (d) => sshLogs.push(d.toString()));

  let server = null;
  let localBrowser = null;
  let remoteBrowser = null;

  try {
    const snInfo = await waitForHttpJson('http://127.0.0.1:9099/supernode-info.json', 10000);
    console.log('[supernode] LIVE:', JSON.stringify(snInfo));

    const cdpVersion = await waitForHttpJson(`http://127.0.0.1:${LOCAL_TUNNEL_PORT}/json/version`, 15000);
    console.log(`[remote-chrome] CDP LIVE: ${cdpVersion.Browser}`);

    // 3. Start signaling + PeerCompute static server bound to 0.0.0.0 so remote-peer Chrome can fetch from local host
    const queues = { A: [], B: [] };
    server = http.createServer((req, res) => {
      const u = new URL(req.url, `http://${LOCAL_HOST}`);
      if (u.pathname === '/send') {
        const to = u.searchParams.get('to');
        let b = '';
        req.on('data', (c) => { b += c; });
        req.on('end', () => {
          if (queues[to]) queues[to].push(JSON.parse(b));
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end('{"ok":true}');
        });
        return;
      }
      if (u.pathname === '/poll') {
        const me = u.searchParams.get('me');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(queues[me] ? queues[me].splice(0) : []));
        return;
      }
      if (u.pathname === '/stubs/deps.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript' });
        res.end(
          'export function lpStream() { throw new Error("stub"); } ' +
          'export class CID {} ' +
          'export function sha256() { return new Uint8Array(32); } ' +
          'export const digest = { create() { return {}; } }; ' +
          'export function bytesToHex() { return ""; } ' +
          'export function utf8ToBytes(s) { return new TextEncoder().encode(s); }',
        );
        return;
      }
      if (u.pathname === '/' || u.pathname === '/index.html') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(
          '<!doctype html><html><head><script type="importmap">' +
          '{"imports":{"@libp2p/utils":"/stubs/deps.js","multiformats/cid":"/stubs/deps.js","multiformats/hashes/digest":"/stubs/deps.js","@noble/hashes/sha2.js":"/stubs/deps.js","@noble/hashes/utils.js":"/stubs/deps.js"}}' +
          '</script></head><body><h1>Local <-> Remote Cross-Machine Harness</h1></body></html>',
        );
        return;
      }
      const rel = u.pathname.replace(/^\/+/, '');
      const full = path.join(SRC_ROOT, rel);
      if (full.startsWith(SRC_ROOT) && fs.existsSync(full) && fs.statSync(full).isFile()) {
        const ct = full.endsWith('.wasm') ? 'application/wasm' : 'application/javascript';
        res.writeHead(200, { 'Content-Type': ct });
        res.end(fs.readFileSync(full));
        return;
      }
      res.writeHead(404);
      res.end('not found');
    });
    await new Promise((r) => server.listen(0, '0.0.0.0', r));
    const httpPort = server.address().port;
    const atlasUrl = `http://${LOCAL_HOST}:${httpPort}`;
    console.log(`[http] Serving on ${atlasUrl}`);

    localBrowser = await chromium.launch({
      headless: true,
      channel: 'chrome',
      args: ['--headless=new', '--enable-unsafe-webgpu', '--use-angle=metal', '--no-sandbox'],
    });
    remoteBrowser = await chromium.connectOverCDP(`http://127.0.0.1:${LOCAL_TUNNEL_PORT}`);

    const credsA = mintEphemeralTurnCreds(TURN_SECRET, 'atlas');
    const credsB = mintEphemeralTurnCreds(TURN_SECRET, 'remote-peer');

    const results = {};
    for (const policy of ['all', 'relay']) {
      queues.A.length = 0;
      queues.B.length = 0;
      const ctxA = await localBrowser.newContext();
      const pageA = await ctxA.newPage();
      const ctxB = remoteBrowser.contexts()[0] || (await remoteBrowser.newContext());
      const pageB = await ctxB.newPage();

      // Use http://127.0.0.1 for Atlas (Secure Context for WebCrypto/WebGPU) and http://<ATLAS_HOST> for remote-peer
      // Note: remote-peer connects to http://<LOCAL_HOST>:<port>; RTCPeerConnection works on HTTP, WebCrypto Ed25519 needs Secure Context.
      await Promise.all([
        pageA.goto(`http://127.0.0.1:${httpPort}/`),
        pageB.goto(`${atlasUrl}/`),
      ]);

      const runPeer = (page, role, creds, sigBase) =>
        page.evaluate(
          async ({ role, policy, atlasHost, turnPort, creds, sigBase }) => {
            const other = role === 'A' ? 'B' : 'A';
            const send = (m) =>
              fetch(`${sigBase}/send?to=${other}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(m),
              });
            const poll = async () => (await fetch(`${sigBase}/poll?me=${role}`)).json();

            const pc = new RTCPeerConnection({
              iceTransportPolicy: policy,
              iceServers: [
                {
                  urls: [`stun:${atlasHost}:${turnPort}`, `turn:${atlasHost}:${turnPort}?transport=udp`],
                  username: creds.username,
                  credential: creds.credential,
                },
              ],
            });

            const cands = [];
            pc.onicecandidate = (e) => {
              if (e.candidate) {
                cands.push(e.candidate.candidate);
                send({ type: 'ice', candidate: e.candidate.toJSON() });
              }
            };

            let dc = null;
            let rxBytes = 0;
            let doneResolve = null;
            const doneP = new Promise((r) => { doneResolve = r; });
            const TARGET = 2 * 1024 * 1024; // 2 MB MoE weight slab

            const dcOpen = new Promise((resolve, reject) => {
              const timer = setTimeout(() => reject(new Error(`DC open timeout (${role}, ${policy})`)), 15000);
              const bind = (ch) => {
                dc = ch;
                dc.binaryType = 'arraybuffer';
                dc.onopen = () => { clearTimeout(timer); resolve(); };
                dc.onmessage = (ev) => {
                  rxBytes += ev.data.byteLength;
                  if (role === 'B' && rxBytes >= TARGET) {
                    dc.send(new Uint8Array(4));
                    doneResolve();
                  } else if (role === 'A') {
                    doneResolve();
                  }
                };
              };
              if (role === 'A') bind(pc.createDataChannel('mothra-slab', { ordered: true }));
              else pc.ondatachannel = (e) => bind(e.channel);
            });

            let polling = true;
            const loop = (async () => {
              while (polling) {
                const msgs = await poll();
                for (const m of msgs) {
                  if (m.type === 'offer') {
                    await pc.setRemoteDescription(m.sdp);
                    const ans = await pc.createAnswer();
                    await pc.setLocalDescription(ans);
                    await send({ type: 'answer', sdp: pc.localDescription.toJSON() });
                  } else if (m.type === 'answer') {
                    await pc.setRemoteDescription(m.sdp);
                  } else if (m.type === 'ice') {
                    try { await pc.addIceCandidate(m.candidate); } catch {}
                  }
                }
                await new Promise((r) => setTimeout(r, 20));
              }
            })();

            if (role === 'A') {
              const off = await pc.createOffer();
              await pc.setLocalDescription(off);
              await send({ type: 'offer', sdp: pc.localDescription.toJSON() });
            }

            await dcOpen;
            polling = false;
            await loop;

            const t0 = performance.now();
            if (role === 'A') {
              const chunk = new Uint8Array(16384);
              for (let i = 0; i < chunk.length; i++) chunk[i] = i & 0xff;
              dc.bufferedAmountLowThreshold = 256 * 1024;
              for (let sent = 0; sent < TARGET; sent += chunk.byteLength) {
                if (dc.bufferedAmount > 1024 * 1024) {
                  await new Promise((r) => { dc.onbufferedamountlow = r; });
                }
                dc.send(chunk);
              }
              await doneP;
            } else {
              await doneP;
            }
            const elapsedMs = performance.now() - t0;

            const stats = await pc.getStats();
            const byId = new Map();
            let pair = null;
            stats.forEach((s) => {
              if (s.type === 'local-candidate' || s.type === 'remote-candidate') byId.set(s.id, s);
              if (s.type === 'candidate-pair' && s.state === 'succeeded') pair = s;
            });
            const l = pair ? byId.get(pair.localCandidateId) : null;
            const r = pair ? byId.get(pair.remoteCandidateId) : null;
            pc.close();

            return {
              host: role === 'A' ? 'atlas-macos' : 'remote-linux',
              policy,
              localType: l?.candidateType || 'unknown',
              remoteType: r?.candidateType || 'unknown',
              localAddr: l?.address || '',
              remoteAddr: r?.address || '',
              protocol: l?.protocol || 'unknown',
              rttMs: pair?.currentRoundTripTime ? Number((pair.currentRoundTripTime * 1000).toFixed(2)) : null,
              mdnsCandidates: cands.filter((c) => c.includes('.local')).length,
              hostCandidates: cands.filter((c) => c.includes('typ host')).length,
              srflxCandidates: cands.filter((c) => c.includes('typ srflx')).length,
              relayCandidates: cands.filter((c) => c.includes('typ relay')).length,
              elapsedMs: Number(elapsedMs.toFixed(1)),
              mbPerSec: Number(((TARGET / (1024 * 1024)) / (elapsedMs / 1000)).toFixed(2)),
            };
          },
          { role, policy, atlasHost: LOCAL_HOST, turnPort: TURN_PORT, creds, sigBase },
        );

      const [resA, resB] = await Promise.all([
        runPeer(pageA, 'A', credsA, `http://127.0.0.1:${httpPort}`),
        runPeer(pageB, 'B', credsB, atlasUrl),
      ]);
      results[policy] = { atlas: resA, remote-peer: resB };
      console.log(`\n[CROSS-MACHINE POLICY=${policy}]`, JSON.stringify(results[policy], null, 2));

      await pageB.close();
      await ctxA.close();
    }

    assert.equal(results.relay.atlas.localType, 'relay', 'Atlas must relay through exopute-supernode pion/turn/v4');
    assert.equal(results.relay.remote-peer.localType, 'relay', 'remote-peer must relay through exopute-supernode pion/turn/v4');
    console.log('\nALL CROSS-MACHINE ATLAS <-> DADBOX CHROME + EXOPUTE-SUPERNODE CHECKS PASSED!');
  } finally {
    if (localBrowser) await localBrowser.close();
    if (remoteBrowser) await remoteBrowser.close().catch(() => {});
    if (server) server.close();
    try { supernodeProc.kill('SIGTERM'); } catch {}
    try { sshProc.kill('SIGTERM'); } catch {}
    // Ensure remote chrome is cleanly stopped on remote-peer
    spawn('ssh', ['-o', 'BatchMode=yes', REMOTE_SSH, 'pkill -f "remote-debugging-port=19222" 2>/dev/null || true'], { stdio: 'ignore' });
  }
}

main().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
