# eXoPute — Distributed Networking, Native Supernodes, Browser WASM WireGuard & Resilient Relay Architecture

> **Status:** Research suite + MVP implementation landed on branch `research/exopute-networking-supernodes-wg` (`2026-11-26`).
> **Current state:** All 5 eXoPute MVP pillars are implemented and verified locally on `research/exopute-networking-supernodes-wg`:
> - **Failover & TURN Hardening:** [start-turn-prod.sh](../../scripts/start-turn-prod.sh) supports RFC 8489 `use-auth-secret` ephemeral TURN, SSRF `denied-peer-ip`, `user-quota`, and `max-bps`; [deploy/cloud-run-relay/](../../deploy/cloud-run-relay/) ships the control-only Cloud Run failover container + Cloudflare Worker health-checked config & ephemeral TURN minter.
> - **Native Go Supernode:** [services/supernode/](../../services/supernode/) builds a 30 MB Go daemon (`exopute-supernode`) with Ed25519 `SupernodeDelegationCert` verification & revocation, dual-gate SSRF-hardened `/exopute/socket-relay/1.0.0` (TCP/UDP/Unix), embedded `pion/turn/v4`, and `/exopute/wg-bridge/1.0.0` blind WireGuard frame bridging.
> - **Rust WASM WireGuard Engine:** [packages/exopute-wireguard-wasm/](../../packages/exopute-wireguard-wasm/) compiles a pure-Rust RFC-verified `Noise_IKpsk2_25519_ChaChaPoly_BLAKE2s` engine to `42 KB` raw (`17.4 KB` gzipped) `.wasm`.
> - **Core eXoPute Library (`peercompute/exopute`):** [peercompute/src/peercompute/exopute/](../../peercompute/src/peercompute/exopute/) implements `IdentityVaultManager`, `EncryptedVfs` (Yjs + encrypted CID chunks + conflict-safe live cloning), `WireGuardMeshManager` (GUID invites, revocation, WG-authenticated WebRTC DTLS binding), `FriendsAndHostingManager` (CubeChat-style `ArtifactManifest` co-hosting + Proof-of-Storage), and `networkTreeAdapter.js` (ExoMux `[ Network ]` normalizer) with zero impact on `peercompute/core`'s `0 .wasm` boundary.
> - **ExoWebTUI Desktop Integration:** [demos/gallery/exopute/](../../demos/gallery/exopute/) mounts native `[ Network ]`, `[ Vault ]`, `[ Files ]`, and `[ Comms ]` windows inside the PeerCompute ExoWebTUI desktop (`docs/assets/exopute-desktop.js` + `exopute_wireguard.wasm`) with live 2-browser headless Chrome E2E verification.
> **Target state:** Production deployment of the Cloud Run/Cloudflare failover worker and Root-signed Supernode registry onto `secretworkshop.net`, `smoltcp` full L3 TCP/UDP socket multiplexing inside the WASM worker, and multi-device cross-WAN relay stress testing.

## Document Map

| # | Document | Core Question Answered |
|---|---|---|
| 01 | [01-native-supernodes.md](01-native-supernodes.md) | How user-installed native Supernodes accept and relay connections to arbitrary sockets (libp2p, TURN, WireGuard, TCP/UDP services) safely while remaining cryptographically subservient to the Root Node. |
| 02 | [02-wasm-wireguard-desktop.md](02-wasm-wireguard-desktop.md) | How users create browser-born WASM WireGuard networks inside the PeerCompute ExoWebTUI desktop, reuse ExoMux's `[ Network ]` widget, admit individuals via single-use GUID links, persist membership/presence, and run file sharing, chat, videochat, and screensharing. |
| 03 | [03-encrypted-identity-vfs-sync.md](03-encrypted-identity-vfs-sync.md) | How a BIP-39 seed phrase generates the master root key unlocked by a changeable username and password, how encrypted files and folders live across `localStorage` + IndexedDB/OPFS, and how two simultaneously logged-in browsers live-clone and back up each other's files and identity. |
| 04 | [04-relay-turn-scaling-and-failover.md](04-relay-turn-scaling-and-failover.md) | How to scale the `secretworkshop.net` Linode relay/STUN/TURN/ICE stack, exact costs and hard limits of a GCP Cloud Run failover service, why Cloudflare TURN + Hetzner fill Cloud Run's UDP gap, and how user Supernodes slash cloud scaling costs. |
| 05 | [05-friends-and-peer-content-hosting.md](05-friends-and-peer-content-hosting.md) | How to add a decentralized Friends graph inside `[ Network ]` and let peers publish, browse, swarm-seed, and co-host files/content for each other by directly generalizing CubeChat's verified `ArtifactStore` / `ArtifactProviderRecord` / `IpfsArtifactTransport` 3D model sharing stack. |

