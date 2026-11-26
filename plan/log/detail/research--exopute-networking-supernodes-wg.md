# Detailed development log: `research/exopute-networking-supernodes-wg`

- **Branch:** `research/exopute-networking-supernodes-wg`
- **Started:** 2026-11-26

## 2026-11-26 00:08:35 AKST — eXoPute Networking, Supernodes, WASM WireGuard, Encrypted VFS & Relay Scaling Research

- **Prompt time/date:** `2026-11-26 00:08:35 AKST` (`2026-11-26T00:08:35-09:00`)
- **Prompt:** *"alright. I'd like you to make a new branch and research a couple of networking topics there. they are: user native installed supernodes that can accpet and relay connections to any socket still subservient of the root node. independently I want you to look into how users can form wireguard networks using wasm inside a peercompute desktop. we coule even reulse the network widget from exomux. come up with a way a user could define a browser born wasm based wireguard network that he an admit people to using a guid link per individual. obviously this stuff should be persisted to localstorage so you will remember the network and see eachother if you are both online. file sharing screensharing chat and videochat would be extra cool features of this. plus we should be able to create and edit files and folders that are stored inside localstorage. perhaps a whole encrypted localstorage identity system. seed phrase generates the super private key, you login using a username and password which can both be changed but unlock access to signing with the private key. you could even have your own files back themselves up to other computers if you log into the same network at the same time on two browsers. your files and identity could be cloned there to persist. alright after you've researched all that shit next look into how I should scale my relay STUN/TURN/ICE/WHATEVER stack. give me an idea how much it would cost to run a failover cloud run service that would spin up when my linode on secretworkshop.net gets crushed. also consider how supernodes could help with scaling. I think you should put this stuff into a new plan folder called eXoPute"*

### Actions & strategy

- Committed the two pending `plan/log/detail/main.md` log entries locally on `main` (`0fee7154`) and branched `research/exopute-networking-supernodes-wg` cleanly off `main`.
- Audited local PeerCompute & ExoMux ground truth:
  - `plan/arch/node-roles.md`, `root-node/README.md`, `plan/todo/root-node.md`, `peercompute/src/host/native/NativeCompanion.js`, and `scripts/lan-relay.mjs`.
  - `peercompute/src/relay-go/main.go`, `scripts/start-relay-prod.sh`, `scripts/start-turn-prod.sh`, `config/relay.json`, and `config/nginx/secretworkshop.net` — identified immediate production bottlenecks (`coturn total-quota=200`, static public `peer:compute` credentials, `bps-capacity=0`, `relay-go MaxReservations=1000`, `MaxReservationsPerASN=128`, single-origin `relay-config.json` SPOF).
  - `demos/gallery/desktop.js`, `demos/cubechat/src/p2p/`, `peercompute/package.json` (verified `@noble/hashes@2.4.0` already ships `argon2id` / `argon2idAsync`), `peercompute/src/peercompute/artifacts/`, and `/home/cos/projects/exotui/packages/exomux/tailnet.ts` + `035-exomux-network-menu.md`.
- Verified 2025/2026 browser/cloud technical facts (WASM WireGuard `boringtun`+`smoltcp` vs `wireguard-go`+`netstack`, native WebCrypto Ed25519/X25519 vs Worker Argon2id, `localStorage` ~5 MiB cap vs OPFS/IndexedDB persistent multi-GB storage, GCP Cloud Run UDP/60-min WS limits & pricing, Cloudflare Realtime TURN 1 TB free + `$0.05/GB`, Hetzner/Linode coturn transfer economics).
- Authored the complete 5-document architecture & research suite under `plan/eXoPute/`:
  - `plan/eXoPute/README.md` — Master architecture map, executive summary, invariant alignment, and phased roadmap.
  - `plan/eXoPute/01-native-supernodes.md` — Root-subservient native Go Supernodes (`SupernodeDelegationCert`, short-lived revocable leases, blind E2EE transit, libp2p + `pion/turn` + WireGuard L3 bridge + dual-ACL SSRF-safe arbitrary socket relay `/exopute/socket-relay/1.0.0`, NAT/ACME/WebRTC zero-cert UX).
  - `plan/eXoPute/02-wasm-wireguard-desktop.md` — Browser-born Rust `boringtun` + `smoltcp` WASM WireGuard over unordered WebRTC DataChannels, ExoMux `[ Network ]` widget reuse (`WireGuardNetworkSource` + `TreeController` + `WG_NETWORK_LIMITS`), URL-fragment per-individual GUID invite admission (online + pre-signed offline + revocation/epoch rotation), persistent presence, and ExoWebTUI File Sharing, Chat, WG-authenticated native WebRTC Videochat, and Screensharing.
  - `plan/eXoPute/03-encrypted-identity-vfs-sync.md` — BIP-39 seed → HKDF subkeys (`IdentitySignKey`, `VaultMasterKey`, `SyncRendezvousKey`, plus per-device certified `DeviceWGKey` preventing multi-browser WG key collisions), changeable username & Argon2id KEK-wrapped password in `localStorage`, three-tier encrypted VFS (`localStorage` + Yjs/IDB + OPFS/`ArtifactStore`), and multi-browser live cloning (QR/GUID + 6-digit SAS confirm), CRDT/CID self-backup, and blind Supernode pinning.
  - `plan/eXoPute/04-relay-turn-scaling-and-failover.md` — `secretworkshop.net` bottleneck audit, GCP Cloud Run technical constraints & exact unit/burst cost calculator tables (highlighting the `$0.12/GiB` bulk-egress cost trap vs `$0` idle signaling-only failover), Cloudflare Realtime TURN + Hetzner comparison, Supernode offload math, and 4-tier failover blueprint + Dockerfile.

