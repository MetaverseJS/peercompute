# 05 — Decentralized Friends System & Peer Content Hosting (CubeChat Artifact Model)

> **Current state:** PeerCompute already ships a battle-tested peer-to-peer content distribution stack built for CubeChat 3D models and AI model packages:
> - `peercompute/src/peercompute/artifacts/ArtifactManifest.js` (`peercompute.artifact.manifest.v1`, canonical POSIX multi-file manifests up to `1,024` files and `16 GiB`/file, SHA-256 raw/dag-pb CIDs).
> - `peercompute/src/peercompute/networkManager/IpfsArtifactTransport.js` (connection-gated private Helia/Bitswap node with `_servingBlockstore()` CID allowlist proxy — zero public IPFS DHT/gateway exposure).
> - `peercompute/src/peercompute/networkManager/ArtifactProviderRecord.js` (`/peercompute/artifact-provider/1.0.0`, dual-signed Ed25519 application + artifact identity proofs with 60s TTL and replay window).
> - `demos/shared/agents/WorldGeneratedObjectNetwork.js` (`/peercompute/world-generated-objects/3.0.0`, authenticated reference-only catalog queries with revision-rollback protection) & `WorldGeneratedObjectPresenter.js` (manifest-first inspection + bounded retention via `runtime.withArtifactRetention()`).
>
> **Target state:** Generalize this exact proven architecture across **eXoPute** to add a decentralized **Friends** graph inside the ExoWebTUI `[ Network ]` widget and let users **publish, browse, swarm-seed, and host files/content for each other** (both clear shared media/3D models/bundles and blind encrypted friend backups) with strict consent, storage quotas, and signed provenance.

---

## 1. Friends Graph (First-Class Complement to WireGuard Networks)

A **WireGuard Network** (Doc 02) models a private L3 virtual LAN (homelab, team, game group), whereas **Friends** models your personal 1:1 trust book across all of eXoPute and PeerCompute demos:
- You can add a friend **without** putting them on your home WireGuard subnet.
- Once someone is a friend, you see when they are online, can chat/call/screenshare, browse whatever content they host for friends, co-host their files when they go offline, or invite them into any WireGuard network with a single click.

### 1.1 Friend Identity & Zero-Server Mutual Handshake

Friends bind directly to permanent **Ed25519 `IdentitySignKey` public keys** (Doc 03), never to ephemeral browser PeerIds or mutable usernames:

1. **Method A — Single-Use GUID Friend Link (Out-of-Band):**
   - Click `[+ Add Friend]` in `[ Network ]` → copies a URL-fragment link (never sent to HTTP servers):
     ```text
     https://exopute.net/#friend=v1.<base64url(FriendInviteCard)>
     ```
   - Payload contains: `identityPubKey`, `displayName`, `inviteGuid` (UUIDv4, `maxUses: 1`), `oneTimeSecret` (192-bit), `expiresAt`, `bootstrapHints`, and Ed25519 signature.
   - When Bob opens Alice's link (even if Alice is offline, via pre-signed acceptance + optional encrypted Supernode mailbox), both sides exchange a mutual **`exopute.friend.bond.v1`** countersigned by both Ed25519 keys.
2. **Method B — Direct In-Room / In-Network Add (e.g., Meeting Someone in CubeChat or a WG Mesh):**
   - Right-click any authenticated peer → `[ Send Friend Request ]` over the active encrypted Noise/WireGuard stream. Mutual acceptance writes the signed bond into both users' encrypted vaults.
3. **Private Pairwise Presence (No Global Social Graph Leaked to Relays!):**
   - For each mutual friend pair `(A, B)`, both derive an unlinkable pairwise rendezvous topic via X25519 ECDH (using Ed25519→X25519 converted keys or advertised `FriendX25519Key`):
     ```text
     pairSecret = X25519(myKey, friendKey)
     pairTopic  = "exopute.fp.v1." + hex(HMAC-SHA256(pairSecret, "presence-v1"))[0..24]
     ```
   - Relays and Supernodes see only opaque topic hashes; they **cannot reconstruct who is friends with whom**.
   - Presence beacons on `pairTopic` are AES-256-GCM encrypted under `pairSecret` and carry `{ deviceId, peerId, status, activity, displayName, profileRevision, hostedCatalogHeadCid, wgReachability }`.
4. **Trust Tiers & Local Storage:**
   - Encrypted `FriendsList` lives in the user's Yjs vault (Doc 03) — so adding/removing a friend on Browser A **automatically clones to Browser B**!
   - Per-friend trust tiers control default permissions:
     - `acquaintance`: presence + 1:1 chat + browse `public` hosted packages.
     - `friend` *(default)*: + browse `friends`-scoped hosted content + voice/video/screenshare + direct file drops.
     - `close-friend` / `co-host`: + automatic mutual content co-hosting / encrypted backup pinning up to an explicit byte quota (e.g., `500 MB` or `2 GB`).

