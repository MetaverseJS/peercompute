# 02 — Browser-Born WASM WireGuard Networks & ExoMux `[ Network ]` Desktop Widget

> **Current state:** PeerCompute's ExoWebTUI gallery desktop (`demos/gallery/desktop.js`) runs `exowebtui-desktop`, `exowebtui-presenter`, and embedded demo/guide windows, while `peercompute/src/peercompute/networkManager/NetworkManager.js` provides libp2p WebRTC/WSS networking, ICE path classification (`direct-webrtc` / `turn-relay` / `ws-relay`), and `/peercompute/direct/1.0.0` unicast. Separately, ExoMux (`/home/cos/projects/exotui/packages/exomux/tailnet.ts`) already implements a retro-terminal `[ Network ]` floating tree widget using `TreeController` (`src/components/tree.ts`) with online/relay/offline indicators, fuzzy filtering, lazy peer action subtrees, and paste/drop file transfers.
>
> **Target state:** Users create persistent **browser-born WireGuard networks** directly inside the PeerCompute ExoWebTUI desktop using a **WASM WireGuard + userspace TCP/IP Web Worker**, manage networks and peers through a reused ExoMux `[ Network ]` widget, admit people via **single-use per-individual GUID invite links**, automatically see each other online across reloads, and launch **file sharing, chat, videochat, and screensharing** right inside desktop windows.

---

## 1. How WireGuard Works Inside a Browser (WASM + Userspace Netstack)

Browsers impose two hard OS boundaries:
1. **No raw UDP sockets** (browsers only expose WebRTC `RTCDataChannel`, WebSockets, WebTransport, and Fetch).
2. **No OS `tun0`/`wintun` interface** (browser code cannot add kernel network interfaces or OS routing table entries).

However, **real WireGuard cryptography and IP packet routing run cleanly in userspace WASM** inside a Web Worker! This is the exact pattern proven in production by Tailscale's browser SSH/WebAssembly experiments and WebVM/CheerpX networking — except here it runs **completely P2P and browser-born** without any mandatory centralized SaaS control plane.

```mermaid
flowchart TB
    subgraph MainThread["ExoWebTUI Desktop Main Thread"]
        Widget["[ Network ] Widget (ExoMux TreeController)"]
        Apps["Desktop Apps (Chat, File Transfer, VFS Sync, Terminal/Socket Proxy)"]
        Media["Native WebRTC Media Engine (Videochat + Screenshare SRTP)"]
    end

    subgraph WGWorker["PeerCompute ComputeManager Web Worker (wg-netstack.worker.js)"]
        Smol["smoltcp Userspace TCP/IP Stack (Virtual IP fd45:786f::/64 + 100.64.x.y)"]
        BT["BoringTun WASM (WireGuard Noise_IKpsk2 + ChaCha20-Poly1305)"]
        Router["Peer Table & AllowedIPs Router"]
        Smol <-->|"Raw IPv4/IPv6 Packets"| BT
        BT <-->|"Encrypted WG UDP Frames"| Router
    end

    subgraph Underlay["PeerCompute NetworkManager Underlay Transport"]
        DC["WebRTC RTCDataChannel (ordered: false, maxRetransmits: 0) — Direct P2P"]
        WSS["WSS / WebTransport / Supernode Blind WG Relay — Fallback & Native Bridge"]
    end

    Apps <-->|"MessagePort / SharedArrayBuffer Streams"| Smol
    Widget <-->|"Read-Only Sanitized Telemetry (Zero Keys)"| Router
    Apps -.->|"Sign & Verify WebRTC DTLS Fingerprint inside WG Tunnel"| Media
    Router <--> DC
    Router <--> WSS
```

### 1.1 WASM WireGuard Engine Comparison

