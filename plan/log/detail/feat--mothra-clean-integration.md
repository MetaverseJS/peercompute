# Detailed development log: `feat/mothra-clean-integration`

- **Branch:** `feat/mothra-clean-integration` (branched from `main` @ `96ee9d67`)
- **Started:** 2026-12-14

## 2026-12-14 18:02:23 AKST — Draft MoonLab & Eshkol browser adapter PRs, then cleanly integrate hardened MoThRA/DiLoCo runtime and core CA primitives into PeerCompute

- **Prompt time/date:** `2026-12-14 18:02:23 AKST` (completed `2026-12-14 18:24:00 AKST`)
- **Prompt:** `"draft moonlab and eshkol first then do peercompute"`

### Actions & strategy

1. **Upstream Draft PR #1 — MoonLab (`tsotchke/moonlab#51`):**
   - Created an isolated worktree off `tsotchke/moonlab` `origin/master` (`962a02a4`, `v1.4.0`), added browser-safe `@tsotchkecorp/moonlab/peercompute` subpath export (`bindings/javascript/packages/core/src/peercompute.ts`, `tsup.config.ts`, `package.json`, `README.md`, `src/__tests__/peercompute.test.ts`), verified `pnpm --filter @tsotchkecorp/moonlab build:ts` (`dist/peercompute.mjs` 12.62 KB, zero `node:*` / `Buffer.`) and `pnpm --filter @tsotchkecorp/moonlab test:unit` (`8/8` files, `124/124` tests passing), pushed `feature/peercompute-adapter`, opened Draft PR `https://github.com/tsotchke/moonlab/pull/51`, and removed the temporary worktree.
2. **Upstream Draft PR #2 — Eshkol (`tsotchke/eshkol#1020`):**
   - Created an isolated worktree off `upstream/master` (`aae4153d7`, `v1.4.0-connection`), authored self-contained browser-safe `@tsotchkecorp/eshkol-wasm` (`bindings/javascript/{package.json,README.md,src/index.js,src/peercompute.js,tests/peercompute.test.mjs}` + `.gitignore` exception `!bindings/javascript/package.json`), verified `npm test` on Node `v24.18.0` (`5/5` tests passing including real WASM closure execution, WebCrypto SHA-256 tamper rejection, budget fail-closed checks, honest `webgpu-jspi` vs `wasm-cpu` reporting, and zero-`node:*`/`Buffer.` guard), pushed `feat/peercompute-browser-adapter` to `ubernaut/eshkol`, opened Draft PR `https://github.com/tsotchke/eshkol/pull/1020`, and removed the temporary worktree.
