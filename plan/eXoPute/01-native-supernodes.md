# 01 — User Native-Installed Supernodes Subservient to the Root Node

> **Current state:** PeerCompute currently ships two separate native relay primitives:
> 1. `peercompute/src/relay-go/main.go` — production Go libp2p WSS/TCP Circuit-Relay v2 + GossipSub + peer directory server (deployed on `secretworkshop.net`).
> 2. `peercompute/src/host/native/NativeCompanion.js` & `scripts/lan-relay.mjs` — Node 24 libp2p WSS/WS LAN/Pi companion relay (`maxReservations: 16`, `maxConnections: 64`, `64 MiB / 300s` per circuit) that supports `hostedPeerIds` or open third-party relay mode, explicitly lacking TURN and root-signed delegation.
>
> **Target state:** A single user-installable native daemon (**`exopute-supernode`**) that runs on a user's desktop, home server, Raspberry Pi, or VPS, accepts and relays connections to **any authorized socket** (libp2p circuit-relay, STUN/TURN, WireGuard UDP↔WebRTC/WSS gateway, and arbitrary TCP/UDP/Unix service sockets), and remains **cryptographically subservient** to the ExoPute Root Node (or a private WireGuard network's Founder authority) with zero authority escalation.

---

## 1. Core Architectural Principle: Transit Without Authority

`plan/arch/node-roles.md` already establishes the foundational rule we must preserve without exception:

> **Supernode is a transport/connectivity capability, orthogonal to authority.** A Supernode never gains Root, Parent, state-arbitration, or identity-minting authority merely by forwarding packets or holding open sockets.

```mermaid
flowchart LR
    Root["Root Node Authority (Ed25519 Root Key)"]
    SN["User Native Supernode (exopute-supernode)"]
    B1["Browser Peer A"]
    B2["Browser Peer B / Native Host"]
    Svc["Authorized Target Socket (TCP / UDP / Unix / WG)"]

    Root -->|"1. Signs Short-Lived SupernodeDelegationCert"| SN
    Root -->|"2. Publishes Revocation & Health Directory"| B1
    B1 <-->|"3. Verifies Cert + E2EE Noise / WireGuard"| SN
    SN <-->|"4. Blind Encrypted Transit"| B2
    SN <-->|"5. Dual-ACL Checked Socket Relay"| Svc
```

### What "Subservient to the Root Node" Means Concrete-Engineering-Wise

| Property | Enforced Mechanism |
|---|---|
| **No self-appointment** | Browsers only trust a Supernode from the public pool if it presents a valid `SupernodeDelegationCert` signed by the Root Node's pinned Ed25519 public key (`rootPubKey`). |
| **Short-lived revocable leases** | Delegation certs expire every **15–60 minutes** (auto-renewed via Root heartbeat) and are checked against a signed `RevocationEpoch` / CRL gossiped over `peercompute-root-policy` and served via HTTP JSON. A misbehaving or compromised Supernode loses public routing within seconds. |
| **Scoped capabilities** | The cert explicitly lists what the Supernode is delegated to do (`capabilities: ["circuit-relay", "turn", "wg-bridge", "socket-relay"]`), rate/connection ceilings, and region/ASN tags. A Supernode cannot claim capabilities the Root did not sign. |
| **Blind E2EE transit** | All browser↔browser libp2p streams use Noise (`@libp2p/noise`, zero plaintext) and all browser↔overlay traffic uses WireGuard ChaCha20-Poly1305. The Supernode routes opaque ciphertext frames and cannot read or tamper with payloads. |
| **Zero state/policy override** | Supernodes cannot forge Root manifests, session policies, model-evidence receipts, or user identity records; browsers verify signatures directly against `rootPubKey` or network `founderPubKey`. |
| **Root kill-switch & drain** | Root can issue `drain` (stop accepting new circuits, finish active ones) or `revoke` (immediate client disconnect and blocklist) directives signed by `rootPubKey`. |

---

## 2. Cryptographic Trust Chain & Delegation Schemas

### 2.1 `exopute.supernode.delegation.v1`

Signed by the Root Node (`root-node/` Ed25519 authority key) and presented by the Supernode during libp2p `/exopute/supernode/hello/1.0.0` handshake and HTTP `/supernode-info.json`:

```json
{
  "schema": "exopute.supernode.delegation.v1",
  "certId": "sn-cert-9f3c2a1b",
  "rootPeerId": "12D3KooW...",
  "rootPubKey": "base64-ed25519-pubkey",
  "supernodePeerId": "12D3KooW...",
  "supernodePubKey": "base64-ed25519-pubkey",
  "ownerIdentityPubKey": "base64-ed25519-user-pubkey-optional",
  "issuedAt": 1795651200000,
  "expiresAt": 1795654800000,
  "policyEpoch": 42,
  "tier": "community-verified",
  "capabilities": {
    "libp2pCircuitRelay": true,
    "turnRelay": true,
    "wireguardBridge": true,
    "arbitrarySocketRelay": {
      "enabled": true,
      "scope": "owner-acl-and-signed-grant-only",
      "allowPublicEgress": false
    }
  },
  "endpoints": {
    "wss": ["/dns4/sn-42.exopute.net/tcp/443/wss/p2p/12D3KooW..."],
    "turn": ["turn:sn-42.exopute.net:3478?transport=udp", "turns:sn-42.exopute.net:5349?transport=tcp"],
    "wgUdp": "203.0.113.42:51820"
  },
  "limits": {
    "maxReservations": 256,
    "maxCircuits": 256,
    "maxCircuitBytesPerDir": 67108864,
    "maxTurnAllocations": 128,
    "maxBandwidthMbps": 100
  },
  "signature": "base64-ed25519-sig-by-rootPubKey"
}
```

### 2.2 Enrollment, Heartbeat & Reputation Loop

