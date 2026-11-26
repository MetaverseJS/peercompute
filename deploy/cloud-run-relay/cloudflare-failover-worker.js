/**
 * eXoPute Multi-Tier Bootstrap & Ephemeral TURN Failover Worker
 *
 * Eliminates the single-origin relay-config.json SPOF on secretworkshop.net:
 *   1. Probes primary Linode relay-config.json (bounded timeout).
 *   2. Merges healthy Root-signed User Native Supernodes + GCP Cloud Run WSS failover.
 *   3. Mints RFC 8489 time-limited HMAC-SHA1 ephemeral TURN credentials (for coturn
 *      use-auth-secret / Supernode pion/turn) and optionally calls Cloudflare Realtime
 *      TURN API when primary TURN is unhealthy.
 *
 * Works both on Cloudflare Workers runtime and in Node 24 unit tests via exported
 * pure helpers (`mintEphemeralTurnCredentials`, `buildFailoverRelayConfig`, `handleFailoverRequest`).
 */

const ENCODER = new TextEncoder();

function toBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Mint RFC 8489 / coturn `use-auth-secret` time-limited TURN credentials using WebCrypto HMAC-SHA1.
 */
export async function mintEphemeralTurnCredentials({
  secret,
  subject = 'exopute',
  ttlSeconds = 900,
  nowMs = Date.now()
} = {}) {
  if (typeof secret !== 'string' || secret.length < 16) {
    throw new Error('TURN auth secret must be at least 16 characters');
  }
  const safeTtl = Math.max(60, Math.min(86400, Math.floor(Number(ttlSeconds) || 900)));
  const cleanSubject = String(subject || 'exopute').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 48) || 'exopute';
  const expiryEpochSec = Math.floor(nowMs / 1000) + safeTtl;
  const username = `${expiryEpochSec}:${cleanSubject}`;

  const key = await crypto.subtle.importKey(
    'raw',
    ENCODER.encode(secret),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, ENCODER.encode(username)));
  return {
    username,
    credential: toBase64(sig),
    expiresAt: expiryEpochSec * 1000,
    ttlSeconds: safeTtl
  };
}