| Stack | Gzipped WASM Size | Runtime RAM | Performance & GC | Ecosystem Fit |
|---|---|---|---|---|
| **Rust `boringtun` (or `gotatun`) + `smoltcp`** *(Recommended)* | **~350–650 KB** | **~8–24 MB** | Near-native Rust SIMD/scalar, zero GC pauses, deterministic ring buffers | Clean C-ABI / `wasm-bindgen` worker module; lazy-loaded outside `peercompute/core` (`0 .wasm` in core preserved!) |
| **Go `wireguard-go` + gVisor `netstack`** | ~4–8 MB | ~40–100 MB | Go WASM GC pauses under heavy throughput; bigger cold start | Good if reusing Go code verbatim, but heavy for mobile browsers |
| **Tailscale `tsnet` WASM** | ~8–12 MB | ~60–120 MB | Ties control plane to Tailscale/Headscale DERP semantics | Conflicts with browser-born decentralized admission |

**Recommendation:** Compile **Rust `boringtun` (WireGuard Noise_IKpsk2 + ChaCha20-Poly1305 + BLAKE2s) + `smoltcp` (userspace IPv6/IPv4 TCP/UDP stack)** to `wasm32-unknown-unknown` in a dedicated optional package (`@exopute/wireguard-wasm`), running inside a Web Worker managed by PeerCompute.

### 1.2 Avoiding TCP-over-TCP Meltdown on the Underlay

A classic mistake in browser VPNs is stuffing TCP packets inside WireGuard over a *reliable* WebSocket or *ordered* DataChannel — causing severe head-of-line blocking and exponential congestion collapse whenever a single packet drops.

**Our transport rule:**
1. **Primary P2P carrier:** WebRTC `RTCDataChannel` configured with **`{ ordered: false, maxRetransmits: 0 }`** (true unreliable, unordered UDP semantics over SCTP/DTLS!). WireGuard handles packet encryption/replay protection, and `smoltcp` handles TCP congestion control cleanly — zero TCP-over-TCP meltdown!
2. **MTU Sizing:** Set virtual interface MTU to **`1280` bytes** (IPv6 minimum MTU, leaving generous headroom under WebRTC SCTP + DTLS + UDP + WireGuard 60-byte overhead so packets never fragment).
3. **Relay / Native Bridge fallback:** When direct WebRTC fails (symmetric NAT without TURN) or when bridging to a **native kernel WireGuard host**, transmit WireGuard UDP frames through a **User Native Supernode** (Doc 01 Surface C) over unordered WebRTC DataChannel / WebTransport DATAGRAM (or bounded drop-tail WSS fallback).

### 1.3 Overlay Addressing Without a Central IPAM Server

Each browser-born network defines a deterministic **ULA IPv6 `/64` prefix** plus an optional **CGNAT IPv4 `/16`** space:
- **IPv6:** `fd45:786f:<48-bit hash(networkId)>::<64-bit hash(deviceWGPubKey)>` (zero collisions across networks, works natively even in offline/multi-admin scenarios).
- **IPv4 (human-friendly retro terminal display):** `100.64.<founder-assigned-hi>.<lo>` (e.g., `100.64.0.1` for Founder, `100.64.0.2+` assigned monotonically in the signed `NetworkRoster`, or deterministic `/16` hash with collision check on admission).

---

## 2. Reusing ExoMux's `[ Network ]` Widget in the PeerCompute Desktop

ExoMux (`/home/cos/projects/exotui/packages/exomux/tailnet.ts` + `/home/cos/projects/exotui/src/components/tree.ts`) already designed and battle-tested the exact retro-terminal network tree UX we want! Instead of inventing a second UI from scratch, we extract/port ExoMux's clean adapter architecture into `demos/gallery/` (`network-window.js`):

### 2.1 Component Mapping (ExoMux → PeerCompute ExoWebTUI Desktop)