### 1.2 Integrating `Friends` Into the ExoMux `[ Network ]` Widget

Just like ExoMux (`exotui/packages/exomux/tailnet.ts`) groups `Hosts` and `Tailscale` in one shared `TreeController`, eXoPute's `[ Network ]` window surfaces **`Friends`**, **`Networks` (WASM WG)**, and **`Hosted Content`**:

```text
┌─[ Network ]──────────────────────┐
│ / filter...   [+ Friend] [+ Net] │
├──────────────────────────────────┤
│ ▼ Friends (2 online / 5)         │
│   ● alice  · hosting 4 pkgs      │
│     ├─ Chat                      │
│     ├─ Video Call / Screenshare  │
│     ├─ Browse Hosted Files (4)   │
│     ├─ Send File...              │
│     ├─ Invite to WG Network ▸    │
│     ├─ Co-Host Quota: 1.0 GB     │
│     └─ Remove / Block            │
│   ◐ dave   · in CubeChat         │
│   ▶ Offline (3)                  │
├──────────────────────────────────┤
│ ▼ Networks (WASM WireGuard)      │
│   ▼ homelab-mesh (3 online)      │
│     ● This device (100.64.0.1)   │
│     ● bigdog-desktop (self)      │
│     ● alice (100.64.0.3)         │
├──────────────────────────────────┤
│ ▼ Hosting For Others (312/2048M) │
│   ● alice / 3d-assets-v2 (84 MB) │
│   ● alice / encrypted-bak (190M) │
│   ● public / voxel-pack (38 MB)  │
└──────────────────────────────────┘
```

---

## 2. Hosting Files & Content for Other People (Directly Modeling CubeChat 3D Sharing)

CubeChat's 3D generated-object sharing already solved the hardest security and bandwidth problems in browser P2P content hosting. Instead of inventing a fragile custom file-transfer protocol, eXoPute promotes CubeChat's exact 4-layer architecture into a general-purpose **Peer Content Hosting Engine**:

```mermaid
flowchart LR
    subgraph Author["Author Peer (Publishes Content)"]
        VFS["Encrypted VFS / Folder / 3D Model / Bundle"]
        ArtStore["ArtifactStore (Chunk + SHA-256 CIDs + peercompute.artifact.manifest.v1)"]
        CatAuth["Signed Catalog Entry (exopute.hosted-catalog.v1)"]
        VFS --> ArtStore --> CatAuth
    end

    subgraph CoHost["Friend Browser or Native Supernode (Hosts for Author)"]
        Quota["Per-Friend Quota & Consent Policy"]
        PinStore["ArtifactStore (Pinned Verified CIDs)"]
        ProvProof["ArtifactProviderRecord (/peercompute/artifact-provider/1.0.0)"]
        GatedBS["IpfsArtifactTransport (_servingBlockstore + Visibility Allowlist)"]
        Quota --> PinStore --> GatedBS
        PinStore --> ProvProof
    end

    subgraph Viewer["Downloader / Friend / Public Peer"]
        CatQ["1. Direct Catalog Query (/exopute/hosted-catalog/1.0.0)"]
        Inspect["2. Manifest-First Inspection (<= 256 KB, verify authorSig & CID)"]
        Fetch["3. Parallel Bitswap Fetch from Author + Co-Hosts"]
        Render["4. Sandboxed Viewer / Save to VFS / Optional Re-Seed"]
        CatQ --> Inspect --> Fetch --> Render
    end

    CatAuth -->|"Signed Catalog Reference (No Binaries in Yjs/PubSub!)"| CatQ
    CatAuth -.->|"Auto-Pin Replication (Within Quota)"| Quota
    ArtStore -.->|"Bitswap Sync"| PinStore
    ProvProof -->|"Dual-Signed Provider Proof"| Fetch
    GatedBS -->|"Verified Blocks"| Fetch
```

### 2.1 Exact Reuse Mapping From CubeChat → eXoPute Content Hosting