function uniqueStrings(list) {
  const out = [];
  const seen = new Set();
  for (const item of list || []) {
    const value = typeof item === 'string' ? item.trim() : '';
    if (!value || seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
}

/**
 * Build a resilient multi-tier relay-config.json payload combining:
 *   Tier 1: Primary Linode (if healthy)
 *   Tier 2: Healthy Root-signed Native Supernodes
 *   Tier 3: GCP Cloud Run WSS failover (appended last when primary healthy, promoted first on outage)
 */
export async function buildFailoverRelayConfig({
  primaryHealthy = true,
  primaryConfig = null,
  supernodeWssAddrs = [],
  supernodeTurnServers = [],
  cloudRunWssAddr = '',
  linodeTurnUrls = [
    'turn:secretworkshop.net:3478?transport=udp',
    'turn:secretworkshop.net:3478?transport=tcp'
  ],
  linodeTurnSecret = '',
  cloudflareTurnServers = [],
  subject = 'exopute',
  turnTtlSeconds = 900,
  nowMs = Date.now()
} = {}) {
  const primaryBootstrap = primaryHealthy && Array.isArray(primaryConfig?.bootstrapPeers)
    ? primaryConfig.bootstrapPeers
    : [];

  const bootstrapPeers = primaryHealthy
    ? uniqueStrings([...primaryBootstrap, ...supernodeWssAddrs, cloudRunWssAddr])
    : uniqueStrings([...supernodeWssAddrs, cloudRunWssAddr, ...primaryBootstrap]);

  const iceServers = [
    { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }
  ];

  if (primaryHealthy && linodeTurnUrls.length > 0 && linodeTurnSecret) {
    const creds = await mintEphemeralTurnCredentials({
      secret: linodeTurnSecret,
      subject,
      ttlSeconds: turnTtlSeconds,
      nowMs
    });
    iceServers.push({
      urls: [...linodeTurnUrls],
      username: creds.username,
      credential: creds.credential
    });
  } else if (primaryHealthy && Array.isArray(primaryConfig?.webrtc?.iceServers)) {
    for (const entry of primaryConfig.webrtc.iceServers) {
      if (!entry || !entry.urls) continue;
      const urls = Array.isArray(entry.urls) ? entry.urls : [entry.urls];
      if (urls.some((u) => typeof u === 'string' && u.startsWith('turn'))) {
        iceServers.push(entry);
      }
    }
  }

  for (const snTurn of supernodeTurnServers || []) {
    if (snTurn && snTurn.urls) iceServers.push(snTurn);
  }
  for (const cfTurn of cloudflareTurnServers || []) {
    if (cfTurn && cfTurn.urls) iceServers.push(cfTurn);
  }

  return {
    bootstrapPeers,
    pubsubType: primaryConfig?.pubsubType || 'gossipsub',
    gossipsub: primaryConfig?.gossipsub || { D: 8, Dhi: 32, Dout: 1 },
    webrtc: {
      ...(primaryConfig?.webrtc || {}),
      iceServers,
      preferDirect: true,
      dropRelayOnDirect: true,
      dropRelayBootstrapOnDirect: true,
      relayRetention: primaryConfig?.webrtc?.relayRetention || { mode: 'logn', min: 1, max: 10 }
    },
    failover: {
      mode: primaryHealthy ? 'primary-active' : 'failover-active',
      primaryHealthy,
      supernodeCount: uniqueStrings(supernodeWssAddrs).length,
      cloudRunConfigured: Boolean(cloudRunWssAddr),
      generatedAt: nowMs
    }
  };
}

export async function handleFailoverRequest(request, env = {}, { fetchImpl = fetch, nowMs = Date.now() } = {}) {
  const url = new URL(request.url);
  const headers = {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'cache-control': 'no-store'
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }

  const primaryUrl = env.PRIMARY_RELAY_CONFIG_URL || 'https://secretworkshop.net/peercompute/config/relay-config.json';
  const probeTimeoutMs = Math.max(500, Math.min(8000, Number(env.PRIMARY_PROBE_TIMEOUT_MS) || 2500));

  let primaryHealthy = false;
  let primaryConfig = null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), probeTimeoutMs);
    try {
      const resp = await fetchImpl(primaryUrl, { signal: controller.signal });
      if (resp.ok) {
        const parsed = await resp.json();
        if (parsed && Array.isArray(parsed.bootstrapPeers)) {
          primaryHealthy = true;
          primaryConfig = parsed;
        }
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    primaryHealthy = false;
  }

  const supernodeWssAddrs = String(env.SUPERNODE_WSS_ADDRS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  let cloudflareTurnServers = [];
  if (env.CF_TURN_TOKEN_ID && env.CF_TURN_API_TOKEN) {
    try {
      const cfResp = await fetchImpl(
        `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.CF_TURN_TOKEN_ID)}/credentials/generate-ice-servers`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${env.CF_TURN_API_TOKEN}`,
            'content-type': 'application/json'
          },
          body: JSON.stringify({ ttl: Number(env.TURN_TTL_SECONDS) || 900 })
        }
      );
      if (cfResp.ok) {
        const cfJson = await cfResp.json();
        if (Array.isArray(cfJson?.iceServers)) {
          cloudflareTurnServers = cfJson.iceServers;
        }
      }
    } catch {
      // Fall back cleanly to remaining ICE servers
    }
  }

  if (url.pathname.endsWith('/health')) {
    return new Response(JSON.stringify({ ok: true, primaryHealthy, checkedAt: nowMs }), { status: 200, headers });
  }

  const payload = await buildFailoverRelayConfig({
    primaryHealthy,
    primaryConfig,
    supernodeWssAddrs,
    cloudRunWssAddr: env.CLOUD_RUN_WSS_ADDR || '',
    linodeTurnSecret: env.LINODE_TURN_AUTH_SECRET || '',
    cloudflareTurnServers,
    turnTtlSeconds: Number(env.TURN_TTL_SECONDS) || 900,
    nowMs
  });

  return new Response(JSON.stringify(payload, null, 2), { status: 200, headers });
}

export default {
  async fetch(request, env) {
    return handleFailoverRequest(request, env);
  }
};