1. **Install & Keygen:** User installs `exopute-supernode`, which generates a persistent Ed25519 PeerId keypair (stored with `0600` permissions) and optionally links it to the user's eXoPute Identity Key (Doc 03) so the owner gets private-network admin control over their own box.
2. **Self-Probe & Challenge:** Supernode contacts the Root Node's registration endpoint (`/api/v1/supernode/register`), proves key ownership via signed nonce, and undergoes a **Root reachability probe** (Root opens test WSS, TURN UDP/TCP, and WireGuard echo checks from outside to verify the Supernode is genuinely reachable and measures baseline RTT/jitter).
3. **Probationary Tier → Verified Tier:**
   - New Supernodes start in `tier: "probationary"` (low traffic weight, signaling/small circuits only).
   - After sustained uptime, successful probes, low drop rate, and clean client telemetry receipts, Root promotes them to `tier: "community-verified"`.
   - **Private/Self-Owned Mode:** A user can also run a Supernode exclusively for their own private WireGuard networks (`publicPool: false`) — Root delegation is optional in private mode (signed instead by the network's `founderPubKey`), or Root can still act as discovery anchor if opted in.
4. **Heartbeat & Telemetry (Every 60s):** Supernode pushes signed metrics (active circuits, TURN allocations, egress Mbps, CPU/RAM load, error counters) to Root. Root combines self-reported metrics with **client-observed delivery receipts** (so a malicious Supernode cannot lie about uptime or throughput) to feed the **Throughput/Slime-Mold selection score**!

---

## 3. Accepting & Relaying Connections to "Any Socket" — Safely

Big dog specifically asked for native Supernodes that can *"accept and relay connections to any socket still subservient of the root node."*

In practice, a Supernode needs **four distinct relay/acceptance surfaces**, unified inside one native daemon:

### Surface A: libp2p Circuit-Relay v2 + PubSub Edge (Existing `relay-go` Parity)
- Accepts browser **WSS** (`443` / custom port) and native **TCP / QUIC** connections.
- Speaks PeerCompute's exact Noise + Yamux + Circuit-Relay v2 + `/peercompute/keepalive/1.0.0` + peer directory protocols (`peercompute/src/relay-go/main.go`).
- Offloads both WebRTC signaling handshakes and short-lived circuit-relay fallback from `secretworkshop.net`.

### Surface B: Embedded STUN / TURN Server (`pion/turn`)
- Runs an embedded RFC 8489/8656 STUN/TURN listener directly inside the Go Supernode binary (UDP `3478`, TCP `3478`, TLS `5349`), eliminating separate `coturn` configuration for end users.
- **No static passwords:** Uses time-limited HMAC-SHA1/SHA256 ephemeral credentials (`use-auth-secret` compatible) minted by the Root Node (for public pool users) or by the network's Founder/Supernode owner (for private WG networks), valid for 10–30 minutes.
- Strict peer IP filtering: blocks loopback, link-local, multicast, and RFC1918 relay destinations by default (prevents TURN SSRF attacks!).

### Surface C: Dual-Stack WireGuard Gateway (Browser ↔ Native Bridge)
- Accepts **native kernel/UDP WireGuard** packets on UDP `51820` (Linux `wg0`, macOS/Windows/iOS/Android official WireGuard clients!) **AND** browser-encapsulated WireGuard frames over **WebRTC DataChannels / WSS / WebTransport**.
- Acts as a Layer-3 / WireGuard-frame forwarder so a browser running WASM WireGuard (Doc 02) can talk seamlessly to a user's home Linux box, SSH server, or native GPU rig without needing a public IP on either end!
- Can operate in two modes:
  1. **Blind Frame Relay Mode (DERP-like):** Forwards encrypted WireGuard UDP packets between Peer A (browser WebRTC/WSS) and Peer B (browser or native UDP) keyed only by WireGuard static public key — Supernode cannot decrypt traffic.
  2. **Authenticated Exit/LAN Subnet Router Mode (Opt-In by Owner):** Joins a specific WireGuard network as an authorized peer with its own WireGuard keypair and forwards traffic to explicitly whitelisted LAN subnets or local sockets.

### Surface D: Generic Arbitrary-Socket Relay (`/exopute/socket-relay/1.0.0`)
This is the general-purpose "accept and relay to any socket" engine — supporting:
- **Inbound listeners** on the Supernode (accepting raw TCP, UDP, TLS, WS, or Unix domain sockets from native apps and tunneling them *into* a browser or peer over libp2p/WireGuard — e.g., exposing a browser-hosted PeerCompute service or P2P game port to a local native client!).
- **Outbound dialers** on the Supernode (accepting a libp2p/WireGuard stream from a browser and dialing an authorized local/LAN/remote TCP, UDP, or Unix socket — e.g., letting an ExoWebTUI browser desktop talk to a local Ollama/llama.cpp/qLLM server, PostgreSQL, SSH, Minecraft/game server, or raw UDP sensor!).

#### Mandatory Dual-Gate Security Model (Preventing Open-Proxy & SSRF Catastrophe)

An unrestricted "relay to any socket" daemon on a user's machine would instantly turn their home IP into a spam/DDoS/SSRF proxy and expose `localhost` / router admin pages / cloud metadata (`169.254.169.254`) to attackers. Therefore, `/exopute/socket-relay/1.0.0` MUST enforce **two independent gates** (both must pass — fail closed!):

1. **Gate 1 — Supernode Owner's Local Socket Policy (`supernode-policy.yaml`):**
   - **Default deny everything.**
   - Explicit allowlist entries by `(direction: inbound|outbound, proto: tcp|udp|unix, targetHostOrCIDR, portRange, allowedIdentities)`.
   - Hardcoded denylist (requires explicit `--unsafe-allow-metadata` / `--allow-loopback-port` flags to override):
     - Cloud metadata (`169.254.169.254/32`, `fd00:ec2::254`, `metadata.google.internal`)
     - Raw SMTP (`25`, `465`, `587`) and unauthenticated amplification UDP ports (`53`, `123`, `1900`, `11211`)
     - Loopback & RFC1918 private subnets unless specifically named in an owner rule (e.g., `allow tcp 127.0.0.1:11434 for identity <ownerPubKey>`).
2. **Gate 2 — Cryptographic `SocketGrant` Capability Token:**
   - Every `/exopute/socket-relay/1.0.0` open request carries a signed `SocketGrant` issued by either:
     - the **Root Node** (for public ExoPute service bridges within the Root's policy), or
     - the **Supernode Owner / WG Network Founder** (for private personal/team sockets).
   - Token binds: `supernodePeerId`, `clientPeerId` (verified against Noise/WG authenticated sender!), `proto`, `target`, `maxBytes`, `maxStreams`, `expiresAt`.
   - Supernode enforces per-grant token-bucket rate limiting, idle timeout, and max concurrent FD caps.

```mermaid
sequenceDiagram
    participant Browser as Browser Peer (Noise / WG Auth)
    participant SN as Native Supernode
    participant Policy as Local Owner ACL + Root Cert Check
    participant Target as Target Socket (TCP/UDP/Unix)

    Browser->>SN: Open /exopute/socket-relay/1.0.0 + Signed SocketGrant
    SN->>Policy: Verify clientPeerId == Noise PeerId
    SN->>Policy: Verify Grant sig (Root or Owner) & TTL
    SN->>Policy: Check Owner local ACL & SSRF/Metadata denylist
    alt Denied
        SN-->>Browser: RESET (ERR_SOCKET_POLICY_DENIED)
    else Allowed
        SN->>Target: Dial(proto, host:port / unix path)
        SN-->>Browser: OK (stream_id, quota_bytes)
        loop Bidirectional Full-Duplex Pipe (with byte/rate metering)
            Browser<-->SN: Encrypted Noise / WG Stream Frames
            SN<-->Target: Raw TCP Stream or Framed UDP Datagrams
        end
    end
```

### Handling UDP Over Stream Transports Cleanly
- TCP and Unix sockets map 1:1 to Yamux streams (`/exopute/socket-relay/1.0.0/tcp`).
- **UDP sockets** must preserve datagram boundaries and avoid head-of-line blocking:
  - Preferred path: carry length-prefixed UDP datagrams over an **unordered, unreliable WebRTC `RTCDataChannel`** (`ordered: false, maxRetransmits: 0`) or **QUIC DATAGRAM (RFC 9221) / WebTransport** between browser and Supernode!
  - Fallback path (when behind TCP-only firewalls): frame UDP datagrams over WSS/Yamux with bounded drop-tail queues (e.g., 64 packets) so stale datagrams drop rather than building bufferbloat.

---

## 4. Implementation Stack & User Installation UX

### Recommended Implementation: Unified Single Go Binary (`exopute-supernode`)

Why Go (extending `peercompute/src/relay-go/`) instead of Node.js for the native Supernode daemon?

| Criterion | Go (`exopute-supernode` extending `relay-go`) | Node 24 (`NativeCompanion.js`) |
|---|---|---|
| **Single-file install** | Single ~20–28 MB static binary (Linux x64/arm64, macOS, Windows); zero runtime deps | Requires Node 24 LTS + `node_modules` tree |
| **Memory per 1,000 conns** | ~40–90 MB RAM | ~250–600 MB RAM |
| **Raw UDP / TURN / WG** | Native `pion/turn`, `wireguard-go`, `go-libp2p` QUIC/TCP/WS in one process | Requires spawning external `coturn` + `wireguard` binaries |
| **Existing repo parity** | Directly reuses `peercompute/src/relay-go/main.go` (already production on `secretworkshop.net`!) | `NativeCompanion.js` remains useful for lightweight dev/Chromium root-host coupling |

*Note:* `root-node/`'s persistent Chromium WebGPU host remains separate (Node 24 + Chromium for WebGPU/model-evidence parity per `plan/todo/root-node.md`) and can attach to a local `exopute-supernode` over localhost!

### Zero-Friction NAT Traversal & TLS for Home Users

The hardest part of user-installed Supernodes is getting browsers (which enforce HTTPS Mixed Content rules and reject self-signed WSS certs!) to connect to a home PC behind a router:

1. **Automatic Port Mapping:** Built-in **UPnP-IGD + NAT-PMP + PCP** client automatically maps external TCP `443`/`8443` and UDP `3478`/`51820` on home routers (falling back cleanly to manual port-forward guidance or outbound-only relay registration if behind CGNAT).
2. **Automatic Browser-Trusted TLS (No Manual Certbot!):**
   - **Option 1 (Best UX — Managed Wildcard / ACME Subdomain):** Root Node assigns verified Supernodes a dynamic DNS name like `sn-a4f2.sn.exopute.net` pointing to their public IP, and issues automated Let's Encrypt TLS via DNS-01 challenge delegated to the Root's DNS API (or ACME HTTP-01 if port 80 is open) — zero user domain purchase needed!
   - **Option 2 (Zero-Cert WebRTC Direct + ICE):** Even without a TLS domain, a Supernode with a public UDP port (or UPnP-mapped UDP port) can accept **WebRTC (`@libp2p/webrtc` / `pion/webrtc`)** connections from browsers directly using DTLS certificate fingerprints exchanged via Root signaling — **requiring zero CA-signed TLS certificates!**
   - **Option 3 (Custom Domain):** Power users/VPS owners can supply their own domain + automatic ACME TLS-ALPN-01/HTTP-01.
3. **One-Line Installers & Service Management:**
   - Linux (`systemd` user/system unit): `curl -fsSL https://exopute.net/install-supernode.sh | sh`
   - macOS (`launchd` agent + Homebrew formula)
   - Windows (signed binary + Windows Service / tray status utility)
   - Docker / Raspberry Pi (`ghcr.io/exopute/supernode:latest` with `--network host` for optimal UDP/TURN performance)
   - Local retro-terminal TUI/status web console (`127.0.0.1:9099`) showing live Root delegation status, active circuits, TURN bandwidth cap slider, and local socket ACL editor!

---

## 5. Failure Modes & Mitigations

| Failure / Attack | Mitigation |
|---|---|
| **Rogue Supernode tries to impersonate Root** | Clients pin `rootPubKey`; Supernode cert only grants transit scope, never Root policy or identity-signing privileges. |
| **Sybil flood of fake Supernodes** | Root verifies external reachability + tracks ASN diversity + promotes only after real client-verified throughput receipts; clients diversify across ASNs. |
| **Owner's home bandwidth gets drained** | Hard local caps (`maxBandwidthMbps`, `monthlyDataCapGB`, `maxCircuits`, `maxTurnAllocations`) enforced locally by the Supernode binary regardless of what Root requests; automatic graceful `drain` when monthly quota hits 95%. |
| **SSRF / open-proxy abuse via arbitrary socket relay** | Fail-closed dual-gate ACL (owner local allowlist + signed `SocketGrant`) + hardcoded denylist for metadata/SMTP/amplification ports. |
| **CGNAT user installs Supernode expecting public relay** | Startup self-probe detects symmetric NAT/CGNAT immediately and reports honest capability mode: `mode: "private-wg-bridge-only"` (cannot serve inbound public WSS/TURN, still works as outbound-registered private socket bridge & backup pin node!). |