| Existing PeerCompute / CubeChat Primitive | Current Role in CubeChat | Generalized Role in eXoPute Content Hosting |
|---|---|---|
| **`ArtifactManifest.js`** (`peercompute.artifact.manifest.v1`) | Packages a single `.glb` mesh + metadata (`size`, `sha256`, `mediaType`) up to `256 KB` manifest / `16 GiB` file. | Packages **any** hosted bundle: single files, multi-file folders, 3D `.glb` scenes, audio/video/image galleries, static retro-web pages, datasets, or AI model weights (optional `content` metadata block alongside existing `model`/`provenance`). |
| **`WorldGeneratedObjectNetwork.js`** (`/peercompute/world-generated-objects/3.0.0`) | Direct encrypted Noise catalog query returning bounded descriptors with nonce, scope check, rate limits, and monotonic revision rollback protection. | Generalized **`HostedCatalogNetwork`** (`/exopute/hosted-catalog/1.0.0`): returns a host's signed `HostedCatalogEntry[]` filtered by caller visibility (`public`, `friends`, `network:<id>`, `allowlist`), rejecting rollbacks and never bloating Yjs/pubsub with binary bytes! |
| **`ArtifactProviderRecord.js`** (`/peercompute/artifact-provider/1.0.0`) | Dual-signed proof binding `applicationKey` + Helia `artifactKey`, 60s TTL, nonce challenge, `ArtifactReplayWindow`. | Identical dual-signed provider proof — upgraded so **secondary co-hosts** (friends & Supernodes) sign provider records for CIDs they pin while preserving the original author's Ed25519 signature inside the manifest! |
| **`IpfsArtifactTransport.js`** (`_servingBlockstore` + `_connectionGater`) | Exposes ONLY blocks in `publicBlockCids` and allows ONLY explicitly authorized `trustedPeerIds` — private local artifacts return `NotFoundError`. | Upgraded to **scoped visibility allowlists** (`publicBlockCids`, `friendBlockCids`, `networkBlockCids.get(netId)`, `peerBlockCids.get(peerId)`) so a host can simultaneously serve public bundles, friend-only albums, and private encrypted co-host blobs without cross-leaking a single block! |
| **`WorldGeneratedObjectPresenter.js`** (`inspectPeerPackage` + `withArtifactRetention`) | Inspects bounded manifest first, validates descriptor against CID, fetches with bounded retention (`pin: false` cache vs explicit pin). | Powers the ExoWebTUI **`[ Hosted Browser ]`** & **`[ Downloads ]`**: always inspects manifest metadata (file list, total size, MIME types, author signature) *before* downloading payload blocks, and lets viewers toggle `[ Pin / Co-Host ]` to re-seed content for others! |

### 2.2 Signed Catalog & Content Descriptor Schema (`exopute.hosted-catalog.v1`)

```json
{
  "schema": "exopute.hosted-catalog.v1",
  "packageId": "pkg_voxel_pack_01",
  "authorPubKey": "base64-ed25519-author-identity",
  "revision": 3,
  "title": "Retro Voxel Assets v2",
  "description": "Low-poly GLB props + textures for CubeChat & ExoPute worlds",
  "tags": ["3d", "glb", "assets"],
  "artifactCid": "bafybeig...",
  "totalBytes": 88080384,
  "fileCount": 14,
  "visibility": "friends",
  "encryption": {
    "mode": "none"
  },
  "allowCoHosting": true,
  "publishedAt": 1795651200000,
  "expiresAt": null,
  "authorSignature": "base64-ed25519-sig-by-authorPubKey"
}
```

