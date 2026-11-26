# 04 — Scaling `secretworkshop.net` Relay / STUN / TURN / ICE, Cloud Run Failover Costs & Supernode Offload

> **Current state:** Production PeerCompute currently relies on a single Linode VPS at `secretworkshop.net` running:
> - `peercompute/src/relay-go/main.go` on `127.0.0.1:8080` behind nginx TLS (`443`, `proxy_read_timeout 3600s`), serving `/peercompute/config/relay-config.json`.
> - `coturn` (`scripts/start-turn-prod.sh`) on UDP/TCP `3478` with ports `49152–65535`, **`total-quota=200`**, **`bps-capacity=0`**, and **publicly exposed static credentials (`peer:compute`)** in `config/relay.json`.
> - Public Google STUN (`stun:stun.l.google.com:19302`) and `relayRetention: { mode: "logn", min: 1, max: 10 }` + `dropRelayOnDirect: true`.
>
> **Target state:** A hardened, multi-tier relay/ICE architecture that fixes `secretworkshop.net`'s immediate breaking points, adds **zero-idle-cost automatic failover** (Cloudflare Realtime TURN + GCP Cloud Run WSS signaling failover), quantifies exact monthly/burst cloud bills, and uses **User Native Supernodes** (Doc 01) to absorb 70–95% of scaling load at `$0` operator cloud cost.

---

## 1. Bottleneck Audit: Where `secretworkshop.net` Gets Crushed First

Before throwing cloud money at failover, inspect the exact hard ceilings baked into the current repo config (`peercompute/src/relay-go/main.go`, `scripts/start-turn-prod.sh`, `config/relay.json`) — ordered by what breaks **first** under load:

| # | Breaking Point | Current Repo Value | What Happens Under Load |
|---|---|---|---|
| **1 (Breaks First!)** | **`coturn` `total-quota` + static `peer:compute`** (`scripts/start-turn-prod.sh:138`, `config/relay.json:37-38`) | `total-quota=200`, `user=peer:compute`, `bps-capacity=0` | Only **200 total TURN allocations** globally! Just ~100 symmetric-NAT users (2 allocations/peer) OR a single automated scraper abusing the public `peer:compute` credentials exhausts TURN for everyone AND saturates Linode bandwidth with zero per-user bitrate cap! |
| **2** | **`relay-go` circuit & reservation ceiling** (`peercompute/src/relay-go/main.go:1142-1143`) | `MaxReservations = 1000`, `MaxCircuits = 1000`, `MaxReservationsPerIP = 32`, `MaxReservationsPerASN = 128` | Hard stops accepting new browser circuit reservations at **1,000 concurrent peers** (or **128 peers on one mobile/campus carrier ASN**, e.g. AT&T/Verizon CGNAT or a university Wi-Fi!). |
| **3** | **Directory & dynamic topic caps** (`relay-go/main.go:47-52`) | `defaultMaxDynamicTopics = 512`, `maxDirectoryEntries = 4096` | Once >512 rooms/WG networks exist concurrently, new topics are rejected; directory evicts active peers past 4,096. |
| **4** | **Data-topic relay egress & GossipSub fanout** (`relay-go/main.go:67-70`, `config/relay.json:12-13`) | `D=8, Dhi=32`, data topics subscribed unless `RELAY_CONTROL_ONLY_MODE=1` | If clients fail direct WebRTC upgrade or stay on relay data topics, fanout bandwidth scales nonlinearly and saturates Linode CPU/NIC. |
| **5** | **Single-origin bootstrap SPOF** (`config/relay.json:7`) | `https://secretworkshop.net/peercompute/config/relay-config.json` | If Linode goes down or gets DDoS'd, browsers cannot even fetch `relay-config.json` to discover healthy fallback relays or TURN servers! |

---

## 2. The GCP Cloud Run Failover Reality Check (What Works vs What Breaks)

