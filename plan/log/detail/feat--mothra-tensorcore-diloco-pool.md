# Branch Log: `feat/mothra-tensorcore-diloco-pool`

## 2026-12-02 09:50 EST — Initial MoThRA + TensorCore DiLoCo Single Resource Pool (WebGPU + WASM)

- **Actions:**
  - Bundled standalone 1.5 KiB freestanding C99/WASM MoThRA policy core (`peercompute/src/peercompute/inference/wasm/mothra_portable_policy.wasm`, `sha256: 9c125991bb5d1428690ef53f4c2abb7e759950bf6a3c2d552832f9c6c7f737b8`).
  - Implemented vanilla ES6 JS `MothraTensorCorePool` (`peercompute/src/peercompute/inference/mothraTensorCorePool.js`) unifying MoThRA distributed oversized MoE inference (WebGPU `WGSL_INT4_EXPERT_GEMV`, WASM VRAM/buffer admission, `R>=2` replica failover) and TensorCore DiLoCo outer-step training (`TC_DILOCO_COMPRESS_SIGNSGD` 1-bit + scale + error feedback, `WGSL_DILOCO_OUTER_NESTEROV`, `tolerateDropouts`, `quorumFloor` fail-closed enforcement) over a single shared WebGPU browser peer pool.
  - Exported all symbols from `peercompute/src/peercompute/inference.js`.
  - Added Node 24 unit tests in `peercompute/tests/unit/mothraTensorCorePool.test.js`.
- **Verification:**
  - `cd peercompute && node --test tests/unit/mothraTensorCorePool.test.js` -> **2/2 PASS** (46 ms).
- **Next:** Wire live `NetworkManager` WebRTC pubsub/unicast activation & DiLoCo delta transport and add headless Playwright WebGPU smoke test.

## 2026-12-02 10:07 EST — Production MothraPeerBridge, WGSL LoRA Inner-Step Kernel, and 36/36 PeerCompute Verification

- **Actions:**
  - Implemented `peercompute/src/peercompute/inference/mothraPeerBridge.js` (exported from `peercompute/src/peercompute/inference.js`):
    - Binary wire packet framing (`encodeMothraWirePacket` / `decodeMothraWirePacket`, `encodeDiLoCoDeltaPacket` / `decodeDiLoCoDeltaPacket`) with FNV-1a checksum tamper detection.
    - WebGPU WGSL LoRA inner-step forward+backward SGD kernel (`WGSL_LORA_INNER_STEP_FWD_BWD`) + bit-exact Float32 CPU reference (`runLoRAInnerStepReference`).
    - `buildMothraResidentLaneContract` emitting `GpuResidentLaneManager`-compatible 4-stage pass-DAG contracts (`router_topk` -> `expert_gemv_dispatch` -> `weighted_accum` -> `diloco_inner_step`).
    - `createMothraThroughputScorers` wrapping `ThroughputTopologyPolicy` with MoThRA expert co-activation affinity while preserving `scoreLink(flow <= 0) === 0`.
  - Added `peercompute/tests/unit/mothraPeerBridge.test.js` proving 3-round multi-peer DiLoCo convergence (>50% MSE drop) over binary SignSGD packets with >3-sigma Byzantine outlier rejection (`peer_drift`) and wire tamper detection.
  - Registered `/Users/tyr/Desktop/peercompute` in ICC (`1,726` files, `40,399` symbols, `61,275` FTS documents indexed).
- **Verification:**
  - `cd peercompute && node --test tests/unit/coreEntrypoint.test.js tests/unit/gpuResidentLaneManager.test.js tests/unit/computeManager.residency.test.js tests/unit/mothraTensorCorePool.test.js tests/unit/mothraPeerBridge.test.js` -> **36/36 PASS** (1.12 s), including `peercompute/core` zero-WASM boundary verification.


## 2026-12-03 — Full 28-Layer Distributed Browser WebGPU Inference, 3-Plane CA/Lyapunov/EPLB/TOPLOC/Sinkhorn/Vivaldi Engine, & WebTransport-WG Carrier
- **28-Layer Real-Model Distributed Browser Inference (`webgpu-qwen3-28layer-distributed.mjs` + `mothraWebGpuTransformer.js`):**
  - Split all 28 layers of real `Qwen3-0.6B-4bit` (`model.safetensors`, zero re-quantization) across 2 headless Chrome Apple Silicon Metal WebGPU tabs: Tab A (`L0..13`, `137.8 MB`) ↔ Tab B (`L14..27 + norm + 151,936x1,024 lm_head`, `235.0 MB`) over Colin's Rust WASM WireGuard (`exopute_wireguard.wasm`, `Noise_IKpsk2_25519_ChaChaPoly_BLAKE2s`) + unordered `RTCDataChannel` (`ordered: false, maxRetransmits: 0`).
  - Generated coherent English (`"The capital of France is"` -> `" Paris. True or False?\n"`) at **`18.3 tok/s` (`54.5 ms/tok`)** with **`10/10` per-token $\mathbb{F}_{65521}$ polynomial TOPLOC verification**.
- **3-Plane SOTA + Historical Foundations Engine (`mothraCellularAutomata.js`):**
  - Plane 1: `48 B` binary CA heartbeat + Vivaldi (2004) 3D+height coordinates + T-Man (2005) ranking + Lyapunov DPP backpressure routing.
  - Plane 2: Stability-gated DeepSeek EPLB + Log-domain Sinkhorn-Knopp Optimal Transport (`< 0.7 ms`) + SOS second-order diffusion (1998) + Cilk idle work-stealing (1999) + 2-phase reservation tickets + unconditional 1-tick Dijkstra vacuum self-healing.
  - Plane 3: Prime-field $\mathbb{F}_{65521}$ `64 B` polynomial TOPLOC + CHOCO-GOSSIP Streaming DiLoCo + Yin-2018 `coordinateWiseTrimmedMean` wired live into `MothraTensorCorePool.commitDiLoCoOuterStep()`.
- **WebTransport-WG Carrier (`mothraWebTransportWg.js`):** Zero-HoL HTTP/3 QUIC datagram carrier for browser↔`exopute-supernode` static spine with fail-closed unordered `RTCDataChannel` fallback.
- **Cross-Machine & STUN/TURN Proof:** Verified Atlas macOS Chrome ↔ `dadbox` Linux `Chrome/153` over Colin's `exopute-supernode` embedded `pion/turn/v4` RFC 8489 ephemeral TURN (`1.22–1.36 MB/s`) and `93.7–103.2 Mbps` encrypted WASM-WG over unordered WebRTC (`10×` faster than ordered DataChannel).
- **Verification:** `26/26` Node 24 unit/fuzz/chaos tests PASS (`coreEntrypoint` confirms `0` `.wasm` files in `peercompute/core`).
- **Moonlab v1.4.0 Vendored (`inference/moonlab/vendor/` + `mothraMoonlabBridge.js`):** Vendored published `@tsotchkecorp/moonlab@1.4.0` (MIT, `VENDOR_RECEIPT.json` SHA-256 verified) strictly under `peercompute/inference/` (`0` `.wasm` in `peercompute/core`), gated by `mothra_portable_policy.wasm` tile admission + unitarity checks (`29/29` Node 24 tests PASS).
