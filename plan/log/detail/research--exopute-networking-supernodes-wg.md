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

## 2026-11-26 00:43:40 AKST — Built Full-Stack eXoPute MVP Across All 5 Pillars

- **Prompt time/date:** `2026-11-26 00:43:40 AKST` (`2026-11-26T00:43:40-09:00`)
- **Prompt:** *"why don't you take a stab at building it."*

### Actions & strategy

- Refreshed ICC stores (`icc reindex --repo peercompute --full` → `FRESH`) and registered durable task via `codebase_work`.
- Installed Rust `wasm32-unknown-unknown` target via `rustup` and built all 5 vertical slices incrementally with local clean commits:
  1. **Slice 1 — Phase 0 TURN Hardening & Cloud Run / Cloudflare Failover (`b15e15a7`):**
     - Added RFC 8489 `use-auth-secret` ephemeral TURN credentials, `user-quota`, `max-bps`, and SSRF `denied-peer-ip` rules to `scripts/start-turn-prod.sh` (fully backward-compatible with `backend-server.test.js`).
     - Created `deploy/cloud-run-relay/{Dockerfile,deploy.sh,cloudflare-failover-worker.js,README.md}` enforcing `RELAY_CONTROL_ONLY_MODE=1`, `RELAY_CIRCUIT_DATA_MB=2`, `--min-instances=0`, `--timeout=3600`, health-probed failover routing, and ephemeral HMAC-SHA1 / Cloudflare Realtime TURN minting.
     - Added `demos/tests/exopute-failover.test.mjs`.
  2. **Slice 2 — Root-Subservient Native Go Supernode (`services/supernode/`, `8722a11c`):**
     - Built a standalone Go 1.24 daemon (`exopute-supernode`, `30 MB` binary) implementing Ed25519 `SupernodeDelegationCert` & `RevocationList` verification (`delegation.go`), dual-gate SSRF-protected `/exopute/socket-relay/1.0.0` for TCP/UDP/Unix sockets with signed `SocketGrant` + byte-quota metering (`socket_relay.go`), embedded `pion/turn/v4` RFC 8489 ephemeral TURN (`turn_bridge.go`), blind `/exopute/wg-bridge/1.0.0` WireGuard UDP↔stream frame bridge (`wg_bridge.go`), libp2p Circuit-Relay v2 + HTTP `/health` & `/supernode-info.json` (`main.go`), and live Go integration tests (`supernode_test.go`).
  3. **Slice 3 — Pure-Rust WASM WireGuard Engine (`packages/exopute-wireguard-wasm/`, `ad888317`):**
     - Implemented RFC 7693 BLAKE2s (`blake2s.rs`), RFC 8439 ChaCha20-Poly1305 (`chacha20poly1305.rs`), RFC 7748 X25519 (`x25519.rs`), and WireGuard `Noise_IKpsk2_25519_ChaChaPoly_BLAKE2s` Type 1/2/4 packets + 64-bit sliding replay window (`noise.rs`, `lib.rs`).
     - Compiled to `packages/exopute-wireguard-wasm/dist/exopute_wireguard.wasm` (`42 KB` raw / `17.4 KB` gzipped) with vanilla ES6 loader `src/wireguardWasm.js` and Node WebAssembly test `tests/wireguardWasm.test.mjs`.
  4. **Slice 4 — Optional `peercompute/exopute` Library (`fa0496ec`):**
     - Exported `peercompute/exopute` separately from `peercompute/core` (preserving `0 .wasm` in `peercompute/core`).
     - Implemented `cryptoHelpers.js`, `identityVault.js` (checksummed seed phrase, Argon2id KEK in `localStorage`, changeable username & password without touching root keys, per-browser certified `DeviceWGKey`, 6-digit SAS live 2-browser device cloning), `encryptedVfs.js` (encrypted Yjs directory tree + `256 KB` AES-256-GCM CID chunks + shadow-YDoc deterministic `.conflict-*` conflict preservation + blind backup bundle), `wireguardMesh.js` (browser-born WASM WG networks, `#wg-invite=v1.` pre-signed & live-approval single-use GUID admission, epoch/rendezvous revocation, E2EE chat, file drop, WG-authenticated WebRTC DTLS-fingerprint media signaling), `friendsAndHosting.js` (`#friend=v1.`, opaque X25519 pairwise presence topics, CubeChat-style `ArtifactManifest` hosting with scoped visibility allowlists, friend co-hosting quotas, secondary signed provider proofs, Proof-of-Storage audits, one-click purge), and `networkTreeAdapter.js` (ExoMux `[ Network ]` key-stripping normalizer).
     - Fixed a real Yjs LWW tie-break edge case caught by `exopute.test.js` by diffing incoming sync deltas in a shadow `Y.Doc` before merge so concurrent offline file edits are deterministically preserved as `.conflict-*` siblings regardless of `clientID`.
  5. **Slice 5 — ExoWebTUI Desktop Integration & Live 2-Browser Chrome E2E:**
     - Added lazy-loaded native ExoWebTUI desktop windows (`[ Network ]`, `[ Vault ]`, `[ Files ]`, `[ Comms ]`) under `demos/gallery/exopute/{exoputeHost.js,transportBridge.js}` wired into `demos/gallery/desktop.js` Start menu + URL fragment auto-handling/scrubbing (`#wg-invite=v1.`, `#friend=v1.`, `#pair=v1.`, `#content=v1.`) and `scripts/build-gallery.mjs` (`docs/assets/exopute-desktop.js` + `docs/assets/exopute_wireguard.wasm`), keeping `docs/assets/exowebtui.js` lean (`949 KB`) and `docs/index.html` tile order untouched.
     - Fixed two real browser bundler/runtime issues caught during build & E2E: obfuscated Node-only `node:fs/promises` dynamic import in `wireguardWasm.js` for `esbuild` browser bundling, and normalized full URLs in `handleIncomingFragment()` in `exoputeHost.js`.