Big dog asked specifically: *"give me an idea how much it would cost to run a failover cloud run service that would spin up when my linode on secretworkshop.net gets crushed."*

### 2.1 Hard Platform Constraints (Critical!)

| Capability | Supported on GCP Cloud Run? | Technical Reason & Consequence |
|---|---|---|
| **Go libp2p WSS Signaling / Relay (`relay-go`)** | **YES** (with caveats below) | Cloud Run supports HTTP/1.1, HTTP/2, gRPC, and **WebSockets over HTTPS/WSS (`443`)**, scales cleanly from **`0` idle instances** up to hundreds in ~1–3s for a ~20 MB Go container, and allows up to **1,000 concurrent WebSockets per container instance**. |
| **HTTP `/relay-config.json`, Discovery API & Ephemeral TURN Token Minter** | **YES (Ideal fit!)** | Sub-millisecond stateless Go handlers; practically free under Cloud Run's monthly free tier. |
| **STUN / TURN (`coturn` UDP `3478`, TCP `3478`, TLS `5349`)** | **NO — IMPOSSIBLE** | Cloud Run **does NOT support UDP** at all, and all ingress passes through Google Front End (GFE) Layer-7 HTTP/HTTPS load balancing, which rejects non-HTTP raw TURN-over-TCP/TLS handshakes. **You CANNOT run `coturn` on Cloud Run.** |
| **Native WireGuard UDP (`51820`)** | **NO — IMPOSSIBLE** | No UDP ingress. (Cloud Run CAN relay browser WSS-encapsulated WG control/fallback frames, though bulk data egress is pricey.) |

### 2.2 Two Engineering Gotchas When Running `relay-go` on Cloud Run

1. **60-Minute Hard WebSocket Timeout (`--timeout=3600`):**
   - Cloud Run's default request timeout is 5 minutes and its **absolute maximum is 60 minutes**. At 60m00s, GFE forcibly resets every open WebSocket!
   - **Fix:** Pass `--timeout=3600` on deploy, and add **jittered proactive client reconnect** at 48–55 minutes in `PeerConnectionRecovery.js` (remembering that once direct WebRTC or Supernode links are established, `dropRelayBootstrapOnDirect: true` drops the Cloud Run socket within seconds anyway!).
2. **Multi-Instance Split-Brain (`max-instances > 1`):**
   - Currently, `relay-go/main.go` stores `peerDirectoryStore`, GossipSub topic meshes, and Circuit-Relay v2 reservations **in local process memory**.
   - If Cloud Run scales to 5 containers (`max-instances=5`), Alice connected to Container #1 cannot discover or circuit-relay to Bob connected to Container #2!
   - **Three clean fixes (pick by scale):**
     - **Up to ~900 concurrent failover peers (Simplest):** Pin `--max-instances=1 --concurrency=1000 --cpu=2 --memory=2Gi` (zero split-brain, zero Redis cost!).
     - **1,000–10,000 concurrent failover peers (Sharded Stateless Routing):** Route clients to deterministic room/network shard URLs or run a tiny **Redis/Valkey pubsub bridge** (or libp2p inter-instance mesh via VPC Direct Egress) synchronizing `peerDirectoryStore` + WebRTC SDP signaling while keeping circuit-relay strictly short-lived (`RELAY_CONTROL_ONLY_MODE=1`, `RELAY_CIRCUIT_DATA_MB=2`).
     - **Even better:** Keep Cloud Run strictly for **WSS signaling + discovery + ephemeral TURN token minting**, while **Supernodes + Cloudflare TURN** handle actual data/media relay!

---

## 3. Verified 2025/2026 Unit Pricing & Realistic Failover Cost Tables

### 3.1 Baseline Infrastructure Unit Rates