3. **PeerCompute Clean Integration (`feat/mothra-clean-integration`):**
   - Rescued the genuinely valuable decentralized networking, Cellular Automata, WebGPU, and DiLoCo components from `MetaverseJS/peercompute#17` (`0af4104a`) while fixing every architecture, security, honesty, and packaging blocker identified in review:
     - **Hardened `peercompute/core` boundary guardrails (`peercompute/tests/unit/coreEntrypoint.test.js`):** now rejects any static/dynamic/URL import of `node:*`, `@tsotchkecorp/moonlab`, `@tsotchkecorp/eshkol-wasm`, or `*.wasm`; rejects string path literals referencing `../inference/` or `*.wasm`; rejects unguarded `Buffer.` calls; and asserts domain/inference symbols (`Ulg2MothraCapsuleAdapter`, `MothraTensorCorePool`, `loadVendoredMoonlab`) are absent from `core.js`.
     - **Promoted generic CA primitives to `peercompute/core` (`peercompute/src/peercompute/networkManager/CellularAutomataPrimitives.js`):** pure browser-safe ES6 module (`CA_LINK_TIER`, `caEdgeConductance`, 48-byte `encodeCAHeartbeat` / `decodeCAHeartbeat`, `VivaldiCoordinate`, `rankNeighborsTMan`, `computeSosEffectivePressure`, `selectWorkStealVictim`) exported from `core.js` and `index.js` so Core Conjecture (`ThroughputTopologyPolicy` / `WorkMesh` / Keystone) can consume them without pulling `inference/`.
     - **Replaced sourceless 2.67 KiB `.wasm` blob with auditable pure-JS `mothraPolicy.js`:** deterministic, NaN/Inf/overflow-hardened JS (`admitTile`, `sixGateCertCheck`, `upgradePromotionCheck`, `maxExpertsForPeer`, `scoreExpertEviction`, `selectBestPeer`, `caEdgeConductance`, `caMigrationPotential`, `caShouldMigrate`, `decodeMothraBlockMask`) with ONE unified `createMothraPolicyEngine()` contract eliminating the PR #17 `*Raw` vs `mothra_wasm_*` naming mismatch and removing all `node:fs/promises` loading hacks.
     - **Removed hardcoded Qwen model blocklist in `mothraTensorCorePool.js`:** replaced `FORBIDDEN_MODEL_FAMILIES` with caller-configurable `deniedModelFamilies` (default empty `Set`), keeping all burst-rank invariants (`checkpointAuthority: false`, quorum >= 3 / trusted GPU anchor, 3-sigma median/MAD `peer_drift`, Yin-2018 trimmed mean, F_65521 TOPLOC proofs, `GPUDeviceLost`, visibility, heartbeat TTL, WASM memory cap, WGSL INT4 GEMV & DiLoCo outer Nesterov shaders).
     - **Wired Ed25519 signing & `ReplayNonceGuard` into `MothraPeerRuntime` + fixed WebGPU execution honesty:** `mothraPeerBridge.js` adds `MOTHRA_PACKET_SIGNED_ENVELOPE` (`encodeSignedMothraEnvelope` / `decodeSignedMothraEnvelope`) and `(epoch, nonce)` delta framing; `mothraPeerRuntime.js` actively verifies Ed25519 signatures (`requireSignedPackets`, `peerPublicKeys`) and enforces `ReplayNonceGuard.admit(fromPeerId, epoch, nonce)` in `_onInboundFrame`; `WebGPUMothraExecutor.executeLoRAInnerStep()` genuinely dispatches all 4 WGSL passes (`forward_a`, `forward_b`, `backward_grad_h_and_update_a`, `update_b`) on full `GPUDevice` (`backend: 'webgpu-executed'`) and honestly reports `backend: 'cpu-reference'` (never `'webgpu-verified'`) when falling back to CPU.
     - **Zero vendored third-party binaries (`externalTaskAdapters.js`):** replaced PR #17's 5.39 MB vendored MoonLab tree with thin zero-vendor helpers (`createMothraTileAdmitter`, `registerExternalMoonlabAdapter`, `registerExternalEshkolAdapter`) wiring external `@tsotchkecorp/moonlab/peercompute` and `@tsotchkecorp/eshkol-wasm/peercompute` packages into `registerBuiltinTaskModule` + `mothraPolicy.admitTile` + optional `ResourceLeaseBroker`.
     - **Added `mothraWebGpuTransformer.js` (with optional `admitTile` budget check & `destroy()` buffer cleanup) and `mothraWebTransportWg.js`** cleanly under `peercompute/src/peercompute/inference/`, exported from `peercompute/src/peercompute/inference.js` (zero changes to `serviceOrchestration/`, zero top-level `tests/`, untouched `packages/exopute-wireguard-wasm/`).

### Files touched

