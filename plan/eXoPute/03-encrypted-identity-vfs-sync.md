# 03 — Encrypted Browser Identity, Virtual File/Folder System & Multi-Browser Live Cloning

> **Current state:** PeerCompute demos currently generate ephemeral per-session libp2p PeerIds (or store unencrypted host keys in `root-node/`), persist artifacts in IndexedDB via `ArtifactStore` (`peercompute/src/peercompute/artifacts/ArtifactStore.js`) and `LocalArtifactCache` (`peercompute/src/peercompute/stateManager/LocalArtifactCache.js`), and ship `@noble/hashes@2.4.0` (including `argon2id` / `argon2idAsync`, `hkdf`, `sha256`, `hmac`) plus `yjs` + `y-indexeddb`. There is currently no user-facing encrypted identity system, local virtual filesystem editor, or multi-browser self-backup sync.
>
> **Target state:** A complete client-side **Encrypted Identity & Virtual Filesystem (VFS)** where a BIP-39 seed phrase generates the user's master root private key, a **changeable username and password** unlock signing/decryption from `localStorage`, users create/edit folders and files locally inside the ExoWebTUI desktop, and logging into the same network on two browsers simultaneously **live-clones and continuously backs up** your identity, network memberships, and encrypted files across machines.

---

## 1. Cryptographic Identity Architecture (Seed Phrase → Master Key → Changeable Login)

### 1.1 Key Hierarchy (Deterministic & Domain-Separated)

Everything derives deterministically from one human-backupable **BIP-39 12-word (128-bit) or 24-word (256-bit) seed phrase** (e.g., via audited `@scure/bip39`, ~12 KB pure JS) plus an optional BIP-39 extra passphrase:

```mermaid
flowchart TD
    Seed["BIP-39 Seed Phrase (12/24 words — Backup Offline)"]
    Master["Master Root Seed M (512-bit via PBKDF2-HMAC-SHA512)"]

    IDKey["IdentitySignKey (Ed25519)\nPermanent User Root Identity\nSigns Profile, DeviceCerts, Networks, Invites"]
    VaultKey["VaultMasterKey (AES-256-GCM)\nWraps VFS File Keys, Network Secrets & Backups"]
    SyncKey["SyncRendezvousKey (HMAC-SHA256)\nDerives Private Self-Backup Rendezvous Topic"]

    DevA["Browser A: DeviceId_A + DeviceWGKey_A (X25519)\nSigned DeviceCert by IdentitySignKey"]
    DevB["Browser B: DeviceId_B + DeviceWGKey_B (X25519)\nSigned DeviceCert by IdentitySignKey"]

    Seed --> Master
    Master -->|"HKDF('exopute/identity/ed25519/v1')"| IDKey
    Master -->|"HKDF('exopute/vault/aes-256-gcm/v1')"| VaultKey
    Master -->|"HKDF('exopute/sync/rendezvous/v1')"| SyncKey
    IDKey -->|"Certifies"| DevA
    IDKey -->|"Certifies"| DevB
```

#### Critical Technical Catch: Why Each Browser Gets Its Own Certified `DeviceWGKey`
WireGuard maps **one static X25519 public key to one endpoint IP/port at a time**. If Browser A (laptop) and Browser B (desktop) both used the *exact same* WireGuard X25519 key while simultaneously online in the same WireGuard network, peers would thrash/flap endpoints and drop packets!

**Solution:**
- The **Root `IdentitySignKey` (Ed25519)** is identical on every browser restored from your seed phrase — that is your unchanging cryptographic "super identity."
- Each browser instance generates a unique **`DeviceId` + `DeviceWGKey` (X25519) + libp2p `PeerId`** and signs a **`DeviceCert(identityPubKey, deviceId, deviceName, deviceWGPubKey, issuedAt)`** using the unlocked `IdentitySignKey`!
- Result: Both browsers belong to the **same user identity**, appear under `This user's devices` in `[ Network ]`, get distinct overlay IPs (`100.64.0.1` and `100.64.0.2`), and can talk **directly to each other over WireGuard** for live file cloning and self-backup!

### 1.2 WebCrypto & KDF Baseline (2025/2026 Browsers)