## End-to-End Architecture Overview

```mermaid
flowchart TD
    Root["Root Node Authority (secretworkshop.net / Ed25519 Root Key)"]
    CDN["Multi-Origin Bootstrap Config (Cloudflare / Pages / secretworkshop.net)"]

    subgraph Infra["Tiered Relay, ICE & Failover Fabric"]
        Linode["Tier 1: Primary Linode (relay-go WSS + coturn)"]
        Supernodes["Tier 2: User Native Supernodes (Signed Delegation Leases: WSS + TURN + WG Gateway + ACL Socket Relay)"]
        CFTurn["Tier 3: Cloudflare Realtime TURN (1 TB Free + $0.05/GB, Ephemeral Creds)"]
        CloudRun["Tier 4: GCP Cloud Run Failover (Scale-to-Zero WSS Signaling + Directory + Token Minter)"]
    end

    subgraph DesktopA["Browser A — ExoWebTUI Desktop"]
        VaultA["Encrypted Identity Vault (BIP-39 Seed -> Argon2id KEK in localStorage)"]
        VFSA["Encrypted VFS (Yjs Tree in IDB + AES-GCM Chunks in OPFS/ArtifactStore)"]
        WGA["WASM WireGuard Worker (boringtun + smoltcp over WebRTC DataChannels)"]
        NetWidgetA["ExoMux-Style [ Network ] Widget (TreeController + GUID Invites)"]
        AppsA["Desktop Apps (File Explorer, Editor, Chat, Videochat, Screenshare)"]
    end

    subgraph DesktopB["Browser B — Peer or Same User's Second Device"]
        WGB["WASM WireGuard Worker + Encrypted Identity/VFS"]
    end

    Root -->|"Signs SupernodeDelegationCert & Revocations"| Supernodes
    Root -->|"Publishes Signed Pool & Health"| CDN
    CDN -->|"Bootstrap List + Ephemeral ICE"| DesktopA
    CDN -->|"Bootstrap List + Ephemeral ICE"| DesktopB

    DesktopA <-->|"Direct WebRTC DataChannel (WASM WG) + Native SRTP Media"| DesktopB
    DesktopA -.->|"Signaling / Fallback"| Linode
    DesktopA -.->|"Preferred Community Transit / Native WG Bridge"| Supernodes
    DesktopA -.->|"Symmetric NAT Media/WG Fallback"| CFTurn
    DesktopA -.->|"Emergency Signaling When Linode Crushed"| CloudRun
    Supernodes -.->|"Bridges Native UDP WireGuard & ACL Sockets"| DesktopB

    VaultA --> WGA
    VaultA --> VFSA
    WGA --> NetWidgetA
    NetWidgetA --> AppsA
    VFSA <-->|"Live E2EE Clone / Self-Backup"| WGB
```

## Executive Summary of Key Findings

1. **Supernodes stay blind, revocable transit pipes — never authorities ([01-native-supernodes.md](01-native-supernodes.md)):**
   - Extending `plan/arch/node-roles.md`'s separation of *transport capability* from *authority*, every native Supernode receives a short-lived, revocable `SupernodeDelegationCert` signed by the Root Node's Ed25519 key.
   - "Relay to any socket" is technically straightforward in a unified Go binary (`exopute-supernode` combining `relay-go`, `pion/turn`, `wireguard-go` L3 bridge, and `/exopute/socket-relay/1.0.0`), **but MUST fail closed against SSRF/open-proxy abuse** via dual authorization: local owner socket ACLs (default-denying RFC1918, loopback, and cloud metadata IPs unless explicitly exposed) plus signed per-target capability grants.
   - End-to-end libp2p Noise and WireGuard encryption ensure Supernodes cannot inspect or forge application state even if compromised.