| ExoMux Pattern (`exotui/packages/exomux/tailnet.ts`) | PeerCompute ExoWebTUI Equivalent (`demos/gallery/network-window.js`) |
|---|---|
| Left-docked floating window (`32` cols default, min `24` / max `44`), toggleable from top menu bar `[ Network ]` | Registered via `registerDesktopApplication` in `demos/gallery/desktop.js`, docked left of Demo Directory / open app windows |
| Shared `TreeController` (`src/components/tree.ts`) with `/` vim-style fuzzy filter & keyboard nav (`↑`/`↓`/`←`/`→`/`Enter`/`Esc`) | Identical `TreeController` component from `exotui` (already wired into ExoWebTUI!) |
| `TailnetStatusSource` polling `tailscaled` Unix socket via `TailnetPoller` (visibility-gated jitter + backoff) | Swapped for **`WireGuardNetworkSource`**: subscribes to WASM WG Worker + `NetworkManager` presence & ICE path events |
| `TAILNET_LIMITS` bounded normalizer (caps peers/tags/lengths and **strips all private/key material before UI state**) | **`WG_NETWORK_LIMITS`** normalizer: strips `privateKey`, `presharedKey`, `oneTimeSecret`, and raw seed bytes so the renderer never holds secret material |
| Color-blind-safe status glyphs: `●` online, `◐` relay-only, `○` offline | Maps directly to PeerCompute ICE path telemetry: `●` direct WebRTC WG (`direct-webrtc`), `◐` Supernode/TURN relayed (`turn-relay` / `ws-relay`), `○` offline / last-seen |
| Groups: `Hosts` + `Tailscale` (`This device`, `Online`, `Offline`) | Groups: **`Networks`** switcher (each browser-born WG network) → `This device` (plus your other cloned online browsers!), `Online`, `Offline`, `Pending Invites` |
| Lazy `Actions` subtree per peer + paste/drop file transfer modal | Per-peer `Actions`: `[ Chat ]`, `[ Video Call ]`, `[ Screenshare ]`, `[ Browse Shared Files ]`, `[ Send File (Drop/Pick) ]`, `[ Ping / Path Stats ]`, `[ Copy Overlay IP ]`, `[ Revoke Access ]` (admin only), `[ Peer Details ]` |

### 2.2 Mockup of the Retro Terminal `[ Network ]` Widget

```text
┌─[ Network ]──────────────────────┐
│ / filter...          [+ New] [↗] │
├──────────────────────────────────┤
│ ▼ homelab-mesh  (100.64.0.0/16)  │
│   ● This device (laptop-ff)      │
│     100.64.0.1 · direct · 0ms    │
│   ▼ Online (3)                   │
│     ● bigdog-desktop (self)      │
│       100.64.0.2 · direct · 4ms  │
│       ├─ Sync VFS Now            │
│       ├─ Browse Files            │
│       └─ Details                 │
│     ● alice                      │
│       100.64.0.3 · direct · 28ms │
│       ├─ Chat (2 unread)         │
│       ├─ Video Call              │
│       ├─ Screenshare             │
│       ├─ Send File...            │
│       ├─ Ping / Route            │
│       └─ Revoke Peer             │
│     ◐ bob-phone (supernode-us1)  │
│       100.64.0.4 · relay · 64ms  │
│   ▶ Offline (2)                  │
│   ▶ Invites (1 active GUID)      │
│     └─ [+ Mint GUID Invite Link] │
├──────────────────────────────────┤
│ ▶ game-night-wg (2 online)       │
├──────────────────────────────────┤
│ [Identity: bigdog ● Unlocked]    │
└──────────────────────────────────┘
```

---

## 3. Browser-Born Network Creation & Per-Individual GUID Invite Admission

### 3.1 Creating a Browser-Born Network (Zero Server Accounts Needed)