- `peercompute/src/peercompute/networkManager/CellularAutomataPrimitives.js` (new)
- `peercompute/src/peercompute/core.js`
- `peercompute/src/peercompute/index.js`
- `peercompute/src/peercompute/inference.js`
- `peercompute/src/peercompute/inference/mothraPolicy.js` (new)
- `peercompute/src/peercompute/inference/mothraCellularAutomata.js` (new)
- `peercompute/src/peercompute/inference/mothraTensorCorePool.js` (new)
- `peercompute/src/peercompute/inference/mothraPeerBridge.js` (new)
- `peercompute/src/peercompute/inference/mothraPeerRuntime.js` (new)
- `peercompute/src/peercompute/inference/mothraWebGpuTransformer.js` (new)
- `peercompute/src/peercompute/inference/mothraWebTransportWg.js` (new)
- `peercompute/src/peercompute/inference/externalTaskAdapters.js` (new)
- `peercompute/tests/unit/coreEntrypoint.test.js`
- `peercompute/tests/unit/mothraPolicy.test.js` (new)
- `peercompute/tests/unit/mothraTensorCorePool.test.js` (new)
- `peercompute/tests/unit/mothraPeerBridge.test.js` (new)
- `peercompute/tests/unit/mothraPeerRuntime.test.js` (new)
- `peercompute/tests/unit/mothraCellularAutomata.test.js` (new)
- `peercompute/tests/unit/externalTaskAdapters.test.js` (new)
- `plan/log/detail/feat--mothra-clean-integration.md` (new)
- `plan/log/log-summary.md`

### Commands & test results

- `node --test peercompute/tests/unit/coreEntrypoint.test.js peercompute/tests/unit/workspaceBoundary.test.js peercompute/tests/unit/mothraPolicy.test.js peercompute/tests/unit/mothraTensorCorePool.test.js peercompute/tests/unit/mothraPeerBridge.test.js peercompute/tests/unit/mothraPeerRuntime.test.js peercompute/tests/unit/mothraCellularAutomata.test.js peercompute/tests/unit/externalTaskAdapters.test.js demos/tests/demo-ports.test.js demos/tests/demo-release.test.js demos/tests/gallery-guides.test.mjs` — **PASS (`78/78`, 0 fail, 926ms)**.
- `npm --prefix peercompute run test:unit` — **`1,432/1,435` pass** (all 17 new tests + all existing unit tests pass; only 3 pre-existing failures unrelated to this branch: `serviceOrchestration.test.js:4095` external staged-ULG Eshkol fixture and `modelRetentionBrowser.test.js` Vite IIFE worker format error in `registerInference.js`).
- `npm --prefix peercompute run build` (Webpack 5 production browser bundle) — **PASS (`0` errors; 3 existing bundle-size/chunk warnings)**.
- Vite ES browser library bundle of `peercompute/src/peercompute/core.js` (`worker: { format: 'es' }`) — **PASS (`5` files, `1,497,358` JS bytes, `0` `.wasm` files, `0` `node:*` imports)**.
- `cd peercompute && npm pack --dry-run` — **PASS (`839.5 kB` tarball, `3.6 MB` unpacked, `238` files, zero vendored MoonLab/WASM bloat)**.
- `icc guard-diff --repo peercompute --format markdown` — **PASS (`policy_deleted_lines: 3`, zero rollback risks)**.

## 2026-12-14 18:29:55 AKST — Push branch and open PR #18 (unmerged)

- **Prompt time/date:** `2026-12-14 18:29:55 AKST`
- **Prompt:** `"open the PR but don't merge to main yet."`

### Actions & strategy

- Pushed `feat/mothra-clean-integration` (`9775bff5`) to `origin` (`MetaverseJS/peercompute`) and opened PR **https://github.com/MetaverseJS/peercompute/pull/18** targeting `main` (unmerged), cross-linking #17, `tsotchke/moonlab#51`, and `tsotchke/eshkol#1020`.

### Files touched

- `plan/log/detail/feat--mothra-clean-integration.md`

### Commands & test results

- `git push -u origin feat/mothra-clean-integration` — **PASS**.
- `gh pr create --repo MetaverseJS/peercompute --base main --head feat/mothra-clean-integration ...` — **PASS** (`https://github.com/MetaverseJS/peercompute/pull/18`, open, not merged).