| Provider / Service | Idle Standby Cost | Compute / Allocation Rate | Bandwidth / Egress Rate | Notes |
|---|---|---|---|---|
| **GCP Cloud Run** (Tier 1, e.g. `us-central1`, `min-instances=0`) | **`$0.00/mo`** | Request-based: **`$0.000024/vCPU-sec`**, **`$0.0000025/GiB-sec`** *(Free tier: 180k vCPU-s + 360k GiB-s/mo)* | **`$0.12/GiB`** (0–1 TB), `$0.11/GiB` (1–10 TB), `$0.08/GiB` (>10 TB) *(1 GiB free)* | WebSockets keep an instance billed for the full socket lifetime. **Egress is the main cost driver!** |
| **Cloudflare Realtime TURN** | **`$0.00/mo`** | `$0` (unlimited STUN at `stun.cloudflare.com:3478`) | **1,000 GB (1 TB) FREE / mo**, then **`$0.05/GB`** ($50/TB) | Global 300+ PoPs, DDoS-proof, native ephemeral HMAC credentials! Perfect zero-idle TURN failover. |
| **Linode / Akamai** (Current `secretworkshop.net`) | Existing plan (`$5–$48/mo`) | Flat monthly VPS | **1–20 TB included**, then **`$0.005/GB`** ($5/TB) overage (US/EU) | 24× cheaper egress than GCP Cloud Run! |
| **Hetzner Cloud VPS** (`coturn` / overflow `relay-go`) | **`~€4.35–€8.50/mo`** (~$4.75–$9.25) | 2–4 vCPU, 4–8 GB RAM | **20 TB included**, then **`€1.00/TB`** (~$1.10/TB) overage | Unbeatable €/TB for sustained TURN/relay volume! Dedicated boxes offer unmetered 1–10 Gbps. |
| **User Native Supernodes** (Doc 01) | **`$0.00/mo`** (operator) | User-contributed hardware | **`$0.00/mo`** (operator) | Distributed residential/VPS uplinks + local RTT advantage. |

### 3.2 Concrete Failover Scenarios: What You Actually Pay When Linode Gets Crushed

*Assumptions:*
- With `dropRelayBootstrapOnDirect: true` and `RELAY_CONTROL_ONLY_MODE=1`, a browser uses Cloud Run WSS only for bootstrap, presence/directory, and WebRTC/WG signaling (~1–3 KB/s average, or ~5–10 MB/user/hour if held open; much less once dropped after direct WebRTC!).
- Roughly **15%–20%** of real-world internet users sit behind symmetric NAT / strict corporate firewalls and require **TURN relay** (~1.5 Mbps average for video/screen or ~150 KB/s for active WG/file/game traffic).

| Scenario | Traffic Profile | Cloud Run WSS Compute | Cloud Run Egress (`$0.12/GiB`) | Cloudflare TURN Failover | **Total Failover Bill** |
|---|---|---|---|---|---|
| **0. Normal Month (Linode Healthy)** | `0` failover traffic (`min-instances=0`) | `$0.00` | `$0.00` | `$0.00` (1 TB free) | **`$0.00 / mo`** |
| **1. Short Spike Outage (4 Hours)** | **1,000 concurrent peers**; signaling-only on Cloud Run (2× 1 vCPU / 1 GiB) + 50 GB TURN | `$0.76` *(covered by free tier → `$0.00`)* | ~4 GB → **`$0.36`** | 50 GB < 1 TB free → **`$0.00`** | **`< $1` (`~$0.36`)** |
| **2. Viral Launch Day (24 Hours Crushed)** | **5,000 concurrent peers**; signaling-only on Cloud Run (8× 2 vCPU / 2 GiB) + 1.5 TB TURN | `~$36.80` *(~$32 after free tier)* | ~150 GB → **`$17.88`** | 1.5 TB → 500 GB over free = **`$25.00`** | **`~$75 / day`** |
| **3. Massive Crush (24 Hours, 25,000 Peers)** | **25,000 concurrent peers**; signaling-only on Cloud Run (30× 2 vCPU / 2 GiB) + 8 TB TURN | `~$138.00` | ~750 GB → **`$89.88`** | 8 TB → 7 TB over free = **`$350.00`** | **`~$578 / day`** |
| **4. THE COST TRAP (Bulk Relay on Cloud Run!)** | **5,000 peers for 24h**, *forgetting* `RELAY_CONTROL_ONLY_MODE=1` so Cloud Run relays 5 TB of game/video/file bytes! | `~$55.00` | **5,000 GiB → `$560.00/day`!** | `$25.00` | **`~$640 / day` (~$19,200/mo!!)** |