When a user clicks `[+ New]` inside `[ Network ]`:
1. The browser generates a 256-bit `networkId` (UUIDv4 or hash of genesis) and a 256-bit random `rendezvousSeed` + `networkEpochKey` (`epoch = 1`).
2. The user's unlocked `IdentitySignKey` (Ed25519, Doc 03) signs a `NetworkGenesis` record designating the creator as `founderPubKey`, selecting CIDR (`100.64.0.0/16` + `fd45:786f:<hash>::/64`), and assigning the founder's device `100.64.0.1`.
3. The network definition and `SignedRoster (epoch=1)` are encrypted under the user's `VaultMasterKey` and persisted locally (envelope header in `localStorage`, full roster in IndexedDB).
4. The WASM WireGuard worker immediately instantiates the interface and subscribes to the opaque rendezvous topic:
   ```text
   rendezvousTopic = "exopute.wg.v1." + hex(HMAC-SHA256(rendezvousSeed, "rendezvous-epoch-1"))[0..24]
   ```
   *Why HMAC?* Relays and Supernodes see only an opaque hex topic name — never the human network name, never who owns it, and rotating `rendezvousSeed` on peer revocation moves the entire network to a fresh unlinkable topic!

### 3.2 Per-Individual GUID Invite Link Format

When the admin clicks `[+ Mint GUID Invite Link]` and enters a nickname (e.g., `"Alice"`), role (`member` or `co-admin`), and expiry (e.g., 24 hours, `maxUses: 1`):

1. Admin generates:
   - `inviteGuid = crypto.randomUUID()` (unique per individual — never shared across people!)
   - `oneTimeSecret = crypto.getRandomValues(new Uint8Array(24))` (192 bits of entropy)
2. Admin signs an `InviteRecord`:
   ```json
   {
     "schema": "exopute.wg.invite.v1",
     "networkId": "net_7c41...",
     "networkName": "homelab-mesh",
     "inviteGuid": "550e8400-e29b-41d4-a716-446655440000",
     "label": "Alice",
     "role": "member",
     "maxUses": 1,
     "expiresAt": 1795737600000,
     "founderPubKey": "base64-ed25519",
     "secretHash": "sha256(oneTimeSecret)",
     "admissionMode": "online-or-presigned",
     "assignedIpv4": "100.64.0.3",
     "bootstrapHints": ["wss://secretworkshop.net/...", "sn-us1"],
     "signature": "base64-ed25519-sig-by-founder"
   }
   ```
3. The browser builds a **URL-fragment link** (copied via `exowebtui-clipboard`):
   ```text
   https://exopute.net/#wg-invite=v1.<base64url(compactInvitePayload)>
   ```
   **Why URL fragment (`#...`)?** Browsers **never transmit URL fragments to web servers**, so GitHub Pages, CDNs, nginx access logs, and HTTP Referer headers never see the `inviteGuid` or `oneTimeSecret`! Immediately on page load, the app parses `location.hash` and scrubs it via `history.replaceState(null, '', location.pathname)`.

### 3.3 Admission Handshake (Online + Offline Modes)

```mermaid
sequenceDiagram
    participant Admin as Founder Browser (Online or Pre-Signed)
    participant Relay as Relay / Supernode (Blind Rendezvous)
    participant Alice as Invitee Browser (Opens #wg-invite Link)

    Admin->>Alice: Out-of-band link (#wg-invite=v1.<guid, secret, founderPubKey, ...>)
    Alice->>Alice: Scrub URL hash, unlock/create Identity Vault, derive DeviceWGKey (X25519)
    Alice->>Relay: Join invite topic HMAC(oneTimeSecret, "invite-" + inviteGuid)
    Alice->>Admin: Encrypted AdmissionRequest(inviteGuid, aliceIdentityPub, aliceDeviceWGPub, PoP)
    Admin->>Admin: Verify inviteGuid unused, unexpired, sig & PoP valid
    Admin->>Admin: Mark inviteGuid CONSUMED, assign 100.64.0.3, bump Roster epoch
    Admin->>Alice: Signed MemberCert + SignedRoster (E2EE with Alice X25519)
    Admin->>Relay: Broadcast SignedRoster update (encrypted with networkEpochKey)
    Alice->>Alice: Persist network + roster to localStorage/IDB, boot WASM WG Worker
    Alice<-->Admin: Direct WebRTC DataChannel WireGuard Handshake -> ● Online!
```