### Files touched

- `scripts/start-turn-prod.sh`, `deploy/cloud-run-relay/{Dockerfile,deploy.sh,cloudflare-failover-worker.js,README.md}`, `demos/tests/exopute-failover.test.mjs`
- `services/supernode/{go.mod,go.sum,delegation.go,socket_relay.go,turn_bridge.go,wg_bridge.go,main.go,supernode_test.go,README.md}`
- `packages/exopute-wireguard-wasm/{package.json,README.md,rust/Cargo.toml,rust/Cargo.lock,rust/src/{lib,blake2s,chacha20poly1305,x25519,noise}.rs,dist/exopute_wireguard.wasm,src/wireguardWasm.js,tests/wireguardWasm.test.mjs}`
- `peercompute/package.json`, `peercompute/src/peercompute/exopute.js`, `peercompute/src/peercompute/exopute/{cryptoHelpers,identityVault,encryptedVfs,wireguardMesh,friendsAndHosting,networkTreeAdapter}.js`, `peercompute/tests/unit/exopute.test.js`
- `demos/gallery/desktop.js`, `demos/gallery/exopute/{exoputeHost,transportBridge}.js`, `scripts/build-gallery.mjs`, `demos/tests/exopute-desktop-browser.mjs`
- `.gitignore`, `plan/eXoPute/README.md`, `plan/log/log-summary.md`, `plan/log/detail/research--exopute-networking-supernodes-wg.md`

### Commands & test results

- `cd services/supernode && go test -v -count=1 ./... && go build` — **PASS (3/3 live Go integration tests, 30 MB binary)**.
- `cd packages/exopute-wireguard-wasm && cargo test && npm run build:wasm && node --test tests/wireguardWasm.test.mjs` — **PASS (4/4 RFC Rust tests + 1/1 Node WebAssembly test, 42 KB raw / 17.4 KB gz `.wasm`)**.
- `node --test peercompute/tests/unit/exopute.test.js peercompute/tests/unit/workspaceBoundary.test.js peercompute/tests/unit/coreEntrypoint.test.js` — **PASS (10/10)**.
- `node --test demos/tests/exopute-failover.test.mjs demos/tests/backend-server.test.js demos/tests/demo-release.test.js` — **PASS (30/30)**.
- `npm run build:gallery` — **PASS** (`docs/assets/exowebtui.js` 949 KB, `docs/assets/exopute-desktop.js` 2.1 MB lazy-loaded, `docs/assets/exopute_wireguard.wasm` 42 KB).
- `CHROME_BIN=/usr/bin/google-chrome node --test demos/tests/gallery-browser.mjs demos/tests/gallery-overlays-browser.mjs` — **PASS (12/12 existing gallery Chrome tests)**.
- `CHROME_BIN=/usr/bin/google-chrome node --test demos/tests/exopute-desktop-browser.mjs` — **PASS (1/1 live 2-browser Chrome E2E: vault/VFS reload, Rust WASM WG GUID invite + E2EE chat, friends & CubeChat-style co-hosting, 0 page errors)**.