### 3.3 Sustained Multi-TB Relay Comparison (If Traffic Stays High All Month: 10 TB Relayed / Month)

| Option for 10 TB / Month Relayed | Monthly Cost | Ops Effort | DDoS / Global Reach |
|---|---|---|---|
| **GCP Cloud Run (Bulk WSS Relay)** | **~$1,150 / mo** | Low | Global GFE, **NO UDP/TURN** |
| **Cloudflare Realtime TURN** | **~$450 / mo** *(1 TB free + 9 TB × $50)* | **Zero** | **300+ PoPs, Anycast DDoS-proof** |
| **Linode Secondary `coturn` VPS** | **~$50–$90 / mo** | Medium | Single-region unless multi-VPS |
| **2× Hetzner Cloud `coturn` VPS (40 TB bundled)** | **~$18 / mo** | Medium | EU/US East/West/SG regions |
| **50 User Native Supernodes (200 GB/mo each)** | **`$0 / mo`** | Automated via Root Registry | Hyper-local, scales with users! |

> **Bottom Line for Big Dog:**
> - **YES**, deploy a scale-to-zero **Cloud Run `relay-go` failover service** — it costs **`$0.00/mo`** while Linode is healthy and **`< $1`** to survive a 4-hour 1,000-user spike!
> - **ALWAYS set `RELAY_CONTROL_ONLY_MODE=1`, `RELAY_CIRCUIT_DATA_MB=2`, `--timeout=3600`, and a hard GCP billing budget + `--max-instances` cap** (e.g. `max-instances=10`) on Cloud Run so a bug or DDoS can NEVER run up a `$19k` GCP egress bill!
> - **NEVER try to run TURN on Cloud Run** — wire **Cloudflare Realtime TURN** (free up to 1 TB/mo, `$0` idle!) as your zero-ops failover TURN, and add 1–2 cheap Hetzner `coturn` nodes only if sustained monthly TURN traffic ever crosses ~2–3 TB/mo!

---

## 4. How User Native Supernodes Change the Scaling Curve

User Native Supernodes (Doc 01) don't just add arbitrary-socket relaying — they turn relay/TURN scaling from a **centralized quadratic cost problem** into a **self-scaling slime-mold fabric**:

### Offload Math (Assuming Average Peer Generates 250 MB/Month of Relayed Fallback/WG-Bridge Traffic)

| Active Monthly Users | Raw Relayed Load (15–20% Relayed) | Operator Cost **Without** Supernodes (Linode + CF TURN) | Active Community Supernodes (200 GB/mo avg cap each) | Load Absorbed by Supernodes | Residual Centralized Cloud Cost |
|---|---|---|---|---|---|
| **500 users** | ~125 GB/mo | `$0` (Linode + CF 1 TB free) | 2 supernodes | 80–100% | **`$0 / mo`** |
| **5,000 users** | ~1.25 TB/mo | `~$15–$25/mo` | 10 supernodes (2 TB cap) | ~85% (~1.05 TB) | **`$0 / mo`** (200 GB fits in Linode/CF free tier!) |
| **25,000 users** | ~6.25 TB/mo | `~$265/mo` (CF) or `~$20/mo` (Hetzner) | 40 supernodes (8 TB cap) | ~90% (~5.6 TB) | **`$0 / mo`** (~650 GB fits in Linode + CF 1 TB free!) |
| **100,000 users** | ~25 TB/mo | `~$1,200/mo` (CF) or `~$45/mo` (3× Hetzner) | 150 supernodes (30 TB cap) | ~92% (~23 TB) | **`~$0–$18 / mo`** |