#### Solving the "Founder Laptop Is Asleep" Edge Case (Offline Admission)
What if Big Dog sends Alice a GUID link, closes his laptop, and Alice clicks it 3 hours later?
- **Option 1 — Pre-Signed Offline Ticket (Default for `maxUses: 1`):** Inside the invite payload (encrypted under `oneTimeSecret`), the Founder includes a signed `PreAuthorizedGrant(inviteGuid, assignedIpv4, rendezvousSeed, networkEpochKey, expiresAt)`! When Alice clicks the link:
  - She immediately generates a `SelfClaimedMemberCert` countersigning the Founder's `PreAuthorizedGrant` with her own `IdentitySignKey` + `DeviceWGKey`.
  - Any *other* online peer (or your always-on Native Supernode!) verifies Founder's signature on the `PreAuthorizedGrant` + Alice's countersignature, checks that `inviteGuid` hasn't already been claimed in the network's CRDT `ConsumedInviteLedger` (preventing link sharing/reuse!), and admits Alice into the live mesh right away!
  - When Founder wakes up, their browser syncs the CRDT ledger, confirms the claim, and folds Alice into the canonical `SignedRoster`.
- **Option 2 — Strict Live-Approval Mode (High-Security Toggle):** Admin requires explicit click-to-approve in `[ Network ]` (`Pending Invites → Alice requesting join [Approve] [Deny]`) before releasing `rendezvousSeed` and `networkEpochKey`.

### 3.4 Per-Member Revocation & Forward Secrecy

Because each invite has its own `inviteGuid` and each peer has its own `IdentitySignKey` + `DeviceWGKey`:
- Revoking Alice adds `aliceIdentityPub` (and her `inviteGuid`) to `SignedRoster.revoked[]`, bumps `epoch -> epoch + 1`, rotates `rendezvousSeed` and `networkEpochKey` (encrypted pairwise via X25519 to every *remaining* active peer), and immediately removes Alice's `DeviceWGKey` from every peer's WASM `boringtun` peer table.
- Alice's stale browser can no longer complete WireGuard handshakes or locate the rotated rendezvous topic.

---

## 4. Persistence & Automatic Online Presence

1. **Zero-Rejoin UX:** On reload, once the user unlocks their encrypted Identity Vault (Doc 03), the desktop loads all saved networks from `localStorage` + IndexedDB, spins up the WASM WireGuard worker, and reconnects to each network's `rendezvousTopic` automatically.
2. **Signed Ephemeral Presence Beacons:** Every 15–30 seconds (plus on join/leave/visibility change), each online device publishes an E2EE-wrapped presence packet (encrypted with `networkEpochKey`) containing:
   - `deviceId`, `identityPubKey`, `deviceWGPubKey`, `displayName`, `overlayIpv4`, `overlayIpv6`
   - `reachability` (libp2p PeerId, WebRTC direct capability, preferred Supernode bridge)
   - `services` (`["chat", "files", "video", "screenshare", "vfs-sync"]`)
   - `timestamp` + Ed25519 signature (strictly bounded clock skew ±120s against replay).
3. **Instant Mutual Visibility:** As soon as Alice and Bob are both online, both appear under `Online` in `[ Network ]` with live `●`/`◐` transport badges and RTT measured via WireGuard keepalive / PeerCompute `ping()`. Connections stay lazy-warmed (signaling ready, full WireGuard handshake triggered on click or eagerly for small `<16`-peer personal networks).

---

## 5. Collaborative Desktop Apps Over the WireGuard Mesh