## 2026-11-26 10:30:40 AKST — Checked Live Deployment / Preview Status

- **Prompt time/date:** `2026-11-26 10:30:40 AKST` (`2026-11-26T10:30:40-09:00`)
- **Prompt:** *"is this up and running somewhere?"*
- **Actions:** Verified no eXoPute preview server or `exopute-supernode` daemon is currently running (`ss -tlnp`), confirmed commits remain local on `research/exopute-networking-supernodes-wg` (not merged/pushed to GitHub Pages `main`), and verified built `docs/{index.html,assets/exopute-desktop.js,assets/exopute_wireguard.wasm}` are ready on disk on `fastbox.tail5c077c.ts.net` (`100.68.165.52`). No source code modified.

## 2026-11-26 19:05:36 AKST — Answered Status of Client Capabilities Subsystem

- **Prompt time/date:** `2026-11-26 19:05:36 AKST` (`2026-11-26T19:05:36-09:00`)
- **Prompt:** *"did we ever land client capabilities feature which measured the compute power memory ram. GPU vra. and worker count optimal for any particular client?"*
- **Actions:** Verified commit `a3966d78` on `main` (`peercompute/src/peercompute/capabilities/*`, exported from `peercompute/core` and wired into `ComputeManager`, `NodeKernel`, NetViz, PlanetGen, Schrodinger, Universes, WebGpuPhys, and VibeSlopDB) and documented exact measured vs browser-capped fields (CPU/WASM/GPU microbenchmarks, coarse capped `deviceMemory`, WebGPU `maxBufferSize` + honest planning budgets since browsers cannot report physical VRAM, and `recommendedWorkers`). No source code modified.

## 2026-12-02 11:51:10 AKST — Pushed `research/exopute-networking-supernodes-wg` to `origin`

- **Prompt time/date:** `2026-12-02 11:51:10 AKST` (`2026-12-02T11:51:10-09:00`)
- **Prompt:** *"can you oush this branch to origin?"*
- **Actions:** Verified branch state and pushed `research/exopute-networking-supernodes-wg` to `origin` with upstream tracking (`git push -u origin research/exopute-networking-supernodes-wg`).

## 2026-12-05 16:10:48 AKST — Reviewed PR #17 (`tsotchke` / `feat/mothra-tensorcore-diloco-pool`)

- **Prompt time/date:** `2026-12-05 16:10:48 AKST` (`2026-12-05T16:10:48-09:00`)
- **Prompt:** *"I think tsotchke submitted a PR for peercompute. can you take a look at it and tell me what it does?"*
- **Actions:**
  - Listed PRs via `gh pr list` / `gh pr view 17` and fetched `refs/pull/17/head` into `FETCH_HEAD` (no working-tree checkout or source edits).
  - Inspected all 33 changed files (`+31,904 / -0`), commit history, binary sizes, exports of `mothra_portable_policy.wasm`, and unit/runtime harnesses.
  - Summarized PR #17's 5 major subsystems (MoThRA + TensorCore DiLoCo pool/bridge/runtime, 3-plane CA/Lyapunov/EPLB/TOPLOC/Sinkhorn/Vivaldi scheduler, 28-layer sharded WebGPU INT4 transformer, WebTransport↔WASM WireGuard datagram bridge, and vendored `@tsotchkecorp/moonlab@1.4.0` quantum simulator) along with concrete review findings (5.6 MB vendored Moonlab inside `src/peercompute/**` npm tarball scope, missing C source for `mothra_portable_policy.wasm`, broken `remote-peer` syntax in `tests/runtime/cross-machine-chrome-supernode.mjs`, `WebGPUMothraExecutor.executeLoRAInnerStep` running CPU reference while returning `'webgpu-verified'`, WASM wrapper shape mismatch in `mothraMoonlabBridge.js` and `MothraCellularAutomataEngine`, un-wired Ed25519/ReplayNonceGuard helpers, hardcoded `FORBIDDEN_MODEL_FAMILIES` Qwen blocklist, and macOS Metal-only runtime harness assumptions).
- **Files touched:** `plan/log/detail/research--exopute-networking-supernodes-wg.md` only.