### Files touched

- `plan/eXoPute/README.md`
- `plan/eXoPute/01-native-supernodes.md`
- `plan/eXoPute/02-wasm-wireguard-desktop.md`
- `plan/eXoPute/03-encrypted-identity-vfs-sync.md`
- `plan/eXoPute/04-relay-turn-scaling-and-failover.md`
- `plan/README.md`
- `plan/log/log-summary.md`
- `plan/log/detail/research--exopute-networking-supernodes-wg.md`

### Commands & test results

- `node -e "import('@noble/hashes/argon2.js')..."` — PASS (`argon2id` and `argon2idAsync` verified present in installed `@noble/hashes@2.4.0`).
- `git checkout -b research/exopute-networking-supernodes-wg` — PASS.
- Markdown/link sanity validation pending commit check (no runtime source code modified).

### Open questions / next decisions

- Whether to prioritize **Phase 0 (`secretworkshop.net` ephemeral TURN + Cloudflare TURN + Cloud Run emergency deploy)** or **Phase 1 (Encrypted Identity Vault + VFS in ExoWebTUI desktop)** first once ready to move from research into implementation.

## 2026-11-26 00:18:47 AKST — Added Decentralized Friends & CubeChat-Style Peer Content Hosting Spec (`05-friends-and-peer-content-hosting.md`)

- **Prompt time/date:** `2026-11-26 00:18:47 AKST` (`2026-11-26T00:18:47-09:00`)
- **Prompt:** *"also maybe you could add friends. and even host files and content for other people on peercompute. this could work in a way similar to how cubechat 3d models are shared between peers."*

### Actions & strategy

- Inspected the exact CubeChat 3D model sharing stack in the repository:
  - `demos/shared/agents/WorldGeneratedObjectNetwork.js` (`/peercompute/world-generated-objects/3.0.0`, authenticated reference-only direct Noise queries + revision rollback checks),
  - `demos/shared/agents/WorldGeneratedObjectPresenter.js` (manifest-first inspection via `inspectPeerPackage` + `withArtifactRetention`),
  - `peercompute/src/peercompute/networkManager/ArtifactProviderRecord.js` (`/peercompute/artifact-provider/1.0.0`, dual-signed Ed25519 application+artifact proofs + 60s TTL + replay window),
  - `peercompute/src/peercompute/networkManager/IpfsArtifactTransport.js` (connection-gated private Helia/Bitswap + `_servingBlockstore()` CID allowlist proxy),
  - `peercompute/src/peercompute/artifacts/ArtifactManifest.js` (`peercompute.artifact.manifest.v1`, canonical multi-file POSIX manifests up to `16 GiB`/file) and `GeneratedMeshDescriptor.js`.
- Authored `plan/eXoPute/05-friends-and-peer-content-hosting.md` detailing:
  - Bilateral Ed25519 Friends graph (`#friend=v1.` single-use GUID links + in-room add + X25519 pairwise opaque presence topics so relays never see the social graph + trust tiers integrated as a `Friends` group in ExoMux's `[ Network ]` widget).
  - Generalizing CubeChat's 4-layer artifact sharing into `/exopute/hosted-catalog/1.0.0` + per-visibility blockstore allowlists (`public`, `friends`, `network:<id>`, `allowlist`) + secondary co-host `ArtifactProviderRecord` signing while preserving original author signatures.
  - Three hosting modes: Friend Co-Hosting (with explicit per-friend disk/upload quotas, keeping content alive when the author sleeps), bounded multi-peer Swarm Re-Seeding over Helia Bitswap, and Mutual Encrypted Backup Swaps with lightweight Proof-of-Storage challenges, plus strict XSS/iframe-sandbox/consent/browser-tab-sleep guardrails.
- Cross-linked Doc 05 in `plan/eXoPute/README.md`, `plan/eXoPute/02-wasm-wireguard-desktop.md`, and `plan/log/log-summary.md`.

### Files touched

- `plan/eXoPute/05-friends-and-peer-content-hosting.md`
- `plan/eXoPute/README.md`
- `plan/eXoPute/02-wasm-wireguard-desktop.md`
- `plan/log/log-summary.md`
- `plan/log/detail/research--exopute-networking-supernodes-wg.md`

### Commands & test results

- Validated all 6 files in `plan/eXoPute/` (balanced fences, valid relative markdown links) and committed locally on `research/exopute-networking-supernodes-wg`.