2. **Browser WASM WireGuard works best with Rust `boringtun` + `smoltcp` over unordered WebRTC DataChannels ([02-wasm-wireguard-desktop.md](02-wasm-wireguard-desktop.md)):**
   - Browsers cannot open raw UDP sockets or OS `tun0` interfaces. Compiling Rust `boringtun` + `smoltcp` to WASM (~350–650 KB gzipped vs 4–8 MB for Go `wireguard-go` + `netstack`) inside a dedicated Web Worker lets browsers run real WireGuard handshakes and virtual TCP/UDP sockets over unordered, unreliable WebRTC DataChannels (`ordered: false, maxRetransmits: 0`, avoiding TCP-over-TCP meltdown), with Supernodes bridging browser meshes seamlessly to real native kernel WireGuard devices.
   - **ExoMux's `[ Network ]` widget** (`exotui/packages/exomux/tailnet.ts` + `TreeController`) maps almost 1:1 onto PeerCompute's ExoWebTUI desktop (`demos/gallery/desktop.js`) by swapping its `TailnetStatusSource` for a `WireGuardNetworkSource`, preserving `●`/`◐`/`○` glyphs, `/` filtering, lazy per-peer `Actions`, key-stripping normalizers, and drag-and-drop file transfers.
   - **Per-individual GUID links** live in the URL fragment (`#wg-invite=v1.<token>`, never leaked to HTTP servers), bind a single-use `inviteGuid` + one-time secret signed by the network founder, and support both live founder approval and pre-signed offline admission.
   - **Videochat & screensharing** should run over native browser WebRTC SRTP (hardware codecs, zero WASM CPU overhead) while authenticating the DTLS fingerprint inside the WireGuard-signed control channel.

3. **BIP-39 seed + changeable username/password + hybrid `localStorage`/OPFS VFS enables safe multi-browser live cloning ([03-encrypted-identity-vfs-sync.md](03-encrypted-identity-vfs-sync.md)):**
   - A 12/24-word BIP-39 seed phrase deterministically derives domain-separated HKDF subkeys (`IdentitySignKey` Ed25519, `VaultMasterKey` AES-256-GCM, `SyncRendezvousKey`, and per-device `DeviceWGKey` X25519 certs — giving each browser its own WG static key signed by the shared root identity so two simultaneously-online browsers never collide in WireGuard!).
   - Password changes only re-wrap the small `localStorage` Argon2id KEK envelope (using `@noble/hashes/argon2.js`, **already installed** in `peercompute@0.1.0-alpha.1`!), and username changes only bump a signed mutable `ProfileRecord` — root cryptographic identity and network memberships never break.
   - Because `localStorage` is hard-capped at **~5 MB** per origin, `localStorage` stores the encrypted identity vault, network headers, and an optional tiny-text fallback, while folders/files/history live encrypted in **IndexedDB (`y-indexeddb`) + OPFS (`ArtifactStore` / `LocalArtifactCache`)** with multi-GB persistent quota and live CRDT + CID chunk cloning whenever two of your browsers are online together.