| Primitive | Browser Implementation | Notes |
|---|---|---|
| **Ed25519 signing/verify** | Native `crypto.subtle` (Chrome/Edge 137+, Firefox 129+, Safari 17+) with `@noble/curves/ed25519` fallback | Enables non-extractable session `CryptoKey` handles on modern browsers. |
| **X25519 ECDH** | Native `crypto.subtle` (Chrome 133+, Firefox 130+, Safari 17+) + `boringtun` WASM | Native hardware-fast key agreement for E2EE envelopes & device cloning. |
| **AES-256-GCM & HKDF-SHA256** | Native `crypto.subtle` everywhere | Hardware AES-NI / ARMv8 Crypto accelerated. |
| **Argon2id (Password → KEK)** | **`@noble/hashes/argon2.js` (`argon2idAsync`) in a Web Worker** | **Already installed** in `peercompute/package.json` (`@noble/hashes@2.4.0`)! `crypto.subtle` still does not natively expose Argon2id in browsers. Target params: `m = 65536` (64 MiB), `t = 3`, `p = 1` (~250–600 ms on desktop, auto-calibrated to `m = 32768` on low-RAM mobile devices). |

### 1.3 Changeable Username & Password (Without Changing Root Keys!)

Instead of deriving the root key directly from `(username, password)` — which would destroy your identity every time you changed your username or password — we use a **Key-Encryption-Key (KEK) Envelope** stored in `localStorage['exopute.vault.v1']`:

```json
{
  "schema": "exopute.vault.v1",
  "vaultId": "vault_a19f...",
  "username": "bigdog",
  "identityPubKey": "base64-ed25519-public-key",
  "deviceId": "dev_laptop_ff_9c21",
  "kdf": {
    "alg": "argon2id",
    "salt": "base64-16-random-bytes",
    "m": 65536,
    "t": 3,
    "p": 1
  },
  "cipher": "AES-256-GCM",
  "iv": "base64-12-random-bytes",
  "aad": "exopute.vault.v1|<vaultId>",
  "wrappedSecret": "base64-ciphertext(JSON: { masterSeedHex, deviceWGPrivHex, createdAt })",
  "profileRevision": 4,
  "updatedAt": 1795651200000
}
```

#### How Each Auth Operation Works

1. **First-Time Setup:** Generate BIP-39 seed → display once with mandatory confirmation prompt ("Write down your 12/24 words — password cannot recover a wiped browser!") → prompt for initial `username` + `password` → run Argon2id in worker → encrypt `masterSeed` + `deviceWGPriv` into `localStorage['exopute.vault.v1']`.
2. **Login / Unlock:** User enters `username` (pre-filled or selected from local vault list on shared machines) + `password` → Argon2id derives `KEK` → `AES-256-GCM` unwraps `masterSeed` in memory → derives `IdentitySignKey` + `VaultMasterKey` + `SyncRendezvousKey` → unlocks signing, WireGuard worker, and encrypted VFS!
3. **Change Password:** Verify current password (or unlocked session) → generate a **brand-new random 16-byte salt and 12-byte IV** → derive `KEK_new = Argon2id(newPassword, salt_new)` → re-encrypt the exact same `masterSeed` → atomically replace `localStorage['exopute.vault.v1']`.
   - **Impact on Root Key / WireGuard / Files:** **ZERO.** Nothing needs re-encryption; no peer needs re-inviting!
4. **Change Username:** Update `username` inside the local envelope AND publish a signed `ProfileRecord` (`{ identityPubKey, username, avatar, revision: rev+1, signature }`) to your VFS/sync CRDT and WireGuard presence beacons.
   - **Impact on Root Key / WireGuard / Files:** **ZERO.** Peers automatically display your new username while still trusting your cryptographic `identityPubKey`!
5. **Forgot Password Recovery:** Click `[ Recover from Seed Phrase ]` → type 12/24 words → regenerates `masterSeed` deterministically → set a fresh `username` + `password` → reconnects to your WireGuard networks and pulls back your encrypted files from any online sibling browser or backup Supernode!
6. **Lock / Auto-Lock:** Clicking `[ Lock ]` (or idle timeout, default 15 min) zeroes Uint8Array key buffers in memory, drops unlocked `CryptoKey` references, pauses signing, and blanks sensitive VFS editor buffers until password re-entry.

### 1.4 Honest Browser Threat Model (No Crypto Theater)

| Threat | Protected? | Honest Explanation |
|---|---|---|
| Relays, Supernodes, GitHub Pages, or network eavesdroppers | **YES** | Never see seed, password, plaintext files, or private keys. |
| Someone inspecting DevTools / disk `localStorage` / IndexedDB while vault is **locked** | **YES** | Protected by Argon2id (`64 MiB`) + AES-256-GCM; brute-forcing a strong passphrase is computationally infeasible. |
| Malicious XSS script or compromised browser extension running on the same origin while vault is **unlocked** | **PARTIAL / NO** | Any JS executing inside the same browser origin while unlocked can invoke signing APIs or read unlocked memory. Mitigate with strict CSP (`script-src 'self'`), dedicated origin (`app.exopute.net` separated from untrusted demo iframes!), Web Worker key isolation (never expose raw key bytes to UI DOM/window globals), and short idle auto-lock. |
| User forgets BOTH password AND seed phrase | **NO** | True client-side encryption has no admin backdoor; export an encrypted `.exovault` recovery file + paper seed phrase. |