### Why Supernodes Align With PeerCompute's Core Conjecture
Each browser runs PeerCompute's throughput-driven topology selector (`ThroughputTopologyPolicy.js`) across candidate relays/Supernodes too:
- Peers measure actual RTT + throughput across nearby Root-signed Supernodes vs `secretworkshop.net`.
- High-bandwidth, low-latency Supernodes naturally attract local regional clusters (slime-mold reinforcement), while congested Supernodes automatically shed load as their heartbeat reports rising utilization or client RTT climbs.
- `secretworkshop.net` and Cloud Run stay lightweight: **policy signing, health scoring, discovery, and last-resort signaling**.

---

## 5. Recommended 4-Tier Failover Architecture

```mermaid
flowchart TD
    Client["Browser Peer (NetworkManager)"]

    subgraph Config["Step 1: Resilient Bootstrap Config (Never SPOF)"]
        CFWorker["Primary: Cloudflare Worker / CDN (config.exopute.net/relay-config.json)\n+ Ephemeral TURN Token Endpoint"]
        LinodeCfg["Fallback 1: https://secretworkshop.net/peercompute/config/relay-config.json"]
        PagesCfg["Fallback 2: GitHub Pages Static Seed List (docs/config/fallback-bootstrap.json)"]
    end

    subgraph Signaling["Step 2: Ordered WSS Signaling & Directory Failover"]
        S1["1. secretworkshop.net Linode relay-go (Primary)"]
        S2["2. Top-K Healthy Root-Signed Native Supernodes (Lowest RTT)"]
        S3["3. GCP Cloud Run relay-go Failover (min-instances=0, CONTROL_ONLY, max-instances=10)"]
    end

    subgraph ICE["Step 3: Ordered ICE / STUN / TURN Cascade"]
        I1["1. Direct Host / Reflexive WebRTC via Free STUN (stun.cloudflare.com + stun.l.google.com)"]
        I2["2. secretworkshop.net Linode coturn (Ephemeral HMAC Creds, quota=2000+)"]
        I3["3. Root-Signed Supernode Embedded TURN (pion/turn)"]
        I4["4. Cloudflare Realtime TURN (1 TB Free, $0.05/GB Burst) / Optional Hetzner coturn"]
    end

    Client --> CFWorker
    CFWorker -.->|"If unreachable"| LinodeCfg
    LinodeCfg -.->|"If unreachable"| PagesCfg

    Client --> S1
    S1 -.->|"Timeout / 503 / Conn Refused"| S2
    S2 -.->|"Pool Saturated"| S3

    Client --> I1
    I1 -.->|"Symmetric NAT"| I2
    I2 -.->|"Quota Full / Down"| I3
    I3 -.->|"No Supernode TURN"| I4
```

---

## 6. Concrete Action Plan (Immediate Wins vs Failover Buildout)

### 6.1 Immediate Zero-Cost Hardening on `secretworkshop.net` (Do First!)
1. **Kill Static `peer:compute` TURN Credentials:** Switch `scripts/start-turn-prod.sh` from `lt-cred-mech` + `user=peer:compute` to **`use-auth-secret` + `static-auth-secret=<secret>`** (RFC 8489 time-limited HMAC credentials valid for 15–30 minutes), minted dynamically by a tiny `/api/v1/ice-credentials` endpoint!
2. **Raise `coturn` Capacity & Add Abuse Caps:**
   - Raise `PCSERVER_TURN_TOTAL_QUOTA` from `200` → **`2000`** (with `user-quota=12` per ephemeral user and `max-bps=1500000` — 1.5 Mbps/allocation cap so one abusive client can't saturate Linode's NIC).
   - Add `denied-peer-ip=10.0.0.0-10.255.255.255`, `172.16.0.0-172.31.255.255`, `192.168.0.0-192.168.255.255`, `169.254.0.0-169.254.255.255`, `127.0.0.0-127.255.255.255` to block TURN SSRF!