4. **Cloud Run is a `$0`-idle WSS signaling lifesaver — NOT a TURN server, and NOT a bulk data relay ([04-relay-turn-scaling-and-failover.md](04-relay-turn-scaling-and-failover.md)):**
   - **GCP Cloud Run has zero UDP support** and Layer-7 HTTP ingress, so it **cannot run `coturn` / STUN / TURN**, and it forcibly closes WebSockets at **60 minutes**.
   - However, Cloud Run is ideal for **scale-to-zero `relay-go` WSS signaling failover** (`$0.00/mo` idle; `< $1` for a 4-hour 1,000-user outage) **if and only if** `RELAY_CONTROL_ONLY_MODE=1` and tight circuit byte caps keep bulk data off GCP's `$0.12/GiB` egress!
   - Pair Cloud Run signaling with **Cloudflare Realtime TURN** (`$0` idle, **1 TB/mo free**, `$0.05/GB` overage, ephemeral credentials — also fixing `config/relay.json`'s current publicly exposed `peer:compute` TURN credentials and `total-quota=200` ceiling!) and optional cheap Hetzner coturn (`~€4–€8/mo` for 20 TB).
   - **User Native Supernodes** shift the bulk of relay/TURN/WG egress off centralized infrastructure: 50 community supernodes conservatively absorb 10+ TB/mo at **$0 operator cloud cost**.

5. **Friends & Peer Content Hosting directly extend CubeChat's verified 3D model sharing stack ([05-friends-and-peer-content-hosting.md](05-friends-and-peer-content-hosting.md)):**
   - A bilateral Ed25519 **Friends** graph (added via single-use `#friend=v1.` GUID links or direct in-room handshakes, with private X25519-derived pairwise presence topics so relays never see the social graph) sits alongside WireGuard Networks inside the ExoMux `[ Network ]` widget.
   - Peer content hosting reuses PeerCompute's existing `ArtifactManifest` (`peercompute.artifact.manifest.v1`), `WorldGeneratedObjectNetwork`-style direct authenticated catalogs (`/exopute/hosted-catalog/1.0.0`), dual-signed `ArtifactProviderRecord` proofs, and visibility-scoped `IpfsArtifactTransport` Bitswap blockstores — enabling friend co-hosting (keeping content alive while the author sleeps), bounded swarm re-seeding, and tit-for-tat blind encrypted backup swaps.

## Alignment With PeerCompute / ExoPute Invariants

- **Clean `peercompute/core` boundary (`plan/plan.md`):** Keep WASM WireGuard (`boringtun` + `smoltcp`) in a separate optional entrypoint/package (e.g., `peercompute/wireguard` or `@exopute/wireguard`) so `peercompute/core` maintains its strict **`0 .wasm`** bundle invariant.
- **Vanilla ES6 JS + Vite + ExoWebTUI:** All browser desktop modules, identity vault code, VFS explorer/editor, and `[ Network ]` widget adaptations follow vanilla ES6 modules (no TypeScript or React in PeerCompute runtime/demos) and retro-terminal ExoWebTUI styling.
- **Honest security & browser boundaries:** Document browser XSS/storage limits candidly; never claim hardware enclave guarantees from `localStorage`/WebCrypto; fail closed on unauthenticated socket relays, expired delegation certs, and revoked WG peers.

## Recommended Phased Implementation Roadmap

| Phase | Scope | Primary Value Delivered |
|---|---|---|
| **Phase 0 (Immediate Ops)** | Fix `secretworkshop.net` TURN (`use-auth-secret` ephemeral creds, `total-quota=2000+`, `bps-capacity`), mirror `relay-config.json`, add Cloudflare Realtime TURN fallback + Cloud Run `relay-go` emergency image. | Eliminates open-TURN abuse risk and single-point-of-failure outage today for `$0/mo` idle. |
| **Phase 1 (Identity + VFS)** | Implement BIP-39 + Argon2id (`@noble/hashes`) encrypted `localStorage` vault, changeable username/password, and encrypted Yjs/OPFS File Explorer + Text Editor in ExoWebTUI desktop. | Persistent user identity and local encrypted workspace across browser reloads. |
| **Phase 2 (WASM WG + ExoMux Widget)** | Compile `boringtun` + `smoltcp` WASM worker over WebRTC DataChannels, port ExoMux's `[ Network ]` widget to `demos/gallery/`, ship per-individual GUID invite admission + presence + file drop + chat. | Browser-born private WireGuard networks directly inside the ExoWebTUI desktop. |
| **Phase 3 (Native Supernodes)** | Build unified Go `exopute-supernode` binary (`relay-go` + `pion/turn` + WG gateway + ACL socket relay) + Root Node `SupernodeDelegationCert` signer/registry + systemd/macOS/Windows installers. | Community-scaled transit offloading + seamless browser↔native WireGuard connectivity. |
| **Phase 4 (Media, Friends, Hosting & Live Cloning)** | Add WG-authenticated WebRTC videochat/screensharing windows, decentralized Friends + CubeChat-style peer content co-hosting/seeding, QR/GUID device cloning, live 2-browser VFS self-backup, and blind encrypted Supernode backup pinning. | Full self-hosted personal cloud, social content-hosting swarm & P2P collaboration desktop. |