For **friend-only encrypted** or **blind co-hosted personal backup** packages, `encryption.mode` is `"envelope-aes-256-gcm"`, the manifest and chunks are encrypted under a per-package `contentKey`, and `encryption.wrappedKeys` contains X25519-sealed copies of `contentKey` ONLY for authorized recipients (or ONLY for the author's own `VaultMasterKey` in blind backup mode!).

---

## 3. Three Modes of Hosting Content for Other People

### Mode 1: Friend Co-Hosting ("Keep My Content Alive While I'm Offline")
- Alice marks a folder or bundle in her `[ Files ]` VFS as **Publish (`friends` or `public`, `allowCoHosting: true`)**.
- Big Dog has granted Alice a **`Co-Host Quota`** (e.g., `1 GB` max disk, `5 Mbps` upload cap) inside `[ Network ] → Friends → alice → Co-Host Quota`.
- Whenever Alice publishes or updates `revision`, Big Dog's browser (or his always-on **Native Supernode** from Doc 01!) detects the updated `hostedCatalogHeadCid`, checks it fits inside Alice's `1 GB` quota, fetches the verified CID blocks via `IpfsArtifactTransport`, pins them locally, and registers itself as a secondary provider.
- **When Alice closes her laptop:** Dave opens `[ Network ] → Friends → alice → Browse Hosted Files` (or clicks an `exopute://` share link). Dave's client queries online mutual friends / Supernodes via `/peercompute/artifact-provider/1.0.0`, discovers Big Dog is hosting `bafybeig...`, verifies **Alice's original `authorSignature` + SHA-256 CID match** (so Dave knows Big Dog didn't tamper with a single byte!), and downloads the content directly from Big Dog!

### Mode 2: Swarm Hosting & Multi-Peer Popularity Scaling (BitTorrent-Like Over Helia Bitswap)
- Just like CubeChat 3D models in a crowded room, when 20 peers fetch a popular published package (`exopute://cid/<cid>` or `exopute://<authorPubKey>/<slug>`), every peer with ephemeral caching enabled (`pin: false`, LRU bounded) or explicit `[ Re-Seed ]` (`pin: true`) can serve already-fetched `256 KB`–`2 MiB` blocks to newcomers via parallel Helia Bitswap over direct WebRTC!
- Because `IpfsArtifactTransport` is strictly scoped by signed `ArtifactProviderRecord` proofs, swarm seeding works across rooms, WireGuard networks, and friend circles **without** joining the noisy public IPFS DHT or exposing your IP to global scrapers.

### Mode 3: Mutual Encrypted Backup Swap (Tit-for-Tat Friend Persistence)
- Extends Doc 03's self-backup even when you only own **one** computer!
- Alice and Big Dog mutually grant each other e.g. `1 GB` of **blind encrypted backup space**.
- Each user's browser periodically pushes encrypted VFS delta chunks (already AES-256-GCM encrypted under their own `VaultMasterKey`) to their friend's `ArtifactStore` (or friend's Native Supernode).
- **Lightweight Proof-of-Storage Audit:** Once per session, Alice challenges Big Dog with `chal = { cid, chunkIndex, nonce }` and expects `sha256(nonce || ciphertextBlock)` back — verifying her friend actually still holds her encrypted backup without re-downloading gigabytes!

---

## 4. Browser Honesty, Safety & Abuse Guardrails

Hosting content for other people introduces real browser and security constraints that must be enforced cleanly from day one:

| Concern | Mandatory Guardrail |
|---|---|
| **Browser tabs sleep when closed** | Be honest in UI: browser-only hosting shows `Hosting while tab open` (`● Active`). For 24/7 persistence when laptops sleep, users attach their identity to a **Native Supernode** (Doc 01) running the exact same Go/Node `ArtifactStore` + `ArtifactProviderRecord` + Bitswap service continuously! |
| **Disk exhaustion / quota bombing** | Hard per-friend byte quotas (`friendQuotaBytes`), global hosted cache cap (`maxTotalHostedBytes`), and automatic LRU eviction for unpinned (`pin: false`) swarm caches; never allow a friend's update to exceed their configured quota. |
| **Untrusted content XSS / code execution** | Hosted files are **data only** inside the main ExoWebTUI origin (matching `remoteModulePolicy.js`!). Previewing hosted images/video/audio/3D `.glb`/Markdown uses safe parsers; any hosted interactive HTML/static micro-site MUST render inside an isolated **`<iframe sandbox="allow-scripts">` on a null/separate sandbox origin** with zero access to the user's `localStorage` identity vault or VFS! |
| **Legal / unwanted content consent** | **Zero automatic hosting of strangers' content.** Co-hosting requires explicit per-friend trust or explicit user `[ Pin ]` click. Blind encrypted co-hosting is clearly labeled as encrypted user backup; clear public/friend hosting shows manifest titles, file lists, and sizes before pinning, plus one-click **`[ Unpin & Purge ]`** (immediately revoking `_servingBlockstore` visibility and deleting local blocks). |
| **Bandwidth drain on metered/mobile networks** | Respect `navigator.connection?.saveData` and user-configurable upload rate limits (`maxUploadKbps`, `wifiOnlyCoHost`); pause background co-host replication automatically on battery-low or metered connections. |

---

## 5. Deep Link Formats (`exopute://` & URL Fragments)

| Link Type | Format | Purpose |
|---|---|---|
| **Friend Add Link** | `https://exopute.net/#friend=v1.<base64url>` | One-click single-use GUID mutual friend bond (fragment never hits servers). |
| **Hosted Content Link (Immutable CID)** | `https://exopute.net/#content=v1.<cid>.<authorPubKey>.<hints>` | Opens manifest preview in ExoWebTUI `[ Hosted Browser ]`, discovers online author/co-hosts, verifies signature + CID, downloads or pins. |
| **Mutable Channel / Feed Link** | `https://exopute.net/#feed=v1.<authorPubKey>.<packageId>` | Always resolves to the latest author-signed `revision` of a hosted folder, asset pack, or micro-site (monotonic revision check prevents rollback!). |