3. **Tune `relay-go` Limits & Linux FDs:**
   - Ensure systemd unit sets `LimitNOFILE=65536` and nginx sets `worker_connections 8192`.
   - Raise `MaxReservations` / `MaxCircuits` (configurable via env, e.g. `4000`) and keep `RELAY_CONTROL_ONLY_MODE=1` on high-traffic public relays so data topics stay P2P.
4. **Eliminate Single-Origin `relay-config.json` SPOF:**
   - Mirror/proxy `relay-config.json` behind a **Cloudflare Worker** (`config.exopute.net/relay-config.json`) that health-probes `secretworkshop.net` every 30s, swaps in the Cloud Run WSS multiaddr + Cloudflare Realtime TURN ephemeral credentials automatically if Linode fails 2 consecutive probes, and falls back to a static GitHub Pages seed list if all else fails!

### 6.2 Cloud Run Failover Deployment Blueprint (Ready-to-Containerize)

```dockerfile
# Minimal ~20 MB static Go failover container for peercompute/src/relay-go
FROM golang:1.24-alpine AS build
WORKDIR /src
COPY peercompute/src/relay-go/ .
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /out/relay-go .

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /out/relay-go /relay-go
ENV RELAY_LISTEN_HOST=0.0.0.0 \
    RELAY_LISTEN_PORT=8080 \
    RELAY_PUBLIC_PROTOCOL=wss \
    RELAY_PUBLIC_PORT=443 \
    RELAY_CONTROL_ONLY_MODE=1 \
    RELAY_CIRCUIT_DURATION_SEC=300 \
    RELAY_CIRCUIT_DATA_MB=2
EXPOSE 8080
ENTRYPOINT ["/relay-go"]
```

Recommended `gcloud run deploy` guardrails:
- `--min-instances=0` (guarantees **`$0.00/mo`** idle cost!)
- `--max-instances=1` initially (up to ~1,000 concurrent WSS failover peers with zero multi-instance directory split-brain!), or `--max-instances=10` once sharded/Redis directory bridging is added
- `--concurrency=1000 --cpu=2 --memory=2Gi --timeout=3600`
- `--session-affinity` enabled for WebSocket stickiness
- Hard GCP Billing Budget Alert at `$10 / $25 / $50` + Pub/Sub auto-cap webhook so runaway egress is impossible.
- **Persistent Relay Identity:** Mount `RELAY_IDENTITY_FILE` from GCP Secret Manager so the Cloud Run failover PeerId stays constant across cold starts (`bootstrapPeers` multiaddr never changes!).

### 6.3 Recommended Budget Stack by Growth Stage

| Stage | Monthly Budget | Architecture |
|---|---|---|
| **Today → 1,000 concurrent** | **`$0` incremental** (existing Linode) | Hardened `secretworkshop.net` (`use-auth-secret` coturn + `quota=2000`) + **Cloudflare Realtime TURN** (1 TB free) + **Cloud Run WSS Failover** (`min=0, max=1`) + Cloudflare Worker health-checked config. |
| **1,000 → 10,000 concurrent** | **`~$10–$25 / mo`** | Add **10–25 User Native Supernodes** (Root-signed pool) + 1× Hetzner Cloud `coturn`/`relay-go` overflow node (`~€8/mo`, 20 TB bundled) + Cloudflare TURN burst. |
| **10,000 → 100,000+ concurrent** | **`~$25–$60 / mo`** | **50–200+ User Native Supernodes** absorbing ~90% of transit/TURN/WG relay + 2–3 regional Hetzner edge anchors + Cloud Run stateless signaling/token failover. |