---

## 2. Encrypted Virtual File & Folder System (`localStorage` + IndexedDB/OPFS Hybrid)

### 2.1 Honest Reality of `localStorage` Limits

Big dog mentioned storing files and folders inside `localStorage`. Here is the hard browser constraint we must engineer around honestly:
- **`localStorage` is hard-capped at ~5 MiB per origin** in Chrome, Firefox, and Safari (stored as UTF-16 strings; base64 + JSON encryption overhead leaves **~3.0–3.5 MiB** of real usable file data).
- **`localStorage` is synchronous on the main thread** — reading/writing multi-megabyte blobs freezes ExoWebTUI's 60 FPS terminal rendering!
- Conversely, **IndexedDB + OPFS (Origin Private File System)** share the browser's dynamic Storage API quota (**typically 10%–60% of free disk, easily gigabytes!**), support async/worker-thread I/O (`FileSystemSyncAccessHandle` in Workers), and support `navigator.storage.persist()` so the browser won't silently evict user files under disk pressure.

### 2.2 Recommended Three-Tier Encrypted Storage Design

This gives you the instant-boot simplicity of `localStorage` **without ever hitting the 5 MB brick wall**:

| Storage Tier | Backing Browser API | Budget | What Lives Here (All Encrypted!) |
|---|---|---|---|
| **Tier 0: Boot Vault & Tiny Fallback** | **`localStorage`** | `< 256 KB` typical (up to `3 MB` in optional `localStorage-only` safe mode) | `exopute.vault.v1` KEK envelope, encrypted network roster headers, VFS root head pointer, user UI prefs, and emergency tiny text notes if IDB/OPFS is disabled in a locked-down sandbox. |
| **Tier 1: Encrypted Directory Tree & Small Text Docs** | **IndexedDB (`y-indexeddb` + `StateManager`)** | Tens–hundreds of MB | Yjs CRDT VFS tree (`folders`, `files` metadata, timestamps, share ACLs, tombstones) + inline encrypted small text/Markdown/code files (`< 64 KB`) for instant CRDT collaborative editing. |
| **Tier 2: Encrypted Binary File Blobs & Media** | **OPFS / IndexedDB via PeerCompute `ArtifactStore` + `LocalArtifactCache`** | Multi-GB (`navigator.storage.persist()`) | Content-addressed `256 KB` AES-256-GCM ciphertext chunks (`cid = sha256(ciphertext)`), deduplicated and streamable without blowing RAM. |

### 2.3 Per-File Envelope Encryption (Why Sharing & Revocation Stay Fast)

Every file gets a random 256-bit `fileKey`:
- **Chunk encryption:** `chunkCiphertext[i] = AES-256-GCM(fileKey, iv_i, plaintextChunk[i], aad = fileId || i)`
- **Personal files:** `fileKey` is wrapped under your `VaultMasterKey` and stored inside the file's VFS metadata node.
- **Sharing a file/folder with a WireGuard network or peer:** Wrap `fileKey` under the target `networkEpochKey` or peer's `X25519` public key — **zero re-encryption of multi-megabyte blobs required!**

### 2.4 ExoWebTUI File Explorer & Editor Windows

Inside `demos/gallery/desktop.js`, add two crisp retro-terminal desktop apps:
1. **`[ Files ]` (Encrypted VFS Explorer):**
   - Left pane: folder tree (reusing ExoTUI `TreeController`: `/home`, `/notes`, `/shared/<network>`, `/trash`).
   - Right pane: file list (name, size, modified time, sync badge `✓ synced` / `⇅ syncing` / `☁ pinned`, share badge).
   - Actions: `New Folder`, `New File`, `Rename`, `Move`, `Delete`, `Import from Host Disk` (`<input type="file">`), `Export File / Export Encrypted .exovault Backup`, `Share to Network/Peer`, plus `Storage Quota Meter` (showing real `navigator.storage.estimate()` usage + `[ Request Persistent Storage ]` button).
2. **`[ Editor ]` (Retro Terminal Text / Markdown / Code Editor):**
   - Opens any text/JSON/JS/Markdown file directly from the encrypted VFS, saves cleanly into the encrypted Yjs/OPFS store with undo history and live auto-sync across your other online browsers!

---

## 3. Multi-Browser Same-Identity Live Cloning & Self-Backup

Big dog asked: *"you could even have your own files back themselves up to other computers if you log into the same network at the same time on two browsers. your files and identity could be cloned there to persist."*

Here is how to make that rock-solid, conflict-safe, and effortless:

### 3.1 Two Ways to Link a Second Browser to Your Identity

```mermaid
sequenceDiagram
    participant A as Browser A (Already Logged In)
    participant Sync as Self-Sync WG / Noise Channel
    participant B as Browser B (New Computer)

    alt Path 1: Quick Live Clone (QR / One-Time Pairing Link)
        A->>A: Click [Clone Identity to Another Browser] -> Mint 5-min ephemeral PAKE/X25519 Pairing Code
        A-->>B: Scan QR or open #pair=v1.<code, bootstrapHints>
        B->>Sync: Connect & prove Pairing Code (SPAKE2 / X25519 + short 6-digit SAS confirm on both screens!)
        A->>B: E2EE transfer: masterSeed + ProfileRecord + NetworkRosters + VFS Snapshot
        B->>B: Prompt user to set local password on Browser B -> Write exopute.vault.v1 + DeviceCert_B
    else Path 2: Seed Phrase Restore
        B->>B: User enters 12/24-word seed phrase + sets local password
        B->>B: Deterministically derives IdentitySignKey, VaultMasterKey, SyncRendezvousKey + mints DeviceCert_B
    end

    Note over A,B: Both Browsers Online Simultaneously
    A<-->Sync: Auto-discover on HMAC(SyncRendezvousKey, "self-sync-v1") + shared WG networks
    Sync<-->B: Mutual auth (both DeviceCerts signed by same IdentitySignKey!)
    A<-->B: Yjs CRDT State-Vector Delta Sync (VFS Tree + Networks + Profile)
    A<-->B: Pull/Push Missing Ciphertext Chunks by CID (Resumable Background Backup)
```

### 3.2 Security Guardrail on Live Device Cloning
- Never transfer the `masterSeed` merely from an unverified URL click: require a **6-digit visual Short Authentication String (SAS)** confirmation (e.g., `"Confirm code 482-917 matches on Browser A & Browser B [Approve]"`), preventing anyone who intercepts a pairing link from cloning your root key!

### 3.3 Continuous Live Self-Backup & Conflict Resolution

Whenever Browser A and Browser B are unlocked and online at the same time:
1. **Automatic Peer Discovery:** Both join the opaque `SyncRendezvousTopic` (derived from `SyncRendezvousKey`) AND recognize each other inside any mutual WireGuard network because both present valid `DeviceCert`s signed by the **exact same `IdentitySignKey`**.
2. **Encrypted Metadata Sync (Instant):**
   - `ProfileRecord` (latest `revision` wins → changing your username on Browser A updates Browser B automatically!).
   - `NetworkRosters` & `ConsumedInviteLedger` (Yjs CRDT merge → minting an invite or adding a peer on Browser A immediately propagates to Browser B so both browsers remember all networks!).
   - `VFS Directory Tree` (Yjs CRDT merge → created/renamed/deleted folders and small text edits converge cleanly in milliseconds!).
3. **Encrypted File Blob Replication (Background, Resumable):**
   - Each browser computes its missing ciphertext CIDs (`wantedCids = manifestCids \ localCids`) and pulls `256 KB` chunks over the direct WireGuard/WebRTC link, verifying `sha256(ciphertext) == cid` before writing to OPFS/IDB.
   - **Conflict Policy (Zero Silent Data Loss):**
     - Small CRDT text docs merge character-by-character via Yjs.
     - Concurrent offline edits to the same binary file (or non-CRDT replace) preserve **both** versions deterministically: newer logical clock keeps `report.pdf`, older concurrent branch saves as `report.conflict-laptop-20261126.pdf` and flags a badge in `[ Files ]`!
4. **Device Revocation (Lost Laptop Protection):**
   - If a laptop is stolen, open Browser B, click `Revoke Device (laptop-ff)` in `[ Network ]`, and sign a `DeviceRevocation` + rotate network epoch keys. Note honestly: because the stolen device had `masterSeed` wrapped by its local password, if you believe the password was also compromised, trigger a full **Identity Migration** (new seed phrase + signed migration notice).

### 3.4 Bonus: Blind Encrypted Pinning to Your Own Native Supernode (Async Backup)
What if your laptop and desktop are rarely awake at the *exact* same time?
- Because every VFS snapshot and `256 KB` chunk is **already encrypted client-side under `VaultMasterKey`**, your browser can automatically push encrypted delta snapshots to your always-on **Native Supernode** (Doc 01) — or to a friend's Supernode with a mutual storage quota swap!
- The Supernode stores only opaque CIDs and a signed encrypted manifest head (`exopute.backup.head.v1`). It cannot read filenames, directory layouts, or contents — yet Browser B can wake up hours later, pull the latest encrypted backup from the Supernode, and stay 100% in sync!
