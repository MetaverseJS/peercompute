import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  mintEphemeralTurnCredentials,
  buildFailoverRelayConfig,
  handleFailoverRequest
} from '../../deploy/cloud-run-relay/cloudflare-failover-worker.js';

const repoRoot = path.resolve(process.cwd());

test('start-turn-prod supports ephemeral use-auth-secret, SSRF denied-peer-ip, user-quota, and max-bps', (t) => {
  const runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-turn-hardened-'));
  t.after(() => fs.rmSync(runtimeDir, { recursive: true, force: true }));

  const result = spawnSync('bash', ['scripts/start-turn-prod.sh', '--dry-run'], {
    cwd: repoRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      PCSERVER_RUNTIME_DIR: runtimeDir,
      PCSERVER_TURN_AUTH_SECRET: 'super-secret-ephemeral-hmac-key-0123456789',
      PCSERVER_TURN_TOTAL_QUOTA: '2000',
      PCSERVER_TURN_USER_QUOTA: '12',
      PCSERVER_TURN_MAX_BPS: '1500000',
      PCSERVER_TURN_DENY_PRIVATE_PEERS: '1'
    }
  });

  assert.equal(result.status, 0, result.stderr || result.stdout);
  const conf = fs.readFileSync(path.join(runtimeDir, 'peercompute-turnserver.conf'), 'utf8');
  assert.match(conf, /^use-auth-secret$/m);
  assert.match(conf, /^static-auth-secret=super-secret-ephemeral-hmac-key-0123456789$/m);
  assert.doesNotMatch(conf, /^lt-cred-mech$/m);
  assert.doesNotMatch(conf, /^user=peer:compute$/m);
  assert.match(conf, /^total-quota=2000$/m);
  assert.match(conf, /^user-quota=12$/m);
  assert.match(conf, /^max-bps=1500000$/m);
  assert.match(conf, /^denied-peer-ip=169\.254\.0\.0-169\.254\.255\.255$/m);
  assert.match(conf, /^denied-peer-ip=10\.0\.0\.0-10\.255\.255\.255$/m);
});

test('mintEphemeralTurnCredentials produces RFC 8489 compatible HMAC-SHA1 credentials', async () => {
  const secret = 'test-turn-shared-secret-abcdef123456';
  const nowMs = 1_795_686_400_000;
  const creds = await mintEphemeralTurnCredentials({
    secret,
    subject: 'bigdog',
    ttlSeconds: 600,
    nowMs
  });

  assert.equal(creds.username, `${Math.floor(nowMs / 1000) + 600}:bigdog`);
  const expected = crypto.createHmac('sha1', secret).update(creds.username).digest('base64');
  assert.equal(creds.credential, expected);
  assert.equal(creds.expiresAt, (Math.floor(nowMs / 1000) + 600) * 1000);
});

test('buildFailoverRelayConfig prioritizes primary when healthy and promotes supernodes + Cloud Run on outage', async () => {
  const primaryAddr = '/dns4/secretworkshop.net/tcp/443/wss/p2p/12D3KooWPrimary';
  const snAddr = '/dns4/sn-1.exopute.net/tcp/443/wss/p2p/12D3KooWSupernode1';
  const cloudRunAddr = '/dns4/exopute-failover.run.app/tcp/443/wss/p2p/12D3KooWCloudRun';

  const healthy = await buildFailoverRelayConfig({
    primaryHealthy: true,
    primaryConfig: { bootstrapPeers: [primaryAddr] },
    supernodeWssAddrs: [snAddr],
    cloudRunWssAddr: cloudRunAddr,
    linodeTurnSecret: 'secret-key-for-linode-turn-0001',
    cloudflareTurnServers: [{ urls: 'turn:turn.cloudflare.com:3478?transport=udp', username: 'cf', credential: 'tok' }]
  });
  assert.deepEqual(healthy.bootstrapPeers, [primaryAddr, snAddr, cloudRunAddr]);
  assert.equal(healthy.failover.mode, 'primary-active');
  assert.ok(healthy.webrtc.iceServers.some((s) => String(s.username || '').includes(':exopute')));

  const outage = await buildFailoverRelayConfig({
    primaryHealthy: false,
    primaryConfig: null,
    supernodeWssAddrs: [snAddr],
    cloudRunWssAddr: cloudRunAddr,
    linodeTurnSecret: 'secret-key-for-linode-turn-0001',
    cloudflareTurnServers: [{ urls: 'turn:turn.cloudflare.com:3478?transport=udp', username: 'cf', credential: 'tok' }]
  });
  assert.deepEqual(outage.bootstrapPeers, [snAddr, cloudRunAddr]);
  assert.equal(outage.failover.mode, 'failover-active');
  assert.ok(!outage.webrtc.iceServers.some((s) => String(s.urls).includes('secretworkshop.net')));
  assert.ok(outage.webrtc.iceServers.some((s) => String(s.urls).includes('turn.cloudflare.com')));
});

test('handleFailoverRequest fails over cleanly when primary Linode probe fails', async () => {
  const req = new Request('https://config.exopute.net/relay-config.json');
  const mockFetch = async (target) => {
    if (String(target).includes('secretworkshop.net')) {
      throw new Error('ECONNREFUSED');
    }
    if (String(target).includes('rtc.live.cloudflare.com')) {
      return new Response(JSON.stringify({
        iceServers: [{ urls: ['turn:turn.cloudflare.com:3478?transport=udp'], username: 'u', credential: 'c' }]
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response('not found', { status: 404 });
  };

  const resp = await handleFailoverRequest(req, {
    SUPERNODE_WSS_ADDRS: '/dns4/sn-us1.exopute.net/tcp/443/wss/p2p/12D3KooWSN1',
    CLOUD_RUN_WSS_ADDR: '/dns4/failover.run.app/tcp/443/wss/p2p/12D3KooWCR1',
    CF_TURN_TOKEN_ID: 'tok-id',
    CF_TURN_API_TOKEN: 'api-tok'
  }, { fetchImpl: mockFetch, nowMs: 1_795_686_400_000 });

  assert.equal(resp.status, 200);
  const body = await resp.json();
  assert.equal(body.failover.mode, 'failover-active');
  assert.equal(body.failover.primaryHealthy, false);
  assert.deepEqual(body.bootstrapPeers, [
    '/dns4/sn-us1.exopute.net/tcp/443/wss/p2p/12D3KooWSN1',
    '/dns4/failover.run.app/tcp/443/wss/p2p/12D3KooWCR1'
  ]);
  assert.ok(body.webrtc.iceServers.some((s) => JSON.stringify(s.urls).includes('turn.cloudflare.com')));
});

test('Cloud Run failover deploy assets exist and enforce control-only mode + zero idle instances', () => {
  const dockerfile = fs.readFileSync(path.join(repoRoot, 'deploy/cloud-run-relay/Dockerfile'), 'utf8');
  const deploySh = fs.readFileSync(path.join(repoRoot, 'deploy/cloud-run-relay/deploy.sh'), 'utf8');
  assert.match(dockerfile, /RELAY_CONTROL_ONLY_MODE=1/);
  assert.match(dockerfile, /RELAY_CIRCUIT_DATA_MB=2/);
  assert.match(deploySh, /--min-instances=0/);
  assert.match(deploySh, /--timeout=3600/);
  const syntax = spawnSync('bash', ['-n', 'deploy/cloud-run-relay/deploy.sh'], { cwd: repoRoot, encoding: 'utf8' });
  assert.equal(syntax.status, 0, syntax.stderr);
});