All four collaborative features run as native **ExoWebTUI windows** inside `demos/gallery/desktop.js`, launched directly from a peer's `Actions` menu or the network toolbar:

### 5.1 File Sharing (Peer-to-Peer & Shared Network Drives)
- **Quick Send (ExoMux Drop/Paste Pattern):** Drag a file onto a peer row in `[ Network ]` or click `Send File...`. File is chunked (`256 KB`), hashed into content-addressed blocks (`ArtifactStore`), and streamed over a `smoltcp` TCP socket inside the WASM WireGuard tunnel (or direct libp2p unicast `/peercompute/direct/1.0.0` encrypted with peer session key) with pause/resume, SHA-256 verification, and retro terminal progress bar.
- **Browse Shared Folders:** Each user can mark selected folders from their Encrypted VFS (Doc 03) as `shared-with: <networkId>`. Peers browse the read-only or read-write shared directory tree via an ExoWebTUI File Browser window and pull files on demand.
- **Friends & Peer Content Hosting (CubeChat Artifact Model):** See [05-friends-and-peer-content-hosting.md](05-friends-and-peer-content-hosting.md) for adding a top-level `Friends` tree group inside `[ Network ]`, publishing multi-file bundles via `ArtifactManifest` + `IpfsArtifactTransport`, and letting friends or Supernodes co-host/re-seed content even when the author goes offline.

### 5.2 Chat (1:1 DM & Network Channels)
- Built on PeerCompute's existing `StateManager` + `Yjs` CRDT (`y-indexeddb` persistence) scoped strictly to the WireGuard network's `networkEpochKey` (channels) or pairwise X25519 shared secret (1:1 DMs).
- Supports offline message queuing: if Alice messages Bob while Bob is `○ offline`, messages sync cleanly via CRDT state-vector reconciliation the moment both are online (or via an optional blind encrypted Supernode mailbox!).
- Supports slash commands (`/send <file>`, `/call`, `/screen`, `/ping`) and terminal notifications in the `[ Network ]` widget (`Chat (2 unread)`).

### 5.3 Videochat & Voice (Hardware-Accelerated Media + WG Authentication)
- **Critical Engineering Decision — Do NOT tunnel raw video/audio inside WASM WireGuard!**
  - Tunneling 1080p video inside a WASM TCP/IP stack loses browser hardware H.264/VP9/AV1 acceleration, breaks WebRTC adaptive jitter buffers/TWCC congestion control, and burns laptop CPU.
- **Instead — WireGuard-Authenticated Native WebRTC SRTP:**
  1. Reuse CubeChat's proven browser `RTCPeerConnection` + `MediaStream` audio/video pipeline (`demos/cubechat/src/p2p/`).
  2. Exchange SDP Offer/Answer (containing each browser's WebRTC **DTLS-SRTP certificate fingerprint** `a=fingerprint:sha-256 ...`) **exclusively inside the authenticated WireGuard tunnel** (signed by each peer's `IdentitySignKey`).
  3. Both peers verify that the live `RTCPeerConnection` DTLS certificate matches the fingerprint received over WireGuard!
  - **Result:** Hardware-accelerated 60fps video + Opus voice + native ICE/TURN failover, **with WireGuard-grade cryptographic identity binding and zero MITM exposure** (signaling servers never even see the SDP!).
- Video streams render inside a resizable ExoWebTUI window (using `frame-compositor.js` / native `<video>` overlay bounded to window bounds, with optional retro CRT/ASCII/phosphor toggle!).

### 5.4 Screensharing
- Uses `navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true })` riding the exact same WG-authenticated WebRTC SRTP peer connection!
- Renders inside a dedicated scalable ExoWebTUI `Screen View` window with fit/1:1 zoom, FPS/bitrate/ICE-path status bar (`direct-webrtc · 4.2 Mbps · 18ms`), and an optional low-latency **pointer annotation / collaborative cursor** data channel over WireGuard.
