import {
  ControlPlaneError,
  MOONLAB_CONTROL_AUTH_BAD,
  MOONLAB_CONTROL_AUTH_REQUIRED,
  MOONLAB_CONTROL_BAD_ARG,
  MOONLAB_CONTROL_IO_ERROR,
  MOONLAB_CONTROL_OK,
  MOONLAB_CONTROL_OOM,
  MOONLAB_CONTROL_RATE_LIMITED,
  MOONLAB_CONTROL_REJECTED,
  MOONLAB_CONTROL_SERVER_BUSY,
  __export,
  submitCircuit,
  submitHealth,
  submitMetrics,
  submitShots,
  submitShotsWithSeed
} from "./chunk-NLN6PXJW.mjs";

// src/memory.ts
var WasmMemory = class {
  constructor(module) {
    this.allocations = /* @__PURE__ */ new Map();
    this.module = module;
  }
  /**
   * Allocate raw bytes
   */
  alloc(bytes) {
    const ptr = this.module._malloc(bytes);
    if (ptr === 0) {
      throw new Error(`WASM memory allocation failed: ${bytes} bytes`);
    }
    this.allocations.set(ptr, { size: bytes, type: "raw" });
    return ptr;
  }
  /**
   * Allocate memory for complex array (interleaved real/imag)
   * Each complex number is 16 bytes (2 × Float64)
   */
  allocComplexArray(length) {
    const bytes = length * 16;
    const ptr = this.alloc(bytes);
    this.allocations.set(ptr, { size: bytes, type: "complex[]" });
    return ptr;
  }
  /**
   * Allocate memory for Float64 array
   */
  allocFloat64Array(length) {
    const bytes = length * 8;
    const ptr = this.alloc(bytes);
    this.allocations.set(ptr, { size: bytes, type: "f64[]" });
    return ptr;
  }
  /**
   * Allocate memory for Int32 array
   */
  allocInt32Array(length) {
    const bytes = length * 4;
    const ptr = this.alloc(bytes);
    this.allocations.set(ptr, { size: bytes, type: "i32[]" });
    return ptr;
  }
  /**
   * Free allocated memory
   */
  free(ptr) {
    if (this.allocations.has(ptr)) {
      this.module._free(ptr);
      this.allocations.delete(ptr);
    }
  }
  /**
   * Free all tracked allocations
   */
  freeAll() {
    for (const ptr of this.allocations.keys()) {
      this.module._free(ptr);
    }
    this.allocations.clear();
  }
  /**
   * Get allocation info for debugging
   */
  getAllocations() {
    return new Map(this.allocations);
  }
  /**
   * Read complex array from WASM memory
   */
  readComplexArray(ptr, length) {
    const result = [];
    const heap = this.module.HEAPF64;
    const offset = ptr / 8;
    for (let i = 0; i < length; i++) {
      result.push({
        real: heap[offset + i * 2],
        imag: heap[offset + i * 2 + 1]
      });
    }
    return result;
  }
  /**
   * Write complex array to WASM memory
   */
  writeComplexArray(ptr, data) {
    const heap = this.module.HEAPF64;
    const offset = ptr / 8;
    for (let i = 0; i < data.length; i++) {
      heap[offset + i * 2] = data[i].real;
      heap[offset + i * 2 + 1] = data[i].imag;
    }
  }
  /**
   * Read Float64 array from WASM memory (returns a copy)
   */
  readFloat64Array(ptr, length) {
    const offset = ptr / 8;
    return new Float64Array(this.module.HEAPF64.buffer, offset * 8, length).slice();
  }
  /**
   * Write Float64 array to WASM memory
   */
  writeFloat64Array(ptr, data) {
    const heap = this.module.HEAPF64;
    const offset = ptr / 8;
    for (let i = 0; i < data.length; i++) {
      heap[offset + i] = data[i];
    }
  }
  /**
   * Read Int32 array from WASM memory
   */
  readInt32Array(ptr, length) {
    const offset = ptr / 4;
    return new Int32Array(this.module.HEAP32.buffer, offset * 4, length).slice();
  }
  /**
   * Write Int32 array to WASM memory
   */
  writeInt32Array(ptr, data) {
    const heap = this.module.HEAP32;
    const offset = ptr / 4;
    for (let i = 0; i < data.length; i++) {
      heap[offset + i] = data[i];
    }
  }
  /**
   * Read a single Float64 value
   */
  readFloat64(ptr) {
    return this.module.HEAPF64[ptr / 8];
  }
  /**
   * Write a single Float64 value
   */
  writeFloat64(ptr, value) {
    this.module.HEAPF64[ptr / 8] = value;
  }
  /**
   * Read a single Int32 value
   */
  readInt32(ptr) {
    return this.module.HEAP32[ptr / 4];
  }
  /**
   * Write a single Int32 value
   */
  writeInt32(ptr, value) {
    this.module.HEAP32[ptr / 4] = value;
  }
  /**
   * Read a pointer value (depends on pointer size)
   */
  readPointer(ptr) {
    return this.module.HEAP32[ptr / 4];
  }
  /**
   * Copy bytes within WASM memory
   */
  copy(dest, src, bytes) {
    const destArr = new Uint8Array(this.module.HEAP8.buffer, dest, bytes);
    const srcArr = new Uint8Array(this.module.HEAP8.buffer, src, bytes);
    destArr.set(srcArr);
  }
  /**
   * Zero out memory region
   */
  zero(ptr, bytes) {
    const arr = new Uint8Array(this.module.HEAP8.buffer, ptr, bytes);
    arr.fill(0);
  }
  /**
   * Allocate memory for Uint8 array
   */
  allocUint8Array(length) {
    const bytes = Math.max(1, length);
    const ptr = this.alloc(bytes);
    this.allocations.set(ptr, { size: bytes, type: "u8[]" });
    return ptr;
  }
  /**
   * Allocate memory for Uint32 array
   */
  allocUint32Array(length) {
    const bytes = Math.max(4, length * 4);
    const ptr = this.alloc(bytes);
    this.allocations.set(ptr, { size: bytes, type: "u32[]" });
    return ptr;
  }
  /**
   * Allocate memory for BigUint64 array (8 bytes per element)
   */
  allocBigUint64Array(length) {
    const bytes = Math.max(8, length * 8);
    const ptr = this.alloc(bytes);
    this.allocations.set(ptr, { size: bytes, type: "u64[]" });
    return ptr;
  }
  /**
   * Write a NUL-terminated UTF-8 C string to WASM memory (caller frees ptr)
   */
  writeCString(str) {
    const encoded = new TextEncoder().encode(str);
    const ptr = this.alloc(encoded.length + 1);
    this.allocations.set(ptr, { size: encoded.length + 1, type: "cstr" });
    this.module.HEAPU8.set(encoded, ptr);
    this.module.HEAPU8[ptr + encoded.length] = 0;
    return ptr;
  }
  /**
   * Read a NUL-terminated UTF-8 C string from WASM memory
   */
  readCString(ptr, maxBytes) {
    if (ptr === 0) return "";
    if (typeof this.module.UTF8ToString === "function") {
      return this.module.UTF8ToString(ptr, maxBytes);
    }
    const heap = this.module.HEAPU8;
    let end = ptr;
    const limit = maxBytes !== void 0 ? ptr + maxBytes : heap.length;
    while (end < limit && heap[end] !== 0) end++;
    return new TextDecoder().decode(heap.slice(ptr, end));
  }
  /**
   * Read BigUint64Array from WASM memory (returns a copy; safe with SharedArrayBuffer)
   */
  readBigUint64Array(ptr, length) {
    const out = new BigUint64Array(length);
    const view = new DataView(this.module.HEAPU8.buffer);
    for (let i = 0; i < length; i++) {
      out[i] = view.getBigUint64(ptr + i * 8, true);
    }
    return out;
  }
  /**
   * Write BigUint64Array to WASM memory (safe with SharedArrayBuffer)
   */
  writeBigUint64Array(ptr, data) {
    const view = new DataView(this.module.HEAPU8.buffer);
    for (let i = 0; i < data.length; i++) {
      view.setBigUint64(ptr + i * 8, data[i], true);
    }
  }
};

// src/wasm-loader.ts
var modulePromises = {
  standard: null,
  threaded: null
};
var moduleInstances = {
  standard: null,
  threaded: null
};
var globalScope = typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : {};
function globalKeys(flavor) {
  return flavor === "threaded" ? { instance: "__moonlabModuleInstanceMt", promise: "__moonlabModulePromiseMt" } : { instance: "__moonlabModuleInstance", promise: "__moonlabModulePromise" };
}
async function getModule(options) {
  const flavor = options?.threaded ? "threaded" : "standard";
  const keys = globalKeys(flavor);
  if (globalScope[keys.instance] && typeof globalScope[keys.instance] === "object") {
    const inst = globalScope[keys.instance];
    moduleInstances[flavor] = inst;
    return inst;
  }
  if (moduleInstances[flavor]) {
    return moduleInstances[flavor];
  }
  if (globalScope[keys.promise] instanceof Promise) {
    modulePromises[flavor] = globalScope[keys.promise];
  }
  if (!modulePromises[flavor]) {
    modulePromises[flavor] = loadModule(options, flavor);
    globalScope[keys.promise] = modulePromises[flavor];
  }
  try {
    const instance = await modulePromises[flavor];
    moduleInstances[flavor] = instance;
    globalScope[keys.instance] = instance;
    return instance;
  } catch (err) {
    modulePromises[flavor] = null;
    delete globalScope[keys.promise];
    throw err;
  }
}
function isLoaded(threaded = false) {
  const flavor = threaded ? "threaded" : "standard";
  const keys = globalKeys(flavor);
  return moduleInstances[flavor] !== null || Boolean(globalScope[keys.instance]);
}
function resetModule() {
  const mt = moduleInstances.threaded ?? globalScope.__moonlabModuleInstanceMt;
  try {
    mt?.PThread?.terminateAllThreads?.();
  } catch {
  }
  moduleInstances.standard = null;
  moduleInstances.threaded = null;
  modulePromises.standard = null;
  modulePromises.threaded = null;
  delete globalScope.__moonlabModuleInstance;
  delete globalScope.__moonlabModulePromise;
  delete globalScope.__moonlabModuleInstanceMt;
  delete globalScope.__moonlabModulePromiseMt;
}
async function loadModule(options, flavor) {
  const isNode = typeof process !== "undefined" && process.versions != null && process.versions.node != null;
  const isDeno = isDenoRuntime();
  if (isNode || isDeno) {
    return loadServerModule(options, flavor);
  } else {
    return loadBrowserModule(options, flavor);
  }
}
async function loadServerModule(options, flavor) {
  const path = await import("path");
  const url = await import("url");
  const filename = flavor === "threaded" ? "moonlab-mt.js" : "moonlab.js";
  const candidates = [];
  if (options?.jsPath) {
    if (options.jsPath.startsWith("file://") || options.jsPath.startsWith("http://") || options.jsPath.startsWith("https://")) {
      candidates.push(options.jsPath);
    } else {
      candidates.push(url.pathToFileURL(path.resolve(options.jsPath)).href);
    }
  } else {
    const metaUrl = typeof import.meta.url === "string" ? import.meta.url : null;
    if (metaUrl) {
      candidates.push(new URL(`../dist/${filename}`, metaUrl).href);
      candidates.push(new URL(`./${filename}`, metaUrl).href);
      candidates.push(new URL(`../emscripten/build/${filename}`, metaUrl).href);
    }
    if (typeof __dirname === "string") {
      candidates.push(url.pathToFileURL(path.resolve(__dirname, filename)).href);
      candidates.push(url.pathToFileURL(path.resolve(__dirname, `../dist/${filename}`)).href);
      candidates.push(url.pathToFileURL(path.resolve(__dirname, `../emscripten/build/${filename}`)).href);
    }
  }
  let lastError = null;
  for (const candidate of candidates) {
    try {
      const imported = await import(
        /* @vite-ignore */
        candidate
      );
      let MoonlabModuleFactory = getMoonlabFactory(imported);
      if (!MoonlabModuleFactory && isDenoRuntime()) {
        MoonlabModuleFactory = await loadDenoCommonJsFactory(candidate);
      }
      if (typeof MoonlabModuleFactory !== "function") {
        throw new Error(`Module factory missing in ${candidate}`);
      }
      const candidateDir = candidate.startsWith("file://") ? path.dirname(url.fileURLToPath(candidate)) : "";
      const moduleConfig = {
        locateFile: (file, scriptDirectory) => {
          if (file.endsWith(".wasm") && options?.wasmPath) {
            return options.wasmPath;
          }
          if (scriptDirectory) {
            return scriptDirectory + file;
          }
          if (candidateDir) {
            return path.join(candidateDir, file);
          }
          return file;
        }
      };
      const module = await MoonlabModuleFactory(moduleConfig);
      await module.ready;
      return module;
    } catch (error) {
      lastError = error;
    }
  }
  const tried = candidates.join(", ");
  throw new Error(
    `Failed to load Moonlab WASM module (${flavor}) in server runtime. Tried: ${tried}. Last error: ${lastError instanceof Error ? lastError.message : String(lastError)}`
  );
}
function isDenoRuntime() {
  return typeof globalThis !== "undefined" && "Deno" in globalThis;
}
function getMoonlabFactory(imported) {
  const factory = imported.default ?? imported.MoonlabModule ?? (typeof imported === "function" ? imported : void 0);
  return typeof factory === "function" ? factory : null;
}
async function loadDenoCommonJsFactory(candidate) {
  const url = await import("url");
  const path = await import("path");
  const fs = await import("fs/promises");
  const moduleApi = await import("module");
  const processModule = await import("process");
  const modulePath = candidate.startsWith("file:") ? url.fileURLToPath(candidate) : candidate;
  const source = await fs.readFile(modulePath, "utf8");
  const moduleShim = { exports: {} };
  const exportsShim = moduleShim.exports;
  const require2 = moduleApi.createRequire(url.pathToFileURL(modulePath).href);
  const globalRecord = globalThis;
  const previousProcess = globalRecord.process;
  globalRecord.process = processModule.default ?? processModule;
  try {
    const evaluator = new Function(
      "module",
      "exports",
      "require",
      "__filename",
      "__dirname",
      source
    );
    evaluator(moduleShim, exportsShim, require2, modulePath, path.dirname(modulePath));
  } finally {
    if (typeof previousProcess === "undefined") {
      delete globalRecord.process;
    } else {
      globalRecord.process = previousProcess;
    }
  }
  if (typeof moduleShim.exports === "function") {
    return moduleShim.exports;
  }
  if (moduleShim.exports && typeof moduleShim.exports === "object") {
    const fromDefault = moduleShim.exports.default;
    if (typeof fromDefault === "function") {
      return fromDefault;
    }
  }
  return null;
}
async function loadBrowserModule(options, flavor) {
  const keys = globalKeys(flavor);
  const filename = flavor === "threaded" ? "moonlab-mt.js" : "moonlab.js";
  try {
    if (globalScope[keys.instance] && typeof globalScope[keys.instance] === "object") {
      return globalScope[keys.instance];
    }
    if (globalScope[keys.promise] instanceof Promise) {
      const cached = await globalScope[keys.promise];
      globalScope[keys.instance] = cached;
      return cached;
    }
    let MoonlabModuleFactory;
    const win = typeof window !== "undefined" ? window : null;
    const loadedFlavor = win?.__moonlabLoadedScriptFlavor;
    if (win?.MoonlabModule && (!loadedFlavor || loadedFlavor === flavor) && !options?.jsPath) {
      MoonlabModuleFactory = win.MoonlabModule;
    } else if (options?.jsPath) {
      MoonlabModuleFactory = await loadScript(options.jsPath, flavor);
    } else {
      const baseUrl = getBaseUrl();
      const jsUrl = `${baseUrl}/${filename}`;
      MoonlabModuleFactory = await loadScript(jsUrl, flavor);
    }
    const moduleConfig = {};
    moduleConfig.locateFile = (file, scriptDirectory) => {
      if (file.endsWith(".wasm") && options?.wasmPath) {
        return options.wasmPath;
      }
      if (scriptDirectory) {
        return scriptDirectory + file;
      }
      return getBaseUrl() + "/" + file;
    };
    if (typeof MoonlabModuleFactory !== "function") {
      throw new Error("MoonlabModuleFactory is not available");
    }
    const loadingPromise = MoonlabModuleFactory(moduleConfig);
    globalScope[keys.promise] = loadingPromise;
    const module = await loadingPromise;
    await module.ready;
    globalScope[keys.instance] = module;
    return module;
  } catch (error) {
    throw new Error(
      `Failed to load Moonlab WASM module (${flavor}) in browser: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}
function getBaseUrl() {
  if (typeof document !== "undefined") {
    const scripts = document.getElementsByTagName("script");
    for (let i = scripts.length - 1; i >= 0; i--) {
      const src = scripts[i].src;
      if (src.includes("moonlab")) {
        return src.substring(0, src.lastIndexOf("/"));
      }
    }
  }
  if (typeof window !== "undefined") {
    return window.location.origin;
  }
  return ".";
}
async function loadScript(url, flavor) {
  const win = typeof window !== "undefined" ? window : null;
  if (win?.MoonlabModule && win.__moonlabLoadedScriptFlavor === flavor) {
    return win.MoonlabModule;
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = url;
    script.async = true;
    script.onload = () => {
      if (win?.MoonlabModule) {
        win.__moonlabLoadedScriptFlavor = flavor;
        resolve(win.MoonlabModule);
      } else {
        reject(new Error("MoonlabModule not found after script load"));
      }
    };
    script.onerror = () => {
      reject(new Error(`Failed to load script: ${url}`));
    };
    document.head.appendChild(script);
  });
}
function preload(options) {
  return getModule(options);
}

// src/quantum-state.ts
var STATE_STRUCT_SIZE = 256;
var AMPLITUDES_OFFSET = 8;
var QuantumState = class _QuantumState {
  /**
   * Private constructor - use QuantumState.create() instead
   */
  constructor(module, memory, statePtr, numQubits) {
    this._disposed = false;
    this.module = module;
    this.memory = memory;
    this.statePtr = statePtr;
    this._numQubits = numQubits;
  }
  /**
   * Create a new quantum state
   */
  static async create(options) {
    if (!Number.isInteger(options.numQubits) || options.numQubits < 1 || options.numQubits > 30) {
      throw new Error("numQubits must be between 1 and 30");
    }
    const module = await getModule();
    const memory = new WasmMemory(module);
    const statePtr = memory.alloc(STATE_STRUCT_SIZE);
    const result = module._quantum_state_init(statePtr, options.numQubits);
    if (result !== 0) {
      memory.free(statePtr);
      throw new Error(`Failed to initialize quantum state: error ${result}`);
    }
    const state = new _QuantumState(module, memory, statePtr, options.numQubits);
    if (options.amplitudes) {
      try {
        state.setAmplitudes(options.amplitudes);
      } catch (err) {
        state.dispose();
        throw err;
      }
    }
    return state;
  }
  // =========================================================================
  // Properties
  // =========================================================================
  /**
   * Number of qubits in this state
   */
  get numQubits() {
    return this._numQubits;
  }
  /**
   * Internal: WASM heap pointer of the underlying `quantum_state_t`.
   * Used by sibling modules (`noise.ts`, `entanglement.ts`) to call
   * the C ABI directly without needing the QuantumState class to host
   * every wrapper method.  Not part of the public API contract --
   * the underlying `statePtr` is owned and freed by this class.
   */
  _internal_state_pointer() {
    if (this._disposed) {
      throw new Error("QuantumState is disposed");
    }
    return this.statePtr;
  }
  /** Internal: WASM module handle.  See `_internal_state_pointer`. */
  _internal_module() {
    return this.module;
  }
  /**
   * Dimension of state space (2^n)
   */
  get stateDim() {
    return 1 << this._numQubits;
  }
  /**
   * Check if the state has been disposed
   */
  get isDisposed() {
    return this._disposed;
  }
  // =========================================================================
  // State Operations
  // =========================================================================
  /**
   * Reset to |0...0⟩ state
   */
  reset() {
    this.checkDisposed();
    this.module._quantum_state_reset(this.statePtr);
    return this;
  }
  /**
   * Clone this state
   */
  async clone() {
    this.checkDisposed();
    return _QuantumState.create({
      numQubits: this._numQubits,
      amplitudes: this.getAmplitudes()
    });
  }
  /**
   * Normalize the state vector
   */
  normalize() {
    this.checkDisposed();
    this.checkGateResult(this.module._quantum_state_normalize(this.statePtr), "quantum_state_normalize");
    return this;
  }
  // =========================================================================
  // Single-Qubit Gates
  // =========================================================================
  /**
   * Hadamard gate - creates superposition
   * H|0⟩ = (|0⟩ + |1⟩)/√2
   */
  h(qubit) {
    this.checkDisposed();
    this.checkQubit(qubit);
    this.checkGateResult(this.module._gate_hadamard(this.statePtr, qubit), "hadamard");
    return this;
  }
  /**
   * Pauli-X gate (NOT gate)
   * X|0⟩ = |1⟩, X|1⟩ = |0⟩
   */
  x(qubit) {
    this.checkDisposed();
    this.checkQubit(qubit);
    this.checkGateResult(this.module._gate_pauli_x(this.statePtr, qubit), "pauli_x");
    return this;
  }
  /**
   * Pauli-Y gate
   * Y|0⟩ = i|1⟩, Y|1⟩ = -i|0⟩
   */
  y(qubit) {
    this.checkDisposed();
    this.checkQubit(qubit);
    this.checkGateResult(this.module._gate_pauli_y(this.statePtr, qubit), "pauli_y");
    return this;
  }
  /**
   * Pauli-Z gate (phase flip)
   * Z|0⟩ = |0⟩, Z|1⟩ = -|1⟩
   */
  z(qubit) {
    this.checkDisposed();
    this.checkQubit(qubit);
    this.checkGateResult(this.module._gate_pauli_z(this.statePtr, qubit), "pauli_z");
    return this;
  }
  /**
   * S gate (√Z, phase gate)
   * S|0⟩ = |0⟩, S|1⟩ = i|1⟩
   */
  s(qubit) {
    this.checkDisposed();
    this.checkQubit(qubit);
    this.checkGateResult(this.module._gate_s(this.statePtr, qubit), "s");
    return this;
  }
  /**
   * S-dagger gate (S†)
   */
  sdg(qubit) {
    this.checkDisposed();
    this.checkQubit(qubit);
    this.checkGateResult(this.module._gate_s_dagger(this.statePtr, qubit), "s_dagger");
    return this;
  }
  /**
   * T gate (√S, π/8 gate)
   */
  t(qubit) {
    this.checkDisposed();
    this.checkQubit(qubit);
    this.checkGateResult(this.module._gate_t(this.statePtr, qubit), "t");
    return this;
  }
  /**
   * T-dagger gate (T†)
   */
  tdg(qubit) {
    this.checkDisposed();
    this.checkQubit(qubit);
    this.checkGateResult(this.module._gate_t_dagger(this.statePtr, qubit), "t_dagger");
    return this;
  }
  /**
   * Rotation around X-axis
   * Rx(θ) = exp(-iθX/2)
   */
  rx(qubit, angle) {
    this.checkDisposed();
    this.checkQubit(qubit);
    this.checkFiniteAngle("rx", angle);
    this.checkGateResult(this.module._gate_rx(this.statePtr, qubit, angle), "rx");
    return this;
  }
  /**
   * Rotation around Y-axis
   * Ry(θ) = exp(-iθY/2)
   */
  ry(qubit, angle) {
    this.checkDisposed();
    this.checkQubit(qubit);
    this.checkFiniteAngle("ry", angle);
    this.checkGateResult(this.module._gate_ry(this.statePtr, qubit, angle), "ry");
    return this;
  }
  /**
   * Rotation around Z-axis
   * Rz(θ) = exp(-iθZ/2)
   */
  rz(qubit, angle) {
    this.checkDisposed();
    this.checkQubit(qubit);
    this.checkFiniteAngle("rz", angle);
    this.checkGateResult(this.module._gate_rz(this.statePtr, qubit, angle), "rz");
    return this;
  }
  /**
   * Phase gate P(θ)
   * P(θ)|0⟩ = |0⟩, P(θ)|1⟩ = e^(iθ)|1⟩
   */
  phase(qubit, angle) {
    this.checkDisposed();
    this.checkQubit(qubit);
    this.checkFiniteAngle("phase", angle);
    this.checkGateResult(this.module._gate_phase(this.statePtr, qubit, angle), "phase");
    return this;
  }
  /**
   * General single-qubit unitary U3(θ, φ, λ)
   */
  u3(qubit, theta, phi, lambda) {
    this.checkDisposed();
    this.checkQubit(qubit);
    this.checkFiniteAngle("u3(theta)", theta);
    this.checkFiniteAngle("u3(phi)", phi);
    this.checkFiniteAngle("u3(lambda)", lambda);
    this.checkGateResult(this.module._gate_u3(this.statePtr, qubit, theta, phi, lambda), "u3");
    return this;
  }
  // =========================================================================
  // Two-Qubit Gates
  // =========================================================================
  /**
   * Controlled-NOT (CNOT) gate
   * Flips target if control is |1⟩
   */
  cnot(control, target) {
    this.checkDisposed();
    this.checkQubit(control);
    this.checkQubit(target);
    if (control === target) {
      throw new Error("Control and target must be different qubits");
    }
    this.checkGateResult(this.module._gate_cnot(this.statePtr, control, target), "cnot");
    return this;
  }
  /**
   * Alias for CNOT
   */
  cx(control, target) {
    return this.cnot(control, target);
  }
  /**
   * Controlled-Z gate
   */
  cz(control, target) {
    this.checkDisposed();
    this.checkQubit(control);
    this.checkQubit(target);
    if (control === target) {
      throw new Error("Control and target must be different qubits");
    }
    this.checkGateResult(this.module._gate_cz(this.statePtr, control, target), "cz");
    return this;
  }
  /**
   * Controlled-Y gate
   */
  cy(control, target) {
    this.checkDisposed();
    this.checkQubit(control);
    this.checkQubit(target);
    if (control === target) {
      throw new Error("Control and target must be different qubits");
    }
    this.checkGateResult(this.module._gate_cy(this.statePtr, control, target), "cy");
    return this;
  }
  /**
   * SWAP gate - exchanges two qubits
   */
  swap(qubit1, qubit2) {
    this.checkDisposed();
    this.checkQubit(qubit1);
    this.checkQubit(qubit2);
    if (qubit1 === qubit2) {
      return this;
    }
    this.checkGateResult(this.module._gate_swap(this.statePtr, qubit1, qubit2), "swap");
    return this;
  }
  /**
   * Controlled phase gate CP(θ)
   */
  cphase(control, target, angle) {
    this.checkDisposed();
    this.checkQubit(control);
    this.checkQubit(target);
    if (control === target) {
      throw new Error("Control and target must be different qubits");
    }
    this.checkFiniteAngle("cphase", angle);
    this.checkGateResult(this.module._gate_cphase(this.statePtr, control, target, angle), "cphase");
    return this;
  }
  /**
   * Controlled Rx gate
   */
  crx(control, target, angle) {
    this.checkDisposed();
    this.checkQubit(control);
    this.checkQubit(target);
    if (control === target) {
      throw new Error("Control and target must be different qubits");
    }
    this.checkFiniteAngle("crx", angle);
    this.checkGateResult(this.module._gate_crx(this.statePtr, control, target, angle), "crx");
    return this;
  }
  /**
   * Controlled Ry gate
   */
  cry(control, target, angle) {
    this.checkDisposed();
    this.checkQubit(control);
    this.checkQubit(target);
    if (control === target) {
      throw new Error("Control and target must be different qubits");
    }
    this.checkFiniteAngle("cry", angle);
    this.checkGateResult(this.module._gate_cry(this.statePtr, control, target, angle), "cry");
    return this;
  }
  /**
   * Controlled Rz gate
   */
  crz(control, target, angle) {
    this.checkDisposed();
    this.checkQubit(control);
    this.checkQubit(target);
    if (control === target) {
      throw new Error("Control and target must be different qubits");
    }
    this.checkFiniteAngle("crz", angle);
    this.checkGateResult(this.module._gate_crz(this.statePtr, control, target, angle), "crz");
    return this;
  }
  // =========================================================================
  // Three-Qubit Gates
  // =========================================================================
  /**
   * Toffoli gate (CCNOT)
   * Flips target if both controls are |1⟩
   */
  toffoli(control1, control2, target) {
    this.checkDisposed();
    this.checkQubit(control1);
    this.checkQubit(control2);
    this.checkQubit(target);
    if (control1 === control2 || control1 === target || control2 === target) {
      throw new Error("All qubits must be different");
    }
    this.checkGateResult(
      this.module._gate_toffoli(this.statePtr, control1, control2, target),
      "toffoli"
    );
    return this;
  }
  /**
   * Alias for Toffoli
   */
  ccx(control1, control2, target) {
    return this.toffoli(control1, control2, target);
  }
  /**
   * Fredkin gate (CSWAP)
   * Swaps targets if control is |1⟩
   */
  fredkin(control, target1, target2) {
    this.checkDisposed();
    this.checkQubit(control);
    this.checkQubit(target1);
    this.checkQubit(target2);
    if (control === target1 || control === target2 || target1 === target2) {
      throw new Error("All qubits must be different");
    }
    this.checkGateResult(
      this.module._gate_fredkin(this.statePtr, control, target1, target2),
      "fredkin"
    );
    return this;
  }
  /**
   * Alias for Fredkin
   */
  cswap(control, target1, target2) {
    return this.fredkin(control, target1, target2);
  }
  // =========================================================================
  // Multi-Qubit Operations
  // =========================================================================
  /**
   * Quantum Fourier Transform on specified qubits
   */
  qft(qubits) {
    this.checkDisposed();
    for (const q of qubits) {
      this.checkQubit(q);
    }
    const ptr = this.memory.allocInt32Array(qubits.length);
    try {
      this.memory.writeInt32Array(ptr, qubits);
      this.checkGateResult(this.module._gate_qft(this.statePtr, ptr, qubits.length), "qft");
      return this;
    } finally {
      this.memory.free(ptr);
    }
  }
  /**
   * Inverse Quantum Fourier Transform
   */
  iqft(qubits) {
    this.checkDisposed();
    for (const q of qubits) {
      this.checkQubit(q);
    }
    const ptr = this.memory.allocInt32Array(qubits.length);
    try {
      this.memory.writeInt32Array(ptr, qubits);
      this.checkGateResult(this.module._gate_iqft(this.statePtr, ptr, qubits.length), "iqft");
      return this;
    } finally {
      this.memory.free(ptr);
    }
  }
  // =========================================================================
  // State Queries
  // =========================================================================
  /**
   * Get all amplitudes as complex numbers
   */
  getAmplitudes() {
    this.checkDisposed();
    const amplitudesPtr = this.memory.readPointer(
      this.statePtr + AMPLITUDES_OFFSET
    );
    return this.memory.readComplexArray(amplitudesPtr, this.stateDim);
  }
  /**
   * Set amplitudes (must have correct dimension)
   */
  setAmplitudes(amplitudes) {
    this.checkDisposed();
    if (amplitudes.length !== this.stateDim) {
      throw new Error(
        `Expected ${this.stateDim} amplitudes, got ${amplitudes.length}`
      );
    }
    const amplitudesPtr = this.memory.readPointer(
      this.statePtr + AMPLITUDES_OFFSET
    );
    this.memory.writeComplexArray(amplitudesPtr, amplitudes);
    return this;
  }
  /**
   * Get probability distribution for all basis states
   */
  getProbabilities() {
    this.checkDisposed();
    const ptr = this.memory.allocFloat64Array(this.stateDim);
    try {
      this.module._measurement_probability_distribution(this.statePtr, ptr);
      return this.memory.readFloat64Array(ptr, this.stateDim);
    } finally {
      this.memory.free(ptr);
    }
  }
  /**
   * Get probability of a specific basis state
   */
  probability(basisState) {
    this.checkDisposed();
    if (!Number.isInteger(basisState) || basisState < 0 || basisState >= this.stateDim) {
      throw new Error(`Basis state must be an integer between 0 and ${this.stateDim - 1}`);
    }
    return this.module._quantum_state_get_probability(this.statePtr, basisState);
  }
  // =========================================================================
  // Measurement
  // =========================================================================
  /**
   * Measure a single qubit (collapses state)
   * @returns 0 or 1
   */
  measure(qubit) {
    this.checkDisposed();
    this.checkQubit(qubit);
    const randomValue = Math.random();
    return this.module._measurement_single_qubit(
      this.statePtr,
      qubit,
      randomValue
    );
  }
  /**
   * Measure all qubits (collapses state)
   * @returns Basis state index (0 to 2^n - 1)
   */
  measureAll() {
    this.checkDisposed();
    const randomValue = Math.random();
    const measured = this.module._measurement_all_qubits(this.statePtr, randomValue);
    if (typeof measured === "bigint") {
      if (measured < 0n || measured > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw new Error(`Measured basis state ${measured.toString()} exceeds JS safe integer range`);
      }
      return Number(measured);
    }
    return measured;
  }
  /**
   * Get probability of measuring |0⟩ on a qubit (non-destructive)
   */
  probabilityZero(qubit) {
    this.checkDisposed();
    this.checkQubit(qubit);
    return this.module._measurement_probability_zero(this.statePtr, qubit);
  }
  /**
   * Get probability of measuring |1⟩ on a qubit (non-destructive)
   */
  probabilityOne(qubit) {
    this.checkDisposed();
    this.checkQubit(qubit);
    return this.module._measurement_probability_one(this.statePtr, qubit);
  }
  // =========================================================================
  // Expectation Values
  // =========================================================================
  /**
   * Expectation value of Z operator on a qubit
   * ⟨Z⟩ = P(0) - P(1)
   */
  expectationZ(qubit) {
    this.checkDisposed();
    this.checkQubit(qubit);
    return this.module._measurement_expectation_z(this.statePtr, qubit);
  }
  /**
   * Expectation value of X operator on a qubit
   */
  expectationX(qubit) {
    this.checkDisposed();
    this.checkQubit(qubit);
    return this.module._measurement_expectation_x(this.statePtr, qubit);
  }
  /**
   * Expectation value of Y operator on a qubit
   */
  expectationY(qubit) {
    this.checkDisposed();
    this.checkQubit(qubit);
    return this.module._measurement_expectation_y(this.statePtr, qubit);
  }
  /**
   * Two-qubit ZZ correlation ⟨Z_i Z_j⟩
   */
  correlationZZ(qubit1, qubit2) {
    this.checkDisposed();
    this.checkQubit(qubit1);
    this.checkQubit(qubit2);
    return this.module._measurement_correlation_zz(
      this.statePtr,
      qubit1,
      qubit2
    );
  }
  // =========================================================================
  // State Properties
  // =========================================================================
  /**
   * Von Neumann entropy of the state
   */
  entropy() {
    this.checkDisposed();
    return this.module._quantum_state_entropy(this.statePtr);
  }
  /**
   * Purity of the state (1 for pure states)
   */
  purity() {
    this.checkDisposed();
    return this.module._quantum_state_purity(this.statePtr);
  }
  /**
   * Fidelity with another state
   * F = |⟨ψ|φ⟩|²
   */
  fidelity(other) {
    this.checkDisposed();
    other.checkDisposed();
    if (this._numQubits !== other._numQubits) {
      throw new Error("States must have same number of qubits");
    }
    return this.module._quantum_state_fidelity(this.statePtr, other.statePtr);
  }
  // =========================================================================
  // Cleanup
  // =========================================================================
  /**
   * Dispose of the state and free memory
   * Must be called when done with the state
   */
  dispose() {
    if (!this._disposed) {
      this.module._quantum_state_free(this.statePtr);
      this.memory.free(this.statePtr);
      this._disposed = true;
    }
  }
  // =========================================================================
  // Internal Helpers
  // =========================================================================
  checkDisposed() {
    if (this._disposed) {
      throw new Error("QuantumState has been disposed");
    }
  }
  checkQubit(qubit) {
    if (!Number.isInteger(qubit) || qubit < 0 || qubit >= this._numQubits) {
      throw new Error(
        `Qubit index ${qubit} out of range [0, ${this._numQubits - 1}]`
      );
    }
  }
  checkFiniteAngle(gateName, angle) {
    if (!Number.isFinite(angle)) {
      throw new Error(`Gate ${gateName} angle must be a finite number, got ${angle}`);
    }
  }
  checkGateResult(rc, gateName) {
    if (rc !== 0) {
      throw new Error(`Gate ${gateName} failed with error ${rc}`);
    }
  }
  /**
   * Get the internal pointer (for advanced usage)
   * @internal
   */
  get _ptr() {
    return this.statePtr;
  }
};

// src/ca-mps.ts
var _cachedModule = null;
async function _resolveModule() {
  if (_cachedModule) return _cachedModule;
  _cachedModule = await getModule();
  return _cachedModule;
}
var Warmstart = /* @__PURE__ */ ((Warmstart2) => {
  Warmstart2[Warmstart2["Identity"] = 0] = "Identity";
  Warmstart2[Warmstart2["HAll"] = 1] = "HAll";
  Warmstart2[Warmstart2["DualTfim"] = 2] = "DualTfim";
  Warmstart2[Warmstart2["FerroTfim"] = 3] = "FerroTfim";
  Warmstart2[Warmstart2["StabilizerSubgroup"] = 4] = "StabilizerSubgroup";
  return Warmstart2;
})(Warmstart || {});
var StatusModule = /* @__PURE__ */ ((StatusModule2) => {
  StatusModule2[StatusModule2["Generic"] = 0] = "Generic";
  StatusModule2[StatusModule2["CaMps"] = 1] = "CaMps";
  StatusModule2[StatusModule2["CaMpsVarD"] = 2] = "CaMpsVarD";
  StatusModule2[StatusModule2["CaMpsStabWarmstart"] = 3] = "CaMpsStabWarmstart";
  StatusModule2[StatusModule2["CaPeps"] = 4] = "CaPeps";
  StatusModule2[StatusModule2["TnState"] = 5] = "TnState";
  StatusModule2[StatusModule2["TnGate"] = 6] = "TnGate";
  StatusModule2[StatusModule2["TnMeasure"] = 7] = "TnMeasure";
  StatusModule2[StatusModule2["Tensor"] = 8] = "Tensor";
  StatusModule2[StatusModule2["Contract"] = 9] = "Contract";
  StatusModule2[StatusModule2["SvdCompress"] = 10] = "SvdCompress";
  StatusModule2[StatusModule2["Clifford"] = 11] = "Clifford";
  StatusModule2[StatusModule2["Partition"] = 12] = "Partition";
  StatusModule2[StatusModule2["DistGate"] = 13] = "DistGate";
  StatusModule2[StatusModule2["MpiBridge"] = 14] = "MpiBridge";
  return StatusModule2;
})(StatusModule || {});
var CaMps = class _CaMps {
  /** Internal: use {@link CaMps.create} instead. */
  constructor(handle, mod) {
    this.freed = false;
    this.handle = handle;
    this.mod = mod;
  }
  /** Allocate a CA-MPS state on `numQubits` with the given truncation
   * cap. */
  static async create(numQubits, maxBondDim = 32) {
    const mod = await _resolveModule();
    const h2 = mod._moonlab_ca_mps_create(numQubits, maxBondDim);
    if (!h2) throw new Error("moonlab_ca_mps_create returned NULL");
    return new _CaMps(h2, mod);
  }
  /** Release the underlying WASM allocation. */
  dispose() {
    if (this.freed) return;
    this.mod._moonlab_ca_mps_free(this.handle);
    this.freed = true;
  }
  get numQubits() {
    return this.mod._moonlab_ca_mps_num_qubits(this.handle);
  }
  get bondDim() {
    return this.mod._moonlab_ca_mps_current_bond_dim(this.handle);
  }
  get norm() {
    return this.mod._moonlab_ca_mps_norm(this.handle);
  }
  // --- Clifford gates: tableau-only, no MPS cost. ---
  h(q) {
    this.call1q("h", q);
    return this;
  }
  s(q) {
    this.call1q("s", q);
    return this;
  }
  sdag(q) {
    this.call1q("sdag", q);
    return this;
  }
  x(q) {
    this.call1q("x", q);
    return this;
  }
  y(q) {
    this.call1q("y", q);
    return this;
  }
  z(q) {
    this.call1q("z", q);
    return this;
  }
  cnot(c, t) {
    this.call2q("cnot", c, t);
    return this;
  }
  cz(a, b) {
    this.call2q("cz", a, b);
    return this;
  }
  swap(a, b) {
    this.call2q("swap", a, b);
    return this;
  }
  // --- Non-Clifford rotations: pushed into the MPS factor. ---
  rx(q, theta) {
    this.call1qParam("rx", q, theta);
    return this;
  }
  ry(q, theta) {
    this.call1qParam("ry", q, theta);
    return this;
  }
  rz(q, theta) {
    this.call1qParam("rz", q, theta);
    return this;
  }
  tGate(q) {
    this.call1q("t_gate", q);
    return this;
  }
  tDagger(q) {
    this.call1q("t_dagger", q);
    return this;
  }
  phase(q, theta) {
    this.call1qParam("phase", q, theta);
    return this;
  }
  /** Renormalise after non-unitary evolution (e.g. imag-time). */
  normalize() {
    const fn = `_moonlab_ca_mps_normalize`;
    const m = this.mod;
    const rc = m[fn](this.handle);
    if (rc !== 0) {
      throw new Error(
        `moonlab_ca_mps_normalize -> ${statusString(1 /* CaMps */, rc)}`
      );
    }
    return this;
  }
  /** Born-rule sequential sampler over the Z basis.
   *
   * Wires directly to `moonlab_ca_mps_sample_z` (since v0.10.0 on the C
   * side, JS parity since v1.0).  Caller supplies `numSamples * n`
   * uniform reals in `[0, 1)` — these are consumed in row-major order
   * `(sample, qubit)` so deterministic seeds give reproducible bit
   * strings.  Returns a `Uint8Array` of length `numSamples * n` where
   * `out[s * n + i]` is the i-th bit of the s-th sample.
   *
   * Note: the underlying MPS factor is mutated by the sequential
   * projection-and-renormalise loop; if you want to sample multiple
   * batches from the same `|psi>` snapshot, sample once or clone the
   * state ahead of time (the C API documents the same caveat).
   */
  sampleZ(numSamples, randomValues) {
    const n = this.numQubits;
    const need = numSamples * n;
    if (randomValues.length !== need) {
      throw new Error(
        `sampleZ: randomValues.length=${randomValues.length} must equal numSamples*n=${need}`
      );
    }
    if (numSamples === 0) {
      return new Uint8Array(0);
    }
    const m = this.mod;
    const rPtr = m._malloc(need * 8);
    const bPtr = m._malloc(need);
    try {
      m.HEAPF64.set(randomValues, rPtr >>> 3);
      const rc = m._moonlab_ca_mps_sample_z(this.handle, numSamples, rPtr, bPtr);
      if (rc !== 0) {
        throw new Error(
          `moonlab_ca_mps_sample_z -> ${statusString(1 /* CaMps */, rc)}`
        );
      }
      return new Uint8Array(m.HEAPU8.buffer, bPtr, need).slice();
    } finally {
      m._free(rPtr);
      m._free(bPtr);
    }
  }
  /** Apply the gauge-aware warmstart Clifford in place.  See
   * {@link gaugeWarmstart}. */
  gaugeWarmstart(paulis, numGens) {
    if (paulis.length !== this.numQubits * numGens) {
      throw new Error(
        `gaugeWarmstart: paulis.length=${paulis.length} != numGens*numQubits=${this.numQubits * numGens}`
      );
    }
    const m = this.mod;
    const ptr = m._malloc(paulis.length);
    try {
      m.HEAPU8.set(paulis, ptr);
      const rc = m._moonlab_ca_mps_apply_stab_subgroup_warmstart(
        this.handle,
        ptr,
        numGens
      );
      if (rc !== 0) {
        throw new Error(
          `gaugeWarmstart -> ${statusString(3 /* CaMpsStabWarmstart */, rc)}`
        );
      }
    } finally {
      m._free(ptr);
    }
    return this;
  }
  // --- Internal helpers ---
  call1q(name, q) {
    const fn = `_moonlab_ca_mps_${name}`;
    const m = this.mod;
    const rc = m[fn](this.handle, q);
    if (rc !== 0) {
      throw new Error(
        `moonlab_ca_mps_${name}(${q}) -> ${statusString(1 /* CaMps */, rc)}`
      );
    }
  }
  call2q(name, a, b) {
    const fn = `_moonlab_ca_mps_${name}`;
    const m = this.mod;
    const rc = m[fn](this.handle, a, b);
    if (rc !== 0) {
      throw new Error(
        `moonlab_ca_mps_${name}(${a},${b}) -> ${statusString(1 /* CaMps */, rc)}`
      );
    }
  }
  call1qParam(name, q, theta) {
    const fn = `_moonlab_ca_mps_${name}`;
    const m = this.mod;
    const rc = m[fn](this.handle, q, theta);
    if (rc !== 0) {
      throw new Error(
        `moonlab_ca_mps_${name}(${q},${theta}) -> ${statusString(1 /* CaMps */, rc)}`
      );
    }
  }
  /** Used by free functions in this module to access the WASM module. */
  _internal_module() {
    return this.mod;
  }
  _internal_handle() {
    return this.handle;
  }
};
var VAR_D_ALT_CONFIG_BYTES = 56;
var VAR_D_ALT_RESULT_BYTES = 48;
async function varDRun(state, paulis, coeffs, numTerms, cfg = {}) {
  const n = state.numQubits;
  if (paulis.length !== n * numTerms || coeffs.length !== numTerms) {
    throw new Error(
      `varDRun: paulis.length=${paulis.length} or coeffs.length=${coeffs.length} does not match num_terms=${numTerms} * num_qubits=${n}`
    );
  }
  const m = state._internal_module();
  const paulisPtr = m._malloc(paulis.length);
  const coeffsPtr = m._malloc(coeffs.length * 8);
  const configPtr = m._malloc(VAR_D_ALT_CONFIG_BYTES);
  const resultPtr = m._malloc(VAR_D_ALT_RESULT_BYTES);
  let stabPaulisPtr = 0;
  const wantStab = cfg.warmstart === 4 /* StabilizerSubgroup */;
  const stabBytes = wantStab && cfg.stabPaulis ? cfg.stabPaulis.length : 0;
  if (wantStab && (!cfg.stabPaulis || cfg.stabNumGens === void 0)) {
    m._free(paulisPtr);
    m._free(coeffsPtr);
    m._free(configPtr);
    m._free(resultPtr);
    throw new Error(
      "varDRun: warmstart=StabilizerSubgroup requires stabPaulis + stabNumGens"
    );
  }
  if (stabBytes) {
    stabPaulisPtr = m._malloc(stabBytes);
  }
  try {
    m.HEAPU8.set(paulis, paulisPtr);
    m.HEAPF64.set(coeffs, coeffsPtr / 8);
    if (stabPaulisPtr) {
      m.HEAPU8.set(cfg.stabPaulis, stabPaulisPtr);
    }
    const i32 = m.HEAP32;
    const u32 = m.HEAPU32;
    const f64 = m.HEAPF64;
    const cfg32 = configPtr >>> 2;
    const cfgF64 = configPtr >>> 3;
    m.HEAPU8.fill(0, configPtr, configPtr + VAR_D_ALT_CONFIG_BYTES);
    i32[cfg32 + 0] = cfg.maxOuterIters ?? 30;
    f64[cfgF64 + 1] = cfg.imagTimeDtau ?? 0.1;
    i32[cfg32 + 4] = cfg.imagTimeStepsPerOuter ?? 5;
    i32[cfg32 + 5] = cfg.cliffordPassesPerOuter ?? 10;
    f64[cfgF64 + 3] = 1e-7;
    i32[cfg32 + 8] = 1;
    i32[cfg32 + 9] = cfg.composite2gate ? 1 : 0;
    i32[cfg32 + 10] = cfg.warmstart ?? 0 /* Identity */;
    u32[cfg32 + 11] = stabPaulisPtr;
    u32[cfg32 + 12] = wantStab ? cfg.stabNumGens ?? 0 : 0;
    i32[cfg32 + 13] = 0;
    m.HEAPU8.fill(0, resultPtr, resultPtr + VAR_D_ALT_RESULT_BYTES);
    const rc = m._moonlab_ca_mps_optimize_var_d_alternating(
      state._internal_handle(),
      paulisPtr,
      coeffsPtr,
      numTerms,
      configPtr,
      resultPtr
    );
    if (rc !== 0) {
      throw new Error(
        `varDRun (optimize_var_d_alternating) -> ${statusString(2 /* CaMpsVarD */, rc)}`
      );
    }
    const resF64 = resultPtr >>> 3;
    const res32 = resultPtr >>> 2;
    return {
      initialEnergy: f64[resF64 + 0],
      finalEnergy: f64[resF64 + 1],
      initialPhiEntropy: f64[resF64 + 2],
      finalPhiEntropy: f64[resF64 + 3],
      totalGatesAdded: i32[res32 + 8],
      outerIterations: i32[res32 + 9],
      converged: i32[res32 + 10] !== 0
    };
  } finally {
    m._free(paulisPtr);
    m._free(coeffsPtr);
    m._free(configPtr);
    m._free(resultPtr);
    if (stabPaulisPtr) m._free(stabPaulisPtr);
  }
}
function gaugeWarmstart(state, paulis, numGens) {
  state.gaugeWarmstart(paulis, numGens);
}
var Z2_LGT_CONFIG_BYTES = 40;
function fillZ2Config(m, numMatterSites, tHop, hLink, mass, gaussPenalty) {
  const ptr = m._malloc(Z2_LGT_CONFIG_BYTES);
  m.HEAPU8.fill(0, ptr, ptr + Z2_LGT_CONFIG_BYTES);
  m.HEAPU32[(ptr >>> 2) + 0] = numMatterSites;
  const f64 = ptr >>> 3;
  m.HEAPF64[f64 + 1] = tHop;
  m.HEAPF64[f64 + 2] = hLink;
  m.HEAPF64[f64 + 3] = mass;
  m.HEAPF64[f64 + 4] = gaussPenalty;
  return ptr;
}
async function z2Lgt1dBuild(numMatterSites, tHop = 1, hLink = 1, mass = 0, gaussPenalty = 0) {
  const mod = await _resolveModule();
  const m = mod;
  const cfgPtr = fillZ2Config(m, numMatterSites, tHop, hLink, mass, gaussPenalty);
  const outPP = m._malloc(4);
  const outCC = m._malloc(4);
  const outT = m._malloc(4);
  const outQ = m._malloc(4);
  try {
    const rc = m._z2_lgt_1d_build_pauli_sum(cfgPtr, outPP, outCC, outT, outQ);
    if (rc !== 0) {
      throw new Error(`z2_lgt_1d_build_pauli_sum returned ${rc}`);
    }
    const pPtr = m.HEAPU32[outPP / 4];
    const cPtr = m.HEAPU32[outCC / 4];
    const T = m.HEAPU32[outT / 4];
    const Q = m.HEAPU32[outQ / 4];
    const total = T * Q;
    const paulis = new Uint8Array(m.HEAPU8.buffer, pPtr, total).slice();
    const coeffs = new Float64Array(m.HEAPF64.buffer, cPtr, T).slice();
    m._free(pPtr);
    m._free(cPtr);
    return { paulis, coeffs, numQubits: Q, numTerms: T };
  } finally {
    m._free(cfgPtr);
    m._free(outPP);
    m._free(outCC);
    m._free(outT);
    m._free(outQ);
  }
}
async function z2Lgt1dGaussLaw(numMatterSites, siteX) {
  const mod = await _resolveModule();
  const nq = 2 * numMatterSites - 1;
  const m = mod;
  const cfgPtr = fillZ2Config(m, numMatterSites, 0, 0, 0, 0);
  const ptr = m._malloc(nq);
  try {
    const rc = m._z2_lgt_1d_gauss_law_pauli(cfgPtr, siteX, ptr);
    if (rc !== 0) {
      throw new Error(
        `z2_lgt_1d_gauss_law_pauli(N=${numMatterSites}, x=${siteX}) returned ${rc}`
      );
    }
    return new Uint8Array(m.HEAPU8.buffer, ptr, nq).slice();
  } finally {
    m._free(ptr);
    m._free(cfgPtr);
  }
}
function statusString(module, status) {
  try {
    const cached = _cachedModule;
    if (cached?._moonlab_status_to_string && cached.UTF8ToString) {
      const p = cached._moonlab_status_to_string(module, status);
      return cached.UTF8ToString(p);
    }
  } catch {
  }
  return `<module=${module} status=${status}>`;
}

// src/noise.ts
var noise_exports = {};
__export(noise_exports, {
  DeviceNoiseModel: () => DeviceNoiseModel,
  amplitudeDamping: () => amplitudeDamping,
  bitFlip: () => bitFlip,
  bitPhaseFlip: () => bitPhaseFlip,
  depolarizing: () => depolarizing,
  depolarizing2: () => depolarizing2,
  phaseDamping: () => phaseDamping,
  phaseFlip: () => phaseFlip,
  pureDephasing: () => pureDephasing,
  readoutError: () => readoutError,
  thermalRelaxation: () => thermalRelaxation
});
function modAndPtr(state) {
  const mod = state._internal_module();
  const ptr = state._internal_state_pointer();
  return { mod, ptr };
}
function cryptoUniform() {
  const buf = new Uint32Array(2);
  globalThis.crypto.getRandomValues(buf);
  return ((buf[0] >>> 6) * 134217728 + (buf[1] >>> 5)) / 9007199254740992;
}
var defaultRng = cryptoUniform;
function draw(rv) {
  return rv === void 0 ? defaultRng() : rv;
}
function normalDraw() {
  let u = defaultRng();
  if (u <= 0) u = Number.MIN_VALUE;
  const v = defaultRng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
function depolarizing(state, qubit, p, randomValue) {
  const { mod, ptr } = modAndPtr(state);
  mod._noise_depolarizing_single(ptr, qubit, p, draw(randomValue));
}
function depolarizing2(state, qubit1, qubit2, p, randomValue) {
  const { mod, ptr } = modAndPtr(state);
  mod._noise_depolarizing_two_qubit(ptr, qubit1, qubit2, p, draw(randomValue));
}
function amplitudeDamping(state, qubit, gamma, randomValue) {
  const { mod, ptr } = modAndPtr(state);
  mod._noise_amplitude_damping(ptr, qubit, gamma, draw(randomValue));
}
function phaseDamping(state, qubit, gamma, randomValue) {
  const { mod, ptr } = modAndPtr(state);
  mod._noise_phase_damping(ptr, qubit, gamma, draw(randomValue));
}
function pureDephasing(state, qubit, sigma, randomPhase) {
  const { mod, ptr } = modAndPtr(state);
  mod._noise_pure_dephasing(
    ptr,
    qubit,
    sigma,
    randomPhase === void 0 ? normalDraw() : randomPhase
  );
}
function bitFlip(state, qubit, p, randomValue) {
  const { mod, ptr } = modAndPtr(state);
  mod._noise_bit_flip(ptr, qubit, p, draw(randomValue));
}
function phaseFlip(state, qubit, p, randomValue) {
  const { mod, ptr } = modAndPtr(state);
  mod._noise_phase_flip(ptr, qubit, p, draw(randomValue));
}
function bitPhaseFlip(state, qubit, p, randomValue) {
  const { mod, ptr } = modAndPtr(state);
  mod._noise_bit_phase_flip(ptr, qubit, p, draw(randomValue));
}
function thermalRelaxation(state, qubit, t1, t2, duration, randomValues) {
  const { mod, ptr } = modAndPtr(state);
  const rvs = randomValues ?? [defaultRng(), defaultRng()];
  const rvsPtr = mod._malloc(16);
  try {
    mod.HEAPF64[rvsPtr >> 3] = rvs[0];
    mod.HEAPF64[(rvsPtr >> 3) + 1] = rvs[1];
    mod._noise_thermal_relaxation(ptr, qubit, t1, t2, duration, rvsPtr);
  } finally {
    mod._free(rvsPtr);
  }
}
async function readoutError(outcome, error0to1, error1to0, randomValue) {
  const mod = await getModule();
  return mod._noise_readout_error(outcome, error0to1, error1to0, draw(randomValue));
}
var DeviceNoiseModel = class _DeviceNoiseModel {
  constructor(ptr, mod, rng) {
    this.freed = false;
    this.ptr = ptr;
    this.mod = mod;
    this.rng = rng;
  }
  /** Build a model from explicit per-channel rates. */
  static async create(options = {}) {
    const mod = await getModule();
    const ptr = mod._noise_model_create();
    if (!ptr) throw new Error("noise_model_create returned NULL");
    const m = new _DeviceNoiseModel(ptr, mod, options.rng ?? defaultRng);
    if (options.depolarizingRate !== void 0) {
      mod._noise_model_set_depolarizing(ptr, options.depolarizingRate);
    }
    if (options.amplitudeDampingRate !== void 0) {
      mod._noise_model_set_amplitude_damping(ptr, options.amplitudeDampingRate);
    }
    if (options.phaseDampingRate !== void 0) {
      mod._noise_model_set_phase_damping(ptr, options.phaseDampingRate);
    }
    if (options.t1 !== void 0 && options.t2 !== void 0) {
      mod._noise_model_set_thermal(ptr, options.t1, options.t2);
    }
    if (options.gateTime !== void 0) {
      mod._noise_model_set_gate_time(ptr, options.gateTime);
    }
    if (options.readoutError !== void 0) {
      mod._noise_model_set_readout_error(
        ptr,
        options.readoutError[0],
        options.readoutError[1]
      );
    }
    return m;
  }
  /** Build a model from device-style figures of merit: T1/T2 in
   *  microseconds, a per-gate error rate, and a readout error
   *  probability (`noise_model_create_realistic`). */
  static async realistic(t1Us, t2Us, gateError, readoutErrorProb, rng) {
    const mod = await getModule();
    const ptr = mod._noise_model_create_realistic(t1Us, t2Us, gateError, readoutErrorProb);
    if (!ptr) throw new Error("noise_model_create_realistic returned NULL");
    return new _DeviceNoiseModel(ptr, mod, rng ?? defaultRng);
  }
  /** Internal: WASM pointer to the underlying `noise_model_t`. */
  _internal_ptr() {
    if (this.freed) throw new Error("DeviceNoiseModel disposed");
    return this.ptr;
  }
  /** Enable / disable the model (disabled models are no-ops). */
  setEnabled(enabled) {
    this.mod._noise_model_set_enabled(this._internal_ptr(), enabled ? 1 : 0);
  }
  applyWithDraws(stateFn, numDraws, randomValues) {
    const mod = this.mod;
    const rvsPtr = mod._malloc(numDraws * 8);
    try {
      for (let i = 0; i < numDraws; i++) {
        mod.HEAPF64[(rvsPtr >> 3) + i] = randomValues !== void 0 && i < randomValues.length ? randomValues[i] : this.rng();
      }
      stateFn(rvsPtr);
    } finally {
      mod._free(rvsPtr);
    }
  }
  /** Apply one noise trajectory to `qubit` (call after a single-qubit
   *  gate).  Consumes up to 6 uniform draws. */
  applySingle(state, qubit, randomValues) {
    const ptr = this._internal_ptr();
    const { mod, ptr: statePtr } = modAndPtr(state);
    this.applyWithDraws(
      (rvsPtr) => mod._noise_apply_model(statePtr, qubit, ptr, rvsPtr),
      6,
      randomValues
    );
  }
  /** Apply one noise trajectory to a two-qubit gate on `qubitA`,
   *  `qubitB`.  Consumes up to 10 uniform draws. */
  applyTwo(state, qubitA, qubitB, randomValues) {
    const ptr = this._internal_ptr();
    const { mod, ptr: statePtr } = modAndPtr(state);
    this.applyWithDraws(
      (rvsPtr) => mod._noise_apply_model_two_qubit(statePtr, qubitA, qubitB, ptr, rvsPtr),
      10,
      randomValues
    );
  }
  /** Release the underlying C allocation. */
  dispose() {
    if (this.freed) return;
    this.mod._noise_model_destroy(this.ptr);
    this.freed = true;
  }
};

// src/pauli-frame.ts
var pauli_frame_exports = {};
__export(pauli_frame_exports, {
  PfOpKind: () => PfOpKind,
  cnot: () => cnot,
  cz: () => cz,
  depolarize1: () => depolarize1,
  depolarize2: () => depolarize2,
  h: () => h,
  measure: () => measure,
  measureNoisy: () => measureNoisy,
  numMeasurements: () => numMeasurements,
  reset: () => reset,
  s: () => s,
  sampleCircuit: () => sampleCircuit,
  sampleDetectors: () => sampleDetectors,
  sdag: () => sdag,
  simdBackend: () => simdBackend,
  simdLanes: () => simdLanes,
  swap: () => swap,
  x: () => x,
  xError: () => xError,
  y: () => y,
  yError: () => yError,
  z: () => z,
  zError: () => zError
});
var PfOpKind = /* @__PURE__ */ ((PfOpKind2) => {
  PfOpKind2[PfOpKind2["H"] = 0] = "H";
  PfOpKind2[PfOpKind2["S"] = 1] = "S";
  PfOpKind2[PfOpKind2["SDag"] = 2] = "SDag";
  PfOpKind2[PfOpKind2["X"] = 3] = "X";
  PfOpKind2[PfOpKind2["Y"] = 4] = "Y";
  PfOpKind2[PfOpKind2["Z"] = 5] = "Z";
  PfOpKind2[PfOpKind2["Cnot"] = 6] = "Cnot";
  PfOpKind2[PfOpKind2["Cz"] = 7] = "Cz";
  PfOpKind2[PfOpKind2["Swap"] = 8] = "Swap";
  PfOpKind2[PfOpKind2["Reset"] = 9] = "Reset";
  PfOpKind2[PfOpKind2["Measure"] = 10] = "Measure";
  PfOpKind2[PfOpKind2["XError"] = 11] = "XError";
  PfOpKind2[PfOpKind2["ZError"] = 12] = "ZError";
  PfOpKind2[PfOpKind2["YError"] = 13] = "YError";
  PfOpKind2[PfOpKind2["Depolarize1"] = 14] = "Depolarize1";
  PfOpKind2[PfOpKind2["Depolarize2"] = 15] = "Depolarize2";
  PfOpKind2[PfOpKind2["MeasureNoisy"] = 16] = "MeasureNoisy";
  return PfOpKind2;
})(PfOpKind || {});
function h(q) {
  return { kind: 0 /* H */, q0: q };
}
function s(q) {
  return { kind: 1 /* S */, q0: q };
}
function sdag(q) {
  return { kind: 2 /* SDag */, q0: q };
}
function x(q) {
  return { kind: 3 /* X */, q0: q };
}
function y(q) {
  return { kind: 4 /* Y */, q0: q };
}
function z(q) {
  return { kind: 5 /* Z */, q0: q };
}
function cnot(c, t) {
  return { kind: 6 /* Cnot */, q0: c, q1: t };
}
function cz(a, b) {
  return { kind: 7 /* Cz */, q0: a, q1: b };
}
function swap(a, b) {
  return { kind: 8 /* Swap */, q0: a, q1: b };
}
function reset(q) {
  return { kind: 9 /* Reset */, q0: q };
}
function measure(q) {
  return { kind: 10 /* Measure */, q0: q };
}
function xError(q, p) {
  return { kind: 11 /* XError */, q0: q, p };
}
function zError(q, p) {
  return { kind: 12 /* ZError */, q0: q, p };
}
function yError(q, p) {
  return { kind: 13 /* YError */, q0: q, p };
}
function depolarize1(q, p) {
  return { kind: 14 /* Depolarize1 */, q0: q, p };
}
function depolarize2(a, b, p) {
  return { kind: 15 /* Depolarize2 */, q0: a, q1: b, p };
}
function measureNoisy(q, p) {
  return { kind: 16 /* MeasureNoisy */, q0: q, p };
}
var OP_SIZE = 24;
function marshalOps(mod, ops) {
  const ptr = mod._malloc(Math.max(ops.length, 1) * OP_SIZE);
  mod.HEAPU8.fill(0, ptr, ptr + ops.length * OP_SIZE);
  for (let i = 0; i < ops.length; i++) {
    const base = ptr + i * OP_SIZE;
    mod.HEAPU8[base] = ops[i].kind;
    mod.HEAPU32[base + 4 >> 2] = ops[i].q0 >>> 0;
    mod.HEAPU32[base + 8 >> 2] = (ops[i].q1 ?? 0) >>> 0;
    mod.HEAPF64[base + 16 >> 3] = ops[i].p ?? 0;
  }
  return ptr;
}
async function numMeasurements(ops) {
  const mod = await getModule();
  const opsPtr = marshalOps(mod, ops);
  try {
    return mod._pauli_frame_circuit_num_measurements(opsPtr, ops.length);
  } finally {
    mod._free(opsPtr);
  }
}
async function sampleCircuit(numQubits, ops, numShots, options = {}) {
  const mod = await getModule();
  const opsPtr = marshalOps(mod, ops);
  let outPtr = 0;
  try {
    const nMeas = mod._pauli_frame_circuit_num_measurements(opsPtr, ops.length);
    outPtr = mod._malloc(Math.max(nMeas * numShots, 1));
    const rc = mod._pauli_frame_batch_sample_circuit(
      numQubits,
      opsPtr,
      ops.length,
      numShots,
      BigInt(options.seed ?? 0),
      options.numThreads ?? 1,
      outPtr
    );
    if (rc < 0) {
      throw new Error(`pauli_frame_batch_sample_circuit failed (rc=${rc})`);
    }
    return {
      numMeasurements: rc,
      samples: mod.HEAPU8.slice(outPtr, outPtr + rc * numShots)
    };
  } finally {
    if (outPtr) mod._free(outPtr);
    mod._free(opsPtr);
  }
}
async function sampleDetectors(numQubits, ops, detectors, numShots, options = {}) {
  const mod = await getModule();
  const numDetectors = detectors.length;
  const totalIndices = detectors.reduce((acc, d) => acc + d.length, 0);
  const opsPtr = marshalOps(mod, ops);
  const offsetsPtr = mod._malloc((numDetectors + 1) * 4);
  const indicesPtr = mod._malloc(Math.max(totalIndices, 1) * 4);
  const outPtr = mod._malloc(Math.max(numDetectors * numShots, 1));
  try {
    let cursor = 0;
    for (let d = 0; d < numDetectors; d++) {
      mod.HEAPU32[(offsetsPtr >> 2) + d] = cursor;
      for (const m of detectors[d]) {
        mod.HEAPU32[(indicesPtr >> 2) + cursor] = m >>> 0;
        cursor++;
      }
    }
    mod.HEAPU32[(offsetsPtr >> 2) + numDetectors] = cursor;
    const rc = mod._pauli_frame_batch_sample_detectors(
      numQubits,
      opsPtr,
      ops.length,
      offsetsPtr,
      indicesPtr,
      numDetectors,
      numShots,
      BigInt(options.seed ?? 0),
      options.numThreads ?? 1,
      outPtr
    );
    if (rc < 0) {
      throw new Error(`pauli_frame_batch_sample_detectors failed (rc=${rc})`);
    }
    return mod.HEAPU8.slice(outPtr, outPtr + numDetectors * numShots);
  } finally {
    mod._free(outPtr);
    mod._free(indicesPtr);
    mod._free(offsetsPtr);
    mod._free(opsPtr);
  }
}
async function simdBackend() {
  const mod = await getModule();
  return mod.UTF8ToString(mod._pauli_frame_simd_backend());
}
async function simdLanes() {
  const mod = await getModule();
  return mod._pauli_frame_simd_lanes();
}

// src/uf-decoder.ts
var UF_BOUNDARY = 4294967295;
var UfDecoder = class _UfDecoder {
  constructor(ptr, mod, numDetectors, numObservables) {
    this.freed = false;
    this.ptr = ptr;
    this.mod = mod;
    this.nDetectors = numDetectors;
    this.nObservables = numObservables;
  }
  /**
   * Build a decoder from a detector error model in edge-list form
   * (`moonlab_uf_decoder_new`).
   *
   * @param numDetectors   number of detector nodes.
   * @param numObservables number of logical observables (<= 64).
   * @param edges          error mechanisms; see {@link UfEdge}.
   */
  static async create(numDetectors, numObservables, edges) {
    const mod = await getModule();
    const n = edges.length;
    if (n === 0) throw new Error("UfDecoder requires at least one edge");
    const weighted = edges.some((e) => e.weight !== void 0);
    const edgeAPtr = mod._malloc(n * 4);
    const edgeBPtr = mod._malloc(n * 4);
    const edgeObsPtr = mod._malloc(n * 8);
    const edgeWeightPtr = weighted ? mod._malloc(n * 8) : 0;
    try {
      for (let i = 0; i < n; i++) {
        mod.HEAPU32[(edgeAPtr >> 2) + i] = edges[i].a >>> 0;
        mod.HEAPU32[(edgeBPtr >> 2) + i] = edges[i].b >>> 0;
        const obs = BigInt(edges[i].observables ?? 0);
        mod.HEAPU32[(edgeObsPtr >> 2) + 2 * i] = Number(obs & 0xffffffffn);
        mod.HEAPU32[(edgeObsPtr >> 2) + 2 * i + 1] = Number(obs >> 32n & 0xffffffffn);
        if (weighted) {
          mod.HEAPF64[(edgeWeightPtr >> 3) + i] = edges[i].weight ?? 1;
        }
      }
      const ptr = mod._moonlab_uf_decoder_new(
        numDetectors,
        numObservables,
        edgeAPtr,
        edgeBPtr,
        edgeWeightPtr,
        edgeObsPtr,
        n
      );
      if (!ptr) {
        throw new Error("moonlab_uf_decoder_new returned NULL (invalid model?)");
      }
      return new _UfDecoder(ptr, mod, numDetectors, numObservables);
    } finally {
      if (edgeWeightPtr) mod._free(edgeWeightPtr);
      mod._free(edgeObsPtr);
      mod._free(edgeBPtr);
      mod._free(edgeAPtr);
    }
  }
  /** Number of detector nodes the decoder was built with. */
  get numDetectors() {
    return this.nDetectors;
  }
  /** Number of logical observables the decoder was built with. */
  get numObservables() {
    return this.nObservables;
  }
  /** Number of edges the decoder was built with. */
  get numEdges() {
    if (this.freed) throw new Error("UfDecoder disposed");
    return this.mod._moonlab_uf_decoder_num_edges(this.ptr);
  }
  /**
   * Decode a batch of shots (`moonlab_uf_decode_batch`).
   *
   * @param detectorData detector-major bytes: detector `i` of shot `s`
   *   at `detectorData[i * numShots + s]` -- the layout
   *   `pauliFrame.sampleDetectors` writes.  Must hold
   *   `numDetectors * numShots` bytes.
   * @param numShots     number of shots in the batch.
   * @param numThreads   <= 0 selects all cores (single-threaded on
   *   wasm32 where OpenMP is unavailable).
   * @returns observable-major bytes: observable `o` of shot `s` at
   *   `out[o * numShots + s]`, `numObservables * numShots` total.
   */
  decodeBatch(detectorData, numShots, numThreads = 1) {
    if (this.freed) throw new Error("UfDecoder disposed");
    const expected = this.nDetectors * numShots;
    if (detectorData.length !== expected) {
      throw new Error(
        `detectorData length ${detectorData.length} != numDetectors * numShots = ${expected}`
      );
    }
    const mod = this.mod;
    const detPtr = mod._malloc(Math.max(expected, 1));
    const outLen = this.nObservables * numShots;
    const outPtr = mod._malloc(Math.max(outLen, 1));
    try {
      mod.HEAPU8.set(detectorData, detPtr);
      const rc = mod._moonlab_uf_decode_batch(
        this.ptr,
        detPtr,
        numShots,
        numThreads,
        outPtr
      );
      if (rc !== numShots) {
        throw new Error(`moonlab_uf_decode_batch failed (rc=${rc})`);
      }
      return mod.HEAPU8.slice(outPtr, outPtr + outLen);
    } finally {
      mod._free(outPtr);
      mod._free(detPtr);
    }
  }
  /** Release the underlying C allocation. */
  dispose() {
    if (this.freed) return;
    this.mod._moonlab_uf_decoder_free(this.ptr);
    this.freed = true;
  }
};

// src/entanglement.ts
var entanglement_exports = {};
__export(entanglement_exports, {
  concurrence2Qubit: () => concurrence2Qubit,
  mutualInformation: () => mutualInformation,
  negativity2Qubit: () => negativity2Qubit,
  vonNeumannEntropy: () => vonNeumannEntropy
});
function withInt32Array(mod, arr, body) {
  const ptr = mod._malloc(arr.length * 4);
  try {
    const off = ptr >>> 2;
    for (let i = 0; i < arr.length; i++) mod.HEAP32[off + i] = arr[i] | 0;
    return body(ptr, arr.length);
  } finally {
    mod._free(ptr);
  }
}
function modAndPtr2(state) {
  const mod = state._internal_module();
  const ptr = state._internal_state_pointer();
  return { mod, ptr };
}
function vonNeumannEntropy(state, qubitsB) {
  const { mod, ptr } = modAndPtr2(state);
  return withInt32Array(
    mod,
    qubitsB,
    (qPtr, n) => mod._entanglement_entropy_bipartition(ptr, qPtr, n)
  );
}
function mutualInformation(state, qubitsA, qubitsB) {
  const { mod, ptr } = modAndPtr2(state);
  return withInt32Array(
    mod,
    qubitsA,
    (aPtr, na) => withInt32Array(
      mod,
      qubitsB,
      (bPtr, nb) => mod._entanglement_mutual_information(
        ptr,
        aPtr,
        na,
        bPtr,
        nb
      )
    )
  );
}
function concurrence2Qubit(state) {
  const { mod, ptr } = modAndPtr2(state);
  return mod._entanglement_concurrence_2qubit(ptr);
}
function negativity2Qubit(state) {
  const { mod, ptr } = modAndPtr2(state);
  return mod._entanglement_negativity_2qubit(ptr);
}

// src/circuit.ts
var Circuit = class _Circuit {
  /**
   * Create a new circuit
   * @param numQubits Number of qubits in the circuit
   * @param name Optional name for the circuit
   */
  constructor(numQubits, name) {
    this._gates = [];
    if (numQubits < 1 || numQubits > 30) {
      throw new Error("numQubits must be between 1 and 30");
    }
    this._numQubits = numQubits;
    this._name = name;
  }
  // =========================================================================
  // Properties
  // =========================================================================
  /**
   * Number of qubits in the circuit
   */
  get numQubits() {
    return this._numQubits;
  }
  /**
   * Circuit name
   */
  get name() {
    return this._name;
  }
  /**
   * Get all gates in the circuit
   */
  get gates() {
    return this._gates;
  }
  /**
   * Number of gates in the circuit
   */
  get length() {
    return this._gates.length;
  }
  // =========================================================================
  // Single-Qubit Gates
  // =========================================================================
  /**
   * Hadamard gate
   */
  h(qubit) {
    this.validateQubit(qubit);
    this._gates.push({ type: "h", qubit });
    return this;
  }
  /**
   * Pauli-X gate (NOT)
   */
  x(qubit) {
    this.validateQubit(qubit);
    this._gates.push({ type: "x", qubit });
    return this;
  }
  /**
   * Pauli-Y gate
   */
  y(qubit) {
    this.validateQubit(qubit);
    this._gates.push({ type: "y", qubit });
    return this;
  }
  /**
   * Pauli-Z gate
   */
  z(qubit) {
    this.validateQubit(qubit);
    this._gates.push({ type: "z", qubit });
    return this;
  }
  /**
   * S gate (sqrt Z)
   */
  s(qubit) {
    this.validateQubit(qubit);
    this._gates.push({ type: "s", qubit });
    return this;
  }
  /**
   * S-dagger gate
   */
  sdg(qubit) {
    this.validateQubit(qubit);
    this._gates.push({ type: "sdg", qubit });
    return this;
  }
  /**
   * T gate (sqrt S)
   */
  t(qubit) {
    this.validateQubit(qubit);
    this._gates.push({ type: "t", qubit });
    return this;
  }
  /**
   * T-dagger gate
   */
  tdg(qubit) {
    this.validateQubit(qubit);
    this._gates.push({ type: "tdg", qubit });
    return this;
  }
  // =========================================================================
  // Parameterized Single-Qubit Gates
  // =========================================================================
  /**
   * Rotation around X-axis
   */
  rx(qubit, angle) {
    this.validateQubit(qubit);
    this.validateFiniteAngle("rx", angle);
    this._gates.push({ type: "rx", qubit, params: [angle] });
    return this;
  }
  /**
   * Rotation around Y-axis
   */
  ry(qubit, angle) {
    this.validateQubit(qubit);
    this.validateFiniteAngle("ry", angle);
    this._gates.push({ type: "ry", qubit, params: [angle] });
    return this;
  }
  /**
   * Rotation around Z-axis
   */
  rz(qubit, angle) {
    this.validateQubit(qubit);
    this.validateFiniteAngle("rz", angle);
    this._gates.push({ type: "rz", qubit, params: [angle] });
    return this;
  }
  /**
   * Phase gate P(angle)
   */
  phase(qubit, angle) {
    this.validateQubit(qubit);
    this.validateFiniteAngle("phase", angle);
    this._gates.push({ type: "phase", qubit, params: [angle] });
    return this;
  }
  /**
   * General single-qubit unitary U3(theta, phi, lambda)
   */
  u3(qubit, theta, phi, lambda) {
    this.validateQubit(qubit);
    this.validateFiniteAngle("u3(theta)", theta);
    this.validateFiniteAngle("u3(phi)", phi);
    this.validateFiniteAngle("u3(lambda)", lambda);
    this._gates.push({ type: "u3", qubit, params: [theta, phi, lambda] });
    return this;
  }
  // =========================================================================
  // Two-Qubit Gates
  // =========================================================================
  /**
   * Controlled-NOT gate
   */
  cnot(control, target) {
    this.validateQubit(control);
    this.validateQubit(target);
    this.validateDifferent(control, target);
    this._gates.push({ type: "cnot", control, target });
    return this;
  }
  /**
   * Alias for CNOT
   */
  cx(control, target) {
    return this.cnot(control, target);
  }
  /**
   * Controlled-Z gate
   */
  cz(control, target) {
    this.validateQubit(control);
    this.validateQubit(target);
    this.validateDifferent(control, target);
    this._gates.push({ type: "cz", control, target });
    return this;
  }
  /**
   * Controlled-Y gate
   */
  cy(control, target) {
    this.validateQubit(control);
    this.validateQubit(target);
    this.validateDifferent(control, target);
    this._gates.push({ type: "cy", control, target });
    return this;
  }
  /**
   * SWAP gate
   */
  swap(qubit1, qubit2) {
    this.validateQubit(qubit1);
    this.validateQubit(qubit2);
    this._gates.push({ type: "swap", control: qubit1, target: qubit2 });
    return this;
  }
  /**
   * Controlled phase gate
   */
  cphase(control, target, angle) {
    this.validateQubit(control);
    this.validateQubit(target);
    this.validateDifferent(control, target);
    this.validateFiniteAngle("cphase", angle);
    this._gates.push({ type: "cphase", control, target, param: angle });
    return this;
  }
  /**
   * Controlled Rx gate
   */
  crx(control, target, angle) {
    this.validateQubit(control);
    this.validateQubit(target);
    this.validateDifferent(control, target);
    this.validateFiniteAngle("crx", angle);
    this._gates.push({ type: "crx", control, target, param: angle });
    return this;
  }
  /**
   * Controlled Ry gate
   */
  cry(control, target, angle) {
    this.validateQubit(control);
    this.validateQubit(target);
    this.validateDifferent(control, target);
    this.validateFiniteAngle("cry", angle);
    this._gates.push({ type: "cry", control, target, param: angle });
    return this;
  }
  /**
   * Controlled Rz gate
   */
  crz(control, target, angle) {
    this.validateQubit(control);
    this.validateQubit(target);
    this.validateDifferent(control, target);
    this.validateFiniteAngle("crz", angle);
    this._gates.push({ type: "crz", control, target, param: angle });
    return this;
  }
  // =========================================================================
  // Three-Qubit Gates
  // =========================================================================
  /**
   * Toffoli gate (CCNOT)
   */
  toffoli(control1, control2, target) {
    this.validateQubit(control1);
    this.validateQubit(control2);
    this.validateQubit(target);
    this.validateAllDifferent([control1, control2, target]);
    this._gates.push({ type: "toffoli", qubits: [control1, control2, target] });
    return this;
  }
  /**
   * Alias for Toffoli
   */
  ccx(control1, control2, target) {
    return this.toffoli(control1, control2, target);
  }
  /**
   * Fredkin gate (CSWAP)
   */
  fredkin(control, target1, target2) {
    this.validateQubit(control);
    this.validateQubit(target1);
    this.validateQubit(target2);
    this.validateAllDifferent([control, target1, target2]);
    this._gates.push({ type: "fredkin", qubits: [control, target1, target2] });
    return this;
  }
  /**
   * Alias for Fredkin
   */
  cswap(control, target1, target2) {
    return this.fredkin(control, target1, target2);
  }
  // =========================================================================
  // Multi-Qubit Gates
  // =========================================================================
  /**
   * Quantum Fourier Transform
   */
  qft(qubits) {
    for (const q of qubits) {
      this.validateQubit(q);
    }
    this._gates.push({ type: "qft", qubits: [...qubits] });
    return this;
  }
  /**
   * Inverse Quantum Fourier Transform
   */
  iqft(qubits) {
    for (const q of qubits) {
      this.validateQubit(q);
    }
    this._gates.push({ type: "iqft", qubits: [...qubits] });
    return this;
  }
  // =========================================================================
  // Special Operations
  // =========================================================================
  /**
   * Add a barrier (for visualization, no effect on state)
   */
  barrier(qubits) {
    const qs = qubits ?? Array.from({ length: this._numQubits }, (_, i) => i);
    for (const q of qs) {
      this.validateQubit(q);
    }
    this._gates.push({ type: "barrier", qubits: qs });
    return this;
  }
  /**
   * Measure a qubit
   */
  measure(qubit, classicalBit) {
    this.validateQubit(qubit);
    this._gates.push({ type: "measure", qubit, classicalBit });
    return this;
  }
  /**
   * Measure all qubits
   */
  measureAll() {
    for (let i = 0; i < this._numQubits; i++) {
      this._gates.push({ type: "measure", qubit: i, classicalBit: i });
    }
    return this;
  }
  // =========================================================================
  // Circuit Composition
  // =========================================================================
  /**
   * Append another circuit to this one
   * @param other Circuit to append
   * @param offset Qubit offset for the appended circuit
   */
  append(other, offset = 0) {
    if (offset + other.numQubits > this._numQubits) {
      throw new Error(
        `Cannot append ${other.numQubits}-qubit circuit at offset ${offset} to ${this._numQubits}-qubit circuit`
      );
    }
    for (const gate of other._gates) {
      this._gates.push(this.offsetGate(gate, offset));
    }
    return this;
  }
  /**
   * Repeat the circuit n times
   */
  repeat(n) {
    if (n < 1) {
      throw new Error("Repeat count must be at least 1");
    }
    const originalGates = [...this._gates];
    for (let i = 1; i < n; i++) {
      this._gates.push(...originalGates.map((g) => ({ ...g })));
    }
    return this;
  }
  /**
   * Create inverse (dagger) of the circuit
   */
  inverse() {
    const inverse = new _Circuit(this._numQubits, `${this._name ?? "circuit"}\u2020`);
    for (let i = this._gates.length - 1; i >= 0; i--) {
      const gate = this._gates[i];
      inverse._gates.push(this.invertGate(gate));
    }
    return inverse;
  }
  // =========================================================================
  // Application
  // =========================================================================
  /**
   * Apply this circuit to a quantum state
   */
  apply(state) {
    if (state.numQubits !== this._numQubits) {
      throw new Error(
        `Circuit has ${this._numQubits} qubits but state has ${state.numQubits}`
      );
    }
    for (const gate of this._gates) {
      this.applyGate(state, gate);
    }
    return state;
  }
  // =========================================================================
  // Statistics
  // =========================================================================
  /**
   * Get circuit statistics
   */
  getStats() {
    const gateBreakdown = {};
    let singleQubitGates = 0;
    let twoQubitGates = 0;
    let threeQubitGates = 0;
    let measurements = 0;
    for (const gate of this._gates) {
      gateBreakdown[gate.type] = (gateBreakdown[gate.type] || 0) + 1;
      if (gate.type === "measure") {
        measurements++;
      } else if (gate.type === "barrier") {
      } else if (this.isSingleQubitGate(gate)) {
        singleQubitGates++;
      } else if (this.isTwoQubitGate(gate)) {
        twoQubitGates++;
      } else if (this.isThreeQubitGate(gate)) {
        threeQubitGates++;
      }
    }
    return {
      numQubits: this._numQubits,
      depth: this.calculateDepth(),
      totalGates: singleQubitGates + twoQubitGates + threeQubitGates + measurements,
      singleQubitGates,
      twoQubitGates,
      threeQubitGates,
      measurements,
      gateBreakdown
    };
  }
  /**
   * Calculate circuit depth
   */
  calculateDepth() {
    const qubitDepths = new Array(this._numQubits).fill(0);
    for (const gate of this._gates) {
      if (gate.type === "barrier" || gate.type === "measure") continue;
      const qubits = this.getGateQubits(gate);
      const maxDepth = Math.max(...qubits.map((q) => qubitDepths[q]));
      for (const q of qubits) {
        qubitDepths[q] = maxDepth + 1;
      }
    }
    return Math.max(...qubitDepths);
  }
  // =========================================================================
  // Serialization
  // =========================================================================
  /**
   * Convert circuit to JSON
   */
  toJSON() {
    return {
      numQubits: this._numQubits,
      name: this._name,
      gates: this._gates
    };
  }
  /**
   * Create circuit from JSON
   */
  static fromJSON(json) {
    const circuit = new _Circuit(json.numQubits, json.name);
    circuit._gates = json.gates;
    return circuit;
  }
  /**
   * Convert to OpenQASM 2.0 string
   */
  toQASM() {
    const lines = [
      "OPENQASM 2.0;",
      'include "qelib1.inc";',
      `qreg q[${this._numQubits}];`,
      `creg c[${this._numQubits}];`,
      ""
    ];
    for (const gate of this._gates) {
      lines.push(this.gateToQASM(gate));
    }
    return lines.join("\n");
  }
  // =========================================================================
  // Private Helpers
  // =========================================================================
  validateQubit(qubit) {
    if (qubit < 0 || qubit >= this._numQubits) {
      throw new Error(
        `Qubit ${qubit} out of range [0, ${this._numQubits - 1}]`
      );
    }
  }
  validateDifferent(q1, q2) {
    if (q1 === q2) {
      throw new Error("Control and target must be different qubits");
    }
  }
  validateAllDifferent(qubits) {
    const unique = new Set(qubits);
    if (unique.size !== qubits.length) {
      throw new Error("All qubits must be different");
    }
  }
  validateFiniteAngle(gateName, angle) {
    if (!Number.isFinite(angle)) {
      throw new RangeError(`Gate ${gateName} angle must be a finite number, got ${angle}`);
    }
  }
  isSingleQubitGate(gate) {
    return "qubit" in gate && !("control" in gate) && gate.type !== "measure";
  }
  isTwoQubitGate(gate) {
    return "control" in gate && "target" in gate;
  }
  isThreeQubitGate(gate) {
    return "qubits" in gate && Array.isArray(gate.qubits) && gate.qubits.length === 3 && (gate.type === "toffoli" || gate.type === "ccx" || gate.type === "fredkin" || gate.type === "cswap");
  }
  getGateQubits(gate) {
    if ("qubit" in gate) {
      return [gate.qubit];
    }
    if ("control" in gate && "target" in gate) {
      return [gate.control, gate.target];
    }
    if ("qubits" in gate) {
      return gate.qubits;
    }
    return [];
  }
  offsetGate(gate, offset) {
    if ("qubit" in gate) {
      return { ...gate, qubit: gate.qubit + offset };
    }
    if ("control" in gate && "target" in gate) {
      return {
        ...gate,
        control: gate.control + offset,
        target: gate.target + offset
      };
    }
    if ("qubits" in gate) {
      const offsetQubits = gate.qubits.map((q) => q + offset);
      return { ...gate, qubits: offsetQubits };
    }
    return gate;
  }
  invertGate(gate) {
    switch (gate.type) {
      case "s":
        return { ...gate, type: "sdg" };
      case "sdg":
        return { ...gate, type: "s" };
      case "t":
        return { ...gate, type: "tdg" };
      case "tdg":
        return { ...gate, type: "t" };
      case "rx":
      case "ry":
      case "rz":
      case "phase":
        return {
          ...gate,
          params: [gate.params[0] * -1]
        };
      case "u3": {
        const [theta, phi, lambda] = gate.params;
        return {
          ...gate,
          params: [-theta, -lambda, -phi]
        };
      }
      case "cphase":
      case "crx":
      case "cry":
      case "crz":
        return {
          ...gate,
          param: -gate.param
        };
      default:
        return { ...gate };
    }
  }
  applyGate(state, gate) {
    switch (gate.type) {
      // Single-qubit gates
      case "h":
        state.h(gate.qubit);
        break;
      case "x":
        state.x(gate.qubit);
        break;
      case "y":
        state.y(gate.qubit);
        break;
      case "z":
        state.z(gate.qubit);
        break;
      case "s":
        state.s(gate.qubit);
        break;
      case "sdg":
        state.sdg(gate.qubit);
        break;
      case "t":
        state.t(gate.qubit);
        break;
      case "tdg":
        state.tdg(gate.qubit);
        break;
      // Parameterized single-qubit gates
      case "rx":
        state.rx(
          gate.qubit,
          gate.params[0]
        );
        break;
      case "ry":
        state.ry(
          gate.qubit,
          gate.params[0]
        );
        break;
      case "rz":
        state.rz(
          gate.qubit,
          gate.params[0]
        );
        break;
      case "phase":
        state.phase(
          gate.qubit,
          gate.params[0]
        );
        break;
      case "u3": {
        const p = gate.params;
        state.u3(gate.qubit, p[0], p[1], p[2]);
        break;
      }
      // Two-qubit gates
      case "cnot":
      case "cx":
        state.cnot(
          gate.control,
          gate.target
        );
        break;
      case "cz":
        state.cz(gate.control, gate.target);
        break;
      case "cy":
        state.cy(gate.control, gate.target);
        break;
      case "swap":
        state.swap(
          gate.control,
          gate.target
        );
        break;
      case "cphase":
        state.cphase(
          gate.control,
          gate.target,
          gate.param
        );
        break;
      case "crx":
        state.crx(
          gate.control,
          gate.target,
          gate.param
        );
        break;
      case "cry":
        state.cry(
          gate.control,
          gate.target,
          gate.param
        );
        break;
      case "crz":
        state.crz(
          gate.control,
          gate.target,
          gate.param
        );
        break;
      // Three-qubit gates
      case "toffoli":
      case "ccx": {
        const [c1, c2, t] = gate.qubits;
        state.toffoli(c1, c2, t);
        break;
      }
      case "fredkin":
      case "cswap": {
        const [c, t1, t2] = gate.qubits;
        state.fredkin(c, t1, t2);
        break;
      }
      // Multi-qubit gates
      case "qft":
        state.qft(gate.qubits);
        break;
      case "iqft":
        state.iqft(gate.qubits);
        break;
      // Measurement
      case "measure":
        state.measure(gate.qubit);
        break;
      // Barrier - no-op
      case "barrier":
        break;
    }
  }
  gateToQASM(gate) {
    switch (gate.type) {
      case "h":
        return `h q[${gate.qubit}];`;
      case "x":
        return `x q[${gate.qubit}];`;
      case "y":
        return `y q[${gate.qubit}];`;
      case "z":
        return `z q[${gate.qubit}];`;
      case "s":
        return `s q[${gate.qubit}];`;
      case "sdg":
        return `sdg q[${gate.qubit}];`;
      case "t":
        return `t q[${gate.qubit}];`;
      case "tdg":
        return `tdg q[${gate.qubit}];`;
      case "rx":
        return `rx(${gate.params[0]}) q[${gate.qubit}];`;
      case "ry":
        return `ry(${gate.params[0]}) q[${gate.qubit}];`;
      case "rz":
        return `rz(${gate.params[0]}) q[${gate.qubit}];`;
      case "phase":
        return `u1(${gate.params[0]}) q[${gate.qubit}];`;
      case "u3": {
        const p = gate.params;
        return `u3(${p[0]},${p[1]},${p[2]}) q[${gate.qubit}];`;
      }
      case "cnot":
      case "cx":
        return `cx q[${gate.control}],q[${gate.target}];`;
      case "cz":
        return `cz q[${gate.control}],q[${gate.target}];`;
      case "cy":
        return `cy q[${gate.control}],q[${gate.target}];`;
      case "swap":
        return `swap q[${gate.control}],q[${gate.target}];`;
      case "cphase":
        return `cu1(${gate.param}) q[${gate.control}],q[${gate.target}];`;
      case "crx":
        return `crx(${gate.param}) q[${gate.control}],q[${gate.target}];`;
      case "cry":
        return `cry(${gate.param}) q[${gate.control}],q[${gate.target}];`;
      case "crz":
        return `crz(${gate.param}) q[${gate.control}],q[${gate.target}];`;
      case "toffoli":
      case "ccx": {
        const [c1, c2, t] = gate.qubits;
        return `ccx q[${c1}],q[${c2}],q[${t}];`;
      }
      case "fredkin":
      case "cswap": {
        const [c, t1, t2] = gate.qubits;
        return `cswap q[${c}],q[${t1}],q[${t2}];`;
      }
      case "barrier": {
        const qs = gate.qubits.map((q) => `q[${q}]`).join(",");
        return `barrier ${qs};`;
      }
      case "measure": {
        const m = gate;
        const cbit = m.classicalBit ?? m.qubit;
        return `measure q[${m.qubit}] -> c[${cbit}];`;
      }
      default:
        return `// Unknown gate: ${gate.type}`;
    }
  }
};

// src/complex.ts
function complex(real, imag = 0) {
  return { real, imag };
}
var ZERO = { real: 0, imag: 0 };
var ONE = { real: 1, imag: 0 };
var I = { real: 0, imag: 1 };
function magnitude(c) {
  return Math.sqrt(c.real * c.real + c.imag * c.imag);
}
function magnitudeSquared(c) {
  return c.real * c.real + c.imag * c.imag;
}
function phase(c) {
  return Math.atan2(c.imag, c.real);
}
function conjugate(c) {
  return { real: c.real, imag: c.imag === 0 ? 0 : -c.imag };
}
function add(a, b) {
  return {
    real: a.real + b.real,
    imag: a.imag + b.imag
  };
}
function subtract(a, b) {
  return {
    real: a.real - b.real,
    imag: a.imag - b.imag
  };
}
function multiply(a, b) {
  return {
    real: a.real * b.real - a.imag * b.imag,
    imag: a.real * b.imag + a.imag * b.real
  };
}
function scale(c, s2) {
  return {
    real: c.real * s2,
    imag: c.imag * s2
  };
}
function divide(a, b) {
  const denom = b.real * b.real + b.imag * b.imag;
  if (denom === 0) {
    throw new Error("Division by zero");
  }
  return {
    real: (a.real * b.real + a.imag * b.imag) / denom,
    imag: (a.imag * b.real - a.real * b.imag) / denom
  };
}
function exp(theta) {
  return {
    real: Math.cos(theta),
    imag: Math.sin(theta)
  };
}
function fromPolar(r, theta) {
  return {
    real: r * Math.cos(theta),
    imag: r * Math.sin(theta)
  };
}
function toPolar(c) {
  return [magnitude(c), phase(c)];
}
function equals(a, b, tolerance = 1e-10) {
  return Math.abs(a.real - b.real) < tolerance && Math.abs(a.imag - b.imag) < tolerance;
}
function toString(c, precision = 4) {
  const r = c.real.toFixed(precision);
  const i = Math.abs(c.imag).toFixed(precision);
  const sign = c.imag >= 0 ? "+" : "-";
  return `${r} ${sign} ${i}i`;
}
function fromInterleaved(arr) {
  const result = [];
  for (let i = 0; i < arr.length; i += 2) {
    result.push({ real: arr[i], imag: arr[i + 1] });
  }
  return result;
}
function toInterleaved(complexArray) {
  const result = new Float64Array(complexArray.length * 2);
  for (let i = 0; i < complexArray.length; i++) {
    result[i * 2] = complexArray[i].real;
    result[i * 2 + 1] = complexArray[i].imag;
  }
  return result;
}
function innerProduct(a, b) {
  if (a.length !== b.length) {
    throw new Error("Vectors must have same length");
  }
  let result = ZERO;
  for (let i = 0; i < a.length; i++) {
    result = add(result, multiply(conjugate(a[i]), b[i]));
  }
  return result;
}
function norm(v) {
  let sum = 0;
  for (const c of v) {
    sum += magnitudeSquared(c);
  }
  return Math.sqrt(sum);
}
function normalize(v) {
  const n = norm(v);
  if (n === 0) {
    throw new Error("Cannot normalize zero vector");
  }
  return v.map((c) => scale(c, 1 / n));
}

// src/tensor-network.ts
var TensorNetworkState = class _TensorNetworkState {
  constructor(module, memory, ptr, numQubits) {
    this.disposed = false;
    this.module = module;
    this.memory = memory;
    this.ptr = ptr;
    this._numQubits = numQubits;
  }
  /**
   * Create from an existing native pointer (internal use).
   */
  static fromPointer(module, memory, ptr, numQubits) {
    return new _TensorNetworkState(module, memory, ptr, numQubits);
  }
  /**
   * Create |00..0> tensor-network state
   */
  static async create(options) {
    if (options.numQubits < 1) {
      throw new Error("numQubits must be >= 1");
    }
    const module = await getModule();
    const memory = new WasmMemory(module);
    const ptr = module._tn_mps_create_zero(options.numQubits, 0);
    if (!ptr) {
      throw new Error("tn_mps_create_zero failed");
    }
    return new _TensorNetworkState(module, memory, ptr, options.numQubits);
  }
  /**
   * Create from computational basis integer
   */
  static async fromBasis(numQubits, basisState) {
    const module = await getModule();
    const memory = new WasmMemory(module);
    const ptr = module._tn_mps_create_basis(numQubits, basisState, 0);
    if (!ptr) {
      throw new Error("tn_mps_create_basis failed");
    }
    return new _TensorNetworkState(module, memory, ptr, numQubits);
  }
  /**
   * Number of qubits
   */
  get numQubits() {
    return this._numQubits;
  }
  /**
   * Dispose the underlying MPS
   */
  dispose() {
    if (!this.disposed && this.ptr) {
      this.module._tn_mps_free(this.ptr);
      this.memory.freeAll();
      this.disposed = true;
    }
  }
  // =========================================================================
  // Gates (subset)
  // =========================================================================
  h(qubit) {
    this.checkQubit(qubit);
    this.module._tn_apply_h(this.ptr, qubit);
    return this;
  }
  x(qubit) {
    this.checkQubit(qubit);
    this.module._tn_apply_x(this.ptr, qubit);
    return this;
  }
  y(qubit) {
    this.checkQubit(qubit);
    this.module._tn_apply_y(this.ptr, qubit);
    return this;
  }
  z(qubit) {
    this.checkQubit(qubit);
    this.module._tn_apply_z(this.ptr, qubit);
    return this;
  }
  rx(qubit, theta) {
    this.checkQubit(qubit);
    this.module._tn_apply_rx(this.ptr, qubit, theta);
    return this;
  }
  ry(qubit, theta) {
    this.checkQubit(qubit);
    this.module._tn_apply_ry(this.ptr, qubit, theta);
    return this;
  }
  rz(qubit, theta) {
    this.checkQubit(qubit);
    this.module._tn_apply_rz(this.ptr, qubit, theta);
    return this;
  }
  cnot(control, target) {
    this.checkQubit(control);
    this.checkQubit(target);
    this.module._tn_apply_cnot(this.ptr, control, target);
    return this;
  }
  cz(control, target) {
    this.checkQubit(control);
    this.checkQubit(target);
    this.module._tn_apply_cz(this.ptr, control, target);
    return this;
  }
  swap(q1, q2) {
    this.checkQubit(q1);
    this.checkQubit(q2);
    this.module._tn_apply_swap(this.ptr, q1, q2);
    return this;
  }
  rzz(q1, q2, theta) {
    this.checkQubit(q1);
    this.checkQubit(q2);
    this.module._tn_apply_rzz(this.ptr, q1, q2, theta);
    return this;
  }
  /**
   * Normalize MPS
   */
  normalize() {
    this.module._tn_mps_normalize(this.ptr);
    return this;
  }
  // =========================================================================
  // Measurement / inspection
  // =========================================================================
  /**
   * Probability of bitstring (returns exact value without collapse)
   */
  bitstringProbability(bitstring) {
    return this.module._tn_measure_bitstring_probability(this.ptr, bitstring);
  }
  /**
   * Convert to full statevector (only feasible for small n)
   */
  toStateVector(maxQubits = 24) {
    if (this._numQubits > maxQubits) {
      throw new Error(`Refusing to materialize statevector for ${this._numQubits} qubits (max ${maxQubits})`);
    }
    const dim = 1 << this._numQubits;
    const outPtr = this.memory.allocComplexArray(dim);
    const rc = this.module._tn_mps_to_statevector(this.ptr, outPtr);
    if (rc !== 0) {
      this.memory.free(outPtr);
      throw new Error(`tn_mps_to_statevector failed with code ${rc}`);
    }
    const amps = this.memory.readComplexArray(outPtr, dim);
    this.memory.free(outPtr);
    return amps;
  }
  // =========================================================================
  // Internals
  // =========================================================================
  /** WASM pointer (internal use) */
  get pointer() {
    return this.ptr;
  }
  checkQubit(q) {
    if (q < 0 || q >= this._numQubits) {
      throw new Error(`Invalid qubit index ${q}`);
    }
  }
};
async function dmrgTFIMGroundState(options) {
  const module = await getModule();
  const memory = new WasmMemory(module);
  if (options.numSites < 2) {
    throw new Error("numSites must be >= 2");
  }
  const resultPtrPtr = memory.alloc(4);
  memory.writeInt32(resultPtrPtr, 0);
  const mpsPtr = module._dmrg_tfim_ground_state(options.numSites, options.g, 0, resultPtrPtr);
  if (!mpsPtr) {
    memory.free(resultPtrPtr);
    throw new Error("dmrg_tfim_ground_state failed (null MPS pointer)");
  }
  const tnState = TensorNetworkState.fromPointer(module, memory, mpsPtr, options.numSites);
  const resultStructPtr = memory.readPointer(resultPtrPtr);
  let energy;
  let variance;
  let numSweeps;
  let converged;
  if (resultStructPtr) {
    const base = resultStructPtr / 8;
    energy = module.HEAPF64[base + 0];
    variance = module.HEAPF64[base + 1];
    numSweeps = module.HEAP32[resultStructPtr + 16 >> 2];
    const convergedByte = module.HEAP8[resultStructPtr + 32];
    converged = !!convergedByte;
    module._dmrg_result_free(resultStructPtr);
  }
  memory.free(resultPtrPtr);
  return {
    state: tnState,
    energy,
    energyVariance: variance,
    numSweeps,
    converged
  };
}

// src/tdvp.ts
var EvolutionType = /* @__PURE__ */ ((EvolutionType2) => {
  EvolutionType2[EvolutionType2["RealTime"] = 0] = "RealTime";
  EvolutionType2[EvolutionType2["ImaginaryTime"] = 1] = "ImaginaryTime";
  return EvolutionType2;
})(EvolutionType || {});
var TdvpEngine = class _TdvpEngine {
  constructor(handle, mod, numBonds) {
    this.freed = false;
    this.handle = handle;
    this.mod = mod;
    this.nb = numBonds;
  }
  /** Build an adaptive-bond TDVP engine on a Heisenberg-XXZ chain
   *
   *   H = J * sum_i (X X + Y Y + Delta Z Z) - h * sum_i Z
   */
  static async createHeisenberg(opts) {
    return _TdvpEngine._build(opts, async (mod) => {
      const m = mod;
      return m._moonlab_tdvp_create_heisenberg(
        opts.numSites,
        opts.J ?? 1,
        opts.Delta ?? 1,
        opts.h ?? 0,
        opts.initialBondDim ?? 8,
        opts.maxBondDim ?? 32,
        opts.dt ?? 0.05,
        opts.evolution === 1 /* ImaginaryTime */ ? 1 : 0,
        opts.adaptiveTargetEntropy ?? 0
      );
    });
  }
  /** Build an adaptive-bond TDVP engine on a transverse-field Ising chain
   *
   *   H = -J * sum_i Z_i Z_{i+1} - h * sum_i X_i
   */
  static async createTfim(opts) {
    return _TdvpEngine._build(opts, async (mod) => {
      const m = mod;
      return m._moonlab_tdvp_create_tfim(
        opts.numSites,
        opts.J ?? 1,
        opts.h ?? 1,
        opts.initialBondDim ?? 8,
        opts.maxBondDim ?? 32,
        opts.dt ?? 0.05,
        opts.evolution === 1 /* ImaginaryTime */ ? 1 : 0,
        opts.adaptiveTargetEntropy ?? 0
      );
    });
  }
  /** Internal: shared construction path for both convenience builders. */
  static async _build(opts, spawn) {
    if (opts.numSites < 2) throw new Error("numSites must be >= 2");
    const mod = await getModule();
    const handle = await spawn(mod);
    if (!handle) throw new Error("moonlab_tdvp_create_* returned NULL");
    const numBonds = mod._moonlab_tdvp_num_bonds(handle);
    return new _TdvpEngine(handle, mod, numBonds);
  }
  /** Release the underlying WASM allocation.  Safe to call twice. */
  dispose() {
    if (this.freed) return;
    this.mod._moonlab_tdvp_engine_free(this.handle);
    this.freed = true;
  }
  /** Advance the engine by one TDVP step. */
  step() {
    const rc = this.mod._moonlab_tdvp_step(this.handle);
    if (rc !== 0) throw new Error(`moonlab_tdvp_step rc=${rc}`);
  }
  /** Advance until the engine's clock reaches @p targetTime. */
  evolveTo(targetTime) {
    const rc = this.mod._moonlab_tdvp_evolve_to(this.handle, targetTime);
    if (rc !== 0) throw new Error(`moonlab_tdvp_evolve_to rc=${rc}`);
  }
  /** Current accumulated evolution time. */
  get currentTime() {
    return this.mod._moonlab_tdvp_current_time(this.handle);
  }
  /** Current variational energy `<psi|H|psi>`. */
  get currentEnergy() {
    return this.mod._moonlab_tdvp_current_energy(this.handle);
  }
  /** Current MPS norm `<psi|psi>^{1/2}`. */
  get currentNorm() {
    return this.mod._moonlab_tdvp_current_norm(this.handle);
  }
  /** Peak bond dimension across the MPS factor. */
  get currentMaxBondDim() {
    return this.mod._moonlab_tdvp_current_max_bond_dim(this.handle);
  }
  /** Number of inter-site bonds (`numSites - 1`). */
  get numBonds() {
    return this.nb;
  }
  /** PID-selected chi for bond @p bond, or 0 when the adaptive
   *  controller is disabled. */
  bondChi(bond) {
    if (bond < 0 || bond >= this.nb) {
      throw new RangeError(`bond ${bond} out of [0, ${this.nb})`);
    }
    return this.mod._moonlab_tdvp_bond_chi(this.handle, bond);
  }
  /** Number of steps recorded in the engine's history. */
  get historyNumSteps() {
    return this.mod._moonlab_tdvp_history_num_steps(this.handle);
  }
  /** Read step @p step from the engine's history. */
  historyStep(step) {
    if (step < 0 || step >= this.historyNumSteps) {
      throw new RangeError(`step ${step} out of [0, ${this.historyNumSteps})`);
    }
    const m = this.mod;
    const tPtr = m._malloc(8);
    const ePtr = m._malloc(8);
    const nPtr = m._malloc(8);
    try {
      const rc = m._moonlab_tdvp_history_get_step(
        this.handle,
        step,
        tPtr,
        ePtr,
        nPtr
      );
      if (rc !== 0) {
        throw new Error(`moonlab_tdvp_history_get_step rc=${rc}`);
      }
      return {
        time: m.HEAPF64[tPtr >> 3],
        energy: m.HEAPF64[ePtr >> 3],
        norm: m.HEAPF64[nPtr >> 3]
      };
    } finally {
      m._free(tPtr);
      m._free(ePtr);
      m._free(nPtr);
    }
  }
  /** Read the per-bond chi snapshot for step @p step.  Returns a
   *  fresh `Uint32Array` of length `numBonds`. */
  historyBondChi(step) {
    if (step < 0 || step >= this.historyNumSteps) {
      throw new RangeError(`step ${step} out of [0, ${this.historyNumSteps})`);
    }
    const m = this.mod;
    const bytes = this.nb * 4;
    const buf = m._malloc(bytes);
    try {
      const rc = m._moonlab_tdvp_history_get_bond_chi(
        this.handle,
        step,
        buf,
        this.nb
      );
      if (rc !== 0) {
        throw new Error(`moonlab_tdvp_history_get_bond_chi rc=${rc}`);
      }
      return new Uint32Array(m.HEAPU32.buffer, buf, this.nb).slice();
    } finally {
      m._free(buf);
    }
  }
};

// src/clifford.ts
var CliffordTableau = class _CliffordTableau {
  constructor(handle, mod, numQubits) {
    this.freed = false;
    this.handle = handle;
    this.mod = mod;
    this.nq = numQubits;
    const hi = BigInt(Math.floor(Math.random() * 4294967296));
    const lo = BigInt(Math.floor(Math.random() * 4294967296));
    this.rngState = hi << 32n ^ lo ^ 1n;
  }
  /** Allocate a fresh tableau in |0..0> on ``numQubits`` qubits. */
  static async create(numQubits) {
    if (numQubits < 1) {
      throw new RangeError(`numQubits must be >= 1, got ${numQubits}`);
    }
    const mod = await getModule();
    const h2 = mod._clifford_tableau_create(numQubits);
    if (!h2) throw new Error("clifford_tableau_create returned NULL");
    return new _CliffordTableau(h2, mod, numQubits);
  }
  /** Release the underlying WASM allocation. */
  dispose() {
    if (this.freed) return;
    this.mod._clifford_tableau_free(this.handle);
    this.freed = true;
  }
  /** Number of qubits the tableau was created for. */
  get numQubits() {
    return this.nq;
  }
  /** Override the splitmix64 RNG state used by ``measure`` /
   *  ``sampleAll``.  Both calls advance the state in place; this
   *  setter lets the caller pin it for reproducibility. */
  setRngSeed(seed) {
    this.rngState = seed === 0n ? 1n : seed;
    return this;
  }
  // ---- Single-qubit Clifford gates --------------------------------------
  h(q) {
    this._call1("clifford_h", q);
    return this;
  }
  s(q) {
    this._call1("clifford_s", q);
    return this;
  }
  sdag(q) {
    this._call1("clifford_s_dag", q);
    return this;
  }
  x(q) {
    this._call1("clifford_x", q);
    return this;
  }
  y(q) {
    this._call1("clifford_y", q);
    return this;
  }
  z(q) {
    this._call1("clifford_z", q);
    return this;
  }
  // ---- Two-qubit Clifford gates -----------------------------------------
  cnot(ctrl, tgt) {
    this._call2("clifford_cnot", ctrl, tgt);
    return this;
  }
  cz(a, b) {
    this._call2("clifford_cz", a, b);
    return this;
  }
  swap(a, b) {
    this._call2("clifford_swap", a, b);
    return this;
  }
  /** Z-basis measurement on qubit ``q``.  Mutates the tableau and
   *  advances the internal RNG state. */
  measure(q) {
    if (q < 0 || q >= this.nq) {
      throw new RangeError(`qubit ${q} out of [0, ${this.nq})`);
    }
    const m = this.mod;
    const rngPtr = m._malloc(8);
    const outPtr = m._malloc(4);
    const kindPtr = m._malloc(4);
    try {
      const idx32 = rngPtr >> 2;
      m.HEAPU32[idx32] = Number(this.rngState & 0xffffffffn);
      m.HEAPU32[idx32 + 1] = Number(this.rngState >> 32n & 0xffffffffn);
      const rc = m._clifford_measure(
        this.handle,
        q,
        rngPtr,
        outPtr,
        kindPtr
      );
      if (rc !== 0) {
        throw new Error(`clifford_measure rc=${rc}`);
      }
      const lo = BigInt(m.HEAPU32[idx32]);
      const hi = BigInt(m.HEAPU32[idx32 + 1]);
      this.rngState = hi << 32n | lo;
      const outcomeRaw = m.HEAP32[outPtr >> 2];
      const kindRaw = m.HEAP32[kindPtr >> 2];
      return {
        outcome: outcomeRaw === 0 ? 0 : 1,
        outcomeKind: kindRaw === 0 ? "deterministic" : "random"
      };
    } finally {
      m._free(rngPtr);
      m._free(outPtr);
      m._free(kindPtr);
    }
  }
  /** Draw an n-bit computational-basis sample.  Mutates the
   *  tableau and advances the RNG state.  Caps at 64 qubits because
   *  the C entry point returns a single ``uint64_t``. */
  sampleAll() {
    if (this.nq > 64) {
      throw new RangeError(
        `sampleAll() supports up to 64 qubits; got ${this.nq}.  Use measure(q) in a loop for wider tableaus.`
      );
    }
    const m = this.mod;
    const rngPtr = m._malloc(8);
    const resultPtr = m._malloc(8);
    try {
      const rngIdx = rngPtr >> 2;
      m.HEAPU32[rngIdx] = Number(this.rngState & 0xffffffffn);
      m.HEAPU32[rngIdx + 1] = Number(this.rngState >> 32n & 0xffffffffn);
      const rc = m._clifford_sample_all(this.handle, rngPtr, resultPtr);
      if (rc !== 0) {
        throw new Error(`clifford_sample_all rc=${rc}`);
      }
      const rngLo = BigInt(m.HEAPU32[rngIdx]);
      const rngHi = BigInt(m.HEAPU32[rngIdx + 1]);
      this.rngState = rngHi << 32n | rngLo;
      const resIdx = resultPtr >> 2;
      const lo = BigInt(m.HEAPU32[resIdx]);
      const hi = BigInt(m.HEAPU32[resIdx + 1]);
      return { bits: hi << 32n | lo };
    } finally {
      m._free(rngPtr);
      m._free(resultPtr);
    }
  }
  // ---- Internal helpers --------------------------------------------------
  _call1(fnName, q) {
    if (q < 0 || q >= this.nq) {
      throw new RangeError(`qubit ${q} out of [0, ${this.nq})`);
    }
    const m = this.mod;
    const rc = m[`_${fnName}`](this.handle, q);
    if (rc !== 0) throw new Error(`${fnName}(${q}) rc=${rc}`);
  }
  _call2(fnName, a, b) {
    if (a < 0 || a >= this.nq || b < 0 || b >= this.nq) {
      throw new RangeError(`qubits ${a},${b} out of [0, ${this.nq})`);
    }
    const m = this.mod;
    const rc = m[`_${fnName}`](this.handle, a, b);
    if (rc !== 0) throw new Error(`${fnName}(${a},${b}) rc=${rc}`);
  }
};

// src/fusion.ts
var FusedCircuit = class _FusedCircuit {
  constructor(handle, mod, numQubits) {
    this.freed = false;
    this.handle = handle;
    this.mod = mod;
    this.nq = numQubits;
  }
  /** Allocate an empty fusion circuit on ``numQubits`` qubits. */
  static async create(numQubits) {
    if (numQubits < 1) {
      throw new RangeError(`numQubits must be >= 1, got ${numQubits}`);
    }
    const mod = await getModule();
    const h2 = mod._fuse_circuit_create(numQubits);
    if (!h2) throw new Error("fuse_circuit_create returned NULL");
    return new _FusedCircuit(h2, mod, numQubits);
  }
  /** Release the underlying WASM allocation. */
  dispose() {
    if (this.freed) return;
    this.mod._fuse_circuit_free(this.handle);
    this.freed = true;
  }
  /** Number of qubits the circuit was created for. */
  get numQubits() {
    return this.nq;
  }
  /** Number of symbolic gates currently in the circuit. */
  get length() {
    return this.mod._fuse_circuit_len(this.handle);
  }
  // ---- Single-qubit gates (fluent) --------------------------------------
  h(q) {
    this._call1("fuse_append_h", q);
    return this;
  }
  x(q) {
    this._call1("fuse_append_x", q);
    return this;
  }
  y(q) {
    this._call1("fuse_append_y", q);
    return this;
  }
  z(q) {
    this._call1("fuse_append_z", q);
    return this;
  }
  s(q) {
    this._call1("fuse_append_s", q);
    return this;
  }
  sdg(q) {
    this._call1("fuse_append_sdg", q);
    return this;
  }
  t(q) {
    this._call1("fuse_append_t", q);
    return this;
  }
  tdg(q) {
    this._call1("fuse_append_tdg", q);
    return this;
  }
  phase(q, theta) {
    this._call1p("fuse_append_phase", q, theta);
    return this;
  }
  rx(q, theta) {
    this._call1p("fuse_append_rx", q, theta);
    return this;
  }
  ry(q, theta) {
    this._call1p("fuse_append_ry", q, theta);
    return this;
  }
  rz(q, theta) {
    this._call1p("fuse_append_rz", q, theta);
    return this;
  }
  u3(q, theta, phi, lambda) {
    this._guard1(q);
    const rc = this.mod._fuse_append_u3(this.handle, q, theta, phi, lambda);
    if (rc !== 0) throw new Error(`fuse_append_u3 rc=${rc}`);
    return this;
  }
  // ---- Two-qubit gates (fluent) -----------------------------------------
  cnot(ctrl, tgt) {
    this._call2("fuse_append_cnot", ctrl, tgt);
    return this;
  }
  cz(ctrl, tgt) {
    this._call2("fuse_append_cz", ctrl, tgt);
    return this;
  }
  cy(ctrl, tgt) {
    this._call2("fuse_append_cy", ctrl, tgt);
    return this;
  }
  swap(a, b) {
    this._call2("fuse_append_swap", a, b);
    return this;
  }
  cphase(ctrl, tgt, theta) {
    this._call2p("fuse_append_cphase", ctrl, tgt, theta);
    return this;
  }
  crx(ctrl, tgt, theta) {
    this._call2p("fuse_append_crx", ctrl, tgt, theta);
    return this;
  }
  cry(ctrl, tgt, theta) {
    this._call2p("fuse_append_cry", ctrl, tgt, theta);
    return this;
  }
  crz(ctrl, tgt, theta) {
    this._call2p("fuse_append_crz", ctrl, tgt, theta);
    return this;
  }
  // ---- Compile + execute -------------------------------------------------
  /** Run the run-length single-qubit fuser.  Returns an owned new
   *  {@link FusedCircuit} (caller must `dispose()`) plus a
   *  {@link FuseStats} summary. */
  compile() {
    const STATS_BYTES = 12;
    const statsPtr = this.mod._malloc(STATS_BYTES);
    try {
      const h2 = this.mod._fuse_compile(this.handle, statsPtr);
      if (!h2) throw new Error("fuse_compile returned NULL");
      const idx = statsPtr >> 2;
      const stats = {
        originalGates: this.mod.HEAPU32[idx],
        fusedGates: this.mod.HEAPU32[idx + 1],
        mergesApplied: this.mod.HEAPU32[idx + 2]
      };
      return { fused: new _FusedCircuit(h2, this.mod, this.nq), stats };
    } finally {
      this.mod._free(statsPtr);
    }
  }
  /** Apply this circuit to ``state`` in place.  Works on both fused
   *  and unfused circuits. */
  execute(state) {
    const statePtr = state._internal_state_pointer();
    const rc = this.mod._fuse_execute(this.handle, statePtr);
    if (rc !== 0) throw new Error(`fuse_execute rc=${rc}`);
  }
  // ---- Internal helpers --------------------------------------------------
  _guard1(q) {
    if (this.freed) throw new Error("FusedCircuit is disposed");
    if (q < 0 || q >= this.nq) {
      throw new RangeError(`qubit ${q} out of [0, ${this.nq})`);
    }
  }
  _guard2(a, b) {
    if (this.freed) throw new Error("FusedCircuit is disposed");
    if (a < 0 || a >= this.nq || b < 0 || b >= this.nq) {
      throw new RangeError(`qubits ${a},${b} out of [0, ${this.nq})`);
    }
  }
  _call1(fnName, q) {
    this._guard1(q);
    const rc = this.mod[`_${fnName}`](this.handle, q);
    if (rc !== 0) throw new Error(`${fnName}(${q}) rc=${rc}`);
  }
  _call1p(fnName, q, theta) {
    this._guard1(q);
    const rc = this.mod[`_${fnName}`](this.handle, q, theta);
    if (rc !== 0) throw new Error(`${fnName}(${q},${theta}) rc=${rc}`);
  }
  _call2(fnName, a, b) {
    this._guard2(a, b);
    const rc = this.mod[`_${fnName}`](this.handle, a, b);
    if (rc !== 0) throw new Error(`${fnName}(${a},${b}) rc=${rc}`);
  }
  _call2p(fnName, a, b, theta) {
    this._guard2(a, b);
    const rc = this.mod[`_${fnName}`](this.handle, a, b, theta);
    if (rc !== 0) throw new Error(`${fnName}(${a},${b},${theta}) rc=${rc}`);
  }
};

// src/mpdo.ts
var PauliCode = /* @__PURE__ */ ((PauliCode2) => {
  PauliCode2[PauliCode2["I"] = 0] = "I";
  PauliCode2[PauliCode2["X"] = 1] = "X";
  PauliCode2[PauliCode2["Y"] = 2] = "Y";
  PauliCode2[PauliCode2["Z"] = 3] = "Z";
  return PauliCode2;
})(PauliCode || {});
var Mpdo = class _Mpdo {
  constructor(handle, mod, numQubits, maxBondDim) {
    this.freed = false;
    this.handle = handle;
    this.mod = mod;
    this.nq = numQubits;
    this.chiMax = maxBondDim;
  }
  /** Allocate a product-state MPDO on ``numQubits`` qubits with
   *  bond-dimension cap ``maxBondDim``.  The initial state is
   *  `|0...0> <0...0|`. */
  static async create(numQubits, maxBondDim) {
    if (numQubits < 1) {
      throw new RangeError(`numQubits must be >= 1, got ${numQubits}`);
    }
    if (maxBondDim < 1) {
      throw new RangeError(`maxBondDim must be >= 1, got ${maxBondDim}`);
    }
    const mod = await getModule();
    const h2 = mod._moonlab_mpdo_create(numQubits, maxBondDim);
    if (!h2) throw new Error("moonlab_mpdo_create returned NULL");
    return new _Mpdo(h2, mod, numQubits, maxBondDim);
  }
  /** Release the underlying WASM allocation. */
  dispose() {
    if (this.freed) return;
    this.mod._moonlab_mpdo_free(this.handle);
    this.freed = true;
  }
  /** Deep copy of this MPDO.  Caller owns the returned handle. */
  clone() {
    this._guardLive();
    const h2 = this.mod._moonlab_mpdo_clone(this.handle);
    if (!h2) throw new Error("moonlab_mpdo_clone returned NULL");
    return new _Mpdo(h2, this.mod, this.nq, this.chiMax);
  }
  /** Number of qubits in the MPDO. */
  get numQubits() {
    return this.nq;
  }
  /** Bond-dimension cap configured at construction. */
  get maxBondDim() {
    return this.chiMax;
  }
  /** Current maximum bond dimension across all bonds.  Grows as
   *  channels are applied, capped by {@link maxBondDim}. */
  get currentBondDim() {
    this._guardLive();
    return this.mod._moonlab_mpdo_current_bond_dim(this.handle);
  }
  /** Trace of the density matrix, Tr(rho).  Should be 1 for a
   *  properly normalised state; deviations indicate truncation
   *  error. */
  trace() {
    this._guardLive();
    return this.mod._moonlab_mpdo_trace(this.handle);
  }
  // ---- Named single-qubit channels -------------------------------------
  /** Single-qubit depolarising channel,
   *  `rho |-> (1-p) rho + (p/3) (X rho X + Y rho Y + Z rho Z)`. */
  applyDepolarizing(qubit, probability) {
    this._guardQubit(qubit);
    this._check(
      this.mod._moonlab_mpdo_apply_depolarizing_1q(this.handle, qubit, probability),
      "apply_depolarizing_1q"
    );
    return this;
  }
  /** Amplitude damping (T1 relaxation) with parameter ``gamma``. */
  applyAmplitudeDamping(qubit, gamma) {
    this._guardQubit(qubit);
    this._check(
      this.mod._moonlab_mpdo_apply_amplitude_damping_1q(this.handle, qubit, gamma),
      "apply_amplitude_damping_1q"
    );
    return this;
  }
  /** Phase damping (pure dephasing) with parameter ``lambda``. */
  applyPhaseDamping(qubit, lambda) {
    this._guardQubit(qubit);
    this._check(
      this.mod._moonlab_mpdo_apply_phase_damping_1q(this.handle, qubit, lambda),
      "apply_phase_damping_1q"
    );
    return this;
  }
  /** Bit-flip channel `(1-p) I + p X`. */
  applyBitFlip(qubit, probability) {
    this._guardQubit(qubit);
    this._check(
      this.mod._moonlab_mpdo_apply_bit_flip_1q(this.handle, qubit, probability),
      "apply_bit_flip_1q"
    );
    return this;
  }
  /** Phase-flip channel `(1-p) I + p Z`. */
  applyPhaseFlip(qubit, probability) {
    this._guardQubit(qubit);
    this._check(
      this.mod._moonlab_mpdo_apply_phase_flip_1q(this.handle, qubit, probability),
      "apply_phase_flip_1q"
    );
    return this;
  }
  /** Bit-phase-flip channel `(1-p) I + p Y`. */
  applyBitPhaseFlip(qubit, probability) {
    this._guardQubit(qubit);
    this._check(
      this.mod._moonlab_mpdo_apply_bit_phase_flip_1q(this.handle, qubit, probability),
      "apply_bit_phase_flip_1q"
    );
    return this;
  }
  /** Apply an arbitrary single-qubit Kraus channel.  ``kraus`` is a
   *  flat row-major interleaved-complex array of length
   *  ``numKraus * 4 * 2`` (4 entries per 2x2 matrix, 2 doubles per
   *  complex). */
  applyKraus(qubit, kraus, numKraus) {
    this._guardQubit(qubit);
    if (kraus.length !== numKraus * 4 * 2) {
      throw new RangeError(
        `kraus.length=${kraus.length} mismatches numKraus * 4 * 2 = ${numKraus * 4 * 2}`
      );
    }
    const bytes = kraus.length * 8;
    const ptr = this.mod._malloc(bytes);
    try {
      const idx = ptr >> 3;
      for (let i = 0; i < kraus.length; i++) {
        this.mod.HEAPF64[idx + i] = kraus[i];
      }
      this._check(
        this.mod._moonlab_mpdo_apply_kraus_1q(this.handle, qubit, ptr, numKraus),
        "apply_kraus_1q"
      );
    } finally {
      this.mod._free(ptr);
    }
    return this;
  }
  // ---- Observables -----------------------------------------------------
  /** Single-site Pauli expectation `Tr(rho * P_q)` where ``P`` is
   *  one of `{I, X, Y, Z}` on qubit ``qubit`` and identity
   *  elsewhere. */
  expectPauli(qubit, pauli) {
    this._guardQubit(qubit);
    const outPtr = this.mod._malloc(8);
    try {
      this._check(
        this.mod._moonlab_mpdo_expect_pauli_1q(
          this.handle,
          qubit,
          pauli,
          outPtr
        ),
        "expect_pauli_1q"
      );
      return this.mod.HEAPF64[outPtr >> 3];
    } finally {
      this.mod._free(outPtr);
    }
  }
  // ---- Internal helpers ------------------------------------------------
  _guardLive() {
    if (this.freed) throw new Error("Mpdo is disposed");
  }
  _guardQubit(q) {
    this._guardLive();
    if (q < 0 || q >= this.nq) {
      throw new RangeError(`qubit ${q} out of [0, ${this.nq})`);
    }
  }
  _check(rc, fn) {
    if (rc !== 0) throw new Error(`moonlab_mpdo_${fn} rc=${rc}`);
  }
};

// src/ca-peps.ts
var CaPeps = class _CaPeps {
  constructor(handle, mod) {
    this.freed = false;
    this.handle = handle;
    this.mod = mod;
  }
  /** Allocate a CA-PEPS on `Lx x Ly` with per-bond chi cap
   *  `chiBond`.  Initial state `|0...0>` with `D = I`. */
  static async create(lx, ly, chiBond) {
    if (lx < 1 || ly < 1) {
      throw new RangeError(`lx=${lx}, ly=${ly}: both must be >= 1`);
    }
    if (chiBond < 1) {
      throw new RangeError(`chiBond must be >= 1, got ${chiBond}`);
    }
    const mod = await getModule();
    const h2 = mod._moonlab_ca_peps_create(lx, ly, chiBond);
    if (!h2) throw new Error("moonlab_ca_peps_create returned NULL");
    return new _CaPeps(h2, mod);
  }
  /** Release the underlying WASM allocation. */
  dispose() {
    if (this.freed) return;
    this.mod._moonlab_ca_peps_free(this.handle);
    this.freed = true;
  }
  /** Deep copy. */
  clone() {
    this._guardLive();
    const h2 = this.mod._moonlab_ca_peps_clone(this.handle);
    if (!h2) throw new Error("moonlab_ca_peps_clone returned NULL");
    return new _CaPeps(h2, this.mod);
  }
  get lx() {
    this._guardLive();
    return this.mod._moonlab_ca_peps_lx(this.handle);
  }
  get ly() {
    this._guardLive();
    return this.mod._moonlab_ca_peps_ly(this.handle);
  }
  get numQubits() {
    this._guardLive();
    return this.mod._moonlab_ca_peps_num_qubits(this.handle);
  }
  get maxBondDim() {
    this._guardLive();
    return this.mod._moonlab_ca_peps_max_bond_dim(this.handle);
  }
  get currentBondDim() {
    this._guardLive();
    return this.mod._moonlab_ca_peps_current_bond_dim(this.handle);
  }
  /** `<phi | phi>` of the physical factor; ~1 modulo truncation. */
  get norm() {
    this._guardLive();
    return this.mod._moonlab_ca_peps_norm(this.handle);
  }
  /** Maximum half-cut von Neumann entanglement entropy of `|phi>`
   *  across all bipartitions, in nats. */
  get maxHalfCutEntropy() {
    this._guardLive();
    return this.mod._moonlab_ca_peps_max_half_cut_entropy(this.handle);
  }
  normalize() {
    this._check(
      this.mod._moonlab_ca_peps_normalize(this.handle),
      "normalize"
    );
    return this;
  }
  // ---- Clifford gates ---------------------------------------------------
  h(q) {
    return this._call1("h", q);
  }
  s(q) {
    return this._call1("s", q);
  }
  sdag(q) {
    return this._call1("sdag", q);
  }
  x(q) {
    return this._call1("x", q);
  }
  y(q) {
    return this._call1("y", q);
  }
  z(q) {
    return this._call1("z", q);
  }
  cnot(control, target) {
    return this._call2("cnot", control, target);
  }
  cz(a, b) {
    return this._call2("cz", a, b);
  }
  // ---- Non-Clifford gates ----------------------------------------------
  rx(q, theta) {
    return this._call1p("rx", q, theta);
  }
  ry(q, theta) {
    return this._call1p("ry", q, theta);
  }
  rz(q, theta) {
    return this._call1p("rz", q, theta);
  }
  t(q) {
    return this._call1("t_gate", q);
  }
  tdg(q) {
    return this._call1("t_dagger", q);
  }
  phase(q, theta) {
    return this._call1p("phase", q, theta);
  }
  // ---- Observables -----------------------------------------------------
  /** Marginal `P(Z_q = +1)`. */
  probZ(q) {
    this._guardQubit(q);
    const out = this.mod._malloc(8);
    try {
      this._check(
        this.mod._moonlab_ca_peps_prob_z(this.handle, q, out),
        "prob_z"
      );
      return this.mod.HEAPF64[out >> 3];
    } finally {
      this.mod._free(out);
    }
  }
  /** `<psi | P | psi>` for an n-qubit Pauli string.  Entry per
   *  qubit is `PauliCode` (0=I, 1=X, 2=Y, 3=Z).  Length must equal
   *  `numQubits`.  Returns `[re, im]` of the complex expectation. */
  expectPauli(pauli) {
    this._guardLive();
    const n = this.numQubits;
    if (pauli.length !== n) {
      throw new RangeError(
        `pauli.length=${pauli.length} != numQubits=${n}`
      );
    }
    const pauliPtr = this.mod._malloc(n);
    const outPtr = this.mod._malloc(16);
    try {
      for (let i = 0; i < n; i++) {
        this.mod.HEAPU8[pauliPtr + i] = pauli[i];
      }
      this._check(
        this.mod._moonlab_ca_peps_expect_pauli(this.handle, pauliPtr, outPtr),
        "expect_pauli"
      );
      const idx = outPtr >> 3;
      return [this.mod.HEAPF64[idx], this.mod.HEAPF64[idx + 1]];
    } finally {
      this.mod._free(pauliPtr);
      this.mod._free(outPtr);
    }
  }
  /** `<psi | P_q | psi>` for a single-site Pauli on qubit `q`,
   *  identity elsewhere.  Returns the real part only (single-site
   *  Pauli expectations are real up to roundoff). */
  expectPauliSingle(q, pauli) {
    this._guardQubit(q);
    const n = this.numQubits;
    const ops = new Uint8Array(n);
    ops[q] = pauli;
    return this.expectPauli(ops)[0];
  }
  // ---- Internal helpers ------------------------------------------------
  _guardLive() {
    if (this.freed) throw new Error("CaPeps is disposed");
  }
  _guardQubit(q) {
    this._guardLive();
    const n = this.numQubits;
    if (q < 0 || q >= n) {
      throw new RangeError(`qubit ${q} out of [0, ${n})`);
    }
  }
  _call1(name, q) {
    this._guardQubit(q);
    const m = this.mod;
    this._check(m[`_moonlab_ca_peps_${name}`](this.handle, q), name);
    return this;
  }
  _call1p(name, q, theta) {
    this._guardQubit(q);
    const m = this.mod;
    this._check(m[`_moonlab_ca_peps_${name}`](this.handle, q, theta), name);
    return this;
  }
  _call2(name, a, b) {
    this._guardQubit(a);
    this._guardQubit(b);
    const m = this.mod;
    this._check(m[`_moonlab_ca_peps_${name}`](this.handle, a, b), name);
    return this;
  }
  _check(rc, fn) {
    if (rc !== 0) throw new Error(`moonlab_ca_peps_${fn} rc=${rc}`);
  }
};

// src/bell.ts
var BellState = /* @__PURE__ */ ((BellState2) => {
  BellState2[BellState2["PhiPlus"] = 0] = "PhiPlus";
  BellState2[BellState2["PhiMinus"] = 1] = "PhiMinus";
  BellState2[BellState2["PsiPlus"] = 2] = "PsiPlus";
  BellState2[BellState2["PsiMinus"] = 3] = "PsiMinus";
  return BellState2;
})(BellState || {});
function readBellResult(m, resultPtr) {
  const idx = resultPtr >> 3;
  const d = m.HEAPF64;
  const i32 = resultPtr >> 2;
  return {
    chshValue: d[idx + 0],
    correlationAB: d[idx + 1],
    correlationABprime: d[idx + 2],
    correlationAprimeB: d[idx + 3],
    correlationAprimeBprime: d[idx + 4],
    classicalBound: d[idx + 5],
    quantumBound: d[idx + 6],
    pValue: d[idx + 7],
    standardError: d[idx + 8],
    measurements: m.HEAP32[i32 + 18],
    // byte 72 / 4
    violatesClassical: m.HEAP32[i32 + 19] !== 0,
    confirmsQuantum: m.HEAP32[i32 + 20] !== 0,
    statisticallySignificant: m.HEAP32[i32 + 21] !== 0
  };
}
async function withEntropy(fn) {
  const m = await getModule();
  const entropy = m._quantum_entropy_ctx_create_hw();
  if (!entropy) throw new Error("quantum_entropy_ctx_create_hw returned NULL");
  try {
    return fn(m, entropy);
  } finally {
    m._quantum_entropy_ctx_destroy(entropy);
  }
}
async function createBellState(state, qubit1, qubit2, type) {
  const m = await getModule();
  const rc = m._create_bell_state(
    state._internal_state_pointer(),
    qubit1,
    qubit2,
    type
  );
  if (rc !== 0) throw new Error(`create_bell_state rc=${rc}`);
}
async function chshTest(state, qubitA, qubitB, numMeasurements2) {
  return withEntropy((m, entropy) => {
    const settingsPtr = m._malloc(32);
    const resultPtr = m._malloc(128);
    try {
      m._bell_get_optimal_settings(settingsPtr);
      m._bell_test_chsh(
        resultPtr,
        state._internal_state_pointer(),
        qubitA,
        qubitB,
        numMeasurements2,
        settingsPtr,
        entropy
      );
      return readBellResult(m, resultPtr);
    } finally {
      m._free(resultPtr);
      m._free(settingsPtr);
    }
  });
}
async function merminGhzTest(state, qubitA, qubitB, qubitC, numMeasurements2) {
  return withEntropy((m, entropy) => {
    const resultPtr = m._malloc(128);
    try {
      m._bell_test_mermin_ghz(
        resultPtr,
        state._internal_state_pointer(),
        qubitA,
        qubitB,
        qubitC,
        numMeasurements2,
        entropy
      );
      return readBellResult(m, resultPtr);
    } finally {
      m._free(resultPtr);
    }
  });
}
async function merminKlyshkoTest(state, numQubits, numMeasurements2) {
  return withEntropy((m, entropy) => {
    return m._bell_test_mermin_klyshko(
      state._internal_state_pointer(),
      numQubits,
      numMeasurements2,
      entropy
    );
  });
}

// src/grover.ts
async function groverOptimalIterations(numQubits) {
  const m = await getModule();
  return m._grover_optimal_iterations(numQubits);
}
async function groverSearch(state, markedState, numIterations) {
  const m = await getModule();
  const entropy = m._quantum_entropy_ctx_create_hw();
  if (!entropy) throw new Error("quantum_entropy_ctx_create_hw returned NULL");
  const configPtr = m._malloc(24);
  const resultPtr = m._malloc(40);
  try {
    const numQubits = state.numQubits;
    const useOptimal = numIterations === void 0 ? 1 : 0;
    const iters = numIterations ?? 0;
    m.HEAPU32[configPtr >> 2] = numQubits;
    m.HEAPU32[configPtr + 8 >> 2] = Number(markedState & 0xffffffffn);
    m.HEAPU32[configPtr + 12 >> 2] = Number(markedState >> 32n & 0xffffffffn);
    m.HEAPU32[configPtr + 16 >> 2] = iters;
    m.HEAP32[configPtr + 20 >> 2] = useOptimal;
    m._grover_search(resultPtr, state._internal_state_pointer(), configPtr, entropy);
    const foundLo = BigInt(m.HEAPU32[resultPtr >> 2]);
    const foundHi = BigInt(m.HEAPU32[resultPtr + 4 >> 2]);
    const foundState = foundHi << 32n | foundLo;
    const successProbability = m.HEAPF64[resultPtr + 8 >> 3];
    const oracleCalls = m.HEAPU32[resultPtr + 16 >> 2];
    const iterationsPerformed = m.HEAPU32[resultPtr + 20 >> 2];
    const fidelity = m.HEAPF64[resultPtr + 24 >> 3];
    const foundMarkedState = m.HEAP32[resultPtr + 32 >> 2] !== 0;
    return {
      foundState,
      successProbability,
      oracleCalls,
      iterationsPerformed,
      fidelity,
      foundMarkedState
    };
  } finally {
    m._free(resultPtr);
    m._free(configPtr);
    m._quantum_entropy_ctx_destroy(entropy);
  }
}

// src/vqe.ts
var OptimizerType = /* @__PURE__ */ ((OptimizerType2) => {
  OptimizerType2[OptimizerType2["Cobyla"] = 0] = "Cobyla";
  OptimizerType2[OptimizerType2["Lbfgs"] = 1] = "Lbfgs";
  OptimizerType2[OptimizerType2["Adam"] = 2] = "Adam";
  OptimizerType2[OptimizerType2["GradientDescent"] = 3] = "GradientDescent";
  OptimizerType2[OptimizerType2["Qng"] = 4] = "Qng";
  return OptimizerType2;
})(OptimizerType || {});
var OPTIMIZER_NAMES = {
  cobyla: 0 /* Cobyla */,
  lbfgs: 1 /* Lbfgs */,
  adam: 2 /* Adam */,
  gradient_descent: 3 /* GradientDescent */,
  "gradient-descent": 3 /* GradientDescent */,
  qng: 4 /* Qng */,
  natural_gradient: 4 /* Qng */,
  "natural-gradient": 4 /* Qng */
};
function resolveOptimizer(spec) {
  if (typeof spec === "number") return spec;
  const resolved2 = OPTIMIZER_NAMES[spec.trim().toLowerCase()];
  if (resolved2 === void 0) {
    throw new Error(
      `Unknown optimizer '${spec}'. Valid: ${Object.keys(OPTIMIZER_NAMES).join(", ")}`
    );
  }
  return resolved2;
}
var OPT_OFF_MAX_ITERATIONS = 4;
var OPT_OFF_TOLERANCE = 8;
var ANSATZ_OFF_NUM_PARAMETERS = 12;
var PauliHamiltonian = class _PauliHamiltonian {
  constructor(ptr, mod) {
    this.freed = false;
    this.ptr = ptr;
    this.mod = mod;
  }
  /** Internal: WASM pointer to the underlying ``pauli_hamiltonian_t``. */
  _internal_ptr() {
    if (this.freed) throw new Error("PauliHamiltonian disposed");
    return this.ptr;
  }
  /** H2 molecule Hamiltonian in the STO-3G basis under Jordan-Wigner. */
  static async h2(bondDistance) {
    const mod = await getModule();
    const ptr = mod._vqe_create_h2_hamiltonian(bondDistance);
    if (!ptr) throw new Error("vqe_create_h2_hamiltonian returned NULL");
    return new _PauliHamiltonian(ptr, mod);
  }
  /** LiH molecule Hamiltonian (4 qubits) at the given bond distance. */
  static async lih(bondDistance) {
    const mod = await getModule();
    const ptr = mod._vqe_create_lih_hamiltonian(bondDistance);
    if (!ptr) throw new Error("vqe_create_lih_hamiltonian returned NULL");
    return new _PauliHamiltonian(ptr, mod);
  }
  /** H2O molecule Hamiltonian at its equilibrium geometry. */
  static async h2o() {
    const mod = await getModule();
    const ptr = mod._vqe_create_h2o_hamiltonian();
    if (!ptr) throw new Error("vqe_create_h2o_hamiltonian returned NULL");
    return new _PauliHamiltonian(ptr, mod);
  }
  /** Open a fluent builder for a custom Pauli-sum Hamiltonian. */
  static async builder(numQubits, numTerms) {
    const mod = await getModule();
    const ptr = mod._pauli_hamiltonian_create(numQubits, numTerms);
    if (!ptr) throw new Error("pauli_hamiltonian_create returned NULL");
    return new PauliHamiltonianBuilder(ptr, mod, numTerms);
  }
  /** Read `num_qubits` from the underlying struct.  size_t at byte 0. */
  get numQubits() {
    if (this.freed) throw new Error("PauliHamiltonian disposed");
    return this.mod.HEAPU32[this.ptr >> 2];
  }
  /** Read `num_terms` from the underlying struct.  size_t at byte 4. */
  get numTerms() {
    if (this.freed) throw new Error("PauliHamiltonian disposed");
    return this.mod.HEAPU32[this.ptr + 4 >> 2];
  }
  /** Exact ground-state energy by direct diagonalisation
   *  (O(4^n)).  Intended for small (n <= 10) Hamiltonians as a
   *  reference value for VQE convergence checks.  Returns `NaN`
   *  on internal failure. */
  exactGroundStateEnergy() {
    if (this.freed) throw new Error("PauliHamiltonian disposed");
    return this.mod._vqe_exact_ground_state_energy(this.ptr);
  }
  /** Release the underlying allocation. */
  dispose() {
    if (this.freed) return;
    this.mod._pauli_hamiltonian_free(this.ptr);
    this.freed = true;
  }
};
var PauliHamiltonianBuilder = class {
  /** @internal */
  constructor(ptr, mod, capacity) {
    this.next = 0;
    this.dropped = false;
    this.ptr = ptr;
    this.mod = mod;
    this.capacity = capacity;
  }
  /** Append one Pauli-string term `coefficient * P` where `pauli` is a
   *  string over `{I, X, Y, Z}` of length `numQubits`. */
  addTerm(coefficient, pauli) {
    if (this.next >= this.capacity) {
      throw new Error(`Hamiltonian capacity ${this.capacity} exceeded`);
    }
    const len = pauli.length + 1;
    const strPtr = this.mod._malloc(len);
    try {
      this.mod.stringToUTF8(pauli, strPtr, len);
      const rc = this.mod._pauli_hamiltonian_add_term(
        this.ptr,
        coefficient,
        strPtr,
        this.next
      );
      if (rc !== 0) throw new Error(`pauli_hamiltonian_add_term rc=${rc}`);
      this.next++;
    } finally {
      this.mod._free(strPtr);
    }
    return this;
  }
  /** Consume the builder and return the finished Hamiltonian. */
  build() {
    if (this.dropped) throw new Error("Builder already consumed");
    this.dropped = true;
    return Object.assign(Object.create(PauliHamiltonian.prototype), {
      ptr: this.ptr,
      mod: this.mod,
      freed: false
    });
  }
};
var VqeSolver = class _VqeSolver {
  constructor(solver, ansatz, optimizer, entropy, hamiltonian, mod) {
    this.freed = false;
    this.solver = solver;
    this.ansatz = ansatz;
    this.optimizer = optimizer;
    this.entropy = entropy;
    this.hamiltonian = hamiltonian;
    this.mod = mod;
  }
  /** Construct a VQE solver over `hamiltonian`.
   *
   *  Preferred form: `VqeSolver.create(h, options)` with the
   *  {@link VqeSolverOptions} bag (ansatz family, optimizer by string
   *  or enum, hyperparameters).  The legacy positional form
   *  `VqeSolver.create(h, numLayers, optimizerType)` remains
   *  supported.
   *
   *  The solver takes shared ownership of `hamiltonian` for its
   *  lifetime; the caller can dispose `hamiltonian` after the solver
   *  is disposed. */
  static async create(hamiltonian, optionsOrNumLayers, legacyOptimizerType) {
    const options = typeof optionsOrNumLayers === "number" ? { numLayers: optionsOrNumLayers, optimizer: legacyOptimizerType ?? 2 /* Adam */ } : { ...optionsOrNumLayers ?? {} };
    const mod = await getModule();
    const numQubits = hamiltonian.numQubits;
    const optimizerType = resolveOptimizer(options.optimizer ?? 2 /* Adam */);
    const entropy = mod._quantum_entropy_ctx_create_hw();
    if (!entropy) throw new Error("quantum_entropy_ctx_create_hw returned NULL");
    const ansatzName = (options.ansatz ?? "hardware_efficient").trim().toLowerCase();
    let ansatz;
    if (ansatzName === "uccsd") {
      const numElectrons = options.numElectrons ?? Math.floor(numQubits / 2);
      ansatz = mod._vqe_create_uccsd_ansatz(numQubits, numElectrons);
      if (!ansatz) {
        mod._quantum_entropy_ctx_destroy(entropy);
        throw new Error("vqe_create_uccsd_ansatz returned NULL");
      }
    } else if (ansatzName === "hardware_efficient" || ansatzName === "hardware-efficient" || ansatzName === "hea") {
      ansatz = mod._vqe_create_hardware_efficient_ansatz(
        numQubits,
        options.numLayers ?? 2
      );
      if (!ansatz) {
        mod._quantum_entropy_ctx_destroy(entropy);
        throw new Error("vqe_create_hardware_efficient_ansatz returned NULL");
      }
    } else {
      mod._quantum_entropy_ctx_destroy(entropy);
      throw new Error(
        `Unknown ansatz '${options.ansatz}'. Valid: 'hardware_efficient', 'uccsd'`
      );
    }
    const optimizer = mod._vqe_optimizer_create(optimizerType);
    if (!optimizer) {
      mod._vqe_ansatz_free(ansatz);
      mod._quantum_entropy_ctx_destroy(entropy);
      throw new Error("vqe_optimizer_create returned NULL");
    }
    if (options.learningRate !== void 0 || options.beta1 !== void 0 || options.beta2 !== void 0 || options.epsilon !== void 0 || options.qngRegularization !== void 0) {
      mod._vqe_optimizer_set_hyperparams(
        optimizer,
        options.learningRate ?? NaN,
        options.beta1 ?? NaN,
        options.beta2 ?? NaN,
        options.epsilon ?? NaN,
        options.qngRegularization ?? NaN
      );
    }
    if (options.maxIterations !== void 0) {
      mod.HEAPU32[optimizer + OPT_OFF_MAX_ITERATIONS >> 2] = options.maxIterations;
    }
    if (options.tolerance !== void 0) {
      mod.HEAPF64[optimizer + OPT_OFF_TOLERANCE >> 3] = options.tolerance;
    }
    const solver = mod._vqe_solver_create(
      hamiltonian._internal_ptr(),
      ansatz,
      optimizer,
      entropy
    );
    if (!solver) {
      mod._vqe_optimizer_free(optimizer);
      mod._vqe_ansatz_free(ansatz);
      mod._quantum_entropy_ctx_destroy(entropy);
      throw new Error("vqe_solver_create returned NULL");
    }
    return new _VqeSolver(solver, ansatz, optimizer, entropy, hamiltonian, mod);
  }
  /** Number of variational parameters in the underlying ansatz. */
  get numParameters() {
    if (this.freed) throw new Error("VqeSolver disposed");
    return this.mod.HEAPU32[this.ansatz + ANSATZ_OFF_NUM_PARAMETERS >> 2];
  }
  /** Run the classical-quantum optimisation loop to convergence. */
  solve() {
    if (this.freed) throw new Error("VqeSolver disposed");
    const resultPtr = this.mod._malloc(64);
    try {
      this.mod._vqe_solve(resultPtr, this.solver);
      const groundStateEnergy = this.mod.HEAPF64[resultPtr + 0 >> 3];
      const paramsArrPtr = this.mod.HEAPU32[resultPtr + 8 >> 2];
      const numParameters = this.mod.HEAPU32[resultPtr + 12 >> 2];
      const iterations = this.mod.HEAPU32[resultPtr + 16 >> 2];
      const convergenceTolerance = this.mod.HEAPF64[resultPtr + 24 >> 3];
      const converged = this.mod.HEAP32[resultPtr + 32 >> 2] !== 0;
      const params = paramsArrPtr && numParameters > 0 ? new Float64Array(
        this.mod.HEAPF64.buffer,
        paramsArrPtr,
        numParameters
      ).slice() : new Float64Array(0);
      const eKcalMol = this.mod._vqe_hartree_to_kcalmol(groundStateEnergy);
      return {
        groundStateEnergy,
        groundStateEnergyKcalMol: eKcalMol,
        optimalParameters: params,
        iterations,
        convergenceTolerance,
        converged
      };
    } finally {
      this.mod._vqe_result_free(resultPtr);
      this.mod._free(resultPtr);
    }
  }
  /** Compute `E(theta) = <psi(theta) | H | psi(theta)>` at an
   *  arbitrary parameter vector. */
  computeEnergy(parameters) {
    if (this.freed) throw new Error("VqeSolver disposed");
    const bytes = parameters.length * 8;
    const ptr = this.mod._malloc(bytes);
    try {
      const idx = ptr >> 3;
      for (let i = 0; i < parameters.length; i++) {
        this.mod.HEAPF64[idx + i] = parameters[i];
      }
      return this.mod._vqe_compute_energy(this.solver, ptr);
    } finally {
      this.mod._free(ptr);
    }
  }
  /** Number of qubits the underlying Hamiltonian acts on. */
  get numQubits() {
    return this.hamiltonian.numQubits;
  }
  /** Release every C-side allocation owned by this solver. */
  dispose() {
    if (this.freed) return;
    this.mod._vqe_solver_free(this.solver);
    this.mod._vqe_optimizer_free(this.optimizer);
    this.mod._vqe_ansatz_free(this.ansatz);
    this.mod._quantum_entropy_ctx_destroy(this.entropy);
    this.freed = true;
  }
};

// src/qaoa.ts
var Graph = class _Graph {
  constructor(ptr, mod) {
    this.freed = false;
    this.ptr = ptr;
    this.mod = mod;
  }
  /** @internal */
  _internal_ptr() {
    if (this.freed) throw new Error("Graph disposed");
    return this.ptr;
  }
  /** Build a graph on `numVertices` vertices with the given
   *  weighted edges `[u, v, weight]`. */
  static async create(numVertices, edges) {
    const mod = await getModule();
    const ptr = mod._graph_create(numVertices, edges.length);
    if (!ptr) throw new Error("graph_create returned NULL");
    for (let i = 0; i < edges.length; i++) {
      const [u, v, w] = edges[i];
      const rc = mod._graph_add_edge(ptr, i, u, v, w);
      if (rc !== 0) {
        mod._graph_free(ptr);
        throw new Error(`graph_add_edge(idx=${i}, u=${u}, v=${v}) rc=${rc}`);
      }
    }
    return new _Graph(ptr, mod);
  }
  /** Release the underlying allocation. */
  dispose() {
    if (this.freed) return;
    this.mod._graph_free(this.ptr);
    this.freed = true;
  }
};
var IsingModel = class _IsingModel {
  constructor(ptr, mod) {
    this.freed = false;
    this.ptr = ptr;
    this.mod = mod;
  }
  /** @internal */
  _internal_ptr() {
    if (this.freed) throw new Error("IsingModel disposed");
    return this.ptr;
  }
  /** Empty Ising model on `numQubits` spins.  Add couplings / fields
   *  via {@link setCoupling} / {@link setField}. */
  static async create(numQubits) {
    const mod = await getModule();
    const ptr = mod._ising_model_create(numQubits);
    if (!ptr) throw new Error("ising_model_create returned NULL");
    return new _IsingModel(ptr, mod);
  }
  /** Encode a MaxCut problem on `graph` as the equivalent Ising
   *  model: `H = sum_{(i,j) in E} w_{ij} (1 - s_i s_j) / 2`. */
  static async fromMaxcut(graph) {
    const mod = await getModule();
    const ptr = mod._ising_encode_maxcut(graph._internal_ptr());
    if (!ptr) throw new Error("ising_encode_maxcut returned NULL");
    return new _IsingModel(ptr, mod);
  }
  /** Set the symmetric coupling `J_{ij}`. */
  setCoupling(i, j, value) {
    if (this.freed) throw new Error("IsingModel disposed");
    const rc = this.mod._ising_model_set_coupling(this.ptr, i, j, value);
    if (rc !== 0) throw new Error(`ising_model_set_coupling(${i},${j}) rc=${rc}`);
    return this;
  }
  /** Set the on-site field `h_i`. */
  setField(i, value) {
    if (this.freed) throw new Error("IsingModel disposed");
    const rc = this.mod._ising_model_set_field(this.ptr, i, value);
    if (rc !== 0) throw new Error(`ising_model_set_field(${i}) rc=${rc}`);
    return this;
  }
  /** Evaluate the classical Ising energy on the bitstring
   *  `bits[i] = (bitstring >> i) & 1`. */
  evaluate(bitstring) {
    if (this.freed) throw new Error("IsingModel disposed");
    return this.mod._ising_model_evaluate(this.ptr, bitstring);
  }
  /** Release the underlying allocation. */
  dispose() {
    if (this.freed) return;
    this.mod._ising_model_free(this.ptr);
    this.freed = true;
  }
};
var QaoaSolver = class _QaoaSolver {
  constructor(solver, entropy, ising, mod) {
    this.freed = false;
    this.solver = solver;
    this.entropy = entropy;
    this.ising = ising;
    this.mod = mod;
  }
  /** Build a QAOA solver at depth `numLayers` over `ising`. */
  static async create(ising, numLayers) {
    if (numLayers < 1) throw new RangeError("numLayers must be >= 1");
    const mod = await getModule();
    const entropy = mod._quantum_entropy_ctx_create_hw();
    if (!entropy) throw new Error("quantum_entropy_ctx_create_hw returned NULL");
    const solver = mod._qaoa_solver_create(
      ising._internal_ptr(),
      numLayers,
      entropy
    );
    if (!solver) {
      mod._quantum_entropy_ctx_destroy(entropy);
      throw new Error("qaoa_solver_create returned NULL");
    }
    return new _QaoaSolver(solver, entropy, ising, mod);
  }
  /** Run the QAOA optimisation loop to convergence. */
  solve() {
    if (this.freed) throw new Error("QaoaSolver disposed");
    const resultPtr = this.mod._malloc(64);
    try {
      this.mod._qaoa_solve(resultPtr, this.solver);
      const bitLo = BigInt(this.mod.HEAPU32[resultPtr >> 2]);
      const bitHi = BigInt(this.mod.HEAPU32[resultPtr + 4 >> 2]);
      const bestBitstring = bitHi << 32n | bitLo;
      const bestEnergy = this.mod.HEAPF64[resultPtr + 8 >> 3];
      const numIterations = this.mod.HEAPU32[resultPtr + 20 >> 2];
      const converged = this.mod.HEAP32[resultPtr + 24 >> 2] !== 0;
      const approximationRatio = this.mod.HEAPF64[resultPtr + 32 >> 3];
      const gammaPtr = this.mod.HEAPU32[resultPtr + 40 >> 2];
      const betaPtr = this.mod.HEAPU32[resultPtr + 44 >> 2];
      const numLayers = this.mod.HEAPU32[resultPtr + 48 >> 2];
      const totalMeasurements = this.mod.HEAPU32[resultPtr + 52 >> 2];
      const copyOut = (ptr, n) => ptr && n > 0 ? new Float64Array(this.mod.HEAPF64.buffer, ptr, n).slice() : new Float64Array(0);
      return {
        bestBitstring,
        bestEnergy,
        numIterations,
        converged,
        approximationRatio,
        optimalGamma: copyOut(gammaPtr, numLayers),
        optimalBeta: copyOut(betaPtr, numLayers),
        numLayers,
        totalMeasurements
      };
    } finally {
      this.mod._free(resultPtr);
    }
  }
  /** Evaluate `<H_C>(gamma, beta)` at the given angles without
   *  running the optimiser. */
  computeExpectation(gamma, beta) {
    if (this.freed) throw new Error("QaoaSolver disposed");
    const gPtr = this.mod._malloc(gamma.length * 8);
    const bPtr = this.mod._malloc(beta.length * 8);
    try {
      for (let i = 0; i < gamma.length; i++) {
        this.mod.HEAPF64[(gPtr >> 3) + i] = gamma[i];
      }
      for (let i = 0; i < beta.length; i++) {
        this.mod.HEAPF64[(bPtr >> 3) + i] = beta[i];
      }
      return this.mod._qaoa_compute_expectation(this.solver, gPtr, bPtr);
    } finally {
      this.mod._free(gPtr);
      this.mod._free(bPtr);
    }
  }
  /** Release every C-side allocation owned by this solver. */
  dispose() {
    if (this.freed) return;
    this.mod._qaoa_solver_free(this.solver);
    this.mod._quantum_entropy_ctx_destroy(this.entropy);
    this.freed = true;
  }
};

// src/annealing.ts
var SUMMARY_BYTES = 96;
var scheduleCode = {
  linear: 0,
  quadratic: 1,
  cosine: 2
};
function resolved(config = {}) {
  const result = {
    totalTime: config.totalTime ?? 10,
    numSteps: config.numSteps ?? 1e3,
    numSamples: config.numSamples ?? 1024,
    seed: config.seed ?? 0n,
    schedule: scheduleCode[config.schedule ?? "cosine"],
    driverStrength: config.driverStrength ?? 1,
    problemStrength: config.problemStrength ?? 1,
    secondOrder: config.secondOrder ?? true
  };
  if (!(result.totalTime > 0) || !Number.isInteger(result.numSteps) || result.numSteps < 1 || result.numSteps > 1e7 || !Number.isInteger(result.numSamples) || result.numSamples < 1 || result.numSamples > 1e7 || !Number.isInteger(result.schedule) || result.seed < 0n || result.seed > 0xffffffffffffffffn || !(result.driverStrength > 0) || !(result.problemStrength > 0)) {
    throw new RangeError("invalid annealing configuration");
  }
  return result;
}
function squareDimension(matrix) {
  const n = Math.sqrt(matrix.length);
  if (!Number.isInteger(n) || n < 1) {
    throw new RangeError("matrix must be non-empty and square");
  }
  return n;
}
function writeF64(mod, values) {
  const ptr = mod._malloc(values.length * 8);
  if (!ptr) throw new Error("Moonlab WASM allocation failed");
  mod.HEAPF64.set(values, ptr >>> 3);
  return ptr;
}
function parseResult(mod, summary, samplesPtr, energiesPtr, n, count) {
  const view = new DataView(mod.HEAPU8.buffer);
  const u64 = (offset) => view.getBigUint64(summary + offset, true);
  const f64 = (offset) => view.getFloat64(summary + offset, true);
  const samples = [];
  const sampleEnergies = [];
  for (let i = 0; i < count; i++) {
    samples.push(view.getBigUint64(samplesPtr + i * 8, true));
    sampleEnergies.push(view.getFloat64(energiesPtr + i * 8, true));
  }
  return {
    numQubits: n,
    effectiveSeed: u64(0),
    bestBitstring: u64(8),
    mostLikelyBitstring: u64(16),
    groundBitstring: u64(24),
    groundDegeneracy: view.getUint32(summary + 32, true),
    bestEnergy: f64(40),
    groundEnergy: f64(48),
    expectedEnergy: f64(56),
    successProbability: f64(64),
    residualEnergy: f64(72),
    problemGap: f64(80),
    finalNorm: f64(88),
    samples,
    sampleEnergies
  };
}
function buffers(mod, count) {
  const summary = mod._malloc(SUMMARY_BYTES);
  const samples = mod._malloc(count * 8);
  const energies = mod._malloc(count * 8);
  if (!summary || !samples || !energies) {
    if (summary) mod._free(summary);
    if (samples) mod._free(samples);
    if (energies) mod._free(energies);
    throw new Error("Moonlab WASM allocation failed");
  }
  return { summary, samples, energies };
}
async function annealIsing(fields, couplings, offset = 0, config = {}) {
  return annealIsingWithModule(
    await getModule(),
    fields,
    couplings,
    offset,
    config
  );
}
function annealIsingWithModule(mod, fields, couplings, offset = 0, config = {}) {
  const n = squareDimension(couplings);
  if (fields.length !== n) throw new RangeError("fields length must match matrix");
  const c = resolved(config);
  const h2 = writeF64(mod, fields), j = writeF64(mod, couplings);
  const out = buffers(mod, c.numSamples);
  try {
    const rc = mod._moonlab_anneal_ising_v1(
      n,
      h2,
      j,
      offset,
      c.totalTime,
      c.numSteps,
      c.numSamples,
      c.seed,
      c.schedule,
      c.driverStrength,
      c.problemStrength,
      c.secondOrder ? 1 : 0,
      out.summary,
      out.samples,
      out.energies
    );
    if (rc !== 0) throw new Error(`moonlab_anneal_ising_v1 failed: ${rc}`);
    return parseResult(mod, out.summary, out.samples, out.energies, n, c.numSamples);
  } finally {
    mod._free(h2);
    mod._free(j);
    mod._free(out.summary);
    mod._free(out.samples);
    mod._free(out.energies);
  }
}
async function annealQubo(qubo, offset = 0, config = {}) {
  return annealQuboWithModule(
    await getModule(),
    qubo,
    offset,
    config
  );
}
function annealQuboWithModule(mod, qubo, offset = 0, config = {}) {
  const n = squareDimension(qubo);
  const c = resolved(config);
  const q = writeF64(mod, qubo);
  const out = buffers(mod, c.numSamples);
  try {
    const rc = mod._moonlab_anneal_qubo_v1(
      n,
      q,
      offset,
      c.totalTime,
      c.numSteps,
      c.numSamples,
      c.seed,
      c.schedule,
      c.driverStrength,
      c.problemStrength,
      c.secondOrder ? 1 : 0,
      out.summary,
      out.samples,
      out.energies
    );
    if (rc !== 0) throw new Error(`moonlab_anneal_qubo_v1 failed: ${rc}`);
    return parseResult(mod, out.summary, out.samples, out.energies, n, c.numSamples);
  } finally {
    mod._free(q);
    mod._free(out.summary);
    mod._free(out.samples);
    mod._free(out.energies);
  }
}

// src/topology.ts
var INT_MIN = -2147483648;
function check(value, label) {
  if (value === INT_MIN) {
    throw new Error(`${label} failed (returned INT_MIN sentinel)`);
  }
  return value;
}
async function qwzChern(opts) {
  const mod = await getModule();
  const n = opts.n ?? 16;
  return check(mod._moonlab_qwz_chern(opts.m, n, 0), "qwzChern");
}
async function chernQwzProj(opts) {
  const mod = await getModule();
  const n = opts.n ?? 16;
  return check(mod._moonlab_chern_qwz_proj(opts.m, n), "chernQwzProj");
}
async function chernQwzParallelTransport(opts) {
  const mod = await getModule();
  const n = opts.n ?? 16;
  return check(mod._moonlab_chern_qwz_pt(opts.m, n), "chernQwzParallelTransport");
}
async function sshWinding(opts) {
  const mod = await getModule();
  const n = opts.n ?? 64;
  return check(mod._moonlab_ssh_winding(opts.t1, opts.t2, n), "sshWinding");
}
async function kitaevChainZ2(opts) {
  const mod = await getModule();
  return check(
    mod._moonlab_kitaev_chain_z2(opts.t ?? 1, opts.mu, opts.delta ?? 1),
    "kitaevChainZ2"
  );
}
async function kaneMeleZ2(opts) {
  const mod = await getModule();
  const n = opts.n ?? 8;
  return check(
    mod._moonlab_kane_mele_z2(
      opts.t ?? 1,
      opts.lambdaSo,
      opts.lambdaR ?? 0,
      opts.lambdaV,
      n
    ),
    "kaneMeleZ2"
  );
}
async function bhzZ2(opts) {
  const mod = await getModule();
  const n = opts.n ?? 8;
  return check(mod._moonlab_bhz_z2(opts.A, opts.B, opts.M, n), "bhzZ2");
}
async function hofstadterChern(opts) {
  const mod = await getModule();
  const nOcc = opts.nOccupied ?? 1;
  const n = opts.n ?? 16;
  return check(
    mod._moonlab_hofstadter_chern(opts.t ?? 1, opts.p, opts.q, nOcc, n),
    "hofstadterChern"
  );
}

// src/surface-code.ts
var SurfaceCode = class _SurfaceCode {
  constructor(handle, mod, distance) {
    this.freed = false;
    this.handle = handle;
    this.mod = mod;
    this._distance = distance;
  }
  /** Allocate a rotated surface code.  `distance` must be odd and
   *  `>= 3`; the C side rejects even or trivial distances.
   *  `rngSeed` is a splitmix64 state for ancilla-mediated
   *  measurement; pass a fixed seed for reproducibility. */
  static async create(distance, rngSeed = 0n) {
    if (distance < 3 || distance % 2 === 0) {
      throw new RangeError(
        `surface code distance must be odd and >= 3, got ${distance}`
      );
    }
    const mod = await getModule();
    const h2 = mod._surface_code_clifford_create(distance, rngSeed);
    if (!h2) throw new Error("surface_code_clifford_create returned NULL");
    return new _SurfaceCode(h2, mod, distance);
  }
  /** Release the underlying allocation. */
  dispose() {
    if (this.freed) return;
    this.mod._surface_code_clifford_free(this.handle);
    this.freed = true;
  }
  /** Code distance `d`. */
  get distance() {
    return this._distance;
  }
  /** Number of physical data qubits = `d^2`. */
  get numDataQubits() {
    return this._distance * this._distance;
  }
  /** Number of ancillas in each parity sector = `(d - 1)^2`.
   *  Total ancillas across both sectors = `2 (d - 1)^2`. */
  get numAncillasPerSector() {
    const m = this._distance - 1;
    return m * m;
  }
  /** Linear data-qubit index from `(row, col)` in `[0, d)`. */
  dataIndex(row, col) {
    this._guardLive();
    if (row < 0 || row >= this._distance || col < 0 || col >= this._distance) {
      throw new RangeError(
        `(row, col) = (${row}, ${col}) out of [0, ${this._distance})`
      );
    }
    return this.mod._surface_code_clifford_data_index(this.handle, row, col);
  }
  /** Apply a single-qubit Pauli error on data qubit `qubit`. */
  applyError(qubit, errorType) {
    this._guardLive();
    if (qubit < 0 || qubit >= this.numDataQubits) {
      throw new RangeError(
        `data qubit ${qubit} out of [0, ${this.numDataQubits})`
      );
    }
    if (errorType !== "X" && errorType !== "Y" && errorType !== "Z") {
      throw new TypeError(
        `errorType must be 'X', 'Y', or 'Z', got ${errorType}`
      );
    }
    const rc = this.mod._surface_code_clifford_apply_error(
      this.handle,
      qubit,
      errorType.charCodeAt(0)
    );
    if (rc !== 0) throw new Error(`apply_error rc=${rc}`);
  }
  /** Measure all `(d - 1)^2` Z-type stabilisers (ZZZZ on four
   *  data qubits around each interior vertex). */
  measureZSyndromes() {
    this._guardLive();
    const rc = this.mod._surface_code_clifford_measure_z_syndromes(this.handle);
    if (rc !== 0) throw new Error(`measure_z_syndromes rc=${rc}`);
  }
  /** Measure all `(d - 1)^2` X-type stabilisers (XXXX on four
   *  data qubits around each interior face). */
  measureXSyndromes() {
    this._guardLive();
    const rc = this.mod._surface_code_clifford_measure_x_syndromes(this.handle);
    if (rc !== 0) throw new Error(`measure_x_syndromes rc=${rc}`);
  }
  /** Set-bit count across both X and Z syndromes (diagnostic).
   *  Zero on a logical-zero start; non-zero after an undetectable
   *  Pauli error. */
  get syndromeWeight() {
    this._guardLive();
    return this.mod._surface_code_clifford_syndrome_weight(this.handle);
  }
  _guardLive() {
    if (this.freed) throw new Error("SurfaceCode is disposed");
  }
};

// src/libirrep-qec.ts
var MOONLAB_LIBIRREP_OK = 0;
var MOONLAB_LIBIRREP_NOT_BUILT = -201;
var MOONLAB_LIBIRREP_BAD_ARG = -202;
var MOONLAB_LIBIRREP_INTERNAL = -203;
var MOONLAB_LIBIRREP_OOM = -204;
var LibirrepError = class extends Error {
  constructor(message, rc) {
    super(message);
    this.name = "LibirrepError";
    this.rc = rc;
  }
};
var LibirrepNotBuiltError = class extends LibirrepError {
  constructor(ctx) {
    super(
      `${ctx}: moonlab was compiled without libirrep (rebuild with -DQSIM_ENABLE_LIBIRREP=ON).`,
      MOONLAB_LIBIRREP_NOT_BUILT
    );
    this.name = "LibirrepNotBuiltError";
  }
};
function _raiseFor(rc, ctx) {
  if (rc === MOONLAB_LIBIRREP_OK) return;
  if (rc === MOONLAB_LIBIRREP_NOT_BUILT) throw new LibirrepNotBuiltError(ctx);
  throw new LibirrepError(`${ctx}: rc=${rc}`, rc);
}
var LibirrepQecCode = class _LibirrepQecCode {
  constructor(handle, mod) {
    this.freed = false;
    this.handle = handle;
    this.mod = mod;
  }
  /** Whether the WASM build was linked with libirrep (the default
   *  WASM build is NOT linked). */
  static async isAvailable() {
    const mod = await getModule();
    return mod._moonlab_libirrep_available() === 1;
  }
  static async _factory(builder, ctx) {
    const mod = await getModule();
    const outPtr = mod._malloc(4);
    try {
      const rc = builder(mod, outPtr);
      _raiseFor(rc, ctx);
      const handle = mod.HEAP32[outPtr >> 2];
      if (!handle) throw new LibirrepError(`${ctx}: handle is NULL`, MOONLAB_LIBIRREP_INTERNAL);
      return new _LibirrepQecCode(handle, mod);
    } finally {
      mod._free(outPtr);
    }
  }
  /** Rotated surface code at the given (odd) distance, `>= 2`. */
  static async surface(distance) {
    return _LibirrepQecCode._factory(
      (mod, outPtr) => mod._moonlab_libirrep_surface_code_new(distance, outPtr),
      `surface(distance=${distance})`
    );
  }
  /** Kitaev 2D toric code on the `Lx x Ly` torus. */
  static async toric(lx, ly) {
    return _LibirrepQecCode._factory(
      (mod, outPtr) => mod._moonlab_libirrep_toric_code_new(lx, ly, outPtr),
      `toric(Lx=${lx}, Ly=${ly})`
    );
  }
  /** Steane [[7, 1, 3]] 2D color code. */
  static async steane() {
    return _LibirrepQecCode._factory(
      (mod, outPtr) => mod._moonlab_libirrep_color_steane_new(outPtr),
      "steane()"
    );
  }
  /** [[15, 7, 3]] Hamming-based CSS code. */
  static async hamming15_7_3() {
    return _LibirrepQecCode._factory(
      (mod, outPtr) => mod._moonlab_libirrep_color_hamming_15_7_3_new(outPtr),
      "hamming15_7_3()"
    );
  }
  /** IBM Gross-72 bivariate-bicycle qLDPC code [[72, 12, 6]]. */
  static async bb72_12_6() {
    return _LibirrepQecCode._factory(
      (mod, outPtr) => mod._moonlab_libirrep_bb_72_12_6_new(outPtr),
      "bb72_12_6()"
    );
  }
  /** IBM Gross-144 bivariate-bicycle qLDPC code [[144, 12, 12]]. */
  static async bb144_12_12() {
    return _LibirrepQecCode._factory(
      (mod, outPtr) => mod._moonlab_libirrep_bb_144_12_12_new(outPtr),
      "bb144_12_12()"
    );
  }
  /** IBM Gross-288 bivariate-bicycle qLDPC code [[288, 12, 18]]. */
  static async bb288_12_18() {
    return _LibirrepQecCode._factory(
      (mod, outPtr) => mod._moonlab_libirrep_bb_288_12_18_new(outPtr),
      "bb288_12_18()"
    );
  }
  /** Tillich-Zemor hypergraph product of two `[d, 1, d]` repetition
   *  codes.  Only `d in {3, 4, 5}` is supported. */
  static async hgpRepetition(d) {
    return _LibirrepQecCode._factory(
      (mod, outPtr) => mod._moonlab_libirrep_hgp_repetition_new(d, outPtr),
      `hgpRepetition(d=${d})`
    );
  }
  /** Release the underlying C handle. */
  dispose() {
    if (this.freed) return;
    this.mod._moonlab_libirrep_qec_free(this.handle);
    this.freed = true;
  }
  _guardLive() {
    if (this.freed) throw new Error("LibirrepQecCode is disposed");
  }
  /** Number of physical qubits `n`. */
  get numQubits() {
    this._guardLive();
    return this.mod._moonlab_libirrep_qec_n_qubits(this.handle);
  }
  /** Number of X-stabiliser generators. */
  get numXStabs() {
    this._guardLive();
    return this.mod._moonlab_libirrep_qec_n_x_stabs(this.handle);
  }
  /** Number of Z-stabiliser generators. */
  get numZStabs() {
    this._guardLive();
    return this.mod._moonlab_libirrep_qec_n_z_stabs(this.handle);
  }
  /** Number of logical qubits `k = n - rank(H_X) - rank(H_Z)`. */
  get logicalQubits() {
    this._guardLive();
    return this.mod._moonlab_libirrep_qec_logical_qubits(this.handle);
  }
  /** Brute-force code distance.  Memoised by the C bridge after the
   *  first call.  Only tractable up to `n ~ 25, d <= 5`. */
  get distance() {
    this._guardLive();
    return this.mod._moonlab_libirrep_qec_distance(this.handle);
  }
  /** Length-`numQubits` `0/1` support vector of the X-stabiliser
   *  at the given row. */
  xCheckRow(row) {
    this._guardLive();
    const n = this.numQubits;
    const buf = this.mod._malloc(n);
    try {
      const rc = this.mod._moonlab_libirrep_qec_get_x_check_row(
        this.handle,
        row,
        buf
      );
      _raiseFor(rc, `xCheckRow(${row})`);
      return new Uint8Array(this.mod.HEAPU8.subarray(buf, buf + n));
    } finally {
      this.mod._free(buf);
    }
  }
  /** Length-`numQubits` `0/1` support vector of the Z-stabiliser
   *  at the given row. */
  zCheckRow(row) {
    this._guardLive();
    const n = this.numQubits;
    const buf = this.mod._malloc(n);
    try {
      const rc = this.mod._moonlab_libirrep_qec_get_z_check_row(
        this.handle,
        row,
        buf
      );
      _raiseFor(rc, `zCheckRow(${row})`);
      return new Uint8Array(this.mod.HEAPU8.subarray(buf, buf + n));
    } finally {
      this.mod._free(buf);
    }
  }
};

// src/qgtl.ts
var GateType = /* @__PURE__ */ ((GateType2) => {
  GateType2[GateType2["I"] = 0] = "I";
  GateType2[GateType2["X"] = 1] = "X";
  GateType2[GateType2["Y"] = 2] = "Y";
  GateType2[GateType2["Z"] = 3] = "Z";
  GateType2[GateType2["H"] = 4] = "H";
  GateType2[GateType2["S"] = 5] = "S";
  GateType2[GateType2["T"] = 6] = "T";
  GateType2[GateType2["RX"] = 7] = "RX";
  GateType2[GateType2["RY"] = 8] = "RY";
  GateType2[GateType2["RZ"] = 9] = "RZ";
  GateType2[GateType2["CNOT"] = 10] = "CNOT";
  GateType2[GateType2["CY"] = 11] = "CY";
  GateType2[GateType2["CZ"] = 12] = "CZ";
  GateType2[GateType2["SWAP"] = 13] = "SWAP";
  GateType2[GateType2["CCX"] = 14] = "CCX";
  return GateType2;
})(GateType || {});
var MOONLAB_QGTL_OK = 0;
var MOONLAB_QGTL_BAD_ARG = -301;
var MOONLAB_QGTL_OOM = -302;
var MOONLAB_QGTL_UNSUPPORTED = -303;
var MOONLAB_QGTL_INTERNAL = -304;
var QgtlError = class extends Error {
  constructor(message, rc) {
    super(message);
    this.name = "QgtlError";
    this.rc = rc;
  }
};
var QgtlCircuit = class _QgtlCircuit {
  constructor(handle, mod, numQubits) {
    this.freed = false;
    this.handle = handle;
    this.mod = mod;
    this._n = numQubits;
  }
  static async create(numQubits) {
    const mod = await getModule();
    const h2 = mod._moonlab_qgtl_circuit_create(numQubits);
    if (!h2) {
      throw new QgtlError(
        `circuit_create(${numQubits}) returned NULL (num_qubits must be in [1, 32])`,
        MOONLAB_QGTL_BAD_ARG
      );
    }
    return new _QgtlCircuit(h2, mod, numQubits);
  }
  dispose() {
    if (this.freed) return;
    this.mod._moonlab_qgtl_circuit_free(this.handle);
    this.freed = true;
  }
  get numQubits() {
    return this._n;
  }
  get numGates() {
    return this.mod._moonlab_qgtl_circuit_num_gates(this.handle);
  }
  addGate(type, target, control = -1, params = []) {
    let paramsPtr = 0;
    if (params.length > 0) {
      paramsPtr = this.mod._malloc(8 * params.length);
      const view = this.mod.HEAPF64;
      for (let i = 0; i < params.length; i++) {
        view[(paramsPtr >> 3) + i] = params[i];
      }
    }
    try {
      const rc = this.mod._moonlab_qgtl_add_gate(this.handle, type, target, control, paramsPtr);
      if (rc !== 0) {
        throw new QgtlError(
          `addGate(${GateType[type]}, target=${target}, control=${control}): rc=${rc}`,
          rc
        );
      }
    } finally {
      if (paramsPtr) this.mod._free(paramsPtr);
    }
    return this;
  }
  addGate2(type, target, control1, control2) {
    const rc = this.mod._moonlab_qgtl_add_gate2(
      this.handle,
      type,
      target,
      control1,
      control2
    );
    if (rc !== 0) {
      throw new QgtlError(
        `addGate2(${GateType[type]}, target=${target}, control1=${control1}, control2=${control2}): rc=${rc}`,
        rc
      );
    }
    return this;
  }
  async execute(opts = {}) {
    const numShots = opts.numShots ?? 0;
    const rngSeed = opts.rngSeed ?? 0n;
    const returnProbs = opts.returnProbabilities ?? false;
    const optsPtr = this.mod._malloc(24);
    const resPtr = this.mod._malloc(24);
    try {
      this.mod.HEAP32[optsPtr >> 2] = numShots;
      this.mod.HEAPU32[(optsPtr >> 2) + 2] = Number(rngSeed & 0xFFFFFFFFn);
      this.mod.HEAPU32[(optsPtr >> 2) + 3] = Number(rngSeed >> 32n & 0xFFFFFFFFn);
      this.mod.HEAP32[(optsPtr >> 2) + 4] = returnProbs ? 1 : 0;
      for (let i = 0; i < 6; i++) this.mod.HEAP32[(resPtr >> 2) + i] = 0;
      const rc = this.mod._moonlab_qgtl_execute(this.handle, optsPtr, resPtr);
      if (rc !== 0) throw new QgtlError(`execute: rc=${rc}`, rc);
      const numQubits = this.mod.HEAP32[resPtr >> 2];
      const numShotsOut = this.mod.HEAP32[(resPtr >> 2) + 1];
      const outcomesPtr = this.mod.HEAPU32[(resPtr >> 2) + 2];
      const probsPtr = this.mod.HEAPU32[(resPtr >> 2) + 3];
      let outcomes = null;
      if (numShotsOut > 0 && outcomesPtr) {
        outcomes = new BigUint64Array(numShotsOut);
        for (let i = 0; i < numShotsOut; i++) {
          const lo = BigInt(this.mod.HEAPU32[(outcomesPtr >> 2) + 2 * i]);
          const hi = BigInt(this.mod.HEAPU32[(outcomesPtr >> 2) + 2 * i + 1]);
          outcomes[i] = lo | hi << 32n;
        }
      }
      let probabilities = null;
      if (returnProbs && probsPtr) {
        const dim = 1 << numQubits;
        probabilities = new Float64Array(
          this.mod.HEAPF64.subarray(probsPtr >> 3, (probsPtr >> 3) + dim)
        );
      }
      this.mod._moonlab_qgtl_results_free(resPtr);
      return { numQubits, numShots: numShotsOut, outcomes, probabilities };
    } finally {
      this.mod._free(optsPtr);
      this.mod._free(resPtr);
    }
  }
  // ---- v0.8.6: portable circuit serialization ----
  /** Serialize the circuit to a portable text string (moonlab-circuit v1).
   *  Throws QgtlError if libquantumsim predates v0.8.3 (WASM built before
   *  the serialization surface). */
  serialize() {
    if (!this.mod._moonlab_qgtl_circuit_serialize) {
      throw new QgtlError(
        "moonlab_qgtl_circuit_serialize unavailable -- WASM build predates libquantumsim v0.8.3",
        MOONLAB_QGTL_UNSUPPORTED
      );
    }
    const sizePtr = this.mod._malloc(8);
    try {
      this.mod.HEAPU32[sizePtr >> 2] = 0;
      this.mod.HEAPU32[(sizePtr >> 2) + 1] = 0;
      let rc = this.mod._moonlab_qgtl_circuit_serialize(this.handle, 0, 0, sizePtr);
      if (rc !== 0) {
        throw new QgtlError(`serialize size-query: rc=${rc}`, rc);
      }
      const needed = this.mod.HEAPU32[sizePtr >> 2];
      if (needed === 0) return "";
      const bufPtr = this.mod._malloc(needed + 1);
      try {
        rc = this.mod._moonlab_qgtl_circuit_serialize(this.handle, bufPtr, needed + 1, 0);
        if (rc !== 0) {
          throw new QgtlError(`serialize: rc=${rc}`, rc);
        }
        if (this.mod.UTF8ToString) {
          return this.mod.UTF8ToString(bufPtr, needed + 1);
        }
        const bytes = this.mod.HEAPU8.subarray(bufPtr, bufPtr + needed);
        return new TextDecoder("utf-8").decode(bytes);
      } finally {
        this.mod._free(bufPtr);
      }
    } finally {
      this.mod._free(sizePtr);
    }
  }
  /** Reconstruct a QgtlCircuit from a serialized text string. */
  static async deserialize(text) {
    const mod = await getModule();
    if (!mod._moonlab_qgtl_circuit_deserialize) {
      throw new QgtlError(
        "moonlab_qgtl_circuit_deserialize unavailable -- WASM build predates libquantumsim v0.8.3",
        MOONLAB_QGTL_UNSUPPORTED
      );
    }
    const encoded = new TextEncoder().encode(text);
    const bufPtr = mod._malloc(encoded.length);
    const statusPtr = mod._malloc(4);
    try {
      mod.HEAPU8.set(encoded, bufPtr);
      mod.HEAP32[statusPtr >> 2] = 0;
      const handle = mod._moonlab_qgtl_circuit_deserialize(bufPtr, encoded.length, statusPtr);
      if (!handle) {
        const status = mod.HEAP32[statusPtr >> 2];
        throw new QgtlError(`deserialize: status=${status}`, status);
      }
      const n = mod._moonlab_qgtl_circuit_num_qubits(handle);
      return new _QgtlCircuit(handle, mod, n);
    } finally {
      mod._free(bufPtr);
      mod._free(statusPtr);
    }
  }
};

// src/scheduler.ts
var MOONLAB_SCHED_OK = 0;
var MOONLAB_SCHED_BAD_ARG = -501;
var MOONLAB_SCHED_OOM = -502;
var MOONLAB_SCHED_INTERNAL = -503;
var MOONLAB_SCHED_BUFFER_TOO_SMALL = -504;
var SchedulerError = class extends Error {
  constructor(message, rc) {
    super(message);
    this.name = "SchedulerError";
    this.rc = rc;
  }
};
function _check(rc, ctx) {
  if (rc !== MOONLAB_SCHED_OK) {
    throw new SchedulerError(`${ctx}: rc=${rc}`, rc);
  }
}
var Job = class _Job {
  constructor(handle, mod, n) {
    this.freed = false;
    this.handle = handle;
    this.mod = mod;
    this._n = n;
  }
  static async create(numQubits) {
    const mod = await getModule();
    const h2 = mod._moonlab_job_create(numQubits);
    if (!h2) {
      throw new SchedulerError(
        `job_create(${numQubits}): NULL (num_qubits must be in [1, 32])`,
        MOONLAB_SCHED_BAD_ARG
      );
    }
    return new _Job(h2, mod, numQubits);
  }
  dispose() {
    if (this.freed) return;
    this.mod._moonlab_job_free(this.handle);
    this.freed = true;
  }
  get numQubits() {
    return this._n;
  }
  get numGates() {
    return this.mod._moonlab_job_num_gates(this.handle);
  }
  get numShots() {
    return this.mod._moonlab_job_num_shots(this.handle);
  }
  get numWorkers() {
    return this.mod._moonlab_job_num_workers(this.handle);
  }
  addGate(type, target, control = -1, params = []) {
    let paramsPtr = 0;
    if (params.length > 0) {
      paramsPtr = this.mod._malloc(8 * params.length);
      for (let i = 0; i < params.length; i++) {
        this.mod.HEAPF64[(paramsPtr >> 3) + i] = params[i];
      }
    }
    try {
      _check(
        this.mod._moonlab_job_add_gate(this.handle, type, target, control, paramsPtr),
        `addGate(${GateType[type]}, target=${target}, control=${control})`
      );
    } finally {
      if (paramsPtr) this.mod._free(paramsPtr);
    }
    return this;
  }
  setNumShots(n) {
    _check(
      this.mod._moonlab_job_set_num_shots(this.handle, n),
      `setNumShots(${n})`
    );
    return this;
  }
  setNumWorkers(n) {
    _check(
      this.mod._moonlab_job_set_num_workers(this.handle, n),
      `setNumWorkers(${n})`
    );
    return this;
  }
  setRngSeed(seed) {
    _check(
      this.mod._moonlab_job_set_rng_seed(this.handle, seed),
      `setRngSeed`
    );
    return this;
  }
  async execute() {
    const resPtr = this.mod._malloc(24);
    try {
      for (let i = 0; i < 6; i++) this.mod.HEAP32[(resPtr >> 2) + i] = 0;
      _check(this.mod._moonlab_scheduler_run(this.handle, resPtr), "scheduler_run");
      const numQubits = this.mod.HEAP32[resPtr >> 2];
      const totalShots = this.mod.HEAP32[(resPtr >> 2) + 1];
      const outcomesPtr = this.mod.HEAPU32[(resPtr >> 2) + 2];
      const numWorkersUsed = this.mod.HEAP32[(resPtr >> 2) + 3];
      const workerSecondsPtr = this.mod.HEAPU32[(resPtr >> 2) + 4];
      const outcomes = new BigUint64Array(totalShots);
      for (let i = 0; i < totalShots; i++) {
        const lo = BigInt(this.mod.HEAPU32[(outcomesPtr >> 2) + 2 * i]);
        const hi = BigInt(this.mod.HEAPU32[(outcomesPtr >> 2) + 2 * i + 1]);
        outcomes[i] = lo | hi << 32n;
      }
      const workerSeconds = new Float64Array(
        this.mod.HEAPF64.subarray(
          workerSecondsPtr >> 3,
          (workerSecondsPtr >> 3) + numWorkersUsed
        )
      );
      this.mod._moonlab_job_results_free(resPtr);
      return { numQubits, totalShots, outcomes, numWorkersUsed, workerSeconds };
    } finally {
      this.mod._free(resPtr);
    }
  }
  async toJson() {
    const needed = this.mod._moonlab_job_to_json(this.handle, 0, 0);
    if (needed < 0) {
      throw new SchedulerError(`to_json size-probe: rc=${needed}`, needed);
    }
    const cap = needed + 1;
    const buf = this.mod._malloc(cap);
    try {
      const written = this.mod._moonlab_job_to_json(this.handle, buf, cap);
      if (written < 0) {
        throw new SchedulerError(`to_json: rc=${written}`, written);
      }
      return new TextDecoder("utf-8").decode(
        this.mod.HEAPU8.subarray(buf, buf + written)
      );
    } finally {
      this.mod._free(buf);
    }
  }
};
function jsStringToHeapSched(mod, s2) {
  if (!s2) return 0;
  const len = new TextEncoder().encode(s2).length + 1;
  const ptr = mod._malloc(len);
  mod.stringToUTF8(s2, ptr, len);
  return ptr;
}
async function vendorNoiseProfileRegistryAvailable() {
  const mod = await getModule();
  return typeof mod._moonlab_register_vendor_noise_profile === "function";
}
async function registerVendorNoiseProfile(name, profile) {
  const mod = await getModule();
  if (!mod._moonlab_register_vendor_noise_profile) {
    throw new SchedulerError(
      "WASM build lacks the v1.0.3 vendor-noise profile registry",
      MOONLAB_SCHED_BAD_ARG
    );
  }
  const profPtr = mod._malloc(32);
  const namePtr = jsStringToHeapSched(mod, name);
  const descPtr = jsStringToHeapSched(mod, profile.description);
  try {
    mod.HEAPF64[profPtr >> 3] = profile.pGate1q;
    mod.HEAPF64[(profPtr >> 3) + 1] = profile.pGate2q;
    mod.HEAPF64[(profPtr >> 3) + 2] = profile.pReadout;
    mod.HEAPU32[(profPtr >> 2) + 6] = descPtr;
    const rc = mod._moonlab_register_vendor_noise_profile(namePtr, profPtr);
    if (rc !== MOONLAB_SCHED_OK) {
      throw new SchedulerError(
        `register_vendor_noise_profile(${name}): rc=${rc}`,
        rc
      );
    }
  } finally {
    mod._free(profPtr);
    mod._free(namePtr);
    if (descPtr) mod._free(descPtr);
  }
}
async function unregisterVendorNoiseProfile(name) {
  const mod = await getModule();
  if (!mod._moonlab_unregister_vendor_noise_profile) return;
  const namePtr = jsStringToHeapSched(mod, name);
  try {
    const rc = mod._moonlab_unregister_vendor_noise_profile(namePtr);
    if (rc !== MOONLAB_SCHED_OK) {
      throw new SchedulerError(
        `unregister_vendor_noise_profile(${name}): rc=${rc}`,
        rc
      );
    }
  } finally {
    mod._free(namePtr);
  }
}
async function lookupVendorNoiseProfile(name) {
  const mod = await getModule();
  if (!mod._moonlab_lookup_vendor_noise_profile) return null;
  const namePtr = jsStringToHeapSched(mod, name);
  try {
    const p = mod._moonlab_lookup_vendor_noise_profile(namePtr);
    if (p === 0) return null;
    const pf64 = p >> 3;
    const descPtr = mod.HEAPU32[(p >> 2) + 6];
    return {
      pGate1q: mod.HEAPF64[pf64],
      pGate2q: mod.HEAPF64[pf64 + 1],
      pReadout: mod.HEAPF64[pf64 + 2],
      description: descPtr ? mod.UTF8ToString(descPtr) : ""
    };
  } finally {
    mod._free(namePtr);
  }
}
async function listVendorNoiseProfiles() {
  const mod = await getModule();
  if (!mod._moonlab_num_vendor_noise_profiles || !mod._moonlab_list_vendor_noise_profiles) return [];
  const n = mod._moonlab_num_vendor_noise_profiles();
  if (n <= 0) return [];
  const buf = mod._malloc(n * 4);
  try {
    const written = mod._moonlab_list_vendor_noise_profiles(buf, n);
    const names = [];
    for (let i = 0; i < written; i++) {
      const ptr = mod.HEAPU32[(buf >> 2) + i];
      if (ptr) names.push(mod.UTF8ToString(ptr));
    }
    return names;
  } finally {
    mod._free(buf);
  }
}
var activeHookFnPtr = null;
var activeCallback = null;
async function setCompletionHook(callback) {
  const mod = await getModule();
  if (!mod._moonlab_scheduler_set_completion_hook) {
    throw new SchedulerError(
      "WASM build lacks the v1.0.3 scheduler completion hook",
      MOONLAB_SCHED_BAD_ARG
    );
  }
  if (activeHookFnPtr !== null) {
    mod.removeFunction?.(activeHookFnPtr);
    activeHookFnPtr = null;
    activeCallback = null;
  }
  if (callback === null) {
    const rc2 = mod._moonlab_scheduler_set_completion_hook(0, 0);
    if (rc2 !== MOONLAB_SCHED_OK) {
      throw new SchedulerError(`clear_completion_hook: rc=${rc2}`, rc2);
    }
    return;
  }
  if (!mod.addFunction) {
    throw new SchedulerError(
      "WASM build lacks addFunction; rebuild with ALLOW_TABLE_GROWTH=1",
      MOONLAB_SCHED_BAD_ARG
    );
  }
  const trampoline = (_jobPtr, resultsPtr, backendNamePtr, _ctx) => {
    try {
      if (!activeCallback || resultsPtr === 0) return;
      const r32 = resultsPtr >> 2;
      const info = {
        numQubits: mod.HEAP32[r32],
        totalShots: mod.HEAP32[r32 + 1],
        backendName: backendNamePtr ? mod.UTF8ToString(backendNamePtr) : null
      };
      activeCallback(info);
    } catch (e) {
      console.error("JS completion hook threw:", e);
    }
  };
  activeHookFnPtr = mod.addFunction(trampoline, "viiii");
  activeCallback = callback;
  const rc = mod._moonlab_scheduler_set_completion_hook(activeHookFnPtr, 0);
  if (rc !== MOONLAB_SCHED_OK) {
    mod.removeFunction?.(activeHookFnPtr);
    activeHookFnPtr = null;
    activeCallback = null;
    throw new SchedulerError(`set_completion_hook: rc=${rc}`, rc);
  }
}
async function clearCompletionHook() {
  return setCompletionHook(null);
}

// src/decoder.ts
var DecoderSlot = /* @__PURE__ */ ((DecoderSlot2) => {
  DecoderSlot2[DecoderSlot2["GREEDY"] = 0] = "GREEDY";
  DecoderSlot2[DecoderSlot2["MWPM_EXACT"] = 1] = "MWPM_EXACT";
  DecoderSlot2[DecoderSlot2["SBNN"] = 2] = "SBNN";
  DecoderSlot2[DecoderSlot2["LIBIRREP_SS"] = 3] = "LIBIRREP_SS";
  DecoderSlot2[DecoderSlot2["PYMATCHING"] = 4] = "PYMATCHING";
  return DecoderSlot2;
})(DecoderSlot || {});
var MOONLAB_DECODER_OK = 0;
var MOONLAB_DECODER_NOT_BUILT = -401;
var MOONLAB_DECODER_BAD_ARG = -402;
var MOONLAB_DECODER_INFEASIBLE = -403;
var MOONLAB_DECODER_OOM = -404;
var DecoderError = class extends Error {
  constructor(message, rc) {
    super(message);
    this.name = "DecoderError";
    this.rc = rc;
  }
};
var DecoderNotBuiltError = class extends DecoderError {
  constructor(slot) {
    super(`decoder slot ${DecoderSlot[slot]} not built`, MOONLAB_DECODER_NOT_BUILT);
    this.name = "DecoderNotBuiltError";
  }
};
async function slotAvailable(slot) {
  const mod = await getModule();
  return mod._moonlab_decoder_slot_available(slot) === 1;
}
async function slotName(slot) {
  const mod = await getModule();
  const ptr = mod._moonlab_decoder_slot_name(slot);
  return mod.UTF8ToString(ptr);
}
async function decode(slot, code, syndromes, rngSeed = 0n) {
  const mod = await getModule();
  const codePtr = mod._malloc(12);
  const inputPtr = mod._malloc(32);
  const sLen = syndromes.length;
  const synPtr = mod._malloc(sLen);
  const corrPtr = mod._malloc(code.numQubits);
  try {
    mod.HEAP32[codePtr >> 2] = code.distance;
    mod.HEAP32[(codePtr >> 2) + 1] = code.numQubits;
    mod.HEAP32[(codePtr >> 2) + 2] = code.isToric ? 1 : 0;
    mod.HEAPU8.set(syndromes, synPtr);
    mod.HEAPU8.fill(0, corrPtr, corrPtr + code.numQubits);
    mod.HEAP32[inputPtr >> 2] = codePtr;
    mod.HEAP32[(inputPtr >> 2) + 1] = synPtr;
    mod.HEAP32[(inputPtr >> 2) + 2] = corrPtr;
    mod.HEAP32[(inputPtr >> 2) + 3] = sLen;
    mod.HEAP32[(inputPtr >> 2) + 4] = Number(rngSeed & 0xFFFFFFFFn);
    mod.HEAP32[(inputPtr >> 2) + 5] = Number(rngSeed >> 32n & 0xFFFFFFFFn);
    const rc = mod._moonlab_decoder_decode(slot, inputPtr);
    if (rc === MOONLAB_DECODER_NOT_BUILT) throw new DecoderNotBuiltError(slot);
    if (rc !== MOONLAB_DECODER_OK) {
      throw new DecoderError(`decode(${DecoderSlot[slot]}): rc=${rc}`, rc);
    }
    return new Uint8Array(mod.HEAPU8.subarray(corrPtr, corrPtr + code.numQubits));
  } finally {
    mod._free(codePtr);
    mod._free(inputPtr);
    mod._free(synPtr);
    mod._free(corrPtr);
  }
}
function jsStringToHeap(mod, s2) {
  if (!s2) return 0;
  const len = new TextEncoder().encode(s2).length + 1;
  const ptr = mod._malloc(len);
  mod.stringToUTF8(s2, ptr, len);
  return ptr;
}
async function decoderRegistryAvailable() {
  const mod = await getModule();
  return typeof mod._moonlab_num_decoders === "function";
}
async function numDecoders() {
  const mod = await getModule();
  if (!mod._moonlab_num_decoders) return 0;
  return mod._moonlab_num_decoders();
}
async function listDecoders() {
  const mod = await getModule();
  if (!mod._moonlab_num_decoders || !mod._moonlab_list_decoders) return [];
  const n = mod._moonlab_num_decoders();
  if (n <= 0) return [];
  const buf = mod._malloc(n * 4);
  try {
    const written = mod._moonlab_list_decoders(buf, n);
    const names = [];
    for (let i = 0; i < written; i++) {
      const namePtr = mod.HEAPU32[(buf >> 2) + i];
      if (namePtr) names.push(mod.UTF8ToString(namePtr));
    }
    return names;
  } finally {
    mod._free(buf);
  }
}
async function lookupDecoder(name) {
  const mod = await getModule();
  if (!mod._moonlab_lookup_decoder) return null;
  const namePtr = jsStringToHeap(mod, name);
  try {
    const entryPtr = mod._moonlab_lookup_decoder(namePtr);
    if (entryPtr === 0) return null;
    const ep32 = entryPtr >> 2;
    const namePtr2 = mod.HEAPU32[ep32];
    const descPtr = mod.HEAPU32[ep32 + 3];
    return {
      name: namePtr2 ? mod.UTF8ToString(namePtr2) : "",
      description: descPtr ? mod.UTF8ToString(descPtr) : ""
    };
  } finally {
    mod._free(namePtr);
  }
}
var registeredDecoders = /* @__PURE__ */ new Map();
async function registerDecoder(name, callback, description = "") {
  const mod = await getModule();
  if (!mod._moonlab_register_decoder || !mod.addFunction) {
    throw new DecoderError(
      "WASM build lacks the v1.0.3 decoder registry or addFunction; rebuild with ALLOW_TABLE_GROWTH=1 and addFunction exported",
      MOONLAB_DECODER_BAD_ARG
    );
  }
  const trampoline = (inputPtr, _ctx) => {
    try {
      const ip32 = inputPtr >> 2;
      const codePtr = mod.HEAPU32[ip32];
      const synPtr = mod.HEAPU32[ip32 + 1];
      const corrPtr = mod.HEAPU32[ip32 + 2];
      const nStabilisers = mod.HEAP32[ip32 + 3];
      const rngLo = mod.HEAPU32[ip32 + 4];
      const rngHi = mod.HEAPU32[ip32 + 5];
      const cp32 = codePtr >> 2;
      const code = {
        distance: mod.HEAP32[cp32],
        numQubits: mod.HEAP32[cp32 + 1],
        isToric: mod.HEAP32[cp32 + 2] !== 0
      };
      const syndromes = new Uint8Array(
        mod.HEAPU8.subarray(synPtr, synPtr + nStabilisers)
      );
      const rngSeed = BigInt(rngHi) << 32n | BigInt(rngLo);
      const corr = callback(code, syndromes, rngSeed);
      if (corr.length < code.numQubits) return MOONLAB_DECODER_OOM;
      for (let q = 0; q < code.numQubits; q++) {
        mod.HEAPU8[corrPtr + q] = corr[q];
      }
      return MOONLAB_DECODER_OK;
    } catch (e) {
      console.error("JS decoder threw:", e);
      return MOONLAB_DECODER_OOM;
    }
  };
  const fnPtr = mod.addFunction(trampoline, "iii");
  const namePtr = jsStringToHeap(mod, name);
  const descPtr = jsStringToHeap(mod, description);
  try {
    const rc = mod._moonlab_register_decoder(namePtr, fnPtr, 0, descPtr);
    if (rc !== MOONLAB_DECODER_OK) {
      mod.removeFunction?.(fnPtr);
      throw new DecoderError(`register_decoder(${name}): rc=${rc}`, rc);
    }
    const prior = registeredDecoders.get(name);
    if (prior) mod.removeFunction?.(prior.fnPtr);
    registeredDecoders.set(name, { fnPtr, cb: callback });
  } finally {
    mod._free(namePtr);
    if (descPtr) mod._free(descPtr);
  }
}
async function unregisterDecoder(name) {
  const mod = await getModule();
  if (!mod._moonlab_unregister_decoder) return;
  const namePtr = jsStringToHeap(mod, name);
  try {
    const rc = mod._moonlab_unregister_decoder(namePtr);
    const slot = registeredDecoders.get(name);
    if (slot) {
      mod.removeFunction?.(slot.fnPtr);
      registeredDecoders.delete(name);
    }
    if (rc !== MOONLAB_DECODER_OK) {
      throw new DecoderError(`unregister_decoder(${name}): rc=${rc}`, rc);
    }
  } finally {
    mod._free(namePtr);
  }
}
async function decodeByName(name, code, syndromes, rngSeed = 0n) {
  const mod = await getModule();
  if (!mod._moonlab_decoder_decode_by_name) {
    throw new DecoderError(
      "WASM build lacks decode_by_name; rebuild with v1.0.3 exports",
      MOONLAB_DECODER_BAD_ARG
    );
  }
  const codePtr = mod._malloc(12);
  const inputPtr = mod._malloc(32);
  const sLen = syndromes.length;
  const synPtr = mod._malloc(sLen);
  const corrPtr = mod._malloc(code.numQubits);
  const namePtr = jsStringToHeap(mod, name);
  try {
    mod.HEAP32[codePtr >> 2] = code.distance;
    mod.HEAP32[(codePtr >> 2) + 1] = code.numQubits;
    mod.HEAP32[(codePtr >> 2) + 2] = code.isToric ? 1 : 0;
    mod.HEAPU8.set(syndromes, synPtr);
    mod.HEAPU8.fill(0, corrPtr, corrPtr + code.numQubits);
    mod.HEAP32[inputPtr >> 2] = codePtr;
    mod.HEAP32[(inputPtr >> 2) + 1] = synPtr;
    mod.HEAP32[(inputPtr >> 2) + 2] = corrPtr;
    mod.HEAP32[(inputPtr >> 2) + 3] = sLen;
    mod.HEAP32[(inputPtr >> 2) + 4] = Number(rngSeed & 0xFFFFFFFFn);
    mod.HEAP32[(inputPtr >> 2) + 5] = Number(rngSeed >> 32n & 0xFFFFFFFFn);
    const rc = mod._moonlab_decoder_decode_by_name(namePtr, inputPtr);
    if (rc !== MOONLAB_DECODER_OK) {
      throw new DecoderError(`decode_by_name(${name}): rc=${rc}`, rc);
    }
    return new Uint8Array(mod.HEAPU8.subarray(corrPtr, corrPtr + code.numQubits));
  } finally {
    mod._free(codePtr);
    mod._free(inputPtr);
    mod._free(synPtr);
    mod._free(corrPtr);
    mod._free(namePtr);
  }
}

// src/webgpu.ts
var BACKEND_NAMES = {
  0: "none",
  1: "metal",
  2: "cuda",
  3: "webgpu"
};
function runtimeWebGPUSupported() {
  if (typeof navigator === "undefined") {
    return false;
  }
  const nav = navigator;
  return typeof nav.gpu !== "undefined";
}
function tensorBackendFromCode(code) {
  return BACKEND_NAMES[code] ?? "unknown";
}
function canQueryBackend(module) {
  return typeof module._tensor_gpu_backend_type === "function";
}
async function isWebGPUAvailable() {
  const module = await getModule();
  if (typeof module._tensor_gpu_get_context === "function" && canQueryBackend(module)) {
    const ctxPtr = module._tensor_gpu_get_context();
    if (!ctxPtr) {
      return false;
    }
    return module._tensor_gpu_backend_type(ctxPtr) === 3;
  }
  if (typeof module._tensor_gpu_webgpu_available === "function") {
    return module._tensor_gpu_webgpu_available() !== 0;
  }
  return runtimeWebGPUSupported();
}
async function initializeWebGPUBackend() {
  const module = await getModule();
  if (typeof module._tensor_gpu_get_context !== "function" || !canQueryBackend(module)) {
    return false;
  }
  const ctxPtr = module._tensor_gpu_get_context();
  if (!ctxPtr) {
    return false;
  }
  return module._tensor_gpu_backend_type(ctxPtr) === 3;
}
async function getActiveTensorGPUBackend() {
  const module = await getModule();
  if (!canQueryBackend(module)) {
    return "unknown";
  }
  const backendCode = module._tensor_gpu_backend_type(0);
  return tensorBackendFromCode(backendCode);
}
async function isTensorGPUAvailable() {
  const module = await getModule();
  if (typeof module._tensor_gpu_available !== "function") {
    return false;
  }
  return module._tensor_gpu_available() !== 0;
}

// src/gpu-backend.ts
var GPU_BACKEND_NONE = 0;
var GPU_BACKEND_METAL = 1;
var GPU_BACKEND_WEBGPU = 2;
var GPU_BACKEND_OPENCL = 3;
var GPU_BACKEND_VULKAN = 4;
var GPU_BACKEND_CUDA = 5;
var GPU_BACKEND_CUQUANTUM = 6;
var GPU_BACKEND_AUTO = 7;
function backendTypeName(code) {
  switch (code) {
    case GPU_BACKEND_NONE:
      return "none";
    case GPU_BACKEND_METAL:
      return "metal";
    case GPU_BACKEND_WEBGPU:
      return "webgpu";
    case GPU_BACKEND_OPENCL:
      return "opencl";
    case GPU_BACKEND_VULKAN:
      return "vulkan";
    case GPU_BACKEND_CUDA:
      return "cuda";
    case GPU_BACKEND_CUQUANTUM:
      return "cuquantum";
    case GPU_BACKEND_AUTO:
      return "auto";
    default:
      return "unknown";
  }
}
async function isUnifiedGPUApiAvailable() {
  const module = await getModule();
  return typeof module._gpu_compute_init === "function" && typeof module._gpu_compute_free === "function" && typeof module._gpu_get_backend_type === "function" && typeof module._gpu_buffer_create_from_data === "function" && typeof module._gpu_buffer_read === "function" && typeof module._gpu_buffer_write === "function";
}
var GPUBackendSession = class _GPUBackendSession {
  constructor(module, ctxPtr) {
    this.disposed = false;
    this.module = module;
    this.memory = new WasmMemory(module);
    this.ctxPtr = ctxPtr;
  }
  static async create(preferred = GPU_BACKEND_AUTO) {
    const module = await getModule();
    if (typeof module._gpu_compute_init !== "function") {
      return null;
    }
    const ctxPtr = module._gpu_compute_init(preferred);
    if (!ctxPtr) {
      return null;
    }
    return new _GPUBackendSession(module, ctxPtr);
  }
  get pointer() {
    return this.ctxPtr;
  }
  get backendType() {
    this.ensureNotDisposed();
    if (typeof this.module._gpu_get_backend_type !== "function") {
      return GPU_BACKEND_NONE;
    }
    return this.module._gpu_get_backend_type(this.ctxPtr);
  }
  get backendName() {
    return backendTypeName(this.backendType);
  }
  get nativeAccelerated() {
    this.ensureNotDisposed();
    if (typeof this.module._gpu_is_native_accelerated !== "function") {
      return false;
    }
    return this.module._gpu_is_native_accelerated(this.ctxPtr) !== 0;
  }
  createBufferFromInterleaved(data) {
    this.ensureNotDisposed();
    if (typeof this.module._gpu_buffer_create_from_data !== "function") {
      throw new Error("Unified GPU buffer API not available");
    }
    const bytes = data.byteLength;
    const ptr = this.memory.alloc(bytes);
    this.memory.writeFloat64Array(ptr, data);
    const bufferPtr = this.module._gpu_buffer_create_from_data(this.ctxPtr, ptr, bytes);
    this.memory.free(ptr);
    if (!bufferPtr) {
      throw new Error("gpu_buffer_create_from_data failed");
    }
    return bufferPtr;
  }
  createBufferFromComplex(data) {
    const interleaved = new Float64Array(data.length * 2);
    for (let i = 0; i < data.length; i++) {
      interleaved[i * 2] = data[i].real;
      interleaved[i * 2 + 1] = data[i].imag;
    }
    return this.createBufferFromInterleaved(interleaved);
  }
  readInterleavedBuffer(bufferPtr, complexCount) {
    this.ensureNotDisposed();
    if (typeof this.module._gpu_buffer_read !== "function") {
      throw new Error("Unified GPU buffer read API not available");
    }
    const bytes = complexCount * 16;
    const outPtr = this.memory.alloc(bytes);
    const rc = this.module._gpu_buffer_read(bufferPtr, outPtr, bytes, 0);
    if (rc !== 0) {
      this.memory.free(outPtr);
      throw new Error(`gpu_buffer_read failed: ${rc}`);
    }
    const out = this.memory.readFloat64Array(outPtr, complexCount * 2);
    this.memory.free(outPtr);
    return out;
  }
  readComplexBuffer(bufferPtr, complexCount) {
    const interleaved = this.readInterleavedBuffer(bufferPtr, complexCount);
    const out = [];
    for (let i = 0; i < complexCount; i++) {
      out.push({
        real: interleaved[i * 2],
        imag: interleaved[i * 2 + 1]
      });
    }
    return out;
  }
  freeBuffer(bufferPtr) {
    if (typeof this.module._gpu_buffer_free === "function" && bufferPtr) {
      this.module._gpu_buffer_free(bufferPtr);
    }
  }
  hadamard(bufferPtr, qubit, stateDim) {
    this.ensureNotDisposed();
    if (typeof this.module._gpu_hadamard_u32 === "function") {
      return this.module._gpu_hadamard_u32(this.ctxPtr, bufferPtr, qubit, stateDim >>> 0);
    }
    if (typeof this.module._gpu_hadamard !== "function") return -7;
    return this.module._gpu_hadamard(this.ctxPtr, bufferPtr, qubit, BigInt(stateDim));
  }
  hadamardAll(bufferPtr, numQubits, stateDim) {
    this.ensureNotDisposed();
    if (typeof this.module._gpu_hadamard_all_u32 === "function") {
      return this.module._gpu_hadamard_all_u32(this.ctxPtr, bufferPtr, numQubits, stateDim >>> 0);
    }
    if (typeof this.module._gpu_hadamard_all !== "function") return -7;
    return this.module._gpu_hadamard_all(this.ctxPtr, bufferPtr, numQubits, BigInt(stateDim));
  }
  pauliX(bufferPtr, qubit, stateDim) {
    this.ensureNotDisposed();
    if (typeof this.module._gpu_pauli_x_u32 === "function") {
      return this.module._gpu_pauli_x_u32(this.ctxPtr, bufferPtr, qubit, stateDim >>> 0);
    }
    if (typeof this.module._gpu_pauli_x !== "function") return -7;
    return this.module._gpu_pauli_x(this.ctxPtr, bufferPtr, qubit, BigInt(stateDim));
  }
  pauliZ(bufferPtr, qubit, stateDim) {
    this.ensureNotDisposed();
    if (typeof this.module._gpu_pauli_z_u32 === "function") {
      return this.module._gpu_pauli_z_u32(this.ctxPtr, bufferPtr, qubit, stateDim >>> 0);
    }
    if (typeof this.module._gpu_pauli_z !== "function") return -7;
    return this.module._gpu_pauli_z(this.ctxPtr, bufferPtr, qubit, BigInt(stateDim));
  }
  phase(bufferPtr, qubit, theta, stateDim) {
    this.ensureNotDisposed();
    if (typeof this.module._gpu_phase_u32 === "function") {
      return this.module._gpu_phase_u32(this.ctxPtr, bufferPtr, qubit, theta, stateDim >>> 0);
    }
    if (typeof this.module._gpu_phase !== "function") return -7;
    return this.module._gpu_phase(this.ctxPtr, bufferPtr, qubit, theta, BigInt(stateDim));
  }
  cnot(bufferPtr, control, target, stateDim) {
    this.ensureNotDisposed();
    if (typeof this.module._gpu_cnot_u32 === "function") {
      return this.module._gpu_cnot_u32(this.ctxPtr, bufferPtr, control, target, stateDim >>> 0);
    }
    if (typeof this.module._gpu_cnot !== "function") return -7;
    return this.module._gpu_cnot(this.ctxPtr, bufferPtr, control, target, BigInt(stateDim));
  }
  rz(bufferPtr, qubit, theta, stateDim) {
    this.ensureNotDisposed();
    if (typeof this.module._gpu_rz_u32 === "function") {
      return this.module._gpu_rz_u32(this.ctxPtr, bufferPtr, qubit, theta, stateDim >>> 0);
    }
    if (typeof this.module._gpu_rz !== "function") return -7;
    return this.module._gpu_rz(this.ctxPtr, bufferPtr, qubit, theta, BigInt(stateDim));
  }
  cz(bufferPtr, control, target, stateDim) {
    this.ensureNotDisposed();
    if (typeof this.module._gpu_cz_u32 === "function") {
      return this.module._gpu_cz_u32(this.ctxPtr, bufferPtr, control, target, stateDim >>> 0);
    }
    if (typeof this.module._gpu_cz !== "function") return -7;
    return this.module._gpu_cz(this.ctxPtr, bufferPtr, control, target, BigInt(stateDim));
  }
  swap(bufferPtr, qubitA, qubitB, stateDim) {
    this.ensureNotDisposed();
    if (typeof this.module._gpu_swap_u32 === "function") {
      return this.module._gpu_swap_u32(this.ctxPtr, bufferPtr, qubitA, qubitB, stateDim >>> 0);
    }
    if (typeof this.module._gpu_swap !== "function") return -7;
    return this.module._gpu_swap(this.ctxPtr, bufferPtr, qubitA, qubitB, BigInt(stateDim));
  }
  computeProbabilities(amplitudesBufferPtr, stateDim) {
    this.ensureNotDisposed();
    if (typeof this.module._gpu_buffer_create !== "function" || typeof this.module._gpu_compute_probabilities !== "function" || typeof this.module._gpu_buffer_read !== "function") {
      throw new Error("Unified GPU probability API not available");
    }
    const probabilitiesBuffer = this.module._gpu_buffer_create(this.ctxPtr, stateDim * 8);
    if (!probabilitiesBuffer) {
      throw new Error("gpu_buffer_create failed for probabilities");
    }
    try {
      const rc = typeof this.module._gpu_compute_probabilities_u32 === "function" ? this.module._gpu_compute_probabilities_u32(
        this.ctxPtr,
        amplitudesBufferPtr,
        probabilitiesBuffer,
        stateDim >>> 0
      ) : this.module._gpu_compute_probabilities(
        this.ctxPtr,
        amplitudesBufferPtr,
        probabilitiesBuffer,
        BigInt(stateDim)
      );
      if (rc !== 0) {
        throw new Error(`gpu_compute_probabilities failed: ${rc}`);
      }
      const outPtr = this.memory.alloc(stateDim * 8);
      const readRc = this.module._gpu_buffer_read(probabilitiesBuffer, outPtr, stateDim * 8, 0);
      if (readRc !== 0) {
        this.memory.free(outPtr);
        throw new Error(`gpu_buffer_read probabilities failed: ${readRc}`);
      }
      const out = this.memory.readFloat64Array(outPtr, stateDim);
      this.memory.free(outPtr);
      return out;
    } finally {
      this.freeBuffer(probabilitiesBuffer);
    }
  }
  sumSquaredMagnitudes(amplitudesBufferPtr, stateDim) {
    this.ensureNotDisposed();
    if (typeof this.module._gpu_sum_squared_magnitudes !== "function") {
      throw new Error("gpu_sum_squared_magnitudes not available");
    }
    const outPtr = this.memory.allocFloat64Array(1);
    const rc = typeof this.module._gpu_sum_squared_magnitudes_u32 === "function" ? this.module._gpu_sum_squared_magnitudes_u32(
      this.ctxPtr,
      amplitudesBufferPtr,
      stateDim >>> 0,
      outPtr
    ) : this.module._gpu_sum_squared_magnitudes(
      this.ctxPtr,
      amplitudesBufferPtr,
      BigInt(stateDim),
      outPtr
    );
    if (rc !== 0) {
      this.memory.free(outPtr);
      throw new Error(`gpu_sum_squared_magnitudes failed: ${rc}`);
    }
    const result = this.memory.readFloat64(outPtr);
    this.memory.free(outPtr);
    return result;
  }
  normalize(amplitudesBufferPtr, norm2, stateDim) {
    this.ensureNotDisposed();
    if (typeof this.module._gpu_normalize_u32 === "function") {
      return this.module._gpu_normalize_u32(this.ctxPtr, amplitudesBufferPtr, norm2, stateDim >>> 0);
    }
    if (typeof this.module._gpu_normalize !== "function") return -7;
    return this.module._gpu_normalize(this.ctxPtr, amplitudesBufferPtr, norm2, BigInt(stateDim));
  }
  dispose() {
    if (this.disposed) return;
    if (typeof this.module._gpu_compute_free === "function" && this.ctxPtr) {
      this.module._gpu_compute_free(this.ctxPtr);
    }
    this.memory.freeAll();
    this.disposed = true;
  }
  ensureNotDisposed() {
    if (this.disposed) {
      throw new Error("GPUBackendSession has been disposed");
    }
  }
};

// src/_wasm-helpers.ts
function createFinalizerRegistry(cleanupCallback) {
  const ctor = globalThis.FinalizationRegistry;
  if (typeof ctor !== "function") return null;
  return new ctor(cleanupCallback);
}
function dv(mod) {
  return new DataView(mod.HEAPU8.buffer);
}
function writeU32(mod, ptr, val) {
  dv(mod).setUint32(ptr, val >>> 0, true);
}
function readU32(mod, ptr) {
  return dv(mod).getUint32(ptr, true);
}
function readI32(mod, ptr) {
  return dv(mod).getInt32(ptr, true);
}
function readU64(mod, ptr) {
  return dv(mod).getBigUint64(ptr, true);
}
function writeF642(mod, ptr, val) {
  dv(mod).setFloat64(ptr, val, true);
}
function readF64(mod, ptr) {
  return dv(mod).getFloat64(ptr, true);
}
function mallocOrThrow(mod, bytes) {
  if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes > 2147483647) {
    throw new RangeError(`Invalid WASM allocation size: ${bytes}`);
  }
  const size = Math.max(1, bytes);
  const ptr = mod._malloc(size);
  if (!ptr) {
    throw new Error(`WASM _malloc(${size}) returned NULL`);
  }
  return ptr;
}
function writeCString(mod, str) {
  const encoded = new TextEncoder().encode(str);
  const ptr = mallocOrThrow(mod, encoded.length + 1);
  mod.HEAPU8.set(encoded, ptr);
  mod.HEAPU8[ptr + encoded.length] = 0;
  return ptr;
}
function readCString(mod, ptr, maxBytes) {
  if (!ptr) return "";
  if (typeof mod.UTF8ToString === "function") {
    return mod.UTF8ToString(ptr, maxBytes);
  }
  const heap = mod.HEAPU8;
  let end = ptr;
  const limit = maxBytes !== void 0 ? ptr + maxBytes : heap.length;
  while (end < limit && heap[end] !== 0) end++;
  return new TextDecoder().decode(heap.slice(ptr, end));
}
function writeFloat64Array(mod, arr) {
  const bytes = Math.max(8, arr.length * 8);
  const ptr = mallocOrThrow(mod, bytes);
  const view = dv(mod);
  for (let i = 0; i < arr.length; i++) {
    view.setFloat64(ptr + i * 8, arr[i], true);
  }
  return ptr;
}
function readFloat64Array(mod, ptr, len) {
  const out = new Float64Array(len);
  const view = dv(mod);
  for (let i = 0; i < len; i++) {
    out[i] = view.getFloat64(ptr + i * 8, true);
  }
  return out;
}
function writeUint32Array(mod, arr) {
  const bytes = Math.max(4, arr.length * 4);
  const ptr = mallocOrThrow(mod, bytes);
  const view = dv(mod);
  for (let i = 0; i < arr.length; i++) {
    view.setUint32(ptr + i * 4, arr[i] >>> 0, true);
  }
  return ptr;
}
function writeUint8Array(mod, arr) {
  const bytes = Math.max(1, arr.length);
  const ptr = mallocOrThrow(mod, bytes);
  if (arr instanceof Uint8Array) {
    mod.HEAPU8.set(arr, ptr);
  } else {
    for (let i = 0; i < arr.length; i++) {
      mod.HEAPU8[ptr + i] = arr[i] & 255;
    }
  }
  return ptr;
}
function writeBigUint64Array(mod, arr) {
  const bytes = Math.max(8, arr.length * 8);
  const ptr = mallocOrThrow(mod, bytes);
  const view = dv(mod);
  for (let i = 0; i < arr.length; i++) {
    view.setBigUint64(ptr + i * 8, BigInt(arr[i]), true);
  }
  return ptr;
}
function readBigUint64Array(mod, ptr, len) {
  const out = new BigUint64Array(len);
  const view = dv(mod);
  for (let i = 0; i < len; i++) {
    out[i] = view.getBigUint64(ptr + i * 8, true);
  }
  return out;
}
function zeroAndFree(mod, ptr, byteLen) {
  if (!ptr) return;
  if (byteLen > 0) {
    mod.HEAPU8.fill(0, ptr, ptr + byteLen);
  }
  mod._free(ptr);
}

// src/nondense.ts
var StateRep = /* @__PURE__ */ ((StateRep2) => {
  StateRep2[StateRep2["DENSE"] = 0] = "DENSE";
  StateRep2[StateRep2["SPARSE"] = 1] = "SPARSE";
  StateRep2[StateRep2["SYMMETRY_SECTOR"] = 2] = "SYMMETRY_SECTOR";
  StateRep2[StateRep2["LIMDD"] = 3] = "LIMDD";
  StateRep2[StateRep2["COMPRESSED"] = 4] = "COMPRESSED";
  StateRep2[StateRep2["ADAPTIVE"] = 5] = "ADAPTIVE";
  return StateRep2;
})(StateRep || {});
var NdStatus = /* @__PURE__ */ ((NdStatus2) => {
  NdStatus2[NdStatus2["OK"] = 0] = "OK";
  NdStatus2[NdStatus2["ERR_INVALID"] = -1] = "ERR_INVALID";
  NdStatus2[NdStatus2["ERR_OOM"] = -2] = "ERR_OOM";
  NdStatus2[NdStatus2["ERR_QUBIT"] = -3] = "ERR_QUBIT";
  NdStatus2[NdStatus2["ERR_SECTOR_VIOLATION"] = -4] = "ERR_SECTOR_VIOLATION";
  NdStatus2[NdStatus2["ERR_CAPACITY"] = -5] = "ERR_CAPACITY";
  NdStatus2[NdStatus2["ERR_UNSUPPORTED"] = -6] = "ERR_UNSUPPORTED";
  return NdStatus2;
})(NdStatus || {});
var NdPauli = /* @__PURE__ */ ((NdPauli2) => {
  NdPauli2[NdPauli2["I"] = 0] = "I";
  NdPauli2[NdPauli2["X"] = 1] = "X";
  NdPauli2[NdPauli2["Y"] = 2] = "Y";
  NdPauli2[NdPauli2["Z"] = 3] = "Z";
  return NdPauli2;
})(NdPauli || {});
var NonDenseError = class extends Error {
  constructor(message, rc) {
    super(message);
    this.name = "NonDenseError";
    this.rc = rc;
  }
};
var BITVEC_BYTES = 128;
var BITVEC_WORDS = 16;
var MASK64 = (BigInt(1) << BigInt(64)) - BigInt(1);
function bitvecFromBigInt(value) {
  let v = typeof value === "bigint" ? value : BigInt(value);
  if (v < BigInt(0)) {
    throw new NonDenseError("bitvec value must be non-negative", -1 /* ERR_INVALID */);
  }
  const buf = new Uint8Array(BITVEC_BYTES);
  const view = new DataView(buf.buffer);
  for (let w = 0; w < BITVEC_WORDS; w++) {
    view.setBigUint64(w * 8, v & MASK64, true);
    v >>= BigInt(64);
  }
  return buf;
}
function bitvecToBigInt(bytes, offset = 0) {
  if (bytes.byteLength - offset < BITVEC_BYTES) {
    throw new NonDenseError("bitvec buffer shorter than 128 bytes", -1 /* ERR_INVALID */);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset + offset, BITVEC_BYTES);
  let out = BigInt(0);
  for (let w = BITVEC_WORDS - 1; w >= 0; w--) {
    out = out << BigInt(64) | view.getBigUint64(w * 8, true);
  }
  return out;
}
function assertFiniteScalar(name, val) {
  if (!Number.isFinite(val)) {
    throw new NonDenseError(`${name} must be a finite number, got ${val}`, -1 /* ERR_INVALID */);
  }
}
function assertPositiveInt(name, val) {
  if (!Number.isInteger(val) || val < 1 || val > 2147483647) {
    throw new NonDenseError(
      `${name} (${val}) must be a positive integer <= 0x7fffffff`,
      -1 /* ERR_INVALID */
    );
  }
}
function assertNonNegativeInt(name, val) {
  if (!Number.isInteger(val) || val < 0 || val > 2147483647) {
    throw new NonDenseError(
      `${name} (${val}) must be a non-negative integer <= 0x7fffffff`,
      -1 /* ERR_INVALID */
    );
  }
}
function assertMaxBytes(name, count, elemBytes) {
  if (!Number.isSafeInteger(count) || count < 0 || count > Math.floor(2147483647 / elemBytes)) {
    throw new NonDenseError(
      `${name} allocation (${count} * ${elemBytes} bytes) exceeds 32-bit WASM limit`,
      -1 /* ERR_INVALID */
    );
  }
  return count * elemBytes;
}
function allocAndWriteBitvec(mod, basis) {
  const bytes = bitvecFromBigInt(basis);
  const ptr = mallocOrThrow(mod, BITVEC_BYTES);
  mod.HEAPU8.set(bytes, ptr);
  return ptr;
}
function buildNdConfigPtr(mod, cfg) {
  if (!cfg) return 0;
  const sz = mod._moonlab_wasm_sizeof_nd_config();
  const ptr = mallocOrThrow(mod, sz);
  mod._moonlab_wasm_nd_config_init(
    ptr,
    cfg.pruneThreshold ?? -1,
    cfg.maxNnz ?? 0,
    cfg.renormalizeAfterPrune ? 1 : 0,
    cfg.enableDeferredGates === false ? 0 : 1,
    cfg.memoryBudgetBytes ?? 0,
    cfg.maxL2Error ?? -1,
    cfg.compressBits ?? 16,
    cfg.densePromoteMaxQubits ?? 20
  );
  return ptr;
}
var ndRegistry = createFinalizerRegistry(({ ptr, mod }) => {
  if (ptr) mod._moonlab_nd_state_free(ptr);
});
var NonDenseState = class _NonDenseState {
  constructor(ptr, mod) {
    this.disposed = false;
    this.ptr = ptr;
    this.mod = mod;
    ndRegistry?.register(this, { ptr, mod }, this);
  }
  static async create(numQubits, rep = 1 /* SPARSE */, config, loadOptions) {
    assertPositiveInt("numQubits", numQubits);
    const mod = await getModule(loadOptions);
    let cfgPtr = 0;
    try {
      cfgPtr = buildNdConfigPtr(mod, config);
      const ptr = mod._moonlab_nd_state_create(numQubits, rep, cfgPtr);
      if (!ptr) {
        throw new NonDenseError(
          `Failed to create NonDenseState(numQubits=${numQubits}, rep=${rep})`,
          -1 /* ERR_INVALID */
        );
      }
      return new _NonDenseState(ptr, mod);
    } finally {
      if (cfgPtr) mod._free(cfgPtr);
    }
  }
  static async createSector(numQubits, numParticles, options) {
    assertPositiveInt("numQubits", numQubits);
    assertNonNegativeInt("numParticles", numParticles);
    if (options?.nUp !== void 0) assertNonNegativeInt("nUp", options.nUp);
    if (options?.nDown !== void 0) assertNonNegativeInt("nDown", options.nDown);
    const mod = await getModule(options?.loadOptions);
    let cfgPtr = 0;
    try {
      cfgPtr = buildNdConfigPtr(mod, options?.config);
      const ptr = mod._moonlab_nd_state_create_sector(
        numQubits,
        numParticles,
        options?.spinConserved ? 1 : 0,
        options?.nUp ?? 0,
        options?.nDown ?? 0,
        cfgPtr
      );
      if (!ptr) {
        throw new NonDenseError(
          `Failed to create symmetry-sector state(numQubits=${numQubits}, nParticles=${numParticles})`,
          -4 /* ERR_SECTOR_VIOLATION */
        );
      }
      return new _NonDenseState(ptr, mod);
    } finally {
      if (cfgPtr) mod._free(cfgPtr);
    }
  }
  /** @internal */
  get handle() {
    this.ensureLive();
    return this.ptr;
  }
  ensureLive() {
    if (this.disposed || !this.ptr) {
      throw new NonDenseError("NonDenseState has been disposed", -1 /* ERR_INVALID */);
    }
  }
  checkRc(rc, op) {
    if (rc !== 0 /* OK */) {
      throw new NonDenseError(`${op} failed with status ${rc}`, rc);
    }
    return this;
  }
  clone() {
    this.ensureLive();
    const cloned = this.mod._moonlab_nd_state_clone(this.ptr);
    if (!cloned) {
      throw new NonDenseError("moonlab_nd_state_clone failed", -2 /* ERR_OOM */);
    }
    return new _NonDenseState(cloned, this.mod);
  }
  setBasis(basis) {
    this.ensureLive();
    const bvPtr = allocAndWriteBitvec(this.mod, basis);
    try {
      return this.checkRc(this.mod._moonlab_nd_set_basis(this.ptr, bvPtr), "moonlab_nd_set_basis");
    } finally {
      this.mod._free(bvPtr);
    }
  }
  getAmplitude(basis) {
    this.ensureLive();
    bitvecFromBigInt(basis);
    let bvPtr = 0;
    let outPtr = 0;
    try {
      bvPtr = allocAndWriteBitvec(this.mod, basis);
      outPtr = mallocOrThrow(this.mod, 16);
      this.checkRc(
        this.mod._moonlab_nd_get_amplitude(this.ptr, bvPtr, outPtr),
        "moonlab_nd_get_amplitude"
      );
      return {
        real: readF64(this.mod, outPtr),
        imag: readF64(this.mod, outPtr + 8)
      };
    } finally {
      if (outPtr) this.mod._free(outPtr);
      if (bvPtr) this.mod._free(bvPtr);
    }
  }
  apply1q(q, u00, u01, u10, u11) {
    this.ensureLive();
    assertFiniteScalar("apply1q(u00.real)", u00.real);
    assertFiniteScalar("apply1q(u00.imag)", u00.imag);
    assertFiniteScalar("apply1q(u01.real)", u01.real);
    assertFiniteScalar("apply1q(u01.imag)", u01.imag);
    assertFiniteScalar("apply1q(u10.real)", u10.real);
    assertFiniteScalar("apply1q(u10.imag)", u10.imag);
    assertFiniteScalar("apply1q(u11.real)", u11.real);
    assertFiniteScalar("apply1q(u11.imag)", u11.imag);
    const rc = this.mod._moonlab_wasm_nd_apply_1q(
      this.ptr,
      q,
      u00.real,
      u00.imag,
      u01.real,
      u01.imag,
      u10.real,
      u10.imag,
      u11.real,
      u11.imag
    );
    return this.checkRc(rc, "moonlab_nd_apply_1q");
  }
  apply2q(q0, q1, u4) {
    this.ensureLive();
    if (u4 instanceof Float64Array) {
      if (u4.length !== 32) {
        throw new NonDenseError("u4 Float64Array must have length 32", -1 /* ERR_INVALID */);
      }
    } else if (u4.length !== 16) {
      throw new NonDenseError("u4 Complex[] must have length 16", -1 /* ERR_INVALID */);
    }
    let u4Ptr = 0;
    try {
      u4Ptr = mallocOrThrow(this.mod, 16 * 16);
      if (u4 instanceof Float64Array) {
        for (let i = 0; i < 32; i++) {
          writeF642(this.mod, u4Ptr + i * 8, u4[i]);
        }
      } else {
        for (let i = 0; i < 16; i++) {
          writeF642(this.mod, u4Ptr + i * 16, u4[i].real);
          writeF642(this.mod, u4Ptr + i * 16 + 8, u4[i].imag);
        }
      }
      return this.checkRc(
        this.mod._moonlab_nd_apply_2q(this.ptr, q0, q1, u4Ptr),
        "moonlab_nd_apply_2q"
      );
    } finally {
      if (u4Ptr) this.mod._free(u4Ptr);
    }
  }
  applyX(q) {
    this.ensureLive();
    return this.checkRc(this.mod._moonlab_nd_apply_x(this.ptr, q), "moonlab_nd_apply_x");
  }
  applyY(q) {
    this.ensureLive();
    return this.checkRc(this.mod._moonlab_nd_apply_y(this.ptr, q), "moonlab_nd_apply_y");
  }
  applyZ(q) {
    this.ensureLive();
    return this.checkRc(this.mod._moonlab_nd_apply_z(this.ptr, q), "moonlab_nd_apply_z");
  }
  applyH(q) {
    this.ensureLive();
    return this.checkRc(this.mod._moonlab_nd_apply_h(this.ptr, q), "moonlab_nd_apply_h");
  }
  applyS(q) {
    this.ensureLive();
    return this.checkRc(this.mod._moonlab_nd_apply_s(this.ptr, q), "moonlab_nd_apply_s");
  }
  applyT(q) {
    this.ensureLive();
    return this.checkRc(this.mod._moonlab_nd_apply_t(this.ptr, q), "moonlab_nd_apply_t");
  }
  applyRx(q, theta) {
    this.ensureLive();
    assertFiniteScalar("applyRx(theta)", theta);
    return this.checkRc(this.mod._moonlab_nd_apply_rx(this.ptr, q, theta), "moonlab_nd_apply_rx");
  }
  applyRy(q, theta) {
    this.ensureLive();
    assertFiniteScalar("applyRy(theta)", theta);
    return this.checkRc(this.mod._moonlab_nd_apply_ry(this.ptr, q, theta), "moonlab_nd_apply_ry");
  }
  applyRz(q, theta) {
    this.ensureLive();
    assertFiniteScalar("applyRz(theta)", theta);
    return this.checkRc(this.mod._moonlab_nd_apply_rz(this.ptr, q, theta), "moonlab_nd_apply_rz");
  }
  applyCnot(ctrl, target) {
    this.ensureLive();
    return this.checkRc(
      this.mod._moonlab_nd_apply_cnot(this.ptr, ctrl, target),
      "moonlab_nd_apply_cnot"
    );
  }
  applyCz(q0, q1) {
    this.ensureLive();
    return this.checkRc(this.mod._moonlab_nd_apply_cz(this.ptr, q0, q1), "moonlab_nd_apply_cz");
  }
  applySwap(q0, q1) {
    this.ensureLive();
    return this.checkRc(
      this.mod._moonlab_nd_apply_swap(this.ptr, q0, q1),
      "moonlab_nd_apply_swap"
    );
  }
  applyGivens(q0, q1, theta) {
    this.ensureLive();
    assertFiniteScalar("applyGivens(theta)", theta);
    return this.checkRc(
      this.mod._moonlab_nd_apply_givens(this.ptr, q0, q1, theta),
      "moonlab_nd_apply_givens"
    );
  }
  applyMcx(ctrls, target) {
    this.ensureLive();
    const ctrlsPtr = writeUint32Array(this.mod, ctrls);
    try {
      return this.checkRc(
        this.mod._moonlab_nd_apply_mcx(this.ptr, ctrlsPtr, ctrls.length, target),
        "moonlab_nd_apply_mcx"
      );
    } finally {
      this.mod._free(ctrlsPtr);
    }
  }
  flush() {
    this.ensureLive();
    return this.checkRc(this.mod._moonlab_nd_flush(this.ptr), "moonlab_nd_flush");
  }
  expectationPauli(terms) {
    this.ensureLive();
    assertMaxBytes("terms", terms.length, 4);
    let opsPtr = 0;
    let qubitsPtr = 0;
    let outPtr = 0;
    try {
      opsPtr = writeUint32Array(
        this.mod,
        terms.map((t) => t.pauli)
      );
      qubitsPtr = writeUint32Array(
        this.mod,
        terms.map((t) => t.qubit)
      );
      outPtr = mallocOrThrow(this.mod, 8);
      this.checkRc(
        this.mod._moonlab_nd_expectation_pauli(this.ptr, opsPtr, qubitsPtr, terms.length, outPtr),
        "moonlab_nd_expectation_pauli"
      );
      return readF64(this.mod, outPtr);
    } finally {
      if (outPtr) this.mod._free(outPtr);
      if (qubitsPtr) this.mod._free(qubitsPtr);
      if (opsPtr) this.mod._free(opsPtr);
    }
  }
  normSq() {
    this.ensureLive();
    const outPtr = mallocOrThrow(this.mod, 8);
    try {
      this.checkRc(this.mod._moonlab_nd_norm_sq(this.ptr, outPtr), "moonlab_nd_norm_sq");
      return readF64(this.mod, outPtr);
    } finally {
      this.mod._free(outPtr);
    }
  }
  innerProduct(other) {
    this.ensureLive();
    other.ensureLive();
    const outPtr = mallocOrThrow(this.mod, 16);
    try {
      this.checkRc(
        this.mod._moonlab_nd_inner_product(this.ptr, other.ptr, outPtr),
        "moonlab_nd_inner_product"
      );
      return {
        real: readF64(this.mod, outPtr),
        imag: readF64(this.mod, outPtr + 8)
      };
    } finally {
      this.mod._free(outPtr);
    }
  }
  sample(numShots, seed = BigInt(1)) {
    this.ensureLive();
    const maxShots = Math.floor(2147483647 / BITVEC_BYTES);
    if (!Number.isInteger(numShots) || numShots < 0 || numShots > maxShots) {
      throw new NonDenseError(
        `numShots (${numShots}) must be a non-negative integer <= ${maxShots}`,
        -1 /* ERR_INVALID */
      );
    }
    if (numShots === 0) return [];
    let outPtr = 0;
    try {
      outPtr = mallocOrThrow(this.mod, numShots * BITVEC_BYTES);
      this.checkRc(
        this.mod._moonlab_nd_sample(this.ptr, numShots, BigInt(seed), outPtr),
        "moonlab_nd_sample"
      );
      const heapView = dv(this.mod);
      const results = [];
      for (let s2 = 0; s2 < numShots; s2++) {
        const base = outPtr + s2 * BITVEC_BYTES;
        let acc = BigInt(0);
        for (let w = BITVEC_WORDS - 1; w >= 0; w--) {
          acc = acc << BigInt(64) | heapView.getBigUint64(base + w * 8, true);
        }
        results.push(acc);
      }
      return results;
    } finally {
      if (outPtr) this.mod._free(outPtr);
    }
  }
  convert(targetRep) {
    this.ensureLive();
    return this.checkRc(
      this.mod._moonlab_nd_convert(this.ptr, targetRep),
      "moonlab_nd_convert"
    );
  }
  telemetry() {
    this.ensureLive();
    const buf = mallocOrThrow(this.mod, 48);
    try {
      const repPtr = buf;
      const nqPtr = buf + 4;
      const entriesPtr = buf + 8;
      const memPtr = buf + 12;
      const l2Ptr = buf + 16;
      const migPtr = buf + 24;
      const defPtr = buf + 32;
      const partPtr = buf + 36;
      this.checkRc(
        this.mod._moonlab_wasm_nd_telemetry_read(
          this.ptr,
          repPtr,
          nqPtr,
          entriesPtr,
          memPtr,
          l2Ptr,
          migPtr,
          defPtr,
          partPtr
        ),
        "moonlab_nd_telemetry"
      );
      return {
        activeRep: readU32(this.mod, repPtr),
        numQubits: readU32(this.mod, nqPtr),
        activeEntries: readU32(this.mod, entriesPtr),
        memoryBytes: readU32(this.mod, memPtr),
        cumulativeL2Error: readF64(this.mod, l2Ptr),
        migrationsCount: readU64(this.mod, migPtr),
        deferredGatesQueued: readU32(this.mod, defPtr),
        particleCount: readU32(this.mod, partPtr)
      };
    } finally {
      this.mod._free(buf);
    }
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    ndRegistry?.unregister(this);
    if (this.ptr) {
      this.mod._moonlab_nd_state_free(this.ptr);
      this.ptr = 0;
    }
  }
  free() {
    this.dispose();
  }
};

// src/pauli-sparse.ts
var PAULI_MAX_QUBITS = 1024;
var PAULI_WORDS = 16;
var PAULI_STR_BYTES = 256;
var SparsePauliOp = /* @__PURE__ */ ((SparsePauliOp2) => {
  SparsePauliOp2[SparsePauliOp2["I"] = 0] = "I";
  SparsePauliOp2[SparsePauliOp2["X"] = 1] = "X";
  SparsePauliOp2[SparsePauliOp2["Z"] = 2] = "Z";
  SparsePauliOp2[SparsePauliOp2["Y"] = 3] = "Y";
  return SparsePauliOp2;
})(SparsePauliOp || {});
var FermionMap = /* @__PURE__ */ ((FermionMap2) => {
  FermionMap2[FermionMap2["JORDAN_WIGNER"] = 0] = "JORDAN_WIGNER";
  FermionMap2[FermionMap2["PARITY"] = 1] = "PARITY";
  FermionMap2[FermionMap2["BRAVYI_KITAEV"] = 2] = "BRAVYI_KITAEV";
  return FermionMap2;
})(FermionMap || {});
var ZneMethod = /* @__PURE__ */ ((ZneMethod2) => {
  ZneMethod2[ZneMethod2["LINEAR"] = 0] = "LINEAR";
  ZneMethod2[ZneMethod2["RICHARDSON"] = 1] = "RICHARDSON";
  ZneMethod2[ZneMethod2["EXPONENTIAL"] = 2] = "EXPONENTIAL";
  return ZneMethod2;
})(ZneMethod || {});
var PauliSparseError = class extends Error {
  constructor(message, rc) {
    super(message);
    this.name = "PauliSparseError";
    this.rc = rc;
  }
};
function assertPositiveInt2(name, val) {
  if (!Number.isInteger(val) || val < 1 || val > 2147483647) {
    throw new PauliSparseError(`${name} (${val}) must be a positive integer <= 0x7fffffff`, -1);
  }
}
function assertNonNegativeInt2(name, val) {
  if (!Number.isInteger(val) || val < 0 || val > 2147483647) {
    throw new PauliSparseError(
      `${name} (${val}) must be a non-negative integer <= 0x7fffffff`,
      -1
    );
  }
}
function assertMaxBytes2(name, count, elemBytes) {
  if (!Number.isSafeInteger(count) || count < 0 || count > Math.floor(2147483647 / elemBytes)) {
    throw new PauliSparseError(
      `${name} allocation (${count} * ${elemBytes} bytes) exceeds 32-bit WASM limit`,
      -1
    );
  }
  return count * elemBytes;
}
var PauliStr = class _PauliStr {
  constructor() {
    this.x = new BigUint64Array(PAULI_WORDS);
    this.z = new BigUint64Array(PAULI_WORDS);
  }
  static identity() {
    return new _PauliStr();
  }
  static fromOps(ops) {
    const p = new _PauliStr();
    for (let q = 0; q < ops.length; q++) {
      p.set(q, ops[q]);
    }
    return p;
  }
  static fromMap(ops) {
    const p = new _PauliStr();
    for (const [qStr, op] of Object.entries(ops)) {
      p.set(Number(qStr), op);
    }
    return p;
  }
  static fromBytes(bytes, offset = 0) {
    if (bytes.byteLength - offset < PAULI_STR_BYTES) {
      throw new PauliSparseError("PauliStr buffer shorter than 256 bytes", -1);
    }
    const p = new _PauliStr();
    const view = new DataView(bytes.buffer, bytes.byteOffset + offset, PAULI_STR_BYTES);
    for (let i = 0; i < PAULI_WORDS; i++) {
      p.x[i] = view.getBigUint64(i * 8, true);
      p.z[i] = view.getBigUint64(128 + i * 8, true);
    }
    return p;
  }
  set(q, op) {
    if (!Number.isInteger(q) || q < 0 || q >= PAULI_MAX_QUBITS) {
      throw new PauliSparseError(`Qubit ${q} out of [0, ${PAULI_MAX_QUBITS})`, -1);
    }
    const w = q >> 6;
    const bit = BigInt(1) << BigInt(q & 63);
    if (op === 1 /* X */ || op === 3 /* Y */) {
      this.x[w] |= bit;
    } else {
      this.x[w] &= ~bit;
    }
    if (op === 2 /* Z */ || op === 3 /* Y */) {
      this.z[w] |= bit;
    } else {
      this.z[w] &= ~bit;
    }
    return this;
  }
  get(q) {
    if (!Number.isInteger(q) || q < 0 || q >= PAULI_MAX_QUBITS) {
      throw new PauliSparseError(`Qubit ${q} out of [0, ${PAULI_MAX_QUBITS})`, -1);
    }
    const w = q >> 6;
    const shift = BigInt(q & 63);
    const xb = Number(this.x[w] >> shift & BigInt(1));
    const zb = Number(this.z[w] >> shift & BigInt(1));
    return xb | zb << 1;
  }
  weight() {
    let w = 0;
    for (let i = 0; i < PAULI_WORDS; i++) {
      let combined = this.x[i] | this.z[i];
      while (combined !== BigInt(0)) {
        w += Number(combined & BigInt(1));
        combined >>= BigInt(1);
      }
    }
    return w;
  }
  isDiagonal() {
    for (let i = 0; i < PAULI_WORDS; i++) {
      if (this.x[i] !== BigInt(0)) return false;
    }
    return true;
  }
  commutes(other) {
    let parity = BigInt(0);
    for (let i = 0; i < PAULI_WORDS; i++) {
      let overlap = this.x[i] & other.z[i] ^ this.z[i] & other.x[i];
      while (overlap !== BigInt(0)) {
        parity ^= overlap & BigInt(1);
        overlap >>= BigInt(1);
      }
    }
    return parity === BigInt(0);
  }
  toBytes() {
    const buf = new Uint8Array(PAULI_STR_BYTES);
    const view = new DataView(buf.buffer);
    for (let i = 0; i < PAULI_WORDS; i++) {
      view.setBigUint64(i * 8, this.x[i], true);
      view.setBigUint64(128 + i * 8, this.z[i], true);
    }
    return buf;
  }
};
function allocPauliStr(mod, p) {
  const ptr = mallocOrThrow(mod, PAULI_STR_BYTES);
  mod.HEAPU8.set(p.toBytes(), ptr);
  return ptr;
}
function allocSpdConfig(mod, cfg) {
  if (!cfg) return 0;
  const sz = mod._moonlab_wasm_sizeof_spd_config();
  const ptr = mallocOrThrow(mod, sz);
  mod._moonlab_spd_config_default(ptr);
  const view = dv(mod);
  if (cfg.maxWeight !== void 0) view.setUint32(ptr, cfg.maxWeight >>> 0, true);
  if (cfg.maxTerms !== void 0) view.setUint32(ptr + 4, cfg.maxTerms >>> 0, true);
  if (cfg.coeffThreshold !== void 0) view.setFloat64(ptr + 8, cfg.coeffThreshold, true);
  return ptr;
}
var pauliSumRegistry = createFinalizerRegistry(({ ptr, mod }) => {
  if (ptr) mod._moonlab_pauli_sum_free(ptr);
});
var PauliSum = class _PauliSum {
  /** @internal */
  constructor(ptr, mod) {
    this.disposed = false;
    this.ptr = ptr;
    this.mod = mod;
    pauliSumRegistry?.register(this, { ptr, mod }, this);
  }
  static async create(numQubits, initialCap = 64, loadOptions) {
    assertPositiveInt2("numQubits", numQubits);
    assertNonNegativeInt2("initialCap", initialCap);
    const mod = await getModule(loadOptions);
    const ptr = mod._moonlab_pauli_sum_create(numQubits, initialCap);
    if (!ptr) {
      throw new PauliSparseError(
        `moonlab_pauli_sum_create(${numQubits}, ${initialCap}) failed`,
        -1
      );
    }
    return new _PauliSum(ptr, mod);
  }
  /** @internal */
  get handle() {
    this.ensureLive();
    return this.ptr;
  }
  ensureLive() {
    if (this.disposed || !this.ptr) {
      throw new PauliSparseError("PauliSum has been disposed", -1);
    }
  }
  checkRc(rc, op) {
    if (rc !== 0) {
      throw new PauliSparseError(`${op} failed with rc=${rc}`, rc);
    }
    return this;
  }
  clone() {
    this.ensureLive();
    const cloned = this.mod._moonlab_pauli_sum_clone(this.ptr);
    if (!cloned) throw new PauliSparseError("moonlab_pauli_sum_clone failed", -1);
    return new _PauliSum(cloned, this.mod);
  }
  info() {
    this.ensureLive();
    const buf = mallocOrThrow(this.mod, 16);
    try {
      this.mod._moonlab_wasm_pauli_sum_info(this.ptr, buf, buf + 4, buf + 8);
      return {
        numQubits: readU32(this.mod, buf),
        count: readU32(this.mod, buf + 4),
        truncL1Bound: readF64(this.mod, buf + 8)
      };
    } finally {
      this.mod._free(buf);
    }
  }
  add(p, coeff) {
    this.ensureLive();
    const pPtr = allocPauliStr(this.mod, p);
    try {
      return this.checkRc(
        this.mod._moonlab_wasm_pauli_sum_add(this.ptr, pPtr, coeff.real, coeff.imag),
        "moonlab_pauli_sum_add"
      );
    } finally {
      this.mod._free(pPtr);
    }
  }
  get(p) {
    this.ensureLive();
    let pPtr = 0;
    let outPtr = 0;
    try {
      pPtr = allocPauliStr(this.mod, p);
      outPtr = mallocOrThrow(this.mod, 16);
      this.mod._moonlab_wasm_pauli_sum_get(this.ptr, pPtr, outPtr, outPtr + 8);
      return {
        real: readF64(this.mod, outPtr),
        imag: readF64(this.mod, outPtr + 8)
      };
    } finally {
      if (outPtr) this.mod._free(outPtr);
      if (pPtr) this.mod._free(pPtr);
    }
  }
  scale(factor) {
    this.ensureLive();
    return this.checkRc(
      this.mod._moonlab_wasm_pauli_sum_scale(this.ptr, factor.real, factor.imag),
      "moonlab_pauli_sum_scale"
    );
  }
  mul(other, dropTol = 1e-12) {
    this.ensureLive();
    other.ensureLive();
    const ptr = this.mod._moonlab_pauli_sum_mul(this.ptr, other.ptr, dropTol);
    if (!ptr) throw new PauliSparseError("moonlab_pauli_sum_mul failed", -1);
    return new _PauliSum(ptr, this.mod);
  }
  l1Norm() {
    this.ensureLive();
    return this.mod._moonlab_pauli_sum_l1_norm(this.ptr);
  }
  exportTerms(maxTerms) {
    this.ensureLive();
    if (maxTerms !== void 0) assertNonNegativeInt2("maxTerms", maxTerms);
    const { count } = this.info();
    const cap = maxTerms ?? count;
    if (cap <= 0) return [];
    const termSize = this.mod._moonlab_wasm_sizeof_pauli_term();
    const bytes = assertMaxBytes2("exportTerms", cap, termSize);
    const buf = mallocOrThrow(this.mod, bytes);
    try {
      const written = this.mod._moonlab_pauli_sum_export(this.ptr, buf, cap);
      const terms = [];
      for (let i = 0; i < written; i++) {
        const base = buf + i * termSize;
        const key = PauliStr.fromBytes(this.mod.HEAPU8, base);
        const real = readF64(this.mod, base + PAULI_STR_BYTES);
        const imag = readF64(this.mod, base + PAULI_STR_BYTES + 8);
        terms.push({ key, coeff: { real, imag } });
      }
      return terms;
    } finally {
      this.mod._free(buf);
    }
  }
  applyH(q) {
    this.ensureLive();
    return this.checkRc(this.mod._moonlab_spd_apply_h(this.ptr, q), "moonlab_spd_apply_h");
  }
  applyS(q) {
    this.ensureLive();
    return this.checkRc(this.mod._moonlab_spd_apply_s(this.ptr, q), "moonlab_spd_apply_s");
  }
  applySdg(q) {
    this.ensureLive();
    return this.checkRc(this.mod._moonlab_spd_apply_sdg(this.ptr, q), "moonlab_spd_apply_sdg");
  }
  applyCnot(ctrl, target) {
    this.ensureLive();
    return this.checkRc(
      this.mod._moonlab_spd_apply_cnot(this.ptr, ctrl, target),
      "moonlab_spd_apply_cnot"
    );
  }
  applyCz(q0, q1) {
    this.ensureLive();
    return this.checkRc(
      this.mod._moonlab_spd_apply_cz(this.ptr, q0, q1),
      "moonlab_spd_apply_cz"
    );
  }
  applyPauliRot(generator, theta, config) {
    this.ensureLive();
    let gPtr = 0;
    let cPtr = 0;
    try {
      gPtr = allocPauliStr(this.mod, generator);
      cPtr = allocSpdConfig(this.mod, config);
      return this.checkRc(
        this.mod._moonlab_spd_apply_pauli_rot(this.ptr, gPtr, theta, cPtr),
        "moonlab_spd_apply_pauli_rot"
      );
    } finally {
      if (cPtr) this.mod._free(cPtr);
      if (gPtr) this.mod._free(gPtr);
    }
  }
  applyDepolarizing(q, p) {
    this.ensureLive();
    return this.checkRc(
      this.mod._moonlab_spd_apply_depolarizing(this.ptr, q, p),
      "moonlab_spd_apply_depolarizing"
    );
  }
  applyDephasing(q, p) {
    this.ensureLive();
    return this.checkRc(
      this.mod._moonlab_spd_apply_dephasing(this.ptr, q, p),
      "moonlab_spd_apply_dephasing"
    );
  }
  applyAmplitudeDamping(q, gamma) {
    this.ensureLive();
    return this.checkRc(
      this.mod._moonlab_spd_apply_amplitude_damping(this.ptr, q, gamma),
      "moonlab_spd_apply_amplitude_damping"
    );
  }
  expectZero() {
    this.ensureLive();
    return this.mod._moonlab_spd_expect_zero(this.ptr);
  }
  temInvertDepolarizing(q, p) {
    this.ensureLive();
    const ampPtr = mallocOrThrow(this.mod, 8);
    writeF642(this.mod, ampPtr, 1);
    try {
      this.checkRc(
        this.mod._moonlab_tem_invert_depolarizing_spd(this.ptr, q, p, ampPtr),
        "moonlab_tem_invert_depolarizing_spd"
      );
      return readF64(this.mod, ampPtr);
    } finally {
      this.mod._free(ampPtr);
    }
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    pauliSumRegistry?.unregister(this);
    if (this.ptr) {
      this.mod._moonlab_pauli_sum_free(this.ptr);
      this.ptr = 0;
    }
  }
  free() {
    this.dispose();
  }
};
async function spdTfim2dQuench(options) {
  assertPositiveInt2("rows", options.rows);
  assertPositiveInt2("cols", options.cols);
  assertPositiveInt2("trotterSteps", options.trotterSteps);
  if (!Number.isFinite(options.dt) || options.dt <= 0) {
    throw new PauliSparseError(`dt (${options.dt}) must be a positive finite number`, -1);
  }
  const mod = await getModule(options.loadOptions);
  let obsPtr = 0;
  let cfgPtr = 0;
  let outPtr = 0;
  try {
    obsPtr = allocPauliStr(mod, options.observable);
    cfgPtr = allocSpdConfig(mod, options.config);
    outPtr = mallocOrThrow(mod, 24);
    const rc = mod._moonlab_spd_tfim_2d_quench(
      options.rows,
      options.cols,
      options.J,
      options.h,
      options.dt,
      options.trotterSteps,
      options.depolP ?? 0,
      obsPtr,
      cfgPtr,
      outPtr,
      outPtr + 8,
      outPtr + 16
    );
    if (rc !== 0) {
      throw new PauliSparseError(`moonlab_spd_tfim_2d_quench failed (${rc})`, rc);
    }
    return {
      expectation: readF64(mod, outPtr),
      truncBound: readF64(mod, outPtr + 8),
      finalTerms: readU32(mod, outPtr + 16)
    };
  } finally {
    if (outPtr) mod._free(outPtr);
    if (cfgPtr) mod._free(cfgPtr);
    if (obsPtr) mod._free(obsPtr);
  }
}
async function buildFermionHamiltonian(numSpinOrbitals, coreEnergy, h1, h2, map = 0 /* JORDAN_WIGNER */, dropTol = 1e-12, loadOptions) {
  assertPositiveInt2("numSpinOrbitals", numSpinOrbitals);
  const n2 = numSpinOrbitals * numSpinOrbitals;
  assertMaxBytes2("h1", n2, 8);
  if (h1.length !== n2) {
    throw new PauliSparseError(
      `h1 length (${h1.length}) must equal numSpinOrbitals^2 (${n2})`,
      -1
    );
  }
  if (h2 !== null) {
    const n4 = n2 * n2;
    assertMaxBytes2("h2", n4, 8);
    if (h2.length !== n4) {
      throw new PauliSparseError(
        `h2 length (${h2.length}) must equal numSpinOrbitals^4 (${n4})`,
        -1
      );
    }
  }
  const mod = await getModule(loadOptions);
  let h1Ptr = 0;
  let h2Ptr = 0;
  try {
    h1Ptr = writeFloat64Array(mod, h1);
    h2Ptr = h2 ? writeFloat64Array(mod, h2) : 0;
    const ptr = mod._moonlab_fermion_build_hamiltonian(
      numSpinOrbitals,
      coreEnergy,
      h1Ptr,
      h2Ptr,
      map,
      dropTol
    );
    if (!ptr) throw new PauliSparseError("moonlab_fermion_build_hamiltonian failed", -1);
    return new PauliSum(ptr, mod);
  } finally {
    if (h2Ptr) mod._free(h2Ptr);
    if (h1Ptr) mod._free(h1Ptr);
  }
}
async function fermionOperator(numSpinOrbitals, orbitalIdx, isDag, map = 0 /* JORDAN_WIGNER */, loadOptions) {
  assertPositiveInt2("numSpinOrbitals", numSpinOrbitals);
  assertNonNegativeInt2("orbitalIdx", orbitalIdx);
  const mod = await getModule(loadOptions);
  const ptr = mod._moonlab_fermion_operator(
    numSpinOrbitals,
    orbitalIdx,
    isDag ? 1 : 0,
    map
  );
  if (!ptr) throw new PauliSparseError("moonlab_fermion_operator failed", -1);
  return new PauliSum(ptr, mod);
}
async function taperZ2(hamiltonian, sectorZEigs, loadOptions) {
  if (sectorZEigs) assertMaxBytes2("sectorZEigs", sectorZEigs.length, 4);
  const mod = await getModule(loadOptions);
  let eigPtr = 0;
  let outBuf = 0;
  try {
    if (sectorZEigs && sectorZEigs.length > 0) {
      eigPtr = mallocOrThrow(mod, sectorZEigs.length * 4);
      const view = dv(mod);
      for (let i = 0; i < sectorZEigs.length; i++) {
        view.setInt32(eigPtr + i * 4, sectorZEigs[i] | 0, true);
      }
    }
    outBuf = mallocOrThrow(mod, 16);
    const ptr = mod._moonlab_fermion_taper_z2(
      hamiltonian.handle,
      eigPtr,
      outBuf,
      outBuf + 8
    );
    if (!ptr) throw new PauliSparseError("moonlab_fermion_taper_z2 failed", -1);
    return {
      hamiltonian: new PauliSum(ptr, mod),
      taperedMask: readU64(mod, outBuf),
      numRemoved: readU32(mod, outBuf + 8)
    };
  } finally {
    if (outBuf) mod._free(outBuf);
    if (eigPtr) mod._free(eigPtr);
  }
}
async function eriDoubleFactorize(nOrb, eriChemist, tol = 1e-8, loadOptions) {
  assertPositiveInt2("nOrb", nOrb);
  const nOrb2 = nOrb * nOrb;
  assertMaxBytes2("nOrb^2", nOrb2, 8);
  const expectedLen = nOrb2 * nOrb2;
  assertMaxBytes2("eriChemist", expectedLen, 8);
  if (eriChemist.length !== expectedLen) {
    throw new PauliSparseError(
      `eriChemist length (${eriChemist.length}) must equal nOrb^4 (${expectedLen})`,
      -1
    );
  }
  const mod = await getModule(loadOptions);
  let eriPtr = 0;
  let dfPtr = 0;
  let metaPtr = 0;
  try {
    eriPtr = writeFloat64Array(mod, eriChemist);
    const dfSize = mod._moonlab_wasm_sizeof_eri_df();
    dfPtr = mallocOrThrow(mod, dfSize);
    mod.HEAPU8.fill(0, dfPtr, dfPtr + dfSize);
    metaPtr = mallocOrThrow(mod, 32);
    const rc = mod._moonlab_eri_double_factorize(nOrb, eriPtr, tol, dfPtr);
    if (rc !== 0) throw new PauliSparseError(`moonlab_eri_double_factorize failed (${rc})`, rc);
    mod._moonlab_wasm_eri_df_read(
      dfPtr,
      metaPtr,
      metaPtr + 4,
      metaPtr + 8,
      metaPtr + 12,
      metaPtr + 16,
      metaPtr + 24
    );
    const outNOrb = readU32(mod, metaPtr);
    const rankL = readU32(mod, metaPtr + 4);
    const eigPtr = readU32(mod, metaPtr + 8);
    const facPtr = readU32(mod, metaPtr + 12);
    const totalInnerRank = readU32(mod, metaPtr + 16);
    const frobeniusError = readF64(mod, metaPtr + 24);
    const eigenvalues = eigPtr ? readFloat64Array(mod, eigPtr, rankL) : new Float64Array(0);
    const factors = facPtr ? readFloat64Array(mod, facPtr, rankL * outNOrb * outNOrb) : new Float64Array(0);
    return { nOrb: outNOrb, rankL, eigenvalues, factors, totalInnerRank, frobeniusError };
  } finally {
    if (dfPtr) {
      mod._moonlab_eri_df_free(dfPtr);
      mod._free(dfPtr);
    }
    if (metaPtr) mod._free(metaPtr);
    if (eriPtr) mod._free(eriPtr);
  }
}
async function eriThcCompress(nOrb, eriChemist, targetRank, loadOptions) {
  assertPositiveInt2("nOrb", nOrb);
  assertPositiveInt2("targetRank", targetRank);
  const nOrb2 = nOrb * nOrb;
  assertMaxBytes2("nOrb^2", nOrb2, 8);
  const expectedLen = nOrb2 * nOrb2;
  assertMaxBytes2("eriChemist", expectedLen, 8);
  if (eriChemist.length !== expectedLen) {
    throw new PauliSparseError(
      `eriChemist length (${eriChemist.length}) must equal nOrb^4 (${expectedLen})`,
      -1
    );
  }
  const mod = await getModule(loadOptions);
  let eriPtr = 0;
  let thcPtr = 0;
  let metaPtr = 0;
  try {
    eriPtr = writeFloat64Array(mod, eriChemist);
    const thcSize = mod._moonlab_wasm_sizeof_eri_thc();
    thcPtr = mallocOrThrow(mod, thcSize);
    mod.HEAPU8.fill(0, thcPtr, thcPtr + thcSize);
    metaPtr = mallocOrThrow(mod, 24);
    const rc = mod._moonlab_eri_thc_compress(nOrb, eriPtr, targetRank, thcPtr);
    if (rc !== 0) throw new PauliSparseError(`moonlab_eri_thc_compress failed (${rc})`, rc);
    mod._moonlab_wasm_eri_thc_read(
      thcPtr,
      metaPtr,
      metaPtr + 4,
      metaPtr + 8,
      metaPtr + 12,
      metaPtr + 16
    );
    const outNOrb = readU32(mod, metaPtr);
    const rankM = readU32(mod, metaPtr + 4);
    const xPtr = readU32(mod, metaPtr + 8);
    const zPtr = readU32(mod, metaPtr + 12);
    const frobeniusError = readF64(mod, metaPtr + 16);
    return {
      nOrb: outNOrb,
      rankM,
      X: xPtr ? readFloat64Array(mod, xPtr, outNOrb * rankM) : new Float64Array(0),
      Z: zPtr ? readFloat64Array(mod, zPtr, rankM * rankM) : new Float64Array(0),
      frobeniusError
    };
  } finally {
    if (thcPtr) {
      mod._moonlab_eri_thc_free(thcPtr);
      mod._free(thcPtr);
    }
    if (metaPtr) mod._free(metaPtr);
    if (eriPtr) mod._free(eriPtr);
  }
}
async function pecDecomposeDepolarizing1q(p, loadOptions) {
  const mod = await getModule(loadOptions);
  const sz = mod._moonlab_wasm_sizeof_pec_1q_qpd();
  const ptr = mallocOrThrow(mod, sz);
  try {
    const rc = mod._moonlab_pec_decompose_depolarizing_1q(p, ptr);
    if (rc !== 0) throw new PauliSparseError(`pec_decompose_depolarizing_1q failed (${rc})`, rc);
    const eta = readFloat64Array(mod, ptr, 4);
    const probs = readFloat64Array(mod, ptr + 32, 4);
    const signs = new Int32Array(4);
    for (let i = 0; i < 4; i++) signs[i] = readI32(mod, ptr + 64 + i * 4);
    const gamma = readF64(mod, ptr + 80);
    return { eta, probs, signs, gamma };
  } finally {
    mod._free(ptr);
  }
}
async function pecDecomposeDepolarizing2q(p, loadOptions) {
  const mod = await getModule(loadOptions);
  let etaPtr = 0;
  let gamPtr = 0;
  try {
    etaPtr = mallocOrThrow(mod, 16 * 8);
    gamPtr = mallocOrThrow(mod, 8);
    const rc = mod._moonlab_pec_decompose_depolarizing_2q(p, etaPtr, gamPtr);
    if (rc !== 0) throw new PauliSparseError(`pec_decompose_depolarizing_2q failed (${rc})`, rc);
    return {
      eta: readFloat64Array(mod, etaPtr, 16),
      gamma: readF64(mod, gamPtr)
    };
  } finally {
    if (gamPtr) mod._free(gamPtr);
    if (etaPtr) mod._free(etaPtr);
  }
}
async function pecCircuitOverhead(gateGammas, loadOptions) {
  assertMaxBytes2("gateGammas", gateGammas.length, 8);
  const mod = await getModule(loadOptions);
  const ptr = writeFloat64Array(mod, gateGammas);
  try {
    return mod._moonlab_pec_circuit_overhead(ptr, gateGammas.length);
  } finally {
    mod._free(ptr);
  }
}
async function zneRichardson(lambdas, values, loadOptions) {
  if (lambdas.length !== values.length) {
    throw new PauliSparseError("lambdas and values must have the same length", -1);
  }
  assertMaxBytes2("lambdas", lambdas.length, 8);
  const mod = await getModule(loadOptions);
  let lPtr = 0;
  let vPtr = 0;
  let outPtr = 0;
  try {
    lPtr = writeFloat64Array(mod, lambdas);
    vPtr = writeFloat64Array(mod, values);
    outPtr = mallocOrThrow(mod, 16);
    const rc = mod._moonlab_zne_richardson(lPtr, vPtr, lambdas.length, outPtr, outPtr + 8);
    if (rc !== 0) throw new PauliSparseError(`moonlab_zne_richardson failed (${rc})`, rc);
    return {
      extrapolated: readF64(mod, outPtr),
      varFactor: readF64(mod, outPtr + 8)
    };
  } finally {
    if (outPtr) mod._free(outPtr);
    if (vPtr) mod._free(vPtr);
    if (lPtr) mod._free(lPtr);
  }
}
async function zneExponential(lambdas, values, loadOptions) {
  if (lambdas.length !== values.length) {
    throw new PauliSparseError("lambdas and values must have the same length", -1);
  }
  assertMaxBytes2("lambdas", lambdas.length, 8);
  const mod = await getModule(loadOptions);
  let lPtr = 0;
  let vPtr = 0;
  let outPtr = 0;
  try {
    lPtr = writeFloat64Array(mod, lambdas);
    vPtr = writeFloat64Array(mod, values);
    outPtr = mallocOrThrow(mod, 8);
    const rc = mod._moonlab_zne_exponential(lPtr, vPtr, lambdas.length, outPtr);
    if (rc !== 0) throw new PauliSparseError(`moonlab_zne_exponential failed (${rc})`, rc);
    return readF64(mod, outPtr);
  } finally {
    if (outPtr) mod._free(outPtr);
    if (vPtr) mod._free(vPtr);
    if (lPtr) mod._free(lPtr);
  }
}
async function peaAmplifiedRate(baseDepolP, lambda, loadOptions) {
  const mod = await getModule(loadOptions);
  return mod._moonlab_pea_amplified_rate(baseDepolP, lambda);
}
async function zneExtrapolate(scales, expectations, method = 1 /* RICHARDSON */, loadOptions) {
  if (scales.length !== expectations.length) {
    throw new PauliSparseError("scales and expectations must have the same length", -1);
  }
  assertMaxBytes2("scales", scales.length, 8);
  const mod = await getModule(loadOptions);
  let sPtr = 0;
  let ePtr = 0;
  let errPtr = 0;
  try {
    sPtr = writeFloat64Array(mod, scales);
    ePtr = writeFloat64Array(mod, expectations);
    errPtr = mallocOrThrow(mod, 8);
    writeF642(mod, errPtr, 0);
    const extrapolated = mod._zne_extrapolate(sPtr, ePtr, scales.length, method, errPtr);
    const stderr = readF64(mod, errPtr);
    if (stderr < 0) throw new PauliSparseError(`zne_extrapolate error (${stderr})`, -1);
    return { extrapolated, stderr };
  } finally {
    if (errPtr) mod._free(errPtr);
    if (ePtr) mod._free(ePtr);
    if (sPtr) mod._free(sPtr);
  }
}
async function zneMitigate(scales, method, fn, loadOptions) {
  assertMaxBytes2("scales", scales.length, 8);
  const mod = await getModule(loadOptions);
  if (typeof mod.addFunction !== "function" || typeof mod.removeFunction !== "function") {
    throw new PauliSparseError("Emscripten addFunction/removeFunction unavailable", -1);
  }
  let sPtr = 0;
  let errPtr = 0;
  let cbPtr = 0;
  try {
    sPtr = writeFloat64Array(mod, scales);
    errPtr = mallocOrThrow(mod, 8);
    writeF642(mod, errPtr, 0);
    cbPtr = mod.addFunction((lambda, _user) => fn(lambda), "ddi");
    const extrapolated = mod._zne_mitigate(cbPtr, 0, sPtr, scales.length, method, errPtr);
    const stderr = readF64(mod, errPtr);
    if (stderr < 0) throw new PauliSparseError(`zne_mitigate error (${stderr})`, -1);
    return { extrapolated, stderr };
  } finally {
    if (cbPtr) mod.removeFunction(cbPtr);
    if (errPtr) mod._free(errPtr);
    if (sPtr) mod._free(sPtr);
  }
}

// src/tn-frontier.ts
var TnFrontierError = class extends Error {
  constructor(message, rc) {
    super(message);
    this.name = "TnFrontierError";
    this.rc = rc;
  }
};
function assertPositiveInt3(name, val) {
  if (!Number.isInteger(val) || val < 1 || val > 2147483647) {
    throw new TnFrontierError(`${name} (${val}) must be a positive integer <= 0x7fffffff`, -1);
  }
}
function assertMaxBytes3(name, count, elemBytes) {
  if (!Number.isSafeInteger(count) || count < 0 || count > Math.floor(2147483647 / elemBytes)) {
    throw new TnFrontierError(
      `${name} allocation (${count} * ${elemBytes} bytes) exceeds 32-bit WASM limit`,
      -1
    );
  }
  return count * elemBytes;
}
async function planContraction(options) {
  const outputIndices = options.outputIndices ?? [];
  assertMaxBytes3("indexDims", options.indexDims.length, 4);
  assertMaxBytes3("outputIndices", outputIndices.length, 4);
  for (let t = 0; t < options.tensors.length; t++) {
    assertMaxBytes3(`tensors[${t}]`, options.tensors[t].length, 4);
  }
  const mod = await getModule(options.loadOptions);
  const hgSize = mod._moonlab_wasm_sizeof_tn_hypergraph();
  const planSize = mod._moonlab_wasm_sizeof_tn_plan();
  let hgPtr = 0;
  let planPtr = 0;
  let dimsPtr = 0;
  let outIdxPtr = 0;
  let metaPtr = 0;
  let planAllocated = false;
  try {
    hgPtr = mallocOrThrow(mod, hgSize);
    planPtr = mallocOrThrow(mod, planSize);
    dimsPtr = options.indexDims.length > 0 ? writeUint32Array(mod, options.indexDims) : 0;
    outIdxPtr = outputIndices.length > 0 ? writeUint32Array(mod, outputIndices) : 0;
    metaPtr = mallocOrThrow(mod, 48);
    mod._moonlab_wasm_tn_hypergraph_init(
      hgPtr,
      options.tensors.length,
      options.indexDims.length,
      dimsPtr,
      outputIndices.length,
      outIdxPtr
    );
    for (let t = 0; t < options.tensors.length; t++) {
      const idxArr = options.tensors[t];
      const tPtr = idxArr.length > 0 ? writeUint32Array(mod, idxArr) : 0;
      try {
        mod._moonlab_wasm_tn_hypergraph_set_tensor(hgPtr, t, idxArr.length, tPtr);
      } finally {
        if (tPtr) mod._free(tPtr);
      }
    }
    const rc = mod._moonlab_tn_plan_contraction(
      hgPtr,
      options.memoryLimitBytes ?? 0,
      BigInt(options.seed ?? 1),
      planPtr
    );
    if (rc !== 0) {
      throw new TnFrontierError(`moonlab_tn_plan_contraction failed (${rc})`, rc);
    }
    planAllocated = true;
    mod._moonlab_wasm_tn_plan_read(
      planPtr,
      metaPtr,
      metaPtr + 4,
      metaPtr + 8,
      metaPtr + 16,
      metaPtr + 24,
      metaPtr + 32,
      metaPtr + 36
    );
    const numSteps = readU32(mod, metaPtr);
    const numSliced = readU32(mod, metaPtr + 4);
    const sliceFactor = readF64(mod, metaPtr + 8);
    const totalFlops = readF64(mod, metaPtr + 16);
    const naiveLinearFlops = readF64(mod, metaPtr + 24);
    const peakElements = readU32(mod, metaPtr + 32);
    const peakBytes = readU32(mod, metaPtr + 36);
    const stepsArrPtr = readU32(mod, planPtr + 4);
    const slicedArrPtr = readU32(mod, planPtr + 12);
    const pairSize = mod._moonlab_wasm_sizeof_tn_pair();
    const steps = [];
    if (stepsArrPtr && numSteps > 0) {
      for (let i = 0; i < numSteps; i++) {
        const base = stepsArrPtr + i * pairSize;
        steps.push({
          a: readU32(mod, base),
          b: readU32(mod, base + 4),
          stepFlops: readF64(mod, base + 8),
          resultElements: readU32(mod, base + 16)
        });
      }
    }
    const slicedIndices = [];
    if (slicedArrPtr && numSliced > 0) {
      for (let i = 0; i < numSliced; i++) {
        slicedIndices.push(readU32(mod, slicedArrPtr + i * 4));
      }
    }
    return {
      numSteps,
      steps,
      slicedIndices,
      sliceFactor,
      totalFlops,
      naiveLinearFlops,
      peakElements,
      peakBytes
    };
  } finally {
    if (planAllocated) mod._moonlab_tn_plan_free(planPtr);
    if (metaPtr) mod._free(metaPtr);
    if (outIdxPtr) mod._free(outIdxPtr);
    if (dimsPtr) mod._free(dimsPtr);
    if (planPtr) mod._free(planPtr);
    if (hgPtr) mod._free(hgPtr);
  }
}
async function mpdoTruncatePositive(dim, krausRank, mIn, targetRank, loadOptions) {
  assertPositiveInt3("dim", dim);
  assertPositiveInt3("krausRank", krausRank);
  assertPositiveInt3("targetRank", targetRank);
  const expectedComplex = dim * krausRank;
  const mBytes = assertMaxBytes3("mIn", expectedComplex, 16);
  const rhoBytes = assertMaxBytes3("rhoOut", dim * dim, 16);
  if (mIn instanceof Float64Array) {
    if (mIn.length !== expectedComplex * 2) {
      throw new TnFrontierError("mIn Float64Array length mismatch", -1);
    }
  } else if (mIn.length !== expectedComplex) {
    throw new TnFrontierError("mIn Complex[] length mismatch", -1);
  }
  const mod = await getModule(loadOptions);
  let mPtr = 0;
  let rhoPtr = 0;
  let infoPtr = 0;
  try {
    mPtr = mallocOrThrow(mod, mBytes);
    rhoPtr = mallocOrThrow(mod, rhoBytes);
    const infoSize = mod._moonlab_wasm_sizeof_mpdo_trunc_result();
    infoPtr = mallocOrThrow(mod, infoSize);
    if (mIn instanceof Float64Array) {
      for (let i = 0; i < mIn.length; i++) {
        writeF642(mod, mPtr + i * 8, mIn[i]);
      }
    } else {
      for (let i = 0; i < mIn.length; i++) {
        writeF642(mod, mPtr + i * 16, mIn[i].real);
        writeF642(mod, mPtr + i * 16 + 8, mIn[i].imag);
      }
    }
    const rc = mod._moonlab_mpdo_truncate_positive(
      dim,
      krausRank,
      mPtr,
      targetRank,
      rhoPtr,
      infoPtr
    );
    if (rc !== 0) {
      throw new TnFrontierError(`moonlab_mpdo_truncate_positive failed (${rc})`, rc);
    }
    const rhoOut = new Float64Array(dim * dim * 2);
    const view = dv(mod);
    for (let i = 0; i < rhoOut.length; i++) {
      rhoOut[i] = view.getFloat64(rhoPtr + i * 8, true);
    }
    return {
      rhoOut,
      keptRank: readU32(mod, infoPtr),
      traceNormError: readF64(mod, infoPtr + 8),
      minEigenvalue: readF64(mod, infoPtr + 16),
      traceValue: readF64(mod, infoPtr + 24)
    };
  } finally {
    if (infoPtr) mod._free(infoPtr);
    if (rhoPtr) mod._free(rhoPtr);
    if (mPtr) mod._free(mPtr);
  }
}
var tnHandleRegistry = createFinalizerRegistry(({ ptr, freeFn }) => {
  if (ptr) freeFn(ptr);
});
var Ipeps = class _Ipeps {
  constructor(ptr, mod) {
    this.disposed = false;
    this.ptr = ptr;
    this.mod = mod;
    tnHandleRegistry?.register(
      this,
      { ptr, freeFn: (p) => mod._moonlab_ipeps_free(p) },
      this
    );
  }
  static async create(D, chi, loadOptions) {
    assertPositiveInt3("D", D);
    assertPositiveInt3("chi", chi);
    const mod = await getModule(loadOptions);
    const ptr = mod._moonlab_ipeps_create(D, chi);
    if (!ptr) {
      throw new TnFrontierError(`moonlab_ipeps_create(${D}, ${chi}) failed`, -1);
    }
    return new _Ipeps(ptr, mod);
  }
  ensureLive() {
    if (this.disposed || !this.ptr) {
      throw new TnFrontierError("Ipeps has been disposed", -1);
    }
  }
  dims() {
    this.ensureLive();
    const buf = mallocOrThrow(this.mod, 8);
    try {
      this.mod._moonlab_wasm_ipeps_read(this.ptr, buf, buf + 4);
      return {
        D: readU32(this.mod, buf),
        chi: readU32(this.mod, buf + 4)
      };
    } finally {
      this.mod._free(buf);
    }
  }
  setProduct(theta) {
    this.ensureLive();
    this.mod._moonlab_ipeps_set_product(this.ptr, theta);
    return this;
  }
  simpleUpdateTfim(J, h2, tau, steps) {
    this.ensureLive();
    const rc = this.mod._moonlab_ipeps_simple_update_tfim(this.ptr, J, h2, tau, steps);
    if (rc !== 0) {
      throw new TnFrontierError(`moonlab_ipeps_simple_update_tfim failed (${rc})`, rc);
    }
    return this;
  }
  ctmrgExpect(J, h2, ctmrgIters) {
    this.ensureLive();
    const out = mallocOrThrow(this.mod, 24);
    try {
      const rc = this.mod._moonlab_ipeps_ctmrg_expect(
        this.ptr,
        J,
        h2,
        ctmrgIters,
        out,
        out + 8,
        out + 16
      );
      if (rc !== 0) {
        throw new TnFrontierError(`moonlab_ipeps_ctmrg_expect failed (${rc})`, rc);
      }
      return {
        magZ: readF64(this.mod, out),
        magX: readF64(this.mod, out + 8),
        energyPerSite: readF64(this.mod, out + 16)
      };
    } finally {
      this.mod._free(out);
    }
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    tnHandleRegistry?.unregister(this);
    if (this.ptr) {
      this.mod._moonlab_ipeps_free(this.ptr);
      this.ptr = 0;
    }
  }
  free() {
    this.dispose();
  }
};
var Qtci = class _Qtci {
  constructor(ptr, mod) {
    this.disposed = false;
    this.ptr = ptr;
    this.mod = mod;
    tnHandleRegistry?.register(
      this,
      { ptr, freeFn: (p) => mod._moonlab_qtci_free(p) },
      this
    );
  }
  static async build(fn, xMin, xMax, numBits, maxBondDim, tol, loadOptions) {
    assertPositiveInt3("numBits", numBits);
    assertPositiveInt3("maxBondDim", maxBondDim);
    const mod = await getModule(loadOptions);
    if (typeof mod.addFunction !== "function" || typeof mod.removeFunction !== "function") {
      throw new TnFrontierError("Emscripten addFunction/removeFunction unavailable", -1);
    }
    const cbPtr = mod.addFunction((x2, _ctx) => fn(x2), "ddi");
    try {
      const ptr = mod._moonlab_qtci_build(cbPtr, 0, xMin, xMax, numBits, maxBondDim, tol);
      if (!ptr) {
        throw new TnFrontierError("moonlab_qtci_build failed", -1);
      }
      return new _Qtci(ptr, mod);
    } finally {
      mod.removeFunction(cbPtr);
    }
  }
  ensureLive() {
    if (this.disposed || !this.ptr) {
      throw new TnFrontierError("Qtci has been disposed", -1);
    }
  }
  info() {
    this.ensureLive();
    const meta = mallocOrThrow(this.mod, 40);
    const numBitsPtr = meta;
    const xMinPtr = meta + 8;
    const xMaxPtr = meta + 16;
    const evalPtr = meta + 24;
    const errPtr = meta + 32;
    try {
      this.mod._moonlab_wasm_qtci_read(
        this.ptr,
        numBitsPtr,
        xMinPtr,
        xMaxPtr,
        evalPtr,
        errPtr,
        0
      );
      const numBits = readU32(this.mod, numBitsPtr);
      const ranksPtr = mallocOrThrow(this.mod, (numBits + 1) * 4);
      try {
        this.mod._moonlab_wasm_qtci_read(this.ptr, 0, 0, 0, 0, 0, ranksPtr);
        const ranks = new Uint32Array(numBits + 1);
        for (let i = 0; i <= numBits; i++) {
          ranks[i] = readU32(this.mod, ranksPtr + i * 4);
        }
        return {
          numBits,
          xMin: readF64(this.mod, xMinPtr),
          xMax: readF64(this.mod, xMaxPtr),
          evalCount: readU32(this.mod, evalPtr),
          maxPivotErr: readF64(this.mod, errPtr),
          ranks
        };
      } finally {
        this.mod._free(ranksPtr);
      }
    } finally {
      this.mod._free(meta);
    }
  }
  evalIndex(idx) {
    this.ensureLive();
    return this.mod._moonlab_qtci_eval_index(this.ptr, BigInt(idx));
  }
  integrate() {
    this.ensureLive();
    return this.mod._moonlab_qtci_integrate(this.ptr);
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    tnHandleRegistry?.unregister(this);
    if (this.ptr) {
      this.mod._moonlab_qtci_free(this.ptr);
      this.ptr = 0;
    }
  }
  free() {
    this.dispose();
  }
};

// src/open-systems.ts
var OpenSystemsError = class extends Error {
  constructor(message, rc) {
    super(message);
    this.name = "OpenSystemsError";
    this.rc = rc;
  }
};
function allocComplexBuffer(mod, data, expectedComplexCount) {
  const ptr = mallocOrThrow(mod, Math.max(1, expectedComplexCount) * 16);
  if (data instanceof Float64Array) {
    if (data.length !== expectedComplexCount * 2) {
      mod._free(ptr);
      throw new OpenSystemsError(
        `Expected ${expectedComplexCount * 2} floats, got ${data.length}`,
        -1
      );
    }
    for (let i = 0; i < data.length; i++) {
      writeF642(mod, ptr + i * 8, data[i]);
    }
  } else if (data.length > 0 && typeof data[0] === "number") {
    const nums = data;
    if (nums.length !== expectedComplexCount * 2) {
      mod._free(ptr);
      throw new OpenSystemsError(
        `Expected ${expectedComplexCount * 2} numbers, got ${nums.length}`,
        -1
      );
    }
    for (let i = 0; i < nums.length; i++) {
      writeF642(mod, ptr + i * 8, nums[i]);
    }
  } else {
    const cArr = data;
    if (cArr.length !== expectedComplexCount) {
      mod._free(ptr);
      throw new OpenSystemsError(
        `Expected ${expectedComplexCount} Complex elements, got ${cArr.length}`,
        -1
      );
    }
    for (let i = 0; i < cArr.length; i++) {
      writeF642(mod, ptr + i * 16, cArr[i].real);
      writeF642(mod, ptr + i * 16 + 8, cArr[i].imag);
    }
  }
  return ptr;
}
function allocComplexPointerArray(mod, matrices, elementsPerMatrix) {
  const itemPtrs = [];
  const arrayPtr = matrices.length > 0 ? mallocOrThrow(mod, matrices.length * 4) : 0;
  try {
    for (let i = 0; i < matrices.length; i++) {
      const p = allocComplexBuffer(mod, matrices[i], elementsPerMatrix);
      itemPtrs.push(p);
      writeU32(mod, arrayPtr + i * 4, p);
    }
    return { arrayPtr, itemPtrs };
  } catch (err) {
    for (const p of itemPtrs) mod._free(p);
    if (arrayPtr) mod._free(arrayPtr);
    throw err;
  }
}
function freePointerArray(mod, allocated) {
  for (const p of allocated.itemPtrs) mod._free(p);
  if (allocated.arrayPtr) mod._free(allocated.arrayPtr);
}
function assertPositiveInt4(name, val) {
  if (!Number.isInteger(val) || val < 1 || val > 2147483647) {
    throw new OpenSystemsError(`${name} (${val}) must be a positive integer <= 0x7fffffff`, -1);
  }
}
function assertNonNegativeInt3(name, val) {
  if (!Number.isInteger(val) || val < 0 || val > 2147483647) {
    throw new OpenSystemsError(`${name} (${val}) must be a non-negative integer <= 0x7fffffff`, -1);
  }
}
function assertMaxBytes4(name, count, elemBytes) {
  if (!Number.isSafeInteger(count) || count < 0 || count > Math.floor(2147483647 / elemBytes)) {
    throw new OpenSystemsError(
      `${name} allocation (${count} * ${elemBytes} bytes) exceeds 32-bit WASM limit`,
      -1
    );
  }
  return count * elemBytes;
}
function assertComplexBufferLength(data, expectedComplexCount) {
  if (data instanceof Float64Array) {
    if (data.length !== expectedComplexCount * 2) {
      throw new OpenSystemsError(
        `Expected ${expectedComplexCount * 2} floats, got ${data.length}`,
        -1
      );
    }
  } else if (data.length > 0 && typeof data[0] === "number") {
    if (data.length !== expectedComplexCount * 2) {
      throw new OpenSystemsError(
        `Expected ${expectedComplexCount * 2} numbers, got ${data.length}`,
        -1
      );
    }
  } else {
    if (data.length !== expectedComplexCount) {
      throw new OpenSystemsError(
        `Expected ${expectedComplexCount} Complex elements, got ${data.length}`,
        -1
      );
    }
  }
}
async function lindbladEvolve(options) {
  assertPositiveInt4("dim", options.dim);
  assertPositiveInt4("numSteps", options.numSteps);
  if (!Number.isFinite(options.dt) || options.dt <= 0) {
    throw new OpenSystemsError(`dt (${options.dt}) must be a positive finite number`, -1);
  }
  const dimSq = options.dim * options.dim;
  const rhoBytes = assertMaxBytes4("dimSq", dimSq, 16);
  assertMaxBytes4("collapseOps", options.collapseOps.length, 4);
  assertComplexBufferLength(options.hamiltonian, dimSq);
  assertComplexBufferLength(options.rhoInit, dimSq);
  for (let i = 0; i < options.collapseOps.length; i++) {
    assertComplexBufferLength(options.collapseOps[i], dimSq);
  }
  const mod = await getModule(options.loadOptions);
  let hPtr = 0;
  let rhoInPtr = 0;
  let rhoOutPtr = 0;
  let ops = null;
  try {
    hPtr = allocComplexBuffer(mod, options.hamiltonian, dimSq);
    rhoInPtr = allocComplexBuffer(mod, options.rhoInit, dimSq);
    rhoOutPtr = mallocOrThrow(mod, rhoBytes);
    ops = allocComplexPointerArray(mod, options.collapseOps, dimSq);
    const rc = mod._moonlab_lindblad_evolve(
      options.dim,
      hPtr,
      ops.arrayPtr,
      options.collapseOps.length,
      rhoInPtr,
      options.dt,
      options.numSteps,
      rhoOutPtr
    );
    if (rc !== 0) throw new OpenSystemsError(`moonlab_lindblad_evolve failed (${rc})`, rc);
    return readFloat64Array(mod, rhoOutPtr, dimSq * 2);
  } finally {
    if (ops) freePointerArray(mod, ops);
    if (rhoOutPtr) mod._free(rhoOutPtr);
    if (rhoInPtr) mod._free(rhoInPtr);
    if (hPtr) mod._free(hPtr);
  }
}
async function mcwfEvolve(options) {
  assertPositiveInt4("dim", options.dim);
  assertPositiveInt4("numSteps", options.numSteps);
  assertPositiveInt4("numTrajectories", options.numTrajectories);
  if (!Number.isFinite(options.dt) || options.dt <= 0) {
    throw new OpenSystemsError(`dt (${options.dt}) must be a positive finite number`, -1);
  }
  const dimSq = options.dim * options.dim;
  const rhoBytes = assertMaxBytes4("dimSq", dimSq, 16);
  assertMaxBytes4("collapseOps", options.collapseOps.length, 4);
  assertComplexBufferLength(options.hamiltonian, dimSq);
  assertComplexBufferLength(options.psiInit, options.dim);
  for (let i = 0; i < options.collapseOps.length; i++) {
    assertComplexBufferLength(options.collapseOps[i], dimSq);
  }
  const mod = await getModule(options.loadOptions);
  let hPtr = 0;
  let psiPtr = 0;
  let rhoOutPtr = 0;
  let ops = null;
  try {
    hPtr = allocComplexBuffer(mod, options.hamiltonian, dimSq);
    psiPtr = allocComplexBuffer(mod, options.psiInit, options.dim);
    rhoOutPtr = mallocOrThrow(mod, rhoBytes);
    ops = allocComplexPointerArray(mod, options.collapseOps, dimSq);
    const rc = mod._moonlab_mcwf_evolve(
      options.dim,
      hPtr,
      ops.arrayPtr,
      options.collapseOps.length,
      psiPtr,
      options.dt,
      options.numSteps,
      options.numTrajectories,
      BigInt(options.seed ?? 1),
      rhoOutPtr
    );
    if (rc !== 0) throw new OpenSystemsError(`moonlab_mcwf_evolve failed (${rc})`, rc);
    return readFloat64Array(mod, rhoOutPtr, dimSq * 2);
  } finally {
    if (ops) freePointerArray(mod, ops);
    if (rhoOutPtr) mod._free(rhoOutPtr);
    if (psiPtr) mod._free(psiPtr);
    if (hPtr) mod._free(hPtr);
  }
}
async function heomEvolve(options) {
  assertPositiveInt4("dim", options.dim);
  assertPositiveInt4("tierDepth", options.tierDepth);
  assertPositiveInt4("numSteps", options.numSteps);
  if (!Number.isFinite(options.dt) || options.dt <= 0) {
    throw new OpenSystemsError(`dt (${options.dt}) must be a positive finite number`, -1);
  }
  const dimSq = options.dim * options.dim;
  const rhoBytes = assertMaxBytes4("dimSq", dimSq, 16);
  assertComplexBufferLength(options.hSys, dimSq);
  assertComplexBufferLength(options.qCouple, dimSq);
  assertComplexBufferLength(options.rhoInit, dimSq);
  const mod = await getModule(options.loadOptions);
  let hPtr = 0;
  let qPtr = 0;
  let rhoInPtr = 0;
  let rhoOutPtr = 0;
  try {
    hPtr = allocComplexBuffer(mod, options.hSys, dimSq);
    qPtr = allocComplexBuffer(mod, options.qCouple, dimSq);
    rhoInPtr = allocComplexBuffer(mod, options.rhoInit, dimSq);
    rhoOutPtr = mallocOrThrow(mod, rhoBytes);
    const rc = mod._moonlab_heom_evolve(
      options.dim,
      hPtr,
      qPtr,
      options.cRe,
      options.cIm,
      options.gamma,
      options.tierDepth,
      rhoInPtr,
      options.dt,
      options.numSteps,
      rhoOutPtr
    );
    if (rc !== 0) throw new OpenSystemsError(`moonlab_heom_evolve failed (${rc})`, rc);
    return readFloat64Array(mod, rhoOutPtr, dimSq * 2);
  } finally {
    if (rhoOutPtr) mod._free(rhoOutPtr);
    if (rhoInPtr) mod._free(rhoInPtr);
    if (qPtr) mod._free(qPtr);
    if (hPtr) mod._free(hPtr);
  }
}
async function tempoSpinBoson(options) {
  assertPositiveInt4("numSteps", options.numSteps);
  assertNonNegativeInt3("memorySteps", options.memorySteps);
  if (!Number.isFinite(options.eps)) {
    throw new OpenSystemsError(`eps (${options.eps}) must be a finite number`, -1);
  }
  if (!Number.isFinite(options.delta)) {
    throw new OpenSystemsError(`delta (${options.delta}) must be a finite number`, -1);
  }
  if (!Number.isFinite(options.alpha) || options.alpha < 0) {
    throw new OpenSystemsError(`alpha (${options.alpha}) must be a non-negative finite number`, -1);
  }
  if (!Number.isFinite(options.wc) || options.wc <= 0) {
    throw new OpenSystemsError(`wc (${options.wc}) must be a positive finite number`, -1);
  }
  if (!Number.isFinite(options.beta) || options.beta <= 0) {
    throw new OpenSystemsError(`beta (${options.beta}) must be a positive finite number`, -1);
  }
  if (!Number.isFinite(options.dt) || options.dt <= 0) {
    throw new OpenSystemsError(`dt (${options.dt}) must be a positive finite number`, -1);
  }
  assertComplexBufferLength(options.rhoInit, 4);
  const mod = await getModule(options.loadOptions);
  let rhoInPtr = 0;
  let rhoOutPtr = 0;
  try {
    rhoInPtr = allocComplexBuffer(mod, options.rhoInit, 4);
    rhoOutPtr = mallocOrThrow(mod, 4 * 16);
    const rc = mod._moonlab_tempo_spin_boson(
      options.eps,
      options.delta,
      options.alpha,
      options.wc,
      options.beta,
      options.dt,
      options.numSteps,
      options.memorySteps,
      rhoInPtr,
      rhoOutPtr
    );
    if (rc !== 0) throw new OpenSystemsError(`moonlab_tempo_spin_boson failed (${rc})`, rc);
    return readFloat64Array(mod, rhoOutPtr, 8);
  } finally {
    if (rhoOutPtr) mod._free(rhoOutPtr);
    if (rhoInPtr) mod._free(rhoInPtr);
  }
}
async function grapeOptimize(options) {
  assertPositiveInt4("dim", options.dim);
  assertPositiveInt4("nSlices", options.nSlices);
  assertPositiveInt4("maxIters", options.maxIters);
  const numControls = options.hControls.length;
  if (numControls < 1) {
    throw new OpenSystemsError(`hControls must be non-empty (got ${numControls})`, -1);
  }
  if (!Number.isFinite(options.dt) || options.dt <= 0) {
    throw new OpenSystemsError(`dt (${options.dt}) must be a positive finite number`, -1);
  }
  if (!Number.isFinite(options.lr) || options.lr <= 0) {
    throw new OpenSystemsError(`lr (${options.lr}) must be a positive finite number`, -1);
  }
  if (!Number.isFinite(options.targetFidelity) || options.targetFidelity <= 0 || options.targetFidelity > 1) {
    throw new OpenSystemsError(
      `targetFidelity (${options.targetFidelity}) must be a finite number in (0, 1]`,
      -1
    );
  }
  const dimSq = options.dim * options.dim;
  assertMaxBytes4("dimSq", dimSq, 16);
  assertMaxBytes4("hControls", numControls, 4);
  const totalU = numControls * options.nSlices;
  assertMaxBytes4("controls", totalU, 8);
  assertComplexBufferLength(options.hDrift, dimSq);
  assertComplexBufferLength(options.uTarget, dimSq);
  for (let i = 0; i < numControls; i++) {
    assertComplexBufferLength(options.hControls[i], dimSq);
  }
  if (options.initialControls !== void 0 && options.initialControls.length !== totalU) {
    throw new OpenSystemsError(
      `initialControls length (${options.initialControls.length}) must equal numControls * nSlices (${totalU})`,
      -1
    );
  }
  const initU = options.initialControls ?? new Float64Array(totalU);
  const mod = await getModule(options.loadOptions);
  let hdPtr = 0;
  let utPtr = 0;
  let ctrls = null;
  let uPtr = 0;
  let resPtr = 0;
  try {
    hdPtr = allocComplexBuffer(mod, options.hDrift, dimSq);
    utPtr = allocComplexBuffer(mod, options.uTarget, dimSq);
    ctrls = allocComplexPointerArray(mod, options.hControls, dimSq);
    uPtr = writeFloat64Array(mod, initU);
    const resSize = mod._moonlab_wasm_sizeof_grape_result();
    resPtr = mallocOrThrow(mod, resSize);
    const rc = mod._moonlab_grape_optimize(
      options.dim,
      hdPtr,
      ctrls.arrayPtr,
      numControls,
      utPtr,
      options.nSlices,
      options.dt,
      options.maxIters,
      options.lr,
      options.targetFidelity,
      uPtr,
      resPtr
    );
    if (rc !== 0) throw new OpenSystemsError(`moonlab_grape_optimize failed (${rc})`, rc);
    return {
      controls: readFloat64Array(mod, uPtr, totalU),
      finalFidelity: readF64(mod, resPtr),
      iterationsUsed: readU32(mod, resPtr + 8),
      gradNorm: readF64(mod, resPtr + 16)
    };
  } finally {
    if (resPtr) mod._free(resPtr);
    if (uPtr) mod._free(uPtr);
    if (ctrls) freePointerArray(mod, ctrls);
    if (utPtr) mod._free(utPtr);
    if (hdPtr) mod._free(hdPtr);
  }
}
async function grapeEvalGrad(options) {
  assertPositiveInt4("dim", options.dim);
  assertPositiveInt4("nSlices", options.nSlices);
  const numControls = options.hControls.length;
  if (numControls < 1) {
    throw new OpenSystemsError(`hControls must be non-empty (got ${numControls})`, -1);
  }
  if (!Number.isFinite(options.dt) || options.dt <= 0) {
    throw new OpenSystemsError(`dt (${options.dt}) must be a positive finite number`, -1);
  }
  const dimSq = options.dim * options.dim;
  assertMaxBytes4("dimSq", dimSq, 16);
  assertMaxBytes4("hControls", numControls, 4);
  const totalU = numControls * options.nSlices;
  const gradBytes = assertMaxBytes4("controls", totalU, 8);
  assertComplexBufferLength(options.hDrift, dimSq);
  assertComplexBufferLength(options.uTarget, dimSq);
  for (let i = 0; i < numControls; i++) {
    assertComplexBufferLength(options.hControls[i], dimSq);
  }
  if (options.controls.length !== totalU) {
    throw new OpenSystemsError(
      `controls length (${options.controls.length}) must equal numControls * nSlices (${totalU})`,
      -1
    );
  }
  const mod = await getModule(options.loadOptions);
  let hdPtr = 0;
  let utPtr = 0;
  let ctrls = null;
  let uPtr = 0;
  let fidPtr = 0;
  let gradPtr = 0;
  try {
    hdPtr = allocComplexBuffer(mod, options.hDrift, dimSq);
    utPtr = allocComplexBuffer(mod, options.uTarget, dimSq);
    ctrls = allocComplexPointerArray(mod, options.hControls, dimSq);
    uPtr = writeFloat64Array(mod, options.controls);
    fidPtr = mallocOrThrow(mod, 8);
    gradPtr = mallocOrThrow(mod, Math.max(8, gradBytes));
    const rc = mod._moonlab_grape_eval_grad(
      options.dim,
      hdPtr,
      ctrls.arrayPtr,
      numControls,
      utPtr,
      options.nSlices,
      options.dt,
      uPtr,
      fidPtr,
      gradPtr
    );
    if (rc !== 0) throw new OpenSystemsError(`moonlab_grape_eval_grad failed (${rc})`, rc);
    return {
      fidelity: readF64(mod, fidPtr),
      grad: readFloat64Array(mod, gradPtr, totalU)
    };
  } finally {
    if (gradPtr) mod._free(gradPtr);
    if (fidPtr) mod._free(fidPtr);
    if (uPtr) mod._free(uPtr);
    if (ctrls) freePointerArray(mod, ctrls);
    if (utPtr) mod._free(utPtr);
    if (hdPtr) mod._free(hdPtr);
  }
}
async function krotovOptimize(options) {
  assertPositiveInt4("dim", options.dim);
  assertPositiveInt4("nSlices", options.nSlices);
  assertPositiveInt4("maxIters", options.maxIters);
  const numControls = options.hControls.length;
  if (numControls < 1) {
    throw new OpenSystemsError(`hControls must be non-empty (got ${numControls})`, -1);
  }
  if (!Number.isFinite(options.dt) || options.dt <= 0) {
    throw new OpenSystemsError(`dt (${options.dt}) must be a positive finite number`, -1);
  }
  if (!Number.isFinite(options.lambdaA) || options.lambdaA <= 0) {
    throw new OpenSystemsError(`lambdaA (${options.lambdaA}) must be a positive finite number`, -1);
  }
  const dimSq = options.dim * options.dim;
  assertMaxBytes4("dimSq", dimSq, 16);
  assertMaxBytes4("hControls", numControls, 4);
  const totalU = numControls * options.nSlices;
  assertMaxBytes4("controls", totalU, 8);
  assertComplexBufferLength(options.hDrift, dimSq);
  assertComplexBufferLength(options.psiInit, options.dim);
  assertComplexBufferLength(options.psiTarget, options.dim);
  for (let i = 0; i < numControls; i++) {
    assertComplexBufferLength(options.hControls[i], dimSq);
  }
  if (options.initialControls !== void 0 && options.initialControls.length !== totalU) {
    throw new OpenSystemsError(
      `initialControls length (${options.initialControls.length}) must equal numControls * nSlices (${totalU})`,
      -1
    );
  }
  const initU = options.initialControls ?? new Float64Array(totalU);
  const mod = await getModule(options.loadOptions);
  let hdPtr = 0;
  let psi0Ptr = 0;
  let psiTPtr = 0;
  let ctrls = null;
  let uPtr = 0;
  let fidPtr = 0;
  try {
    hdPtr = allocComplexBuffer(mod, options.hDrift, dimSq);
    psi0Ptr = allocComplexBuffer(mod, options.psiInit, options.dim);
    psiTPtr = allocComplexBuffer(mod, options.psiTarget, options.dim);
    ctrls = allocComplexPointerArray(mod, options.hControls, dimSq);
    uPtr = writeFloat64Array(mod, initU);
    fidPtr = mallocOrThrow(mod, 8);
    const rc = mod._moonlab_krotov_optimize(
      options.dim,
      hdPtr,
      ctrls.arrayPtr,
      numControls,
      psi0Ptr,
      psiTPtr,
      options.nSlices,
      options.dt,
      options.maxIters,
      options.lambdaA,
      uPtr,
      fidPtr
    );
    if (rc !== 0) throw new OpenSystemsError(`moonlab_krotov_optimize failed (${rc})`, rc);
    return {
      controls: readFloat64Array(mod, uPtr, totalU),
      fidelity: readF64(mod, fidPtr)
    };
  } finally {
    if (fidPtr) mod._free(fidPtr);
    if (uPtr) mod._free(uPtr);
    if (ctrls) freePointerArray(mod, ctrls);
    if (psiTPtr) mod._free(psiTPtr);
    if (psi0Ptr) mod._free(psi0Ptr);
    if (hdPtr) mod._free(hdPtr);
  }
}
async function qfiDensityMatrix(options) {
  assertPositiveInt4("dim", options.dim);
  const dimSq = options.dim * options.dim;
  assertMaxBytes4("dimSq", dimSq, 16);
  assertComplexBufferLength(options.rho, dimSq);
  assertComplexBufferLength(options.generator, dimSq);
  const mod = await getModule(options.loadOptions);
  let rhoPtr = 0;
  let genPtr = 0;
  let outPtr = 0;
  try {
    rhoPtr = allocComplexBuffer(mod, options.rho, dimSq);
    genPtr = allocComplexBuffer(mod, options.generator, dimSq);
    outPtr = mallocOrThrow(mod, 16);
    const rc = mod._moonlab_qfi_density_matrix(
      options.dim,
      rhoPtr,
      genPtr,
      outPtr,
      outPtr + 8
    );
    if (rc !== 0) throw new OpenSystemsError(`moonlab_qfi_density_matrix failed (${rc})`, rc);
    return {
      qfi: readF64(mod, outPtr),
      qcrbSingleShot: readF64(mod, outPtr + 8)
    };
  } finally {
    if (outPtr) mod._free(outPtr);
    if (genPtr) mod._free(genPtr);
    if (rhoPtr) mod._free(rhoPtr);
  }
}
async function spinSqueezingWineland(numSpins, meanJNorm, minVarJPerp, loadOptions) {
  assertPositiveInt4("numSpins", numSpins);
  const mod = await getModule(loadOptions);
  return mod._moonlab_spin_squeezing_wineland(numSpins, meanJNorm, minVarJPerp);
}
async function nvMagnetometryRamsey(options) {
  assertPositiveInt4("numNv", options.numNv);
  if (!Number.isFinite(options.t2StarS) || options.t2StarS <= 0) {
    throw new OpenSystemsError(`t2StarS (${options.t2StarS}) must be a positive finite number`, -1);
  }
  if (!Number.isFinite(options.t2EchoS) || options.t2EchoS <= 0) {
    throw new OpenSystemsError(`t2EchoS (${options.t2EchoS}) must be a positive finite number`, -1);
  }
  if (!Number.isFinite(options.contrast) || options.contrast <= 0) {
    throw new OpenSystemsError(`contrast (${options.contrast}) must be a positive finite number`, -1);
  }
  if (!Number.isFinite(options.photonsPerShot) || options.photonsPerShot <= 0) {
    throw new OpenSystemsError(
      `photonsPerShot (${options.photonsPerShot}) must be a positive finite number`,
      -1
    );
  }
  const mod = await getModule(options.loadOptions);
  let outPtr = 0;
  try {
    outPtr = mallocOrThrow(mod, 32);
    const rc = mod._moonlab_nv_magnetometry_ramsey(
      options.t2StarS,
      options.t2EchoS,
      options.contrast,
      options.photonsPerShot,
      options.overheadS,
      options.numNv,
      outPtr
    );
    if (rc !== 0) throw new OpenSystemsError(`moonlab_nv_magnetometry_ramsey failed (${rc})`, rc);
    const view = dv(mod);
    return {
      dcRamseyTPerRtHz: view.getFloat64(outPtr, true),
      acCpmgTPerRtHz: view.getFloat64(outPtr + 8, true),
      optimalTauDcS: view.getFloat64(outPtr + 16, true),
      optimalTauAcS: view.getFloat64(outPtr + 24, true)
    };
  } finally {
    if (outPtr) mod._free(outPtr);
  }
}

// src/qec-frontier.ts
var MWPM_BOUNDARY = 4294967295;
var QldpcDecoderKind = /* @__PURE__ */ ((QldpcDecoderKind2) => {
  QldpcDecoderKind2[QldpcDecoderKind2["BP_ONLY"] = 0] = "BP_ONLY";
  QldpcDecoderKind2[QldpcDecoderKind2["BP_OSD_0"] = 1] = "BP_OSD_0";
  QldpcDecoderKind2[QldpcDecoderKind2["BP_OSD_CS"] = 2] = "BP_OSD_CS";
  QldpcDecoderKind2[QldpcDecoderKind2["BP_LSD"] = 3] = "BP_LSD";
  QldpcDecoderKind2[QldpcDecoderKind2["RELAY_BP"] = 4] = "RELAY_BP";
  QldpcDecoderKind2[QldpcDecoderKind2["ERASURE_PEEL_GE"] = 5] = "ERASURE_PEEL_GE";
  QldpcDecoderKind2[QldpcDecoderKind2["QGT_GEOMETRIC"] = 6] = "QGT_GEOMETRIC";
  return QldpcDecoderKind2;
})(QldpcDecoderKind || {});
var MwpmMode = /* @__PURE__ */ ((MwpmMode2) => {
  MwpmMode2[MwpmMode2["DEGENERACY"] = 0] = "DEGENERACY";
  MwpmMode2[MwpmMode2["PLAIN"] = 1] = "PLAIN";
  return MwpmMode2;
})(MwpmMode || {});
var QecFrontierError = class extends Error {
  constructor(message, rc) {
    super(message);
    this.name = "QecFrontierError";
    this.rc = rc;
  }
};
var StimParseError = class extends QecFrontierError {
  constructor(message, rc, line) {
    super(message, rc);
    this.name = "StimParseError";
    this.line = line;
  }
};
function assertPositiveInt5(name, val) {
  if (!Number.isInteger(val) || val < 1 || val > 2147483647) {
    throw new QecFrontierError(`${name} (${val}) must be a positive integer <= 0x7fffffff`, -1);
  }
}
function assertNonNegativeInt4(name, val) {
  if (!Number.isInteger(val) || val < 0 || val > 2147483647) {
    throw new QecFrontierError(
      `${name} (${val}) must be a non-negative integer <= 0x7fffffff`,
      -1
    );
  }
}
function assertMaxBytes5(name, count, elemBytes) {
  if (!Number.isSafeInteger(count) || count < 0 || count > Math.floor(2147483647 / elemBytes)) {
    throw new QecFrontierError(
      `${name} allocation (${count} * ${elemBytes} bytes) exceeds 32-bit WASM limit`,
      -1
    );
  }
  return count * elemBytes;
}
var qecRegistry = createFinalizerRegistry(({ ptr, freeFn }) => {
  if (ptr) freeFn(ptr);
});
var ParityMatrix = class _ParityMatrix {
  constructor(ptr, mod) {
    this.disposed = false;
    this.ptr = ptr;
    this.mod = mod;
    qecRegistry?.register(
      this,
      { ptr, freeFn: (p) => mod._moonlab_parity_free(p) },
      this
    );
  }
  static async fromDense(m, n, hDense, loadOptions) {
    assertPositiveInt5("m", m);
    assertPositiveInt5("n", n);
    assertMaxBytes5("hDense", m * n, 1);
    if (hDense.length !== m * n) {
      throw new QecFrontierError(`hDense length ${hDense.length} != ${m * n}`, -1);
    }
    const mod = await getModule(loadOptions);
    let hPtr = 0;
    try {
      hPtr = writeUint8Array(mod, hDense);
      const ptr = mod._moonlab_parity_from_dense(m, n, hPtr);
      if (!ptr) throw new QecFrontierError("moonlab_parity_from_dense failed", -1);
      return new _ParityMatrix(ptr, mod);
    } finally {
      if (hPtr) mod._free(hPtr);
    }
  }
  static async steane713(loadOptions) {
    const mod = await getModule(loadOptions);
    const ptr = mod._moonlab_parity_steane_7_1_3();
    if (!ptr) throw new QecFrontierError("moonlab_parity_steane_7_1_3 failed", -1);
    return new _ParityMatrix(ptr, mod);
  }
  static async bivariateBicycle72126(loadOptions) {
    const mod = await getModule(loadOptions);
    const ptr = mod._moonlab_parity_bivariate_bicycle_72_12_6();
    if (!ptr) {
      throw new QecFrontierError("moonlab_parity_bivariate_bicycle_72_12_6 failed", -1);
    }
    return new _ParityMatrix(ptr, mod);
  }
  ensureLive() {
    if (this.disposed || !this.ptr) {
      throw new QecFrontierError("ParityMatrix has been disposed", -1);
    }
  }
  info() {
    this.ensureLive();
    const buf = mallocOrThrow(this.mod, 12);
    try {
      this.mod._moonlab_wasm_parity_info(this.ptr, buf, buf + 4, buf + 8);
      return {
        numChecks: readU32(this.mod, buf),
        numVars: readU32(this.mod, buf + 4),
        nnz: readU32(this.mod, buf + 8)
      };
    } finally {
      this.mod._free(buf);
    }
  }
  syndrome(errorVec) {
    this.ensureLive();
    const { numChecks, numVars } = this.info();
    if (errorVec.length !== numVars) {
      throw new QecFrontierError(
        `errorVec length (${errorVec.length}) != numVars (${numVars})`,
        -1
      );
    }
    let errPtr = 0;
    let synPtr = 0;
    try {
      errPtr = writeUint8Array(modOr(this.mod), errorVec);
      synPtr = mallocOrThrow(this.mod, numChecks);
      const rc = this.mod._moonlab_parity_syndrome(this.ptr, errPtr, synPtr);
      if (rc !== 0) throw new QecFrontierError(`moonlab_parity_syndrome failed (${rc})`, rc);
      return this.mod.HEAPU8.slice(synPtr, synPtr + numChecks);
    } finally {
      if (synPtr) this.mod._free(synPtr);
      if (errPtr) this.mod._free(errPtr);
    }
  }
  decode(syndrome, priorProbs, options) {
    this.ensureLive();
    const { numChecks, numVars } = this.info();
    if (syndrome.length !== numChecks) {
      throw new QecFrontierError(`syndrome length (${syndrome.length}) != ${numChecks}`, -1);
    }
    if (priorProbs.length !== numVars) {
      throw new QecFrontierError(`priorProbs length (${priorProbs.length}) != ${numVars}`, -1);
    }
    if (options?.qgtMetricDiag) {
      assertMaxBytes5("qgtMetricDiag", options.qgtMetricDiag.length, 8);
    }
    let synPtr = 0;
    let priorPtr = 0;
    let qgtPtr = 0;
    let corrPtr = 0;
    let outBuf = 0;
    try {
      synPtr = writeUint8Array(this.mod, syndrome);
      priorPtr = writeFloat64Array(this.mod, priorProbs);
      qgtPtr = options?.qgtMetricDiag ? writeFloat64Array(this.mod, options.qgtMetricDiag) : 0;
      corrPtr = mallocOrThrow(this.mod, numVars);
      outBuf = mallocOrThrow(this.mod, 24);
      const rc = this.mod._moonlab_wasm_qldpc_decode_simple(
        this.ptr,
        synPtr,
        priorPtr,
        qgtPtr,
        options?.kind ?? 1 /* BP_OSD_0 */,
        options?.maxBpIters ?? 0,
        options?.minSumScale ?? 0,
        options?.osdOrder ?? 0,
        options?.relayLegs ?? 0,
        options?.qgtGain ?? 0,
        BigInt(options?.seed ?? 1),
        corrPtr,
        outBuf,
        outBuf + 4,
        outBuf + 8,
        outBuf + 16
      );
      if (rc !== 0) throw new QecFrontierError(`moonlab_qldpc_decode failed (${rc})`, rc);
      return {
        correction: this.mod.HEAPU8.slice(corrPtr, corrPtr + numVars),
        converged: readI32(this.mod, outBuf) !== 0,
        bpItersUsed: readU32(this.mod, outBuf + 4),
        weight: readU32(this.mod, outBuf + 8),
        logLikelihoodCost: readF64(this.mod, outBuf + 16)
      };
    } finally {
      if (outBuf) this.mod._free(outBuf);
      if (corrPtr) this.mod._free(corrPtr);
      if (qgtPtr) this.mod._free(qgtPtr);
      if (priorPtr) this.mod._free(priorPtr);
      if (synPtr) this.mod._free(synPtr);
    }
  }
  decodeErasure(syndrome, erasureMask) {
    this.ensureLive();
    const { numChecks, numVars } = this.info();
    if (syndrome.length !== numChecks || erasureMask.length !== numVars) {
      throw new QecFrontierError("syndrome/erasureMask dimension mismatch", -1);
    }
    let synPtr = 0;
    let maskPtr = 0;
    let corrPtr = 0;
    let outBuf = 0;
    try {
      synPtr = writeUint8Array(this.mod, syndrome);
      maskPtr = writeUint8Array(this.mod, erasureMask);
      corrPtr = mallocOrThrow(this.mod, numVars);
      outBuf = mallocOrThrow(this.mod, 24);
      const rc = this.mod._moonlab_wasm_qldpc_decode_erasure_simple(
        this.ptr,
        synPtr,
        maskPtr,
        corrPtr,
        outBuf,
        outBuf + 4,
        outBuf + 8,
        outBuf + 16
      );
      if (rc !== 0) {
        throw new QecFrontierError(`moonlab_qldpc_decode_erasure failed (${rc})`, rc);
      }
      return {
        correction: this.mod.HEAPU8.slice(corrPtr, corrPtr + numVars),
        converged: readI32(this.mod, outBuf) !== 0,
        bpItersUsed: readU32(this.mod, outBuf + 4),
        weight: readU32(this.mod, outBuf + 8),
        logLikelihoodCost: readF64(this.mod, outBuf + 16)
      };
    } finally {
      if (outBuf) this.mod._free(outBuf);
      if (corrPtr) this.mod._free(corrPtr);
      if (maskPtr) this.mod._free(maskPtr);
      if (synPtr) this.mod._free(synPtr);
    }
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    qecRegistry?.unregister(this);
    if (this.ptr) {
      this.mod._moonlab_parity_free(this.ptr);
      this.ptr = 0;
    }
  }
  free() {
    this.dispose();
  }
};
function modOr(m) {
  return m;
}
async function magicStateCultivationEstimate(dCultivate, physicalP, mcTrials, seed = BigInt(1), loadOptions) {
  assertPositiveInt5("dCultivate", dCultivate);
  assertPositiveInt5("mcTrials", mcTrials);
  const mod = await getModule(loadOptions);
  const sz = mod._moonlab_wasm_sizeof_cultivation_result();
  const ptr = mallocOrThrow(mod, sz);
  try {
    const rc = mod._moonlab_magic_state_cultivation_estimate(
      dCultivate,
      physicalP,
      mcTrials,
      BigInt(seed),
      ptr
    );
    if (rc !== 0) {
      throw new QecFrontierError(
        `moonlab_magic_state_cultivation_estimate failed (${rc})`,
        rc
      );
    }
    return {
      codeDistance: readU32(mod, ptr),
      physicalErrorRate: readF64(mod, ptr + 8),
      survivalProbability: readF64(mod, ptr + 16),
      logicalTInfidelity: readF64(mod, ptr + 24),
      qubitCyclesPerTState: readF64(mod, ptr + 32),
      factory15to1QubitCycles: readF64(mod, ptr + 40),
      spacetimeSpeedup: readF64(mod, ptr + 48)
    };
  } finally {
    mod._free(ptr);
  }
}
var MwpmDecoder = class _MwpmDecoder {
  constructor(ptr, mod, numDetectors, numObservables) {
    this.disposed = false;
    this.ptr = ptr;
    this.mod = mod;
    this.numDetectors = numDetectors;
    this.numObservables = numObservables;
    qecRegistry?.register(
      this,
      { ptr, freeFn: (p) => mod._moonlab_mwpm_decoder_free(p) },
      this
    );
  }
  static async createInternal(fnName, numDetectors, numObservables, edges, correlations, loadOptions) {
    assertNonNegativeInt4("numDetectors", numDetectors);
    assertNonNegativeInt4("numObservables", numObservables);
    assertMaxBytes5("edges", edges.length, 8);
    if (correlations !== void 0) {
      assertMaxBytes5("correlations", correlations.length, 8);
    }
    const mod = await getModule(loadOptions);
    const n = edges.length;
    const hasWeights = edges.some((e) => e.weight !== void 0);
    let aPtr = 0;
    let bPtr = 0;
    let wPtr = 0;
    let obsPtr = 0;
    let pPtr = 0;
    let caPtr = 0;
    let cbPtr = 0;
    let cpPtr = 0;
    try {
      aPtr = writeUint32Array(mod, edges.map((e) => e.a >>> 0));
      bPtr = writeUint32Array(mod, edges.map((e) => e.b >>> 0));
      wPtr = hasWeights ? writeFloat64Array(mod, edges.map((e) => e.weight ?? 1)) : 0;
      obsPtr = writeBigUint64Array(mod, edges.map((e) => BigInt(e.observables ?? 0)));
      let ptr = 0;
      if (correlations !== void 0) {
        pPtr = writeFloat64Array(mod, edges.map((e) => e.prob ?? 0.01));
        caPtr = correlations.length > 0 ? writeUint32Array(mod, correlations.map((c) => c.a)) : 0;
        cbPtr = correlations.length > 0 ? writeUint32Array(mod, correlations.map((c) => c.b)) : 0;
        cpPtr = correlations.length > 0 ? writeFloat64Array(mod, correlations.map((c) => c.jointP)) : 0;
        ptr = mod[fnName](
          numDetectors,
          numObservables,
          aPtr,
          bPtr,
          wPtr,
          obsPtr,
          n,
          pPtr,
          caPtr,
          cbPtr,
          cpPtr,
          correlations.length
        );
      } else {
        ptr = mod[fnName](numDetectors, numObservables, aPtr, bPtr, wPtr, obsPtr, n);
      }
      if (!ptr) throw new QecFrontierError(`${fnName} returned NULL`, -1);
      return new _MwpmDecoder(ptr, mod, numDetectors, numObservables);
    } finally {
      if (cpPtr) mod._free(cpPtr);
      if (cbPtr) mod._free(cbPtr);
      if (caPtr) mod._free(caPtr);
      if (pPtr) mod._free(pPtr);
      if (obsPtr) mod._free(obsPtr);
      if (wPtr) mod._free(wPtr);
      if (bPtr) mod._free(bPtr);
      if (aPtr) mod._free(aPtr);
    }
  }
  static create(numDetectors, numObservables, edges, loadOptions) {
    return _MwpmDecoder.createInternal(
      "_moonlab_mwpm_decoder_new",
      numDetectors,
      numObservables,
      edges,
      void 0,
      loadOptions
    );
  }
  static createSparse(numDetectors, numObservables, edges, loadOptions) {
    return _MwpmDecoder.createInternal(
      "_moonlab_mwpm_decoder_new_sparse",
      numDetectors,
      numObservables,
      edges,
      void 0,
      loadOptions
    );
  }
  static createCorrelated(numDetectors, numObservables, edges, correlations, loadOptions) {
    return _MwpmDecoder.createInternal(
      "_moonlab_mwpm_decoder_new_correlated",
      numDetectors,
      numObservables,
      edges,
      correlations,
      loadOptions
    );
  }
  static createSparseCorrelated(numDetectors, numObservables, edges, correlations, loadOptions) {
    return _MwpmDecoder.createInternal(
      "_moonlab_mwpm_decoder_new_sparse_correlated",
      numDetectors,
      numObservables,
      edges,
      correlations,
      loadOptions
    );
  }
  ensureLive() {
    if (this.disposed || !this.ptr) {
      throw new QecFrontierError("MwpmDecoder has been disposed", -1);
    }
  }
  setWeightMode(mode) {
    this.ensureLive();
    const rc = this.mod._moonlab_mwpm_decoder_set_weight_mode(this.ptr, mode);
    if (rc !== 0) {
      throw new QecFrontierError(`moonlab_mwpm_decoder_set_weight_mode failed (${rc})`, rc);
    }
    return this;
  }
  weightMode() {
    this.ensureLive();
    return this.mod._moonlab_mwpm_decoder_weight_mode(this.ptr);
  }
  numEdges() {
    this.ensureLive();
    return this.mod._moonlab_mwpm_decoder_num_edges(this.ptr);
  }
  decodeBatch(detectors, numShots, numThreads = 1) {
    this.ensureLive();
    assertNonNegativeInt4("numShots", numShots);
    assertPositiveInt5("numThreads", numThreads);
    const outCount = this.numObservables * numShots;
    assertMaxBytes5("obsOut", outCount, 1);
    if (detectors.length !== this.numDetectors * numShots) {
      throw new QecFrontierError(
        `detectors length (${detectors.length}) != ${this.numDetectors * numShots}`,
        -1
      );
    }
    let detPtr = 0;
    let obsPtr = 0;
    try {
      detPtr = writeUint8Array(this.mod, detectors);
      const outLen = Math.max(1, outCount);
      obsPtr = mallocOrThrow(this.mod, outLen);
      const rc = this.mod._moonlab_mwpm_decode_batch(
        this.ptr,
        detPtr,
        numShots,
        numThreads,
        obsPtr
      );
      if (rc < 0) throw new QecFrontierError(`moonlab_mwpm_decode_batch failed (${rc})`, rc);
      return this.mod.HEAPU8.slice(obsPtr, obsPtr + outCount);
    } finally {
      if (obsPtr) this.mod._free(obsPtr);
      if (detPtr) this.mod._free(detPtr);
    }
  }
  decodeBatchWeights(detectors, numShots, numThreads = 1) {
    this.ensureLive();
    assertNonNegativeInt4("numShots", numShots);
    assertPositiveInt5("numThreads", numThreads);
    const outCount = this.numObservables * numShots;
    assertMaxBytes5("obsOut", outCount, 1);
    assertMaxBytes5("weightsOut", numShots, 8);
    if (detectors.length !== this.numDetectors * numShots) {
      throw new QecFrontierError(
        `detectors length (${detectors.length}) != ${this.numDetectors * numShots}`,
        -1
      );
    }
    let detPtr = 0;
    let obsPtr = 0;
    let wPtr = 0;
    try {
      detPtr = writeUint8Array(this.mod, detectors);
      obsPtr = mallocOrThrow(this.mod, Math.max(1, outCount));
      wPtr = mallocOrThrow(this.mod, Math.max(8, numShots * 8));
      const rc = this.mod._moonlab_mwpm_decode_batch_weights(
        this.ptr,
        detPtr,
        numShots,
        numThreads,
        obsPtr,
        wPtr
      );
      if (rc < 0) {
        throw new QecFrontierError(`moonlab_mwpm_decode_batch_weights failed (${rc})`, rc);
      }
      return {
        observables: this.mod.HEAPU8.slice(obsPtr, obsPtr + outCount),
        weights: readFloat64Array(this.mod, wPtr, numShots)
      };
    } finally {
      if (wPtr) this.mod._free(wPtr);
      if (obsPtr) this.mod._free(obsPtr);
      if (detPtr) this.mod._free(detPtr);
    }
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    qecRegistry?.unregister(this);
    if (this.ptr) {
      this.mod._moonlab_mwpm_decoder_free(this.ptr);
      this.ptr = 0;
    }
  }
  free() {
    this.dispose();
  }
};
function readStimError(mod, errPtr) {
  return {
    code: readI32(mod, errPtr),
    line: readU32(mod, errPtr + 4),
    message: readCString(mod, errPtr + 8, 256)
  };
}
var StimCircuit = class _StimCircuit {
  constructor(ptr, mod) {
    this.disposed = false;
    this.ptr = ptr;
    this.mod = mod;
    qecRegistry?.register(
      this,
      { ptr, freeFn: (p) => mod._moonlab_stim_circuit_free(p) },
      this
    );
  }
  static async parse(text, loadOptions) {
    const mod = await getModule(loadOptions);
    let textPtr = 0;
    let errPtr = 0;
    try {
      textPtr = writeCString(mod, text);
      const errSize = mod._moonlab_wasm_sizeof_stim_error();
      errPtr = mallocOrThrow(mod, errSize);
      mod.HEAPU8.fill(0, errPtr, errPtr + errSize);
      const ptr = mod._moonlab_stim_circuit_parse(textPtr, errPtr);
      if (!ptr) {
        const e = readStimError(mod, errPtr);
        throw new StimParseError(
          `Stim parse error at line ${e.line}: ${e.message}`,
          e.code,
          e.line
        );
      }
      return new _StimCircuit(ptr, mod);
    } finally {
      if (errPtr) mod._free(errPtr);
      if (textPtr) mod._free(textPtr);
    }
  }
  ensureLive() {
    if (this.disposed || !this.ptr) {
      throw new QecFrontierError("StimCircuit has been disposed", -1);
    }
  }
  toText(flatten = false) {
    this.ensureLive();
    const txtPtr = this.mod._moonlab_stim_circuit_to_text(this.ptr, flatten ? 1 : 0);
    if (!txtPtr) throw new QecFrontierError("moonlab_stim_circuit_to_text failed", -1);
    try {
      return readCString(this.mod, txtPtr);
    } finally {
      this.mod._moonlab_stim_text_free(txtPtr);
    }
  }
  numQubits() {
    this.ensureLive();
    return this.mod._moonlab_stim_circuit_num_qubits(this.ptr);
  }
  numMeasurements() {
    this.ensureLive();
    return this.mod._moonlab_stim_circuit_num_measurements(this.ptr);
  }
  numDetectors() {
    this.ensureLive();
    return this.mod._moonlab_stim_circuit_num_detectors(this.ptr);
  }
  numObservables() {
    this.ensureLive();
    return this.mod._moonlab_stim_circuit_num_observables(this.ptr);
  }
  numTicks() {
    this.ensureLive();
    return this.mod._moonlab_stim_circuit_num_ticks(this.ptr);
  }
  qubitCoords(qubit) {
    this.ensureLive();
    const arity = this.mod._moonlab_stim_circuit_qubit_coords(this.ptr, qubit, 0, 0);
    if (arity <= 0) return new Float64Array(0);
    const outPtr = mallocOrThrow(this.mod, arity * 8);
    try {
      this.mod._moonlab_stim_circuit_qubit_coords(this.ptr, qubit, outPtr, arity);
      return readFloat64Array(this.mod, outPtr, arity);
    } finally {
      this.mod._free(outPtr);
    }
  }
  detectorCoords(detector) {
    this.ensureLive();
    const arity = this.mod._moonlab_stim_circuit_detector_coords(this.ptr, detector, 0, 0);
    if (arity <= 0) return new Float64Array(0);
    const outPtr = mallocOrThrow(this.mod, arity * 8);
    try {
      this.mod._moonlab_stim_circuit_detector_coords(this.ptr, detector, outPtr, arity);
      return readFloat64Array(this.mod, outPtr, arity);
    } finally {
      this.mod._free(outPtr);
    }
  }
  sampleMeasurements(numShots, seed = BigInt(1), numThreads = 1) {
    this.ensureLive();
    assertNonNegativeInt4("numShots", numShots);
    assertPositiveInt5("numThreads", numThreads);
    const nMeas = this.numMeasurements();
    const totalBytes = assertMaxBytes5("measurements", nMeas * numShots, 1);
    const outPtr = mallocOrThrow(this.mod, Math.max(1, totalBytes));
    try {
      const rc = this.mod._moonlab_stim_circuit_sample_measurements(
        this.ptr,
        numShots,
        BigInt(seed),
        numThreads,
        outPtr
      );
      if (rc < 0) {
        throw new QecFrontierError(`stim_circuit_sample_measurements failed (${rc})`, rc);
      }
      return this.mod.HEAPU8.slice(outPtr, outPtr + totalBytes);
    } finally {
      this.mod._free(outPtr);
    }
  }
  sampleDetectors(numShots, seed = BigInt(1), numThreads = 1) {
    this.ensureLive();
    assertNonNegativeInt4("numShots", numShots);
    assertPositiveInt5("numThreads", numThreads);
    const nDet = this.numDetectors();
    const nObs = this.numObservables();
    const detBytes = assertMaxBytes5("detectors", nDet * numShots, 1);
    const obsBytes = assertMaxBytes5("observables", nObs * numShots, 1);
    let detPtr = 0;
    let obsPtr = 0;
    try {
      detPtr = mallocOrThrow(this.mod, Math.max(1, detBytes));
      obsPtr = mallocOrThrow(this.mod, Math.max(1, obsBytes));
      const rc = this.mod._moonlab_stim_circuit_sample_detectors(
        this.ptr,
        numShots,
        BigInt(seed),
        numThreads,
        detPtr,
        obsPtr
      );
      if (rc < 0) {
        throw new QecFrontierError(`stim_circuit_sample_detectors failed (${rc})`, rc);
      }
      return {
        detectors: this.mod.HEAPU8.slice(detPtr, detPtr + detBytes),
        observables: this.mod.HEAPU8.slice(obsPtr, obsPtr + obsBytes)
      };
    } finally {
      if (obsPtr) this.mod._free(obsPtr);
      if (detPtr) this.mod._free(detPtr);
    }
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    qecRegistry?.unregister(this);
    if (this.ptr) {
      this.mod._moonlab_stim_circuit_free(this.ptr);
      this.ptr = 0;
    }
  }
  free() {
    this.dispose();
  }
};
var DemUfDecoder = class {
  /** @internal */
  constructor(ptr, mod, numDetectors, numObservables) {
    this.disposed = false;
    this.ptr = ptr;
    this.mod = mod;
    this.numDetectors = numDetectors;
    this.numObservables = numObservables;
    qecRegistry?.register(
      this,
      { ptr, freeFn: (p) => mod._moonlab_uf_decoder_free(p) },
      this
    );
  }
  ensureLive() {
    if (this.disposed || !this.ptr) {
      throw new QecFrontierError("DemUfDecoder has been disposed", -1);
    }
  }
  numEdges() {
    this.ensureLive();
    return this.mod._moonlab_uf_decoder_num_edges(this.ptr);
  }
  decodeBatch(detectors, numShots, numThreads = 1) {
    this.ensureLive();
    assertNonNegativeInt4("numShots", numShots);
    assertPositiveInt5("numThreads", numThreads);
    const outCount = this.numObservables * numShots;
    assertMaxBytes5("obsOut", outCount, 1);
    if (detectors.length !== this.numDetectors * numShots) {
      throw new QecFrontierError(
        `detectors length (${detectors.length}) != ${this.numDetectors * numShots}`,
        -1
      );
    }
    let detPtr = 0;
    let obsPtr = 0;
    try {
      detPtr = writeUint8Array(this.mod, detectors);
      obsPtr = mallocOrThrow(this.mod, Math.max(1, outCount));
      const rc = this.mod._moonlab_uf_decode_batch(
        this.ptr,
        detPtr,
        numShots,
        numThreads,
        obsPtr
      );
      if (rc < 0) throw new QecFrontierError(`moonlab_uf_decode_batch failed (${rc})`, rc);
      return this.mod.HEAPU8.slice(obsPtr, obsPtr + outCount);
    } finally {
      if (obsPtr) this.mod._free(obsPtr);
      if (detPtr) this.mod._free(detPtr);
    }
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    qecRegistry?.unregister(this);
    if (this.ptr) {
      this.mod._moonlab_uf_decoder_free(this.ptr);
      this.ptr = 0;
    }
  }
  free() {
    this.dispose();
  }
};
var StimDem = class _StimDem {
  constructor(ptr, mod) {
    this.disposed = false;
    this.ptr = ptr;
    this.mod = mod;
    qecRegistry?.register(
      this,
      { ptr, freeFn: (p) => mod._moonlab_dem_free(p) },
      this
    );
  }
  static async parse(text, loadOptions) {
    const mod = await getModule(loadOptions);
    let textPtr = 0;
    let errPtr = 0;
    try {
      textPtr = writeCString(mod, text);
      const errSize = mod._moonlab_wasm_sizeof_stim_error();
      errPtr = mallocOrThrow(mod, errSize);
      mod.HEAPU8.fill(0, errPtr, errPtr + errSize);
      const ptr = mod._moonlab_dem_parse(textPtr, errPtr);
      if (!ptr) {
        const e = readStimError(mod, errPtr);
        throw new StimParseError(
          `DEM parse error at line ${e.line}: ${e.message}`,
          e.code,
          e.line
        );
      }
      return new _StimDem(ptr, mod);
    } finally {
      if (errPtr) mod._free(errPtr);
      if (textPtr) mod._free(textPtr);
    }
  }
  static async textFromEdges(numDetectors, numObservables, edges, correlations = [], loadOptions) {
    assertNonNegativeInt4("numDetectors", numDetectors);
    assertNonNegativeInt4("numObservables", numObservables);
    assertMaxBytes5("edges", edges.length, 8);
    assertMaxBytes5("correlations", correlations.length, 8);
    const mod = await getModule(loadOptions);
    let aPtr = 0;
    let bPtr = 0;
    let pPtr = 0;
    let obsPtr = 0;
    let caPtr = 0;
    let cbPtr = 0;
    let cpPtr = 0;
    let errPtr = 0;
    try {
      aPtr = writeUint32Array(mod, edges.map((e) => e.a >>> 0));
      bPtr = writeUint32Array(mod, edges.map((e) => e.b >>> 0));
      pPtr = writeFloat64Array(mod, edges.map((e) => e.prob));
      obsPtr = writeBigUint64Array(mod, edges.map((e) => BigInt(e.observables ?? 0)));
      caPtr = correlations.length ? writeUint32Array(mod, correlations.map((c) => c.a)) : 0;
      cbPtr = correlations.length ? writeUint32Array(mod, correlations.map((c) => c.b)) : 0;
      cpPtr = correlations.length ? writeFloat64Array(mod, correlations.map((c) => c.jointP)) : 0;
      const errSize = mod._moonlab_wasm_sizeof_stim_error();
      errPtr = mallocOrThrow(mod, errSize);
      mod.HEAPU8.fill(0, errPtr, errPtr + errSize);
      const txtPtr = mod._moonlab_dem_text_from_edges(
        numDetectors,
        numObservables,
        aPtr,
        bPtr,
        pPtr,
        obsPtr,
        edges.length,
        caPtr,
        cbPtr,
        cpPtr,
        correlations.length,
        errPtr
      );
      if (!txtPtr) {
        const e = readStimError(mod, errPtr);
        throw new StimParseError(e.message || "moonlab_dem_text_from_edges failed", e.code, e.line);
      }
      try {
        return readCString(mod, txtPtr);
      } finally {
        mod._moonlab_stim_text_free(txtPtr);
      }
    } finally {
      if (errPtr) mod._free(errPtr);
      if (cpPtr) mod._free(cpPtr);
      if (cbPtr) mod._free(cbPtr);
      if (caPtr) mod._free(caPtr);
      if (obsPtr) mod._free(obsPtr);
      if (pPtr) mod._free(pPtr);
      if (bPtr) mod._free(bPtr);
      if (aPtr) mod._free(aPtr);
    }
  }
  ensureLive() {
    if (this.disposed || !this.ptr) {
      throw new QecFrontierError("StimDem has been disposed", -1);
    }
  }
  toText() {
    this.ensureLive();
    const txtPtr = this.mod._moonlab_dem_to_text(this.ptr);
    if (!txtPtr) throw new QecFrontierError("moonlab_dem_to_text failed", -1);
    try {
      return readCString(this.mod, txtPtr);
    } finally {
      this.mod._moonlab_stim_text_free(txtPtr);
    }
  }
  numDetectors() {
    this.ensureLive();
    return this.mod._moonlab_dem_num_detectors(this.ptr);
  }
  numObservables() {
    this.ensureLive();
    return this.mod._moonlab_dem_num_observables(this.ptr);
  }
  numEdges() {
    this.ensureLive();
    return this.mod._moonlab_dem_num_edges(this.ptr);
  }
  numCorrelations() {
    this.ensureLive();
    return this.mod._moonlab_dem_num_correlations(this.ptr);
  }
  numHyperedges() {
    this.ensureLive();
    return this.mod._moonlab_dem_num_hyperedges(this.ptr);
  }
  numDetectorless() {
    this.ensureLive();
    return this.mod._moonlab_dem_num_detectorless(this.ptr);
  }
  edges() {
    this.ensureLive();
    const n = this.numEdges();
    if (n === 0) return [];
    assertMaxBytes5("demEdges", n, 8);
    let aPtr = 0;
    let bPtr = 0;
    let wPtr = 0;
    let obsPtr = 0;
    let pPtr = 0;
    try {
      aPtr = mallocOrThrow(this.mod, n * 4);
      bPtr = mallocOrThrow(this.mod, n * 4);
      wPtr = mallocOrThrow(this.mod, n * 8);
      obsPtr = mallocOrThrow(this.mod, n * 8);
      pPtr = mallocOrThrow(this.mod, n * 8);
      const count = this.mod._moonlab_dem_edges(this.ptr, aPtr, bPtr, wPtr, obsPtr, pPtr, n);
      if (count < 0) throw new QecFrontierError(`moonlab_dem_edges failed (${count})`, count);
      const weights = readFloat64Array(this.mod, wPtr, count);
      const probs = readFloat64Array(this.mod, pPtr, count);
      const obs = readBigUint64Array(this.mod, obsPtr, count);
      const out = [];
      for (let i = 0; i < count; i++) {
        out.push({
          a: readU32(this.mod, aPtr + i * 4),
          b: readU32(this.mod, bPtr + i * 4),
          weight: weights[i],
          observables: obs[i],
          prob: probs[i]
        });
      }
      return out;
    } finally {
      if (pPtr) this.mod._free(pPtr);
      if (obsPtr) this.mod._free(obsPtr);
      if (wPtr) this.mod._free(wPtr);
      if (bPtr) this.mod._free(bPtr);
      if (aPtr) this.mod._free(aPtr);
    }
  }
  correlations() {
    this.ensureLive();
    const n = this.numCorrelations();
    if (n === 0) return [];
    assertMaxBytes5("demCorrelations", n, 8);
    let aPtr = 0;
    let bPtr = 0;
    let pPtr = 0;
    try {
      aPtr = mallocOrThrow(this.mod, n * 4);
      bPtr = mallocOrThrow(this.mod, n * 4);
      pPtr = mallocOrThrow(this.mod, n * 8);
      const count = this.mod._moonlab_dem_correlations(this.ptr, aPtr, bPtr, pPtr, n);
      if (count < 0) {
        throw new QecFrontierError(`moonlab_dem_correlations failed (${count})`, count);
      }
      const probs = readFloat64Array(this.mod, pPtr, count);
      const out = [];
      for (let i = 0; i < count; i++) {
        out.push({
          a: readU32(this.mod, aPtr + i * 4),
          b: readU32(this.mod, bPtr + i * 4),
          jointP: probs[i]
        });
      }
      return out;
    } finally {
      if (pPtr) this.mod._free(pPtr);
      if (bPtr) this.mod._free(bPtr);
      if (aPtr) this.mod._free(aPtr);
    }
  }
  makeUfDecoder(correlated = false) {
    this.ensureLive();
    const ptr = this.mod._moonlab_dem_make_uf_decoder(this.ptr, correlated ? 1 : 0);
    if (!ptr) throw new QecFrontierError("moonlab_dem_make_uf_decoder failed", -1);
    return new DemUfDecoder(ptr, this.mod, this.numDetectors(), this.numObservables());
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    qecRegistry?.unregister(this);
    if (this.ptr) {
      this.mod._moonlab_dem_free(this.ptr);
      this.ptr = 0;
    }
  }
  free() {
    this.dispose();
  }
};

// src/circuit-ir.ts
var IrOpKind = /* @__PURE__ */ ((IrOpKind2) => {
  IrOpKind2[IrOpKind2["H"] = 0] = "H";
  IrOpKind2[IrOpKind2["X"] = 1] = "X";
  IrOpKind2[IrOpKind2["Y"] = 2] = "Y";
  IrOpKind2[IrOpKind2["Z"] = 3] = "Z";
  IrOpKind2[IrOpKind2["S"] = 4] = "S";
  IrOpKind2[IrOpKind2["SDG"] = 5] = "SDG";
  IrOpKind2[IrOpKind2["T"] = 6] = "T";
  IrOpKind2[IrOpKind2["TDG"] = 7] = "TDG";
  IrOpKind2[IrOpKind2["RX"] = 8] = "RX";
  IrOpKind2[IrOpKind2["RY"] = 9] = "RY";
  IrOpKind2[IrOpKind2["RZ"] = 10] = "RZ";
  IrOpKind2[IrOpKind2["CX"] = 11] = "CX";
  IrOpKind2[IrOpKind2["CZ"] = 12] = "CZ";
  IrOpKind2[IrOpKind2["SWAP"] = 13] = "SWAP";
  IrOpKind2[IrOpKind2["CCX"] = 14] = "CCX";
  IrOpKind2[IrOpKind2["MEASURE"] = 15] = "MEASURE";
  IrOpKind2[IrOpKind2["RESET"] = 16] = "RESET";
  return IrOpKind2;
})(IrOpKind || {});
var CryptoTarget = /* @__PURE__ */ ((CryptoTarget2) => {
  CryptoTarget2[CryptoTarget2["SHOR_RSA"] = 0] = "SHOR_RSA";
  CryptoTarget2[CryptoTarget2["REGEV_RSA"] = 1] = "REGEV_RSA";
  CryptoTarget2[CryptoTarget2["SHOR_ECDLP"] = 2] = "SHOR_ECDLP";
  CryptoTarget2[CryptoTarget2["GROVER_AES"] = 3] = "GROVER_AES";
  CryptoTarget2[CryptoTarget2["GROVER_SHA"] = 4] = "GROVER_SHA";
  CryptoTarget2[CryptoTarget2["BKZ_CORE_SVP"] = 5] = "BKZ_CORE_SVP";
  return CryptoTarget2;
})(CryptoTarget || {});
var IrError = class extends Error {
  constructor(message, rc) {
    super(message);
    this.name = "IrError";
    this.rc = rc;
  }
};
function assertPositiveInt6(name, val) {
  if (!Number.isInteger(val) || val < 1 || val > 2147483647) {
    throw new IrError(`${name} (${val}) must be a positive integer <= 0x7fffffff`, -1);
  }
}
function assertNonNegativeInt5(name, val) {
  if (!Number.isInteger(val) || val < 0 || val > 2147483647) {
    throw new IrError(`${name} (${val}) must be a non-negative integer <= 0x7fffffff`, -1);
  }
}
function assertMaxBytes6(name, count, elemBytes) {
  if (!Number.isSafeInteger(count) || count < 0 || count > Math.floor(2147483647 / elemBytes)) {
    throw new IrError(
      `${name} allocation (${count} * ${elemBytes} bytes) exceeds 32-bit WASM limit`,
      -1
    );
  }
  return count * elemBytes;
}
var irRegistry = createFinalizerRegistry(({ ptr, mod }) => {
  if (ptr) mod._moonlab_ir_free(ptr);
});
var IrCircuit = class _IrCircuit {
  constructor(ptr, mod) {
    this.disposed = false;
    this.ptr = ptr;
    this.mod = mod;
    irRegistry?.register(this, { ptr, mod }, this);
  }
  static async create(numQubits, numCbits = 0, loadOptions) {
    assertPositiveInt6("numQubits", numQubits);
    assertNonNegativeInt5("numCbits", numCbits);
    const mod = await getModule(loadOptions);
    const ptr = mod._moonlab_ir_create(numQubits, numCbits);
    if (!ptr) {
      throw new IrError(`moonlab_ir_create(${numQubits}, ${numCbits}) failed`, -1);
    }
    return new _IrCircuit(ptr, mod);
  }
  static async parseQasm3(qasmSrc, loadOptions) {
    const mod = await getModule(loadOptions);
    const srcPtr = writeCString(mod, qasmSrc);
    try {
      const ptr = mod._moonlab_ir_parse_qasm3(srcPtr);
      if (!ptr) throw new IrError("moonlab_ir_parse_qasm3 failed", -1);
      return new _IrCircuit(ptr, mod);
    } finally {
      mod._free(srcPtr);
    }
  }
  ensureLive() {
    if (this.disposed || !this.ptr) {
      throw new IrError("IrCircuit has been disposed", -1);
    }
  }
  info() {
    this.ensureLive();
    const buf = mallocOrThrow(this.mod, 12);
    try {
      this.mod._moonlab_wasm_ir_circuit_info(this.ptr, buf, buf + 4, buf + 8);
      return {
        numQubits: readU32(this.mod, buf),
        numCbits: readU32(this.mod, buf + 4),
        numOps: readU32(this.mod, buf + 8)
      };
    } finally {
      this.mod._free(buf);
    }
  }
  ops() {
    return this.readOps();
  }
  readOps() {
    this.ensureLive();
    const { numOps } = this.info();
    if (numOps === 0) return [];
    const buf = mallocOrThrow(this.mod, 48);
    try {
      const result = [];
      for (let i = 0; i < numOps; i++) {
        const rc = this.mod._moonlab_wasm_ir_op_read(
          this.ptr,
          i,
          buf,
          buf + 4,
          buf + 8,
          buf + 12,
          buf + 16,
          buf + 24,
          buf + 32,
          buf + 36,
          buf + 40
        );
        if (rc !== 0) throw new IrError(`moonlab_wasm_ir_op_read(${i}) failed`, rc);
        const nq = readU32(this.mod, buf + 16);
        const qubits = [];
        for (let k = 0; k < Math.min(3, nq); k++) {
          qubits.push(readU32(this.mod, buf + 4 + k * 4));
        }
        result.push({
          kind: readI32(this.mod, buf),
          qubits,
          angle: readF64(this.mod, buf + 24),
          cbit: readU32(this.mod, buf + 32),
          condCbit: readI32(this.mod, buf + 36),
          condVal: readI32(this.mod, buf + 40)
        });
      }
      return result;
    } finally {
      this.mod._free(buf);
    }
  }
  clone() {
    this.ensureLive();
    const ptr = this.mod._moonlab_ir_clone(this.ptr);
    if (!ptr) throw new IrError("moonlab_ir_clone failed", -1);
    return new _IrCircuit(ptr, this.mod);
  }
  append(op) {
    this.ensureLive();
    const rc = this.mod._moonlab_wasm_ir_append_op(
      this.ptr,
      op.kind,
      op.qubits[0] ?? 0,
      op.qubits[1] ?? 0,
      op.qubits[2] ?? 0,
      op.qubits.length,
      op.angle ?? 0,
      op.cbit ?? 0,
      op.condCbit ?? -1,
      op.condVal ?? 0
    );
    if (rc !== 0) throw new IrError(`moonlab_ir_append failed (${rc})`, rc);
    return this;
  }
  h(q) {
    return this.append({ kind: 0 /* H */, qubits: [q] });
  }
  x(q) {
    return this.append({ kind: 1 /* X */, qubits: [q] });
  }
  y(q) {
    return this.append({ kind: 2 /* Y */, qubits: [q] });
  }
  z(q) {
    return this.append({ kind: 3 /* Z */, qubits: [q] });
  }
  s(q) {
    return this.append({ kind: 4 /* S */, qubits: [q] });
  }
  sdg(q) {
    return this.append({ kind: 5 /* SDG */, qubits: [q] });
  }
  t(q) {
    return this.append({ kind: 6 /* T */, qubits: [q] });
  }
  tdg(q) {
    return this.append({ kind: 7 /* TDG */, qubits: [q] });
  }
  rx(q, angle) {
    return this.append({ kind: 8 /* RX */, qubits: [q], angle });
  }
  ry(q, angle) {
    return this.append({ kind: 9 /* RY */, qubits: [q], angle });
  }
  rz(q, angle) {
    return this.append({ kind: 10 /* RZ */, qubits: [q], angle });
  }
  cx(ctrl, target) {
    return this.append({ kind: 11 /* CX */, qubits: [ctrl, target] });
  }
  cz(q0, q1) {
    return this.append({ kind: 12 /* CZ */, qubits: [q0, q1] });
  }
  swap(q0, q1) {
    return this.append({ kind: 13 /* SWAP */, qubits: [q0, q1] });
  }
  ccx(c0, c1, target) {
    return this.append({ kind: 14 /* CCX */, qubits: [c0, c1, target] });
  }
  measure(q, cbit) {
    return this.append({ kind: 15 /* MEASURE */, qubits: [q], cbit });
  }
  reset(q) {
    return this.append({ kind: 16 /* RESET */, qubits: [q] });
  }
  emitQasm3() {
    this.ensureLive();
    const ptr = this.mod._moonlab_ir_emit_qasm3(this.ptr);
    if (!ptr) throw new IrError("moonlab_ir_emit_qasm3 failed", -1);
    try {
      return readCString(this.mod, ptr);
    } finally {
      this.mod._free(ptr);
    }
  }
  emitQir(entryName = "main") {
    this.ensureLive();
    const namePtr = writeCString(this.mod, entryName);
    try {
      const ptr = this.mod._moonlab_ir_emit_qir(this.ptr, namePtr);
      if (!ptr) throw new IrError("moonlab_ir_emit_qir failed", -1);
      try {
        return readCString(this.mod, ptr);
      } finally {
        this.mod._free(ptr);
      }
    } finally {
      this.mod._free(namePtr);
    }
  }
  executeK0(state, seed = BigInt(1)) {
    this.ensureLive();
    const { numCbits } = this.info();
    assertMaxBytes6("cbits", numCbits, 1);
    let cbitsPtr = 0;
    try {
      cbitsPtr = mallocOrThrow(this.mod, Math.max(1, numCbits));
      this.mod.HEAPU8.fill(0, cbitsPtr, cbitsPtr + Math.max(1, numCbits));
      const rc = this.mod._moonlab_ir_execute_k0(
        this.ptr,
        state.handle,
        cbitsPtr,
        BigInt(seed)
      );
      if (rc !== 0) throw new IrError(`moonlab_ir_execute_k0 failed (${rc})`, rc);
      return this.mod.HEAPU8.slice(cbitsPtr, cbitsPtr + numCbits);
    } finally {
      if (cbitsPtr) this.mod._free(cbitsPtr);
    }
  }
  optimizeZx() {
    this.ensureLive();
    const sz = this.mod._moonlab_wasm_sizeof_opt_stats();
    const statsPtr = mallocOrThrow(this.mod, sz);
    try {
      const ptr = this.mod._moonlab_ir_optimize_zx(this.ptr, statsPtr);
      if (!ptr) throw new IrError("moonlab_ir_optimize_zx failed", -1);
      const stats = {
        opsBefore: readU32(this.mod, statsPtr),
        opsAfter: readU32(this.mod, statsPtr + 4),
        tCountBefore: readU32(this.mod, statsPtr + 8),
        tCountAfter: readU32(this.mod, statsPtr + 12),
        cancellations: readU32(this.mod, statsPtr + 16),
        phaseMerges: readU32(this.mod, statsPtr + 20)
      };
      return { circuit: new _IrCircuit(ptr, this.mod), stats };
    } finally {
      this.mod._free(statsPtr);
    }
  }
  synthesizeRzCliffordT(targetQubit, theta, eps = 1e-6) {
    this.ensureLive();
    const sz = this.mod._moonlab_wasm_sizeof_rz_synth_result();
    const outPtr = mallocOrThrow(this.mod, sz);
    try {
      const rc = this.mod._moonlab_ir_synthesize_rz_clifford_t(
        theta,
        eps,
        this.ptr,
        targetQubit,
        outPtr
      );
      if (rc !== 0) {
        throw new IrError(`moonlab_ir_synthesize_rz_clifford_t failed (${rc})`, rc);
      }
      return {
        tCount: readU32(this.mod, outPtr),
        hCount: readU32(this.mod, outPtr + 4),
        synthesisError: readF64(this.mod, outPtr + 8)
      };
    } finally {
      this.mod._free(outPtr);
    }
  }
  routeSabre(numPhysQubits, edges, twoQubitErrRate = 0.01) {
    this.ensureLive();
    assertPositiveInt6("numPhysQubits", numPhysQubits);
    assertMaxBytes6("edges", edges.length, 4);
    let uPtr = 0;
    let vPtr = 0;
    let outBuf = 0;
    let layoutPtr = 0;
    try {
      uPtr = writeUint32Array(this.mod, edges.map((e) => e[0]));
      vPtr = writeUint32Array(this.mod, edges.map((e) => e[1]));
      outBuf = mallocOrThrow(this.mod, 16);
      layoutPtr = mallocOrThrow(this.mod, 64 * 4);
      const routedPtr = this.mod._moonlab_wasm_ir_route_sabre_simple(
        this.ptr,
        numPhysQubits,
        uPtr,
        vPtr,
        edges.length,
        twoQubitErrRate,
        outBuf,
        outBuf + 4,
        outBuf + 8,
        layoutPtr
      );
      if (!routedPtr) throw new IrError("moonlab_ir_route_sabre failed", -1);
      const { numQubits } = this.info();
      const layoutLen = Math.min(64, Math.max(numQubits, numPhysQubits));
      const finalLayout = [];
      for (let i = 0; i < layoutLen; i++) {
        finalLayout.push(readU32(this.mod, layoutPtr + i * 4));
      }
      return {
        circuit: new _IrCircuit(routedPtr, this.mod),
        swapsInserted: readU32(this.mod, outBuf),
        cxDepthAfter: readU32(this.mod, outBuf + 4),
        addedErrorOverhead: readF64(this.mod, outBuf + 8),
        finalLayout
      };
    } finally {
      if (layoutPtr) this.mod._free(layoutPtr);
      if (outBuf) this.mod._free(outBuf);
      if (vPtr) this.mod._free(vPtr);
      if (uPtr) this.mod._free(uPtr);
    }
  }
  checkEquivalence(other, options) {
    this.ensureLive();
    other.ensureLive();
    if (options?.perm) assertMaxBytes6("perm", options.perm.length, 4);
    let permPtr = 0;
    let eqPtr = 0;
    let fidPtr = 0;
    try {
      permPtr = options?.perm ? writeUint32Array(this.mod, options.perm) : 0;
      eqPtr = mallocOrThrow(this.mod, 4);
      fidPtr = mallocOrThrow(this.mod, 8);
      this.mod.HEAPU8[eqPtr] = 0;
      const rc = this.mod._moonlab_ir_check_equivalence(
        this.ptr,
        other.ptr,
        permPtr,
        options?.tol ?? 1e-8,
        eqPtr,
        fidPtr
      );
      if (rc !== 0) {
        throw new IrError(`moonlab_ir_check_equivalence failed (${rc})`, rc);
      }
      return {
        equivalent: this.mod.HEAPU8[eqPtr] !== 0,
        processFidelity: readF64(this.mod, fidPtr)
      };
    } finally {
      if (fidPtr) this.mod._free(fidPtr);
      if (eqPtr) this.mod._free(eqPtr);
      if (permPtr) this.mod._free(permPtr);
    }
  }
  estimateResources(physicalErrorRate = 1e-3, cycleTimeUs = 1, targetAlgoErr = 0.01) {
    this.ensureLive();
    const sz = this.mod._moonlab_wasm_sizeof_ftqc_resource_est();
    const outPtr = mallocOrThrow(this.mod, sz);
    try {
      const rc = this.mod._moonlab_qre_estimate_circuit(
        this.ptr,
        physicalErrorRate,
        cycleTimeUs,
        targetAlgoErr,
        outPtr
      );
      if (rc !== 0) throw new IrError(`moonlab_qre_estimate_circuit failed (${rc})`, rc);
      return {
        logicalQubits: readU32(this.mod, outPtr),
        tCount: readU32(this.mod, outPtr + 4),
        toffoliCount: readU32(this.mod, outPtr + 8),
        cliffordCount: readU32(this.mod, outPtr + 12),
        codeDistance: readU32(this.mod, outPtr + 16),
        physQubitsSurface15to1: readU32(this.mod, outPtr + 20),
        physQubitsCultivation: readU32(this.mod, outPtr + 24),
        physQubitsQldpc: readU32(this.mod, outPtr + 28),
        runtimeSecSurface: readF64(this.mod, outPtr + 32),
        runtimeSecCultivation: readF64(this.mod, outPtr + 40)
      };
    } finally {
      this.mod._free(outPtr);
    }
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    irRegistry?.unregister(this);
    if (this.ptr) {
      this.mod._moonlab_ir_free(this.ptr);
      this.ptr = 0;
    }
  }
  free() {
    this.dispose();
  }
};
async function synthesizeRzCliffordT(theta, eps = 1e-6, loadOptions) {
  const mod = await getModule(loadOptions);
  const sz = mod._moonlab_wasm_sizeof_rz_synth_result();
  const outPtr = mallocOrThrow(mod, sz);
  try {
    const rc = mod._moonlab_ir_synthesize_rz_clifford_t(theta, eps, 0, 0, outPtr);
    if (rc !== 0) {
      throw new IrError(`moonlab_ir_synthesize_rz_clifford_t failed (${rc})`, rc);
    }
    return {
      tCount: readU32(mod, outPtr),
      hCount: readU32(mod, outPtr + 4),
      synthesisError: readF64(mod, outPtr + 8)
    };
  } finally {
    mod._free(outPtr);
  }
}
async function estimateCryptanalysis(target, paramBits, maxdepthLog2 = 64, loadOptions) {
  assertPositiveInt6("paramBits", paramBits);
  const mod = await getModule(loadOptions);
  const sz = mod._moonlab_wasm_sizeof_cryptanalysis_report();
  const outPtr = mallocOrThrow(mod, sz);
  try {
    const rc = mod._moonlab_cryptanalysis_estimate(target, paramBits, maxdepthLog2, outPtr);
    if (rc !== 0) {
      throw new IrError(`moonlab_cryptanalysis_estimate failed (${rc})`, rc);
    }
    return {
      target: readU32(mod, outPtr),
      bitSecurityParam: readU32(mod, outPtr + 4),
      logicalQubits: readU32(mod, outPtr + 8),
      log2TGates: readF64(mod, outPtr + 16),
      log2TDepth: readF64(mod, outPtr + 24),
      physQubits1e3: readF64(mod, outPtr + 32),
      runtimeHours1e3: readF64(mod, outPtr + 40),
      postQuantumBits: readF64(mod, outPtr + 48)
    };
  } finally {
    mod._free(outPtr);
  }
}

// src/pqc-suite.ts
var MldsaLevel = /* @__PURE__ */ ((MldsaLevel2) => {
  MldsaLevel2[MldsaLevel2["MLDSA_44"] = 44] = "MLDSA_44";
  MldsaLevel2[MldsaLevel2["MLDSA_65"] = 65] = "MLDSA_65";
  MldsaLevel2[MldsaLevel2["MLDSA_87"] = 87] = "MLDSA_87";
  return MldsaLevel2;
})(MldsaLevel || {});
var SlhdsaLevel = /* @__PURE__ */ ((SlhdsaLevel2) => {
  SlhdsaLevel2[SlhdsaLevel2["SLHDSA_128S"] = 0] = "SLHDSA_128S";
  SlhdsaLevel2[SlhdsaLevel2["SLHDSA_128F"] = 1] = "SLHDSA_128F";
  SlhdsaLevel2[SlhdsaLevel2["SLHDSA_256S"] = 2] = "SLHDSA_256S";
  return SlhdsaLevel2;
})(SlhdsaLevel || {});
var FndsaLevel = /* @__PURE__ */ ((FndsaLevel2) => {
  FndsaLevel2[FndsaLevel2["FNDSA_512"] = 512] = "FNDSA_512";
  FndsaLevel2[FndsaLevel2["FNDSA_1024"] = 1024] = "FNDSA_1024";
  return FndsaLevel2;
})(FndsaLevel || {});
var HqcLevel = /* @__PURE__ */ ((HqcLevel2) => {
  HqcLevel2[HqcLevel2["HQC_128"] = 128] = "HQC_128";
  HqcLevel2[HqcLevel2["HQC_192"] = 192] = "HQC_192";
  HqcLevel2[HqcLevel2["HQC_256"] = 256] = "HQC_256";
  return HqcLevel2;
})(HqcLevel || {});
var MlkemLevel = /* @__PURE__ */ ((MlkemLevel2) => {
  MlkemLevel2[MlkemLevel2["MLKEM_512"] = 512] = "MLKEM_512";
  MlkemLevel2[MlkemLevel2["MLKEM_768"] = 768] = "MLKEM_768";
  MlkemLevel2[MlkemLevel2["MLKEM_1024"] = 1024] = "MLKEM_1024";
  return MlkemLevel2;
})(MlkemLevel || {});
var PqcError = class extends Error {
  constructor(message, rc) {
    super(message);
    this.name = "PqcError";
    this.rc = rc;
  }
};
function toBytes(input) {
  return typeof input === "string" ? new TextEncoder().encode(input) : input;
}
function assertPositiveInt7(name, val) {
  if (!Number.isInteger(val) || val < 1 || val > 2147483647) {
    throw new PqcError(`${name} (${val}) must be a positive integer <= 0x7fffffff`, -1);
  }
}
function assertNonNegativeInt6(name, val) {
  if (!Number.isInteger(val) || val < 0 || val > 2147483647) {
    throw new PqcError(`${name} (${val}) must be a non-negative integer <= 0x7fffffff`, -1);
  }
}
function assertMaxBytes7(name, count, elemBytes) {
  if (!Number.isSafeInteger(count) || count < 0 || count > Math.floor(2147483647 / elemBytes)) {
    throw new PqcError(
      `${name} allocation (${count} * ${elemBytes} bytes) exceeds 32-bit WASM limit`,
      -1
    );
  }
  return count * elemBytes;
}
async function mldsaKeygen(level, seed32, loadOptions) {
  if (seed32.length !== 32) {
    throw new PqcError(`mldsaKeygen requires 32-byte seed, got ${seed32.length}`, -1);
  }
  const mod = await getModule(loadOptions);
  const pkSize = mod._moonlab_wasm_sizeof_mldsa_pk();
  const skSize = mod._moonlab_wasm_sizeof_mldsa_sk();
  let seedPtr = 0;
  let pkPtr = 0;
  let skPtr = 0;
  try {
    seedPtr = writeUint8Array(mod, seed32);
    pkPtr = mallocOrThrow(mod, pkSize);
    skPtr = mallocOrThrow(mod, skSize);
    const rc = mod._moonlab_mldsa_keygen(level, seedPtr, pkPtr, skPtr);
    if (rc !== 0) throw new PqcError(`moonlab_mldsa_keygen failed (${rc})`, rc);
    return {
      publicKey: mod.HEAPU8.slice(pkPtr, pkPtr + pkSize),
      secretKey: mod.HEAPU8.slice(skPtr, skPtr + skSize)
    };
  } finally {
    zeroAndFree(mod, skPtr, skSize);
    if (pkPtr) mod._free(pkPtr);
    zeroAndFree(mod, seedPtr, 32);
  }
}
async function mldsaSign(secretKey, message, loadOptions) {
  const msgBytes = toBytes(message);
  assertMaxBytes7("message", msgBytes.length, 1);
  const mod = await getModule(loadOptions);
  const skSize = mod._moonlab_wasm_sizeof_mldsa_sk();
  const sigSize = mod._moonlab_wasm_sizeof_mldsa_sig();
  if (secretKey.length !== skSize) {
    throw new PqcError(`secretKey length (${secretKey.length}) != ${skSize}`, -1);
  }
  let skPtr = 0;
  let msgPtr = 0;
  let sigPtr = 0;
  try {
    skPtr = writeUint8Array(mod, secretKey);
    msgPtr = writeUint8Array(mod, msgBytes);
    sigPtr = mallocOrThrow(mod, sigSize);
    const rc = mod._moonlab_mldsa_sign(skPtr, msgPtr, msgBytes.length, sigPtr);
    if (rc !== 0) throw new PqcError(`moonlab_mldsa_sign failed (${rc})`, rc);
    return mod.HEAPU8.slice(sigPtr, sigPtr + sigSize);
  } finally {
    if (sigPtr) mod._free(sigPtr);
    if (msgPtr) mod._free(msgPtr);
    zeroAndFree(mod, skPtr, skSize);
  }
}
async function mldsaVerify(publicKey, message, signature, loadOptions) {
  const msgBytes = toBytes(message);
  assertMaxBytes7("message", msgBytes.length, 1);
  const mod = await getModule(loadOptions);
  const pkSize = mod._moonlab_wasm_sizeof_mldsa_pk();
  const sigSize = mod._moonlab_wasm_sizeof_mldsa_sig();
  if (publicKey.length !== pkSize || signature.length !== sigSize) {
    throw new PqcError("mldsaVerify key/signature size mismatch", -1);
  }
  let pkPtr = 0;
  let msgPtr = 0;
  let sigPtr = 0;
  try {
    pkPtr = writeUint8Array(mod, publicKey);
    msgPtr = writeUint8Array(mod, msgBytes);
    sigPtr = writeUint8Array(mod, signature);
    return mod._moonlab_mldsa_verify(pkPtr, msgPtr, msgBytes.length, sigPtr) !== 0;
  } finally {
    if (sigPtr) mod._free(sigPtr);
    if (msgPtr) mod._free(msgPtr);
    if (pkPtr) mod._free(pkPtr);
  }
}
async function slhdsaKeygen(level, seed48, loadOptions) {
  if (seed48.length !== 48) {
    throw new PqcError(`slhdsaKeygen requires 48-byte seed, got ${seed48.length}`, -1);
  }
  const mod = await getModule(loadOptions);
  const pkSize = mod._moonlab_wasm_sizeof_slhdsa_pk();
  const skSize = mod._moonlab_wasm_sizeof_slhdsa_sk();
  let seedPtr = 0;
  let pkPtr = 0;
  let skPtr = 0;
  try {
    seedPtr = writeUint8Array(mod, seed48);
    pkPtr = mallocOrThrow(mod, pkSize);
    skPtr = mallocOrThrow(mod, skSize);
    const rc = mod._moonlab_slhdsa_keygen(level, seedPtr, pkPtr, skPtr);
    if (rc !== 0) throw new PqcError(`moonlab_slhdsa_keygen failed (${rc})`, rc);
    return {
      publicKey: mod.HEAPU8.slice(pkPtr, pkPtr + pkSize),
      secretKey: mod.HEAPU8.slice(skPtr, skPtr + skSize)
    };
  } finally {
    zeroAndFree(mod, skPtr, skSize);
    if (pkPtr) mod._free(pkPtr);
    zeroAndFree(mod, seedPtr, 48);
  }
}
async function slhdsaSign(secretKey, message, loadOptions) {
  const msgBytes = toBytes(message);
  assertMaxBytes7("message", msgBytes.length, 1);
  const mod = await getModule(loadOptions);
  const skSize = mod._moonlab_wasm_sizeof_slhdsa_sk();
  const sigSize = mod._moonlab_wasm_sizeof_slhdsa_sig();
  if (secretKey.length !== skSize) {
    throw new PqcError(`secretKey length (${secretKey.length}) != ${skSize}`, -1);
  }
  let skPtr = 0;
  let msgPtr = 0;
  let sigPtr = 0;
  try {
    skPtr = writeUint8Array(mod, secretKey);
    msgPtr = writeUint8Array(mod, msgBytes);
    sigPtr = mallocOrThrow(mod, sigSize);
    const rc = mod._moonlab_slhdsa_sign(skPtr, msgPtr, msgBytes.length, sigPtr);
    if (rc !== 0) throw new PqcError(`moonlab_slhdsa_sign failed (${rc})`, rc);
    return mod.HEAPU8.slice(sigPtr, sigPtr + sigSize);
  } finally {
    if (sigPtr) mod._free(sigPtr);
    if (msgPtr) mod._free(msgPtr);
    zeroAndFree(mod, skPtr, skSize);
  }
}
async function slhdsaVerify(publicKey, message, signature, loadOptions) {
  const msgBytes = toBytes(message);
  assertMaxBytes7("message", msgBytes.length, 1);
  const mod = await getModule(loadOptions);
  const pkSize = mod._moonlab_wasm_sizeof_slhdsa_pk();
  const sigSize = mod._moonlab_wasm_sizeof_slhdsa_sig();
  if (publicKey.length !== pkSize || signature.length !== sigSize) {
    throw new PqcError("slhdsaVerify key/signature size mismatch", -1);
  }
  let pkPtr = 0;
  let msgPtr = 0;
  let sigPtr = 0;
  try {
    pkPtr = writeUint8Array(mod, publicKey);
    msgPtr = writeUint8Array(mod, msgBytes);
    sigPtr = writeUint8Array(mod, signature);
    return mod._moonlab_slhdsa_verify(pkPtr, msgPtr, msgBytes.length, sigPtr) !== 0;
  } finally {
    if (sigPtr) mod._free(sigPtr);
    if (msgPtr) mod._free(msgPtr);
    if (pkPtr) mod._free(pkPtr);
  }
}
async function fndsaKeygen(level, seed32, loadOptions) {
  if (seed32.length !== 32) {
    throw new PqcError(`fndsaKeygen requires 32-byte seed, got ${seed32.length}`, -1);
  }
  const mod = await getModule(loadOptions);
  const pkSize = mod._moonlab_wasm_sizeof_fndsa_pk();
  const skSize = mod._moonlab_wasm_sizeof_fndsa_sk();
  let seedPtr = 0;
  let pkPtr = 0;
  let skPtr = 0;
  try {
    seedPtr = writeUint8Array(mod, seed32);
    pkPtr = mallocOrThrow(mod, pkSize);
    skPtr = mallocOrThrow(mod, skSize);
    const rc = mod._moonlab_fndsa_keygen(level, seedPtr, pkPtr, skPtr);
    if (rc !== 0) throw new PqcError(`moonlab_fndsa_keygen failed (${rc})`, rc);
    return {
      publicKey: mod.HEAPU8.slice(pkPtr, pkPtr + pkSize),
      secretKey: mod.HEAPU8.slice(skPtr, skPtr + skSize)
    };
  } finally {
    zeroAndFree(mod, skPtr, skSize);
    if (pkPtr) mod._free(pkPtr);
    zeroAndFree(mod, seedPtr, 32);
  }
}
async function fndsaSign(secretKey, message, loadOptions) {
  const msgBytes = toBytes(message);
  assertMaxBytes7("message", msgBytes.length, 1);
  const mod = await getModule(loadOptions);
  const skSize = mod._moonlab_wasm_sizeof_fndsa_sk();
  const sigSize = mod._moonlab_wasm_sizeof_fndsa_sig();
  if (secretKey.length !== skSize) {
    throw new PqcError(`secretKey length (${secretKey.length}) != ${skSize}`, -1);
  }
  let skPtr = 0;
  let msgPtr = 0;
  let sigPtr = 0;
  try {
    skPtr = writeUint8Array(mod, secretKey);
    msgPtr = writeUint8Array(mod, msgBytes);
    sigPtr = mallocOrThrow(mod, sigSize);
    const rc = mod._moonlab_fndsa_sign(skPtr, msgPtr, msgBytes.length, sigPtr);
    if (rc !== 0) throw new PqcError(`moonlab_fndsa_sign failed (${rc})`, rc);
    return mod.HEAPU8.slice(sigPtr, sigPtr + sigSize);
  } finally {
    if (sigPtr) mod._free(sigPtr);
    if (msgPtr) mod._free(msgPtr);
    zeroAndFree(mod, skPtr, skSize);
  }
}
async function fndsaVerify(publicKey, message, signature, loadOptions) {
  const msgBytes = toBytes(message);
  assertMaxBytes7("message", msgBytes.length, 1);
  const mod = await getModule(loadOptions);
  const pkSize = mod._moonlab_wasm_sizeof_fndsa_pk();
  const sigSize = mod._moonlab_wasm_sizeof_fndsa_sig();
  if (publicKey.length !== pkSize || signature.length !== sigSize) {
    throw new PqcError("fndsaVerify key/signature size mismatch", -1);
  }
  let pkPtr = 0;
  let msgPtr = 0;
  let sigPtr = 0;
  try {
    pkPtr = writeUint8Array(mod, publicKey);
    msgPtr = writeUint8Array(mod, msgBytes);
    sigPtr = writeUint8Array(mod, signature);
    return mod._moonlab_fndsa_verify(pkPtr, msgPtr, msgBytes.length, sigPtr) !== 0;
  } finally {
    if (sigPtr) mod._free(sigPtr);
    if (msgPtr) mod._free(msgPtr);
    if (pkPtr) mod._free(pkPtr);
  }
}
async function hqcKeygen(level, seed32, loadOptions) {
  if (seed32.length !== 32) {
    throw new PqcError(`hqcKeygen requires 32-byte seed, got ${seed32.length}`, -1);
  }
  const mod = await getModule(loadOptions);
  const pkSize = mod._moonlab_wasm_sizeof_hqc_pk();
  const skSize = mod._moonlab_wasm_sizeof_hqc_sk();
  let seedPtr = 0;
  let pkPtr = 0;
  let skPtr = 0;
  try {
    seedPtr = writeUint8Array(mod, seed32);
    pkPtr = mallocOrThrow(mod, pkSize);
    skPtr = mallocOrThrow(mod, skSize);
    const rc = mod._moonlab_hqc_keygen(level, seedPtr, pkPtr, skPtr);
    if (rc !== 0) throw new PqcError(`moonlab_hqc_keygen failed (${rc})`, rc);
    return {
      publicKey: mod.HEAPU8.slice(pkPtr, pkPtr + pkSize),
      secretKey: mod.HEAPU8.slice(skPtr, skPtr + skSize)
    };
  } finally {
    zeroAndFree(mod, skPtr, skSize);
    if (pkPtr) mod._free(pkPtr);
    zeroAndFree(mod, seedPtr, 32);
  }
}
async function hqcEncaps(publicKey, coins32, loadOptions) {
  if (coins32.length !== 32) {
    throw new PqcError(`hqcEncaps requires 32-byte coins, got ${coins32.length}`, -1);
  }
  assertMaxBytes7("publicKey", publicKey.length, 1);
  const mod = await getModule(loadOptions);
  const pkSize = mod._moonlab_wasm_sizeof_hqc_pk();
  const ctSize = mod._moonlab_wasm_sizeof_hqc_ct();
  if (publicKey.length !== pkSize) {
    throw new PqcError(`hqcEncaps publicKey length (${publicKey.length}) != ${pkSize}`, -1);
  }
  let pkPtr = 0;
  let coinsPtr = 0;
  let ctPtr = 0;
  let ssPtr = 0;
  try {
    pkPtr = writeUint8Array(mod, publicKey);
    coinsPtr = writeUint8Array(mod, coins32);
    ctPtr = mallocOrThrow(mod, ctSize);
    ssPtr = mallocOrThrow(mod, 32);
    const rc = mod._moonlab_hqc_encaps(pkPtr, coinsPtr, ctPtr, ssPtr);
    if (rc !== 0) throw new PqcError(`moonlab_hqc_encaps failed (${rc})`, rc);
    return {
      ciphertext: mod.HEAPU8.slice(ctPtr, ctPtr + ctSize),
      sharedSecret: mod.HEAPU8.slice(ssPtr, ssPtr + 32)
    };
  } finally {
    zeroAndFree(mod, ssPtr, 32);
    if (ctPtr) mod._free(ctPtr);
    zeroAndFree(mod, coinsPtr, 32);
    if (pkPtr) mod._free(pkPtr);
  }
}
async function hqcDecaps(secretKey, ciphertext, loadOptions) {
  const mod = await getModule(loadOptions);
  const skSize = mod._moonlab_wasm_sizeof_hqc_sk();
  const ctSize = mod._moonlab_wasm_sizeof_hqc_ct();
  if (secretKey.length !== skSize || ciphertext.length !== ctSize) {
    throw new PqcError("hqcDecaps key/ciphertext size mismatch", -1);
  }
  let skPtr = 0;
  let ctPtr = 0;
  let ssPtr = 0;
  try {
    skPtr = writeUint8Array(mod, secretKey);
    ctPtr = writeUint8Array(mod, ciphertext);
    ssPtr = mallocOrThrow(mod, 32);
    const rc = mod._moonlab_hqc_decaps(skPtr, ctPtr, ssPtr);
    if (rc !== 0) throw new PqcError(`moonlab_hqc_decaps failed (${rc})`, rc);
    return mod.HEAPU8.slice(ssPtr, ssPtr + 32);
  } finally {
    zeroAndFree(mod, ssPtr, 32);
    if (ctPtr) mod._free(ctPtr);
    zeroAndFree(mod, skPtr, skSize);
  }
}
function mlkemSizes(level) {
  switch (level) {
    case 512 /* MLKEM_512 */:
      return { ek: 800, dk: 1632, ct: 768, prefix: "_moonlab_mlkem512" };
    case 768 /* MLKEM_768 */:
      return { ek: 1184, dk: 2400, ct: 1088, prefix: "_moonlab_mlkem768" };
    case 1024 /* MLKEM_1024 */:
      return { ek: 1568, dk: 3168, ct: 1568, prefix: "_moonlab_mlkem1024" };
    default:
      throw new PqcError(`Unsupported ML-KEM level: ${String(level)}`, -1);
  }
}
async function mlkemKeygen(level, d32, z32, loadOptions) {
  const sizes = mlkemSizes(level);
  if (d32 !== void 0 !== (z32 !== void 0)) {
    throw new PqcError("ML-KEM keygen requires both d32 and z32 when providing deterministic seeds", -1);
  }
  if (d32 && z32 && (d32.length !== 32 || z32.length !== 32)) {
    throw new PqcError("ML-KEM seeds d and z must each be 32 bytes", -1);
  }
  const mod = await getModule(loadOptions);
  let ekPtr = 0;
  let dkPtr = 0;
  try {
    ekPtr = mallocOrThrow(mod, sizes.ek);
    dkPtr = mallocOrThrow(mod, sizes.dk);
    if (d32 && z32) {
      let dPtr = 0;
      let zPtr = 0;
      try {
        dPtr = writeUint8Array(mod, d32);
        zPtr = writeUint8Array(mod, z32);
        mod[`${sizes.prefix}_keygen`](ekPtr, dkPtr, dPtr, zPtr);
      } finally {
        zeroAndFree(mod, zPtr, 32);
        zeroAndFree(mod, dPtr, 32);
      }
    } else {
      const rc = mod[`${sizes.prefix}_keygen_qrng`](ekPtr, dkPtr);
      if (rc !== 0) throw new PqcError(`${sizes.prefix}_keygen_qrng failed (${rc})`, rc);
    }
    return {
      publicKey: mod.HEAPU8.slice(ekPtr, ekPtr + sizes.ek),
      secretKey: mod.HEAPU8.slice(dkPtr, dkPtr + sizes.dk)
    };
  } finally {
    zeroAndFree(mod, dkPtr, sizes.dk);
    if (ekPtr) mod._free(ekPtr);
  }
}
async function mlkemEncaps(level, ek, m32, loadOptions) {
  const sizes = mlkemSizes(level);
  if (ek.length !== sizes.ek) {
    throw new PqcError(`ML-KEM-${level} ek length (${ek.length}) != ${sizes.ek}`, -1);
  }
  if (m32 && m32.length !== 32) {
    throw new PqcError("ML-KEM m seed must be 32 bytes", -1);
  }
  const mod = await getModule(loadOptions);
  let ekPtr = 0;
  let ctPtr = 0;
  let ssPtr = 0;
  try {
    ekPtr = writeUint8Array(mod, ek);
    ctPtr = mallocOrThrow(mod, sizes.ct);
    ssPtr = mallocOrThrow(mod, 32);
    if (m32) {
      let mPtr = 0;
      try {
        mPtr = writeUint8Array(mod, m32);
        mod[`${sizes.prefix}_encaps`](ctPtr, ssPtr, ekPtr, mPtr);
      } finally {
        zeroAndFree(mod, mPtr, 32);
      }
    } else {
      const rc = mod[`${sizes.prefix}_encaps_qrng`](ctPtr, ssPtr, ekPtr);
      if (rc !== 0) throw new PqcError(`${sizes.prefix}_encaps_qrng failed (${rc})`, rc);
    }
    return {
      ciphertext: mod.HEAPU8.slice(ctPtr, ctPtr + sizes.ct),
      sharedSecret: mod.HEAPU8.slice(ssPtr, ssPtr + 32)
    };
  } finally {
    zeroAndFree(mod, ssPtr, 32);
    if (ctPtr) mod._free(ctPtr);
    if (ekPtr) mod._free(ekPtr);
  }
}
async function mlkemDecaps(level, dk, ct, loadOptions) {
  const sizes = mlkemSizes(level);
  if (dk.length !== sizes.dk || ct.length !== sizes.ct) {
    throw new PqcError(`ML-KEM-${level} dk/ct size mismatch`, -1);
  }
  const mod = await getModule(loadOptions);
  let dkPtr = 0;
  let ctPtr = 0;
  let ssPtr = 0;
  try {
    dkPtr = writeUint8Array(mod, dk);
    ctPtr = writeUint8Array(mod, ct);
    ssPtr = mallocOrThrow(mod, 32);
    mod[`${sizes.prefix}_decaps`](ssPtr, ctPtr, dkPtr);
    return mod.HEAPU8.slice(ssPtr, ssPtr + 32);
  } finally {
    zeroAndFree(mod, ssPtr, 32);
    if (ctPtr) mod._free(ctPtr);
    zeroAndFree(mod, dkPtr, sizes.dk);
  }
}
async function mlkemCheckEk(level, ek, loadOptions) {
  const sizes = mlkemSizes(level);
  if (ek.length !== sizes.ek) return false;
  const mod = await getModule(loadOptions);
  const ekPtr = writeUint8Array(mod, ek);
  try {
    return mod[`${sizes.prefix}_check_ek`](ekPtr) === 1;
  } finally {
    mod._free(ekPtr);
  }
}
async function mlkemCheckDk(level, dk, loadOptions) {
  const sizes = mlkemSizes(level);
  if (dk.length !== sizes.dk) return false;
  const mod = await getModule(loadOptions);
  const dkPtr = writeUint8Array(mod, dk);
  try {
    return mod[`${sizes.prefix}_check_dk`](dkPtr) === 1;
  } finally {
    zeroAndFree(mod, dkPtr, sizes.dk);
  }
}
async function eatDiqrngCertify(observedChshS, numRounds, epsSmooth = 1e-6, epsEa = 1e-6, loadOptions) {
  assertPositiveInt7("numRounds", numRounds);
  if (!Number.isFinite(observedChshS)) {
    throw new PqcError(`observedChshS (${observedChshS}) must be finite`, -1);
  }
  if (!Number.isFinite(epsSmooth) || epsSmooth <= 0) {
    throw new PqcError(`epsSmooth (${epsSmooth}) must be positive and finite`, -1);
  }
  if (!Number.isFinite(epsEa) || epsEa <= 0) {
    throw new PqcError(`epsEa (${epsEa}) must be positive and finite`, -1);
  }
  const mod = await getModule(loadOptions);
  const sz = mod._moonlab_wasm_sizeof_eat_diqrng_report();
  const ptr = mallocOrThrow(mod, sz);
  try {
    const rc = mod._moonlab_eat_diqrng_certify(
      observedChshS,
      numRounds,
      epsSmooth,
      epsEa,
      ptr
    );
    if (rc !== 0) throw new PqcError(`moonlab_eat_diqrng_certify failed (${rc})`, rc);
    return {
      chshValue: readF64(mod, ptr),
      numRounds: readU32(mod, ptr + 8),
      asymptoticRatePerRound: readF64(mod, ptr + 16),
      finiteSizePenaltyBits: readF64(mod, ptr + 24),
      certifiedMinEntropyBits: readF64(mod, ptr + 32),
      extractableBits: readF64(mod, ptr + 40),
      bellViolated: mod.HEAPU8[ptr + 48] !== 0
    };
  } finally {
    mod._free(ptr);
  }
}
async function qrngProbeOsEntropy(len, loadOptions) {
  assertPositiveInt7("len", len);
  const mod = await getModule(loadOptions);
  let bufPtr = 0;
  let hPtr = 0;
  try {
    bufPtr = mallocOrThrow(mod, len);
    hPtr = mallocOrThrow(mod, 8);
    const rc = mod._moonlab_wasm_qrng_probe_os_entropy(bufPtr, len, hPtr);
    if (rc !== 0) throw new PqcError(`moonlab_wasm_qrng_probe_os_entropy failed (${rc})`, rc);
    return {
      bytes: mod.HEAPU8.slice(bufPtr, bufPtr + len),
      shannonBitsPerByte: readF64(mod, hPtr)
    };
  } finally {
    if (hPtr) mod._free(hPtr);
    zeroAndFree(mod, bufPtr, len);
  }
}
async function qrngBytes(size, loadOptions) {
  if (size === 0) return new Uint8Array(0);
  assertPositiveInt7("size", size);
  const mod = await getModule(loadOptions);
  const ptr = mallocOrThrow(mod, size);
  try {
    const rc = mod._moonlab_qrng_bytes(ptr, size);
    if (rc !== 0) throw new PqcError(`moonlab_qrng_bytes failed (${rc})`, rc);
    return mod.HEAPU8.slice(ptr, ptr + size);
  } finally {
    zeroAndFree(mod, ptr, size);
  }
}
async function qrngDiMinEntropyFromChsh(chsh, loadOptions) {
  const mod = await getModule(loadOptions);
  return mod._qrng_di_min_entropy_from_chsh(chsh);
}
async function qrngDiToeplitzExtract(raw, seed, outLen, loadOptions) {
  assertPositiveInt7("outLen", outLen);
  assertMaxBytes7("raw", raw.length, 1);
  assertMaxBytes7("seed", seed.length, 1);
  const mod = await getModule(loadOptions);
  let rawPtr = 0;
  let seedPtr = 0;
  let outPtr = 0;
  try {
    rawPtr = writeUint8Array(mod, raw);
    seedPtr = writeUint8Array(mod, seed);
    outPtr = mallocOrThrow(mod, outLen);
    const rc = mod._qrng_di_toeplitz_extract(
      rawPtr,
      raw.length,
      seedPtr,
      seed.length,
      outPtr,
      outLen
    );
    if (rc !== 0) throw new PqcError(`qrng_di_toeplitz_extract failed (${rc})`, rc);
    return mod.HEAPU8.slice(outPtr, outPtr + outLen);
  } finally {
    zeroAndFree(mod, outPtr, outLen);
    zeroAndFree(mod, seedPtr, seed.length);
    zeroAndFree(mod, rawPtr, raw.length);
  }
}
async function qrngDiRawBytesForOutput(chsh, outLen, epsilonBits = 32, loadOptions) {
  assertNonNegativeInt6("outLen", outLen);
  const mod = await getModule(loadOptions);
  return mod._qrng_di_raw_bytes_for_output(chsh, outLen, epsilonBits);
}
async function sha3_256(data, loadOptions) {
  const bytes = toBytes(data);
  assertMaxBytes7("data", bytes.length, 1);
  const mod = await getModule(loadOptions);
  let inPtr = 0;
  let outPtr = 0;
  try {
    inPtr = writeUint8Array(mod, bytes);
    outPtr = mallocOrThrow(mod, 32);
    mod._sha3_256(inPtr, bytes.length, outPtr);
    return mod.HEAPU8.slice(outPtr, outPtr + 32);
  } finally {
    if (outPtr) mod._free(outPtr);
    if (inPtr) mod._free(inPtr);
  }
}
async function shake256(data, outLen, loadOptions) {
  assertNonNegativeInt6("outLen", outLen);
  const bytes = toBytes(data);
  assertMaxBytes7("data", bytes.length, 1);
  if (outLen === 0) return new Uint8Array(0);
  const mod = await getModule(loadOptions);
  let inPtr = 0;
  let outPtr = 0;
  try {
    inPtr = writeUint8Array(mod, bytes);
    outPtr = mallocOrThrow(mod, outLen);
    mod._shake256(inPtr, bytes.length, outPtr, outLen);
    return mod.HEAPU8.slice(outPtr, outPtr + outLen);
  } finally {
    if (outPtr) mod._free(outPtr);
    if (inPtr) mod._free(inPtr);
  }
}

// src/domains.ts
var DomainError = class extends Error {
  constructor(message, rc) {
    super(message);
    this.name = "DomainError";
    this.rc = rc;
  }
};
async function getRuntimeCapabilities(loadOptions) {
  const mod = await getModule(loadOptions);
  const buf = mallocOrThrow(mod, 32);
  try {
    const rc = mod._moonlab_wasm_runtime_capabilities_read(
      buf,
      buf + 4,
      buf + 8,
      buf + 12,
      buf + 16,
      buf + 24
    );
    if (rc !== 0) {
      throw new DomainError(`moonlab_get_runtime_capabilities failed (${rc})`, rc);
    }
    return {
      abiMajor: readI32(mod, buf),
      abiMinor: readI32(mod, buf + 4),
      abiPatch: readI32(mod, buf + 8),
      stateDtype: readU32(mod, buf + 12),
      maxQubits: readU32(mod, buf + 16),
      featureFlags: readU64(mod, buf + 24)
    };
  } finally {
    mod._free(buf);
  }
}
function assertPositiveInt8(name, val) {
  if (!Number.isInteger(val) || val < 1 || val > 2147483647) {
    throw new DomainError(`${name} (${val}) must be a positive integer <= 0x7fffffff`, -1);
  }
}
function assertNonNegativeInt7(name, val) {
  if (!Number.isInteger(val) || val < 0 || val > 2147483647) {
    throw new DomainError(`${name} (${val}) must be a non-negative integer <= 0x7fffffff`, -1);
  }
}
function assertMaxBytes8(name, count, elemBytes) {
  if (!Number.isSafeInteger(count) || count < 0 || count > Math.floor(2147483647 / elemBytes)) {
    throw new DomainError(
      `${name} allocation (${count} * ${elemBytes} bytes) exceeds 32-bit WASM limit`,
      -1
    );
  }
  return count * elemBytes;
}
function assertComplexInputLength(data, expectedComplex) {
  if (data instanceof Float64Array) {
    if (data.length !== expectedComplex * 2) {
      throw new DomainError(`Expected ${expectedComplex * 2} floats, got ${data.length}`, -1);
    }
  } else if (data.length !== expectedComplex) {
    throw new DomainError(`Expected ${expectedComplex} Complex values, got ${data.length}`, -1);
  }
}
function writeComplexInput(mod, data, expectedComplex) {
  const ptr = mallocOrThrow(mod, Math.max(1, expectedComplex) * 16);
  if (data instanceof Float64Array) {
    if (data.length !== expectedComplex * 2) {
      mod._free(ptr);
      throw new DomainError(`Expected ${expectedComplex * 2} floats, got ${data.length}`, -1);
    }
    for (let i = 0; i < data.length; i++) writeF642(mod, ptr + i * 8, data[i]);
  } else {
    if (data.length !== expectedComplex) {
      mod._free(ptr);
      throw new DomainError(`Expected ${expectedComplex} Complex values, got ${data.length}`, -1);
    }
    for (let i = 0; i < data.length; i++) {
      writeF642(mod, ptr + i * 16, data[i].real);
      writeF642(mod, ptr + i * 16 + 8, data[i].imag);
    }
  }
  return ptr;
}
var domainRegistry = createFinalizerRegistry(({ ptr, freeFn }) => {
  if (ptr) freeFn(ptr);
});
async function tcadTransmonSolve(ejGhz, ecGhz, ng = 0, nCut = 15, loadOptions) {
  assertPositiveInt8("nCut", nCut);
  const mod = await getModule(loadOptions);
  const ptr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_transmon_spectrum());
  try {
    const rc = mod._moonlab_tcad_transmon_solve(ejGhz, ecGhz, ng, nCut, ptr);
    if (rc !== 0) throw new DomainError(`moonlab_tcad_transmon_solve failed (${rc})`, rc);
    return {
      freq01Ghz: readF64(mod, ptr),
      freq12Ghz: readF64(mod, ptr + 8),
      anharmonicityGhz: readF64(mod, ptr + 16),
      chargeDispersionGhz: readF64(mod, ptr + 24),
      levelsGhz: readFloat64Array(mod, ptr + 32, 6)
    };
  } finally {
    mod._free(ptr);
  }
}
async function tcadFluxoniumSolve(ejGhz, ecGhz, elGhz, phiExtRad, nFock = 32, loadOptions) {
  assertPositiveInt8("nFock", nFock);
  const mod = await getModule(loadOptions);
  const ptr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_fluxonium_spectrum());
  try {
    const rc = mod._moonlab_tcad_fluxonium_solve(ejGhz, ecGhz, elGhz, phiExtRad, nFock, ptr);
    if (rc !== 0) throw new DomainError(`moonlab_tcad_fluxonium_solve failed (${rc})`, rc);
    return {
      freq01Ghz: readF64(mod, ptr),
      freq12Ghz: readF64(mod, ptr + 8),
      anharmonicityGhz: readF64(mod, ptr + 16),
      levelsGhz: readFloat64Array(mod, ptr + 24, 6)
    };
  } finally {
    mod._free(ptr);
  }
}
async function tcadPyeprExtract(ejGhz, fqGhz, frGhz, pq, pr, gMhz, kappaMhz, loadOptions) {
  const mod = await getModule(loadOptions);
  const ptr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_epr_result());
  try {
    const rc = mod._moonlab_tcad_pyepr_extract(ejGhz, fqGhz, frGhz, pq, pr, gMhz, kappaMhz, ptr);
    if (rc !== 0) throw new DomainError(`moonlab_tcad_pyepr_extract failed (${rc})`, rc);
    return {
      selfKerrQMhz: readF64(mod, ptr),
      selfKerrRMhz: readF64(mod, ptr + 8),
      crossKerrChiMhz: readF64(mod, ptr + 16),
      purcellT1Us: readF64(mod, ptr + 24)
    };
  } finally {
    mod._free(ptr);
  }
}
async function tcadTlsT1Budget(options) {
  const mod = await getModule(options.loadOptions);
  const ptr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_tls_t1_budget());
  try {
    const rc = mod._moonlab_tcad_tls_t1_budget(
      options.f01Ghz,
      options.pMs,
      options.tanMs,
      options.pMa,
      options.tanMa,
      options.pSa,
      options.tanSa,
      options.pBulk,
      options.tanBulk,
      options.purcellT1Us,
      ptr
    );
    if (rc !== 0) throw new DomainError(`moonlab_tcad_tls_t1_budget failed (${rc})`, rc);
    return {
      totalT1Us: readF64(mod, ptr),
      qTotal: readF64(mod, ptr + 8),
      lossMs: readF64(mod, ptr + 16),
      lossMa: readF64(mod, ptr + 24),
      lossSa: readF64(mod, ptr + 32),
      lossBulk: readF64(mod, ptr + 40),
      lossPurcell: readF64(mod, ptr + 48)
    };
  } finally {
    mod._free(ptr);
  }
}
async function tcadFabYieldMc(numQubits, targetFGhz, anharmGhz, jjSigmaPct, lasiqResidualPct, mcChips, seed = BigInt(1), loadOptions) {
  assertPositiveInt8("numQubits", numQubits);
  assertPositiveInt8("mcChips", mcChips);
  const mod = await getModule(loadOptions);
  const ptr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_fab_yield_result());
  try {
    const rc = mod._moonlab_tcad_fab_yield_mc(
      numQubits,
      targetFGhz,
      anharmGhz,
      jjSigmaPct,
      lasiqResidualPct,
      mcChips,
      BigInt(seed),
      ptr
    );
    if (rc !== 0) throw new DomainError(`moonlab_tcad_fab_yield_mc failed (${rc})`, rc);
    return {
      numQubits: readU32(mod, ptr),
      collisionFreeYieldRaw: readF64(mod, ptr + 8),
      collisionFreeYieldLasiq: readF64(mod, ptr + 16),
      avgCollisionsRaw: readF64(mod, ptr + 24),
      avgCollisionsLasiq: readF64(mod, ptr + 32)
    };
  } finally {
    mod._free(ptr);
  }
}
async function tcadSigeValleySplitting(wellWidthNm, eFieldMvM, geInterfaceWidthNm, mcRealizations, seed = BigInt(1), loadOptions) {
  assertPositiveInt8("mcRealizations", mcRealizations);
  const mod = await getModule(loadOptions);
  const ptr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_sige_valley_result());
  try {
    const rc = mod._moonlab_tcad_sige_valley_splitting(
      wellWidthNm,
      eFieldMvM,
      geInterfaceWidthNm,
      mcRealizations,
      BigInt(seed),
      ptr
    );
    if (rc !== 0) throw new DomainError(`moonlab_tcad_sige_valley_splitting failed (${rc})`, rc);
    return {
      groundEnergyMev: readF64(mod, ptr),
      meanValleySplittingUev: readF64(mod, ptr + 8),
      minValleySplittingUev: readF64(mod, ptr + 16),
      maxValleySplittingUev: readF64(mod, ptr + 24)
    };
  } finally {
    mod._free(ptr);
  }
}
async function hwRydbergBlockade(c6GhzUm6, rabiMhz, atomDistUm, atomLossProb, loadOptions) {
  const mod = await getModule(loadOptions);
  const ptr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_rydberg_result());
  try {
    const rc = mod._moonlab_hw_rydberg_blockade(c6GhzUm6, rabiMhz, atomDistUm, atomLossProb, ptr);
    if (rc !== 0) throw new DomainError(`moonlab_hw_rydberg_blockade failed (${rc})`, rc);
    return {
      blockadeRadiusUm: readF64(mod, ptr),
      vVdwMhz: readF64(mod, ptr + 8),
      blockaded: mod.HEAPU8[ptr + 16] !== 0,
      czFidelityEst: readF64(mod, ptr + 24)
    };
  } finally {
    mod._free(ptr);
  }
}
async function hwTrappedIonMsGate(heatingRateQPerS, gateTimeUs, lambDickeEta, shuttlingTimeUs, loadOptions) {
  const mod = await getModule(loadOptions);
  const ptr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_trapped_ion_result());
  try {
    const rc = mod._moonlab_hw_trapped_ion_ms_gate(
      heatingRateQPerS,
      gateTimeUs,
      lambDickeEta,
      shuttlingTimeUs,
      ptr
    );
    if (rc !== 0) throw new DomainError(`moonlab_hw_trapped_ion_ms_gate failed (${rc})`, rc);
    return {
      motionalHeatingQuanta: readF64(mod, ptr),
      msGateFidelity: readF64(mod, ptr + 8)
    };
  } finally {
    mod._free(ptr);
  }
}
async function photonicPermanentRyser(n, matrix, loadOptions) {
  assertPositiveInt8("n", n);
  const nSq = n * n;
  assertMaxBytes8("matrix", nSq, 16);
  assertComplexInputLength(matrix, nSq);
  const mod = await getModule(loadOptions);
  let matPtr = 0;
  let outPtr = 0;
  try {
    matPtr = writeComplexInput(mod, matrix, nSq);
    outPtr = mallocOrThrow(mod, 16);
    mod._moonlab_wasm_photonic_permanent_ryser(n, matPtr, outPtr, outPtr + 8);
    return {
      real: readF64(mod, outPtr),
      imag: readF64(mod, outPtr + 8)
    };
  } finally {
    if (outPtr) mod._free(outPtr);
    if (matPtr) mod._free(matPtr);
  }
}
async function photonicGkpLogicalError(squeezingDb, photonLossProb, loadOptions) {
  const mod = await getModule(loadOptions);
  return mod._moonlab_photonic_gkp_logical_error(squeezingDb, photonLossProb);
}
async function dmftHubbardBethe(hubbardU, hoppingT, beta, nMatsubara, maxIters, loadOptions) {
  assertPositiveInt8("nMatsubara", nMatsubara);
  assertPositiveInt8("maxIters", maxIters);
  const mod = await getModule(loadOptions);
  const ptr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_dmft_result());
  try {
    const rc = mod._moonlab_dmft_hubbard_bethe(
      hubbardU,
      hoppingT,
      beta,
      nMatsubara,
      maxIters,
      ptr
    );
    if (rc !== 0) throw new DomainError(`moonlab_dmft_hubbard_bethe failed (${rc})`, rc);
    return {
      hubbardU: readF64(mod, ptr),
      halfBandwidthD: readF64(mod, ptr + 8),
      quasiparticleWeightZ: readF64(mod, ptr + 16),
      doubleOccupancy: readF64(mod, ptr + 24),
      spectralDosFermi: readF64(mod, ptr + 32),
      selfConsistencyErr: readF64(mod, ptr + 40),
      itersUsed: readU32(mod, ptr + 48),
      isMottInsulator: mod.HEAPU8[ptr + 52] !== 0
    };
  } finally {
    mod._free(ptr);
  }
}
var Wannier90Model = class _Wannier90Model {
  constructor(ptr, mod) {
    this.disposed = false;
    this.ptr = ptr;
    this.mod = mod;
    domainRegistry?.register(
      this,
      { ptr, freeFn: (p) => mod._moonlab_wannier90_free(p) },
      this
    );
  }
  static async parseHrDat(text, loadOptions) {
    const mod = await getModule(loadOptions);
    const textPtr = writeCString(mod, text);
    try {
      const ptr = mod._moonlab_wannier90_parse_hr_dat(textPtr);
      if (!ptr) throw new DomainError("moonlab_wannier90_parse_hr_dat failed", -1);
      return new _Wannier90Model(ptr, mod);
    } finally {
      mod._free(textPtr);
    }
  }
  ensureLive() {
    if (this.disposed || !this.ptr) {
      throw new DomainError("Wannier90Model has been disposed", -1);
    }
  }
  info() {
    this.ensureLive();
    const buf = mallocOrThrow(this.mod, 8);
    try {
      this.mod._moonlab_wasm_wannier90_info(this.ptr, buf, buf + 4);
      return {
        numWann: readU32(this.mod, buf),
        numTerms: readU32(this.mod, buf + 4)
      };
    } finally {
      this.mod._free(buf);
    }
  }
  terms() {
    this.ensureLive();
    const { numTerms } = this.info();
    const buf = mallocOrThrow(this.mod, 40);
    try {
      const out = [];
      for (let i = 0; i < numTerms; i++) {
        const rc = this.mod._moonlab_wasm_wannier90_term(
          this.ptr,
          i,
          buf,
          buf + 4,
          buf + 8,
          buf + 12,
          buf + 16,
          buf + 24,
          buf + 32
        );
        if (rc !== 0) throw new DomainError(`wannier90_term(${i}) failed`, rc);
        out.push({
          rx: readI32(this.mod, buf),
          ry: readI32(this.mod, buf + 4),
          rz: readI32(this.mod, buf + 8),
          m: readU32(this.mod, buf + 12),
          n: readU32(this.mod, buf + 16),
          hop: { real: readF64(this.mod, buf + 24), imag: readF64(this.mod, buf + 32) }
        });
      }
      return out;
    } finally {
      this.mod._free(buf);
    }
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    domainRegistry?.unregister(this);
    if (this.ptr) {
      this.mod._moonlab_wannier90_free(this.ptr);
      this.ptr = 0;
    }
  }
  free() {
    this.dispose();
  }
};
async function materialsFlatbandSuperfluid(massM, pairingDelta, nkGrid, loadOptions) {
  assertPositiveInt8("nkGrid", nkGrid);
  const mod = await getModule(loadOptions);
  const ptr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_flatband_geom_result());
  try {
    const rc = mod._moonlab_materials_flatband_superfluid(massM, pairingDelta, nkGrid, ptr);
    if (rc !== 0) {
      throw new DomainError(`moonlab_materials_flatband_superfluid failed (${rc})`, rc);
    }
    return {
      chernNumber: readF64(mod, ptr),
      integratedMetric: readF64(mod, ptr + 8),
      superfluidWeightGeom: readF64(mod, ptr + 16),
      topologicalLowerBound: readF64(mod, ptr + 24)
    };
  } finally {
    mod._free(ptr);
  }
}
async function lgtSchwingerExact(numSites, mass, couplingG, latticeA, loadOptions) {
  assertPositiveInt8("numSites", numSites);
  const mod = await getModule(loadOptions);
  const ptr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_schwinger_result());
  try {
    const rc = mod._moonlab_lgt_schwinger_exact(numSites, mass, couplingG, latticeA, ptr);
    if (rc !== 0) throw new DomainError(`moonlab_lgt_schwinger_exact failed (${rc})`, rc);
    return {
      numSites: readU32(mod, ptr),
      groundEnergy: readF64(mod, ptr + 8),
      firstExcitedEnergy: readF64(mod, ptr + 16),
      massGap: readF64(mod, ptr + 24),
      chiralCondensate: readF64(mod, ptr + 32)
    };
  } finally {
    mod._free(ptr);
  }
}
async function lgtSunPlaquette(gaugeN, couplingG, loadOptions) {
  assertPositiveInt8("gaugeN", gaugeN);
  const mod = await getModule(loadOptions);
  const buf = mallocOrThrow(mod, 16);
  try {
    const rc = mod._moonlab_lgt_sun_plaquette(gaugeN, couplingG, buf, buf + 8);
    if (rc !== 0) throw new DomainError(`moonlab_lgt_sun_plaquette failed (${rc})`, rc);
    return {
      electricEnergy: readF64(mod, buf),
      plaquetteExp: readF64(mod, buf + 8)
    };
  } finally {
    mod._free(buf);
  }
}
var Fcidump = class _Fcidump {
  constructor(ptr, mod) {
    this.disposed = false;
    this.ptr = ptr;
    this.mod = mod;
    domainRegistry?.register(
      this,
      { ptr, freeFn: (p) => mod._moonlab_fcidump_free(p) },
      this
    );
  }
  static async parse(text, loadOptions) {
    const mod = await getModule(loadOptions);
    const textPtr = writeCString(mod, text);
    try {
      const ptr = mod._moonlab_fcidump_parse(textPtr);
      if (!ptr) throw new DomainError("moonlab_fcidump_parse failed", -1);
      return new _Fcidump(ptr, mod);
    } finally {
      mod._free(textPtr);
    }
  }
  ensureLive() {
    if (this.disposed || !this.ptr) {
      throw new DomainError("Fcidump has been disposed", -1);
    }
  }
  read() {
    this.ensureLive();
    const buf = mallocOrThrow(this.mod, 32);
    try {
      this.mod._moonlab_wasm_fcidump_read(
        this.ptr,
        buf,
        buf + 4,
        buf + 8,
        buf + 16,
        buf + 24,
        buf + 28
      );
      const norb = readU32(this.mod, buf);
      const nelec = readU32(this.mod, buf + 4);
      const ms2 = readI32(this.mod, buf + 8);
      const eCore = readF64(this.mod, buf + 16);
      const h1Ptr = readU32(this.mod, buf + 24);
      const h2Ptr = readU32(this.mod, buf + 28);
      return {
        norb,
        nelec,
        ms2,
        eCore,
        h1: h1Ptr ? readFloat64Array(this.mod, h1Ptr, norb * norb) : new Float64Array(0),
        h2: h2Ptr ? readFloat64Array(this.mod, h2Ptr, norb ** 4) : new Float64Array(0)
      };
    } finally {
      this.mod._free(buf);
    }
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    domainRegistry?.unregister(this);
    if (this.ptr) {
      this.mod._moonlab_fcidump_free(this.ptr);
      this.ptr = 0;
    }
  }
  free() {
    this.dispose();
  }
};
async function chemSqdSolve(hamiltonian, targetNelec, rawBitstrings, loadOptions) {
  assertNonNegativeInt7("targetNelec", targetNelec);
  if (rawBitstrings.length < 1) {
    throw new DomainError("chemSqdSolve requires non-empty rawBitstrings", -1);
  }
  assertMaxBytes8("rawBitstrings", rawBitstrings.length, 8);
  const mod = await getModule(loadOptions);
  let bitsPtr = 0;
  let outPtr = 0;
  try {
    bitsPtr = writeBigUint64Array(mod, rawBitstrings);
    outPtr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_sqd_result());
    const rc = mod._moonlab_chem_sqd_solve(
      hamiltonian.handle,
      targetNelec,
      bitsPtr,
      rawBitstrings.length,
      outPtr
    );
    if (rc !== 0) throw new DomainError(`moonlab_chem_sqd_solve failed (${rc})`, rc);
    return {
      subspaceDim: readU32(mod, outPtr),
      groundEnergy: readF64(mod, outPtr + 8),
      firstExcitedEnergy: readF64(mod, outPtr + 16),
      recoveredConfigs: readU32(mod, outPtr + 24)
    };
  } finally {
    if (outPtr) mod._free(outPtr);
    if (bitsPtr) mod._free(bitsPtr);
  }
}
async function chemSkqdSolve(hamiltonian, hfBitstring, krylovDim, loadOptions) {
  assertPositiveInt8("krylovDim", krylovDim);
  const mod = await getModule(loadOptions);
  let outPtr = 0;
  try {
    outPtr = mallocOrThrow(mod, 8);
    const rc = mod._moonlab_chem_skqd_solve(
      hamiltonian.handle,
      BigInt(hfBitstring),
      krylovDim,
      outPtr
    );
    if (rc !== 0) throw new DomainError(`moonlab_chem_skqd_solve failed (${rc})`, rc);
    return readF64(mod, outPtr);
  } finally {
    if (outPtr) mod._free(outPtr);
  }
}
async function chemAimdNuclearForce(energyFn, bondR, dr = 1e-4, loadOptions) {
  const mod = await getModule(loadOptions);
  if (typeof mod.addFunction !== "function" || typeof mod.removeFunction !== "function") {
    throw new DomainError("Emscripten addFunction/removeFunction unavailable", -1);
  }
  const cbPtr = mod.addFunction((r, _ctx) => energyFn(r), "ddi");
  try {
    return mod._moonlab_chem_aimd_nuclear_force(cbPtr, 0, bondR, dr);
  } finally {
    mod.removeFunction(cbPtr);
  }
}
async function chemAdaptSelectOperator(hamiltonian, poolOps, stateVec, gradTol = 1e-4, loadOptions) {
  const { numQubits } = hamiltonian.info();
  assertPositiveInt8("numQubits", numQubits);
  if (numQubits > 27) {
    throw new DomainError(`numQubits (${numQubits}) exceeds state vector 32-bit limit`, -1);
  }
  const dim = 2 ** numQubits;
  assertMaxBytes8("stateVec", dim, 16);
  assertMaxBytes8("poolOps", poolOps.length, PAULI_STR_BYTES);
  assertComplexInputLength(stateVec, dim);
  const mod = await getModule(loadOptions);
  let poolPtr = 0;
  let psiPtr = 0;
  let outPtr = 0;
  try {
    poolPtr = mallocOrThrow(mod, Math.max(1, poolOps.length) * PAULI_STR_BYTES);
    for (let i = 0; i < poolOps.length; i++) {
      mod.HEAPU8.set(poolOps[i].toBytes(), poolPtr + i * PAULI_STR_BYTES);
    }
    psiPtr = writeComplexInput(mod, stateVec, dim);
    outPtr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_adapt_select());
    const rc = mod._moonlab_chem_adapt_select_operator(
      hamiltonian.handle,
      poolPtr,
      poolOps.length,
      psiPtr,
      gradTol,
      outPtr
    );
    if (rc !== 0) {
      throw new DomainError(`moonlab_chem_adapt_select_operator failed (${rc})`, rc);
    }
    return {
      bestPoolIdx: readU32(mod, outPtr),
      maxAbsGradient: readF64(mod, outPtr + 8),
      prunedOperators: readU32(mod, outPtr + 16),
      converged: mod.HEAPU8[outPtr + 20] !== 0
    };
  } finally {
    if (outPtr) mod._free(outPtr);
    if (psiPtr) mod._free(psiPtr);
    if (poolPtr) mod._free(poolPtr);
  }
}
async function chemVibronicHolstein(deltaE, vCouple, omegaVib, huangRhysG, nVibLevels, tEnd, steps, loadOptions) {
  assertPositiveInt8("nVibLevels", nVibLevels);
  assertPositiveInt8("steps", steps);
  const mod = await getModule(loadOptions);
  const ptr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_vibronic_result());
  try {
    const rc = mod._moonlab_chem_vibronic_holstein(
      deltaE,
      vCouple,
      omegaVib,
      huangRhysG,
      nVibLevels,
      tEnd,
      steps,
      ptr
    );
    if (rc !== 0) throw new DomainError(`moonlab_chem_vibronic_holstein failed (${rc})`, rc);
    return {
      finalDonorPop: readF64(mod, ptr),
      finalAcceptorPop: readF64(mod, ptr + 8),
      meanPhononNumber: readF64(mod, ptr + 16)
    };
  } finally {
    mod._free(ptr);
  }
}
async function qspEvalWx(x2, phases, degree, loadOptions) {
  if (!Number.isFinite(x2)) {
    throw new DomainError(`x (${x2}) must be a finite number`, -1);
  }
  if (phases.length < 1) {
    throw new DomainError("qspEvalWx requires non-empty phases", -1);
  }
  assertMaxBytes8("phases", phases.length, 8);
  const deg = degree ?? phases.length - 1;
  assertNonNegativeInt7("degree", deg);
  if (deg >= phases.length) {
    throw new DomainError(`degree (${deg}) must be < phases.length (${phases.length})`, -1);
  }
  const mod = await getModule(loadOptions);
  let pPtr = 0;
  let outPtr = 0;
  try {
    pPtr = writeFloat64Array(mod, phases);
    outPtr = mallocOrThrow(mod, 16);
    mod._moonlab_wasm_qsp_eval_wx(x2, pPtr, deg, outPtr, outPtr + 8);
    return { real: readF64(mod, outPtr), imag: readF64(mod, outPtr + 8) };
  } finally {
    if (outPtr) mod._free(outPtr);
    if (pPtr) mod._free(pPtr);
  }
}
async function qsvtApplyHermitian(dim, aSym, phases, degree, loadOptions) {
  assertPositiveInt8("dim", dim);
  const dimSq = dim * dim;
  const outBytes = assertMaxBytes8("aSym", dimSq, 8);
  if (aSym.length !== dimSq) {
    throw new DomainError(`aSym length (${aSym.length}) != ${dimSq}`, -1);
  }
  if (phases.length < 1) {
    throw new DomainError("qsvtApplyHermitian requires non-empty phases", -1);
  }
  assertMaxBytes8("phases", phases.length, 8);
  const deg = degree ?? phases.length - 1;
  assertNonNegativeInt7("degree", deg);
  if (deg >= phases.length) {
    throw new DomainError(`degree (${deg}) must be < phases.length (${phases.length})`, -1);
  }
  const mod = await getModule(loadOptions);
  let aPtr = 0;
  let pPtr = 0;
  let outPtr = 0;
  try {
    aPtr = writeFloat64Array(mod, aSym);
    pPtr = writeFloat64Array(mod, phases);
    outPtr = mallocOrThrow(mod, outBytes);
    const rc = mod._moonlab_qsvt_apply_hermitian(dim, aPtr, pPtr, deg, outPtr);
    if (rc !== 0) throw new DomainError(`moonlab_qsvt_apply_hermitian failed (${rc})`, rc);
    return readFloat64Array(mod, outPtr, dimSq);
  } finally {
    if (outPtr) mod._free(outPtr);
    if (pPtr) mod._free(pPtr);
    if (aPtr) mod._free(aPtr);
  }
}
async function pdeCarlemanBurgersOde(u0, nu, alpha, tEnd, carlemanOrder, loadOptions) {
  assertPositiveInt8("carlemanOrder", carlemanOrder);
  const mod = await getModule(loadOptions);
  const ptr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_carleman_result());
  try {
    const rc = mod._moonlab_pde_carleman_burgers_ode(u0, nu, alpha, tEnd, carlemanOrder, ptr);
    if (rc !== 0) {
      throw new DomainError(`moonlab_pde_carleman_burgers_ode failed (${rc})`, rc);
    }
    return {
      finalU: readF64(mod, ptr),
      analyticU: readF64(mod, ptr + 8),
      absError: readF64(mod, ptr + 16),
      carlemanDim: readU32(mod, ptr + 24)
    };
  } finally {
    mod._free(ptr);
  }
}
async function pdeSchrodingerisationHeat1d(diffD, tEnd, uInit, loadOptions) {
  const nx = uInit.length;
  if (nx < 4) {
    throw new DomainError(`pdeSchrodingerisationHeat1d requires uInit.length >= 4 (got ${nx})`, -1);
  }
  const outBytes = assertMaxBytes8("uInit", nx, 8);
  if (!Number.isFinite(diffD) || diffD < 0) {
    throw new DomainError(`diffD (${diffD}) must be a non-negative finite number`, -1);
  }
  if (!Number.isFinite(tEnd) || tEnd < 0) {
    throw new DomainError(`tEnd (${tEnd}) must be a non-negative finite number`, -1);
  }
  const mod = await getModule(loadOptions);
  let inPtr = 0;
  let outPtr = 0;
  try {
    inPtr = writeFloat64Array(mod, uInit);
    outPtr = mallocOrThrow(mod, outBytes);
    const rc = mod._moonlab_pde_schrodingerisation_heat_1d(nx, diffD, tEnd, inPtr, outPtr);
    if (rc !== 0) {
      throw new DomainError(`moonlab_pde_schrodingerisation_heat_1d failed (${rc})`, rc);
    }
    return readFloat64Array(mod, outPtr, nx);
  } finally {
    if (outPtr) mod._free(outPtr);
    if (inPtr) mod._free(inPtr);
  }
}
async function iqaeEstimate(trueProbA, epsTarget, alphaConf = 0.05, seed = BigInt(1), loadOptions) {
  const mod = await getModule(loadOptions);
  const ptr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_iqae_result());
  try {
    const rc = mod._moonlab_iqae_estimate(
      trueProbA,
      epsTarget,
      alphaConf,
      BigInt(seed),
      ptr
    );
    if (rc !== 0) throw new DomainError(`moonlab_iqae_estimate failed (${rc})`, rc);
    return {
      estimatedAmpSq: readF64(mod, ptr),
      ciLow: readF64(mod, ptr + 8),
      ciHigh: readF64(mod, ptr + 16),
      totalOracleCalls: readU32(mod, ptr + 24),
      maxGroverPowerK: readU32(mod, ptr + 28)
    };
  } finally {
    mod._free(ptr);
  }
}
async function shadowsCollectPauli(numQubits, psi, numSnapshots, seed = BigInt(1), loadOptions) {
  assertPositiveInt8("numQubits", numQubits);
  assertPositiveInt8("numSnapshots", numSnapshots);
  if (numQubits > 27) {
    throw new DomainError(`numQubits (${numQubits}) exceeds state vector 32-bit limit`, -1);
  }
  const dim = 2 ** numQubits;
  assertMaxBytes8("psi", dim, 16);
  assertComplexInputLength(psi, dim);
  const mod = await getModule(loadOptions);
  let psiPtr = 0;
  let outPtr = 0;
  try {
    psiPtr = writeComplexInput(mod, psi, dim);
    const sampleSize = mod._moonlab_wasm_sizeof_pauli_shadow_sample();
    const outBytes = assertMaxBytes8("shadowsOut", numSnapshots, sampleSize);
    outPtr = mallocOrThrow(mod, Math.max(1, outBytes));
    const rc = mod._moonlab_shadows_collect_pauli(
      numQubits,
      psiPtr,
      numSnapshots,
      BigInt(seed),
      outPtr
    );
    if (rc !== 0) throw new DomainError(`moonlab_shadows_collect_pauli failed (${rc})`, rc);
    return {
      numQubits,
      numSnapshots,
      rawSamples: mod.HEAPU8.slice(outPtr, outPtr + outBytes)
    };
  } finally {
    if (outPtr) mod._free(outPtr);
    if (psiPtr) mod._free(psiPtr);
  }
}
async function shadowsPredictPauli(shadows, pauliOps, numGroups = 8, loadOptions) {
  assertPositiveInt8("numQubits", shadows.numQubits);
  assertPositiveInt8("numSnapshots", shadows.numSnapshots);
  assertNonNegativeInt7("numGroups", numGroups);
  if (pauliOps.length !== shadows.numQubits) {
    throw new DomainError(
      `pauliOps length (${pauliOps.length}) != numQubits (${shadows.numQubits})`,
      -1
    );
  }
  assertMaxBytes8("rawSamples", shadows.rawSamples.length, 1);
  const mod = await getModule(loadOptions);
  let samplesPtr = 0;
  let opsPtr = 0;
  try {
    samplesPtr = writeUint8Array(mod, shadows.rawSamples);
    opsPtr = writeUint8Array(mod, pauliOps);
    return mod._moonlab_shadows_predict_pauli(
      shadows.numQubits,
      samplesPtr,
      shadows.numSnapshots,
      numGroups,
      opsPtr
    );
  } finally {
    if (opsPtr) mod._free(opsPtr);
    if (samplesPtr) mod._free(samplesPtr);
  }
}
async function gstReconstruct1q(uActual, uIdeal, depolNoise = 0, loadOptions) {
  assertComplexInputLength(uActual, 4);
  assertComplexInputLength(uIdeal, 4);
  const mod = await getModule(loadOptions);
  let actPtr = 0;
  let idPtr = 0;
  let outPtr = 0;
  try {
    actPtr = writeComplexInput(mod, uActual, 4);
    idPtr = writeComplexInput(mod, uIdeal, 4);
    outPtr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_gst_result());
    const rc = mod._moonlab_gst_reconstruct_1q(actPtr, idPtr, depolNoise, outPtr);
    if (rc !== 0) throw new DomainError(`moonlab_gst_reconstruct_1q failed (${rc})`, rc);
    return {
      ptm: readFloat64Array(mod, outPtr, 16),
      processFidelity: readF64(mod, outPtr + 128),
      diamondEst: readF64(mod, outPtr + 136)
    };
  } finally {
    if (outPtr) mod._free(outPtr);
    if (idPtr) mod._free(idPtr);
    if (actPtr) mod._free(actPtr);
  }
}
async function netRepeaterChain(totalDistanceKm, numSegments, fiberAttDbPerKm, initBellFidelity, useBbpsswPurification, sourceRateHz, loadOptions) {
  assertPositiveInt8("numSegments", numSegments);
  const mod = await getModule(loadOptions);
  const ptr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_repeater_result());
  try {
    const rc = mod._moonlab_net_repeater_chain(
      totalDistanceKm,
      numSegments,
      fiberAttDbPerKm,
      initBellFidelity,
      useBbpsswPurification ? 1 : 0,
      sourceRateHz,
      ptr
    );
    if (rc !== 0) throw new DomainError(`moonlab_net_repeater_chain failed (${rc})`, rc);
    return {
      rawLinkTransmittance: readF64(mod, ptr),
      bbpsswPurifiedFidelity: readF64(mod, ptr + 8),
      bbpsswSuccessProb: readF64(mod, ptr + 16),
      endToEndFidelity: readF64(mod, ptr + 24),
      entanglementRateHz: readF64(mod, ptr + 32)
    };
  } finally {
    mod._free(ptr);
  }
}
async function netQkdRates(distanceKm, fiberAttDbPerKm, qber, darkCountProb, loadOptions) {
  const mod = await getModule(loadOptions);
  const ptr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_qkd_rates());
  try {
    const rc = mod._moonlab_net_qkd_rates(
      distanceKm,
      fiberAttDbPerKm,
      qber,
      darkCountProb,
      ptr
    );
    if (rc !== 0) throw new DomainError(`moonlab_net_qkd_rates failed (${rc})`, rc);
    return {
      distanceKm: readF64(mod, ptr),
      transmittanceEta: readF64(mod, ptr + 8),
      plobRepeaterlessBound: readF64(mod, ptr + 16),
      bb84RateBitsPerPulse: readF64(mod, ptr + 24),
      tfQkdRateBitsPerPulse: readF64(mod, ptr + 32)
    };
  } finally {
    mod._free(ptr);
  }
}
async function hepNeutrinoOscillations(numNeutrinos, omegaVac, muCoupling, tEnd, steps, loadOptions) {
  assertPositiveInt8("numNeutrinos", numNeutrinos);
  assertPositiveInt8("steps", steps);
  const mod = await getModule(loadOptions);
  const ptr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_neutrino_result());
  try {
    const rc = mod._moonlab_hep_neutrino_oscillations(
      numNeutrinos,
      omegaVac,
      muCoupling,
      tEnd,
      steps,
      ptr
    );
    if (rc !== 0) throw new DomainError(`moonlab_hep_neutrino_oscillations failed (${rc})`, rc);
    return {
      numNeutrinos: readU32(mod, ptr),
      electronSurvivalProb: readF64(mod, ptr + 8),
      flavorEntanglementS: readF64(mod, ptr + 16)
    };
  } finally {
    mod._free(ptr);
  }
}
async function hepSykOtoc(numQubits, couplingJ, tEnd, steps, seed = BigInt(1), loadOptions) {
  assertPositiveInt8("numQubits", numQubits);
  assertPositiveInt8("steps", steps);
  const mod = await getModule(loadOptions);
  const ptr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_otoc_result());
  try {
    const rc = mod._moonlab_hep_syk_otoc(
      numQubits,
      couplingJ,
      tEnd,
      steps,
      BigInt(seed),
      ptr
    );
    if (rc !== 0) throw new DomainError(`moonlab_hep_syk_otoc failed (${rc})`, rc);
    return {
      otocT0: readF64(mod, ptr),
      otocFinal: readF64(mod, ptr + 8),
      scramblingDrop: readF64(mod, ptr + 16)
    };
  } finally {
    mod._free(ptr);
  }
}
async function bioFmo7SiteTransfer(dephasingRateInvPs, sinkRateInvPs, tEndPs, steps, loadOptions) {
  assertPositiveInt8("steps", steps);
  const mod = await getModule(loadOptions);
  const ptr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_fmo_result());
  try {
    const rc = mod._moonlab_bio_fmo_7site_transfer(
      dephasingRateInvPs,
      sinkRateInvPs,
      tEndPs,
      steps,
      ptr
    );
    if (rc !== 0) throw new DomainError(`moonlab_bio_fmo_7site_transfer failed (${rc})`, rc);
    return {
      site1FinalPop: readF64(mod, ptr),
      site3TargetPop: readF64(mod, ptr + 8),
      trappedSinkEfficiency: readF64(mod, ptr + 16)
    };
  } finally {
    mod._free(ptr);
  }
}
async function bioQuantumBattery(numCells, omega0, driveG, loadOptions) {
  assertPositiveInt8("numCells", numCells);
  const mod = await getModule(loadOptions);
  const ptr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_battery_result());
  try {
    const rc = mod._moonlab_bio_quantum_battery(numCells, omega0, driveG, ptr);
    if (rc !== 0) throw new DomainError(`moonlab_bio_quantum_battery failed (${rc})`, rc);
    return {
      numCells: readU32(mod, ptr),
      maxStoredEnergy: readF64(mod, ptr + 8),
      peakChargingPowerCollective: readF64(mod, ptr + 16),
      peakChargingPowerParallel: readF64(mod, ptr + 24),
      quantumPowerAdvantage: readF64(mod, ptr + 32)
    };
  } finally {
    mod._free(ptr);
  }
}
var TrainabilityStatus = /* @__PURE__ */ ((TrainabilityStatus2) => {
  TrainabilityStatus2[TrainabilityStatus2["OK"] = 0] = "OK";
  TrainabilityStatus2[TrainabilityStatus2["WARNING_FLAT"] = 1] = "WARNING_FLAT";
  TrainabilityStatus2[TrainabilityStatus2["BARREN_PLATEAU"] = 2] = "BARREN_PLATEAU";
  return TrainabilityStatus2;
})(TrainabilityStatus || {});
async function mlQnnForwardBackwardBatch(options) {
  const { batchSize, numQubits, depth } = options;
  assertPositiveInt8("batchSize", batchSize);
  assertPositiveInt8("numQubits", numQubits);
  assertPositiveInt8("depth", depth);
  const expectedInputs = batchSize * numQubits;
  const expectedParams = depth * numQubits * 2;
  const expBytes = assertMaxBytes8("expectations", expectedInputs, 8);
  const paramBytes = assertMaxBytes8("params", expectedParams, 8);
  if (options.inputs.length !== expectedInputs) {
    throw new DomainError(
      `inputs length (${options.inputs.length}) must equal batchSize * numQubits (${expectedInputs})`,
      -1
    );
  }
  if (options.params.length !== expectedParams) {
    throw new DomainError(
      `params length (${options.params.length}) must equal depth * numQubits * 2 (${expectedParams})`,
      -1
    );
  }
  if (options.gradOut !== void 0 && options.gradOut.length !== expectedInputs) {
    throw new DomainError(
      `gradOut length (${options.gradOut.length}) must equal batchSize * numQubits (${expectedInputs})`,
      -1
    );
  }
  const mod = await getModule(options.loadOptions);
  let inPtr = 0;
  let pPtr = 0;
  let gOutPtr = 0;
  let expPtr = 0;
  let gInPtr = 0;
  let gParamPtr = 0;
  try {
    inPtr = writeFloat64Array(mod, options.inputs);
    pPtr = writeFloat64Array(mod, options.params);
    gOutPtr = options.gradOut ? writeFloat64Array(mod, options.gradOut) : 0;
    expPtr = mallocOrThrow(mod, expBytes);
    gInPtr = options.gradOut ? mallocOrThrow(mod, expBytes) : 0;
    gParamPtr = options.gradOut ? mallocOrThrow(mod, paramBytes) : 0;
    const rc = mod._moonlab_ml_qnn_forward_backward_batch(
      batchSize,
      numQubits,
      depth,
      inPtr,
      pPtr,
      gOutPtr,
      expPtr,
      gInPtr,
      gParamPtr
    );
    if (rc !== 0) {
      throw new DomainError(`moonlab_ml_qnn_forward_backward_batch failed (${rc})`, rc);
    }
    return {
      expectations: readFloat64Array(mod, expPtr, expectedInputs),
      gradInputs: gInPtr ? readFloat64Array(mod, gInPtr, expectedInputs) : void 0,
      gradParams: gParamPtr ? readFloat64Array(mod, gParamPtr, expectedParams) : void 0
    };
  } finally {
    if (gParamPtr) mod._free(gParamPtr);
    if (gInPtr) mod._free(gInPtr);
    if (expPtr) mod._free(expPtr);
    if (gOutPtr) mod._free(gOutPtr);
    if (pPtr) mod._free(pPtr);
    if (inPtr) mod._free(inPtr);
  }
}
async function mlQnnHvp(numQubits, depth, input, params, vecV, loadOptions) {
  assertPositiveInt8("numQubits", numQubits);
  assertPositiveInt8("depth", depth);
  const nParams = depth * numQubits * 2;
  assertMaxBytes8("input", numQubits, 8);
  const outBytes = assertMaxBytes8("hvpOut", nParams, 8);
  if (input.length !== numQubits) {
    throw new DomainError(
      `input length (${input.length}) must equal numQubits (${numQubits})`,
      -1
    );
  }
  if (params.length !== nParams) {
    throw new DomainError(
      `params length (${params.length}) must equal depth * numQubits * 2 (${nParams})`,
      -1
    );
  }
  if (vecV.length !== nParams) {
    throw new DomainError(
      `vecV length (${vecV.length}) must equal depth * numQubits * 2 (${nParams})`,
      -1
    );
  }
  const mod = await getModule(loadOptions);
  let inPtr = 0;
  let pPtr = 0;
  let vPtr = 0;
  let outPtr = 0;
  try {
    inPtr = writeFloat64Array(mod, input);
    pPtr = writeFloat64Array(mod, params);
    vPtr = writeFloat64Array(mod, vecV);
    outPtr = mallocOrThrow(mod, outBytes);
    const rc = mod._moonlab_ml_qnn_hvp(numQubits, depth, inPtr, pPtr, vPtr, outPtr);
    if (rc !== 0) throw new DomainError(`moonlab_ml_qnn_hvp failed (${rc})`, rc);
    return readFloat64Array(mod, outPtr, nParams);
  } finally {
    if (outPtr) mod._free(outPtr);
    if (vPtr) mod._free(vPtr);
    if (pPtr) mod._free(pPtr);
    if (inPtr) mod._free(inPtr);
  }
}
async function mlTtLoraCompress(dOut, dIn, rank, wDense, loadOptions) {
  assertPositiveInt8("dOut", dOut);
  assertPositiveInt8("dIn", dIn);
  assertPositiveInt8("rank", rank);
  const effRank = Math.min(rank, dOut, dIn);
  const wLen = dOut * dIn;
  assertMaxBytes8("wDense", wLen, 8);
  const aBytes = assertMaxBytes8("A", dOut * effRank, 8);
  const bBytes = assertMaxBytes8("B", effRank * dIn, 8);
  if (wDense.length !== wLen) {
    throw new DomainError(
      `wDense length (${wDense.length}) must equal dOut * dIn (${wLen})`,
      -1
    );
  }
  const mod = await getModule(loadOptions);
  let wPtr = 0;
  let aPtr = 0;
  let bPtr = 0;
  let errPtr = 0;
  try {
    wPtr = writeFloat64Array(mod, wDense);
    aPtr = mallocOrThrow(mod, aBytes);
    bPtr = mallocOrThrow(mod, bBytes);
    errPtr = mallocOrThrow(mod, 8);
    const rc = mod._moonlab_ml_tt_lora_compress(dOut, dIn, effRank, wPtr, aPtr, bPtr, errPtr);
    if (rc !== 0) throw new DomainError(`moonlab_ml_tt_lora_compress failed (${rc})`, rc);
    return {
      A: readFloat64Array(mod, aPtr, dOut * effRank),
      B: readFloat64Array(mod, bPtr, effRank * dIn),
      relFrobErr: readF64(mod, errPtr)
    };
  } finally {
    if (errPtr) mod._free(errPtr);
    if (bPtr) mod._free(bPtr);
    if (aPtr) mod._free(aPtr);
    if (wPtr) mod._free(wPtr);
  }
}
async function mlTtLoraForwardBackward(options) {
  const { batchSize, dOut, dIn, rank } = options;
  assertPositiveInt8("batchSize", batchSize);
  assertPositiveInt8("dOut", dOut);
  assertPositiveInt8("dIn", dIn);
  assertPositiveInt8("rank", rank);
  const xLen = batchSize * dIn;
  const aLen = dOut * rank;
  const bLen = rank * dIn;
  const yLen = batchSize * dOut;
  const gxBytes = assertMaxBytes8("x", xLen, 8);
  const gaBytes = assertMaxBytes8("A", aLen, 8);
  const gbBytes = assertMaxBytes8("B", bLen, 8);
  const yBytes = assertMaxBytes8("y", yLen, 8);
  if (options.x.length !== xLen) {
    throw new DomainError(
      `x length (${options.x.length}) must equal batchSize * dIn (${xLen})`,
      -1
    );
  }
  if (options.A.length !== aLen) {
    throw new DomainError(
      `A length (${options.A.length}) must equal dOut * rank (${aLen})`,
      -1
    );
  }
  if (options.B.length !== bLen) {
    throw new DomainError(
      `B length (${options.B.length}) must equal rank * dIn (${bLen})`,
      -1
    );
  }
  if (options.gradY !== void 0 && options.gradY.length !== yLen) {
    throw new DomainError(
      `gradY length (${options.gradY.length}) must equal batchSize * dOut (${yLen})`,
      -1
    );
  }
  const mod = await getModule(options.loadOptions);
  let xPtr = 0;
  let aPtr = 0;
  let bPtr = 0;
  let gyPtr = 0;
  let yPtr = 0;
  let gxPtr = 0;
  let gaPtr = 0;
  let gbPtr = 0;
  try {
    xPtr = writeFloat64Array(mod, options.x);
    aPtr = writeFloat64Array(mod, options.A);
    bPtr = writeFloat64Array(mod, options.B);
    gyPtr = options.gradY ? writeFloat64Array(mod, options.gradY) : 0;
    yPtr = mallocOrThrow(mod, yBytes);
    gxPtr = options.gradY ? mallocOrThrow(mod, gxBytes) : 0;
    gaPtr = options.gradY ? mallocOrThrow(mod, gaBytes) : 0;
    gbPtr = options.gradY ? mallocOrThrow(mod, gbBytes) : 0;
    const rc = mod._moonlab_ml_tt_lora_forward_backward(
      batchSize,
      dOut,
      dIn,
      rank,
      xPtr,
      aPtr,
      bPtr,
      gyPtr,
      yPtr,
      gxPtr,
      gaPtr,
      gbPtr
    );
    if (rc !== 0) {
      throw new DomainError(`moonlab_ml_tt_lora_forward_backward failed (${rc})`, rc);
    }
    return {
      y: readFloat64Array(mod, yPtr, yLen),
      gradX: gxPtr ? readFloat64Array(mod, gxPtr, xLen) : void 0,
      gradA: gaPtr ? readFloat64Array(mod, gaPtr, aLen) : void 0,
      gradB: gbPtr ? readFloat64Array(mod, gbPtr, bLen) : void 0
    };
  } finally {
    if (gbPtr) mod._free(gbPtr);
    if (gaPtr) mod._free(gaPtr);
    if (gxPtr) mod._free(gxPtr);
    if (yPtr) mod._free(yPtr);
    if (gyPtr) mod._free(gyPtr);
    if (bPtr) mod._free(bPtr);
    if (aPtr) mod._free(aPtr);
    if (xPtr) mod._free(xPtr);
  }
}
var BornMachine = class _BornMachine {
  constructor(ptr, mod) {
    this.disposed = false;
    this.ptr = ptr;
    this.mod = mod;
    domainRegistry?.register(
      this,
      { ptr, freeFn: (p) => mod._moonlab_ml_born_free(p) },
      this
    );
  }
  static async create(numBits, bondDim, seed = BigInt(1), loadOptions) {
    assertPositiveInt8("numBits", numBits);
    assertPositiveInt8("bondDim", bondDim);
    const mod = await getModule(loadOptions);
    const ptr = mod._moonlab_ml_born_create(numBits, bondDim, BigInt(seed));
    if (!ptr) throw new DomainError("moonlab_ml_born_create failed", -1);
    return new _BornMachine(ptr, mod);
  }
  ensureLive() {
    if (this.disposed || !this.ptr) {
      throw new DomainError("BornMachine has been disposed", -1);
    }
  }
  info() {
    this.ensureLive();
    const buf = mallocOrThrow(this.mod, 16);
    try {
      this.mod._moonlab_wasm_born_info(this.ptr, buf, buf + 4, buf + 8);
      return {
        numBits: readU32(this.mod, buf),
        bondDim: readU32(this.mod, buf + 4),
        logZ: readF64(this.mod, buf + 8)
      };
    } finally {
      this.mod._free(buf);
    }
  }
  prob(bitstring) {
    this.ensureLive();
    return this.mod._moonlab_ml_born_prob(this.ptr, BigInt(bitstring));
  }
  sample(numShots, seed = BigInt(1)) {
    this.ensureLive();
    assertPositiveInt8("numShots", numShots);
    const outBytes = assertMaxBytes8("sample", numShots, 8);
    const outPtr = mallocOrThrow(this.mod, Math.max(8, outBytes));
    try {
      const rc = this.mod._moonlab_ml_born_sample(this.ptr, numShots, BigInt(seed), outPtr);
      if (rc !== 0) throw new DomainError(`moonlab_ml_born_sample failed (${rc})`, rc);
      return readBigUint64Array(this.mod, outPtr, numShots);
    } finally {
      this.mod._free(outPtr);
    }
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    domainRegistry?.unregister(this);
    if (this.ptr) {
      this.mod._moonlab_ml_born_free(this.ptr);
      this.ptr = 0;
    }
  }
  free() {
    this.dispose();
  }
};
async function mlDiagnoseTrainability(numQubits, depth, numSamples, seed = BigInt(1), loadOptions) {
  assertPositiveInt8("numQubits", numQubits);
  assertPositiveInt8("depth", depth);
  assertPositiveInt8("numSamples", numSamples);
  const mod = await getModule(loadOptions);
  const ptr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_trainability_report());
  try {
    const rc = mod._moonlab_ml_diagnose_trainability(
      numQubits,
      depth,
      numSamples,
      BigInt(seed),
      ptr
    );
    if (rc !== 0) throw new DomainError(`moonlab_ml_diagnose_trainability failed (${rc})`, rc);
    return {
      numQubits: readU32(mod, ptr),
      depth: readU32(mod, ptr + 4),
      gradVarianceTheta0: readF64(mod, ptr + 8),
      gradNormMean: readF64(mod, ptr + 16),
      pqkFeatureVariance: readF64(mod, ptr + 24),
      estimatedQfiTrace: readF64(mod, ptr + 32),
      status: readI32(mod, ptr + 40)
    };
  } finally {
    mod._free(ptr);
  }
}
async function mlProjectedQuantumKernel(nSamples, numQubits, depth, X, params, gamma, loadOptions) {
  assertPositiveInt8("nSamples", nSamples);
  assertPositiveInt8("numQubits", numQubits);
  assertPositiveInt8("depth", depth);
  if (!Number.isFinite(gamma) || gamma < 0) {
    throw new DomainError(`gamma (${gamma}) must be a non-negative finite number`, -1);
  }
  const expectedX = nSamples * numQubits;
  const expectedParams = depth * numQubits * 2;
  assertMaxBytes8("X", expectedX, 8);
  assertMaxBytes8("params", expectedParams, 8);
  const outBytes = assertMaxBytes8("kernelMatrix", nSamples * nSamples, 8);
  if (X.length !== expectedX) {
    throw new DomainError(
      `X length (${X.length}) must equal nSamples * numQubits (${expectedX})`,
      -1
    );
  }
  if (params.length !== expectedParams) {
    throw new DomainError(
      `params length (${params.length}) must equal depth * numQubits * 2 (${expectedParams})`,
      -1
    );
  }
  const mod = await getModule(loadOptions);
  let xPtr = 0;
  let pPtr = 0;
  let outPtr = 0;
  try {
    xPtr = writeFloat64Array(mod, X);
    pPtr = writeFloat64Array(mod, params);
    outPtr = mallocOrThrow(mod, outBytes);
    const rc = mod._moonlab_ml_projected_quantum_kernel(
      nSamples,
      numQubits,
      depth,
      xPtr,
      pPtr,
      gamma,
      outPtr
    );
    if (rc !== 0) {
      throw new DomainError(`moonlab_ml_projected_quantum_kernel failed (${rc})`, rc);
    }
    return readFloat64Array(mod, outPtr, nSamples * nSamples);
  } finally {
    if (outPtr) mod._free(outPtr);
    if (pPtr) mod._free(pPtr);
    if (xPtr) mod._free(xPtr);
  }
}
async function mlEqnnForward(numQubits, depth, x2, sharedW, loadOptions) {
  assertPositiveInt8("numQubits", numQubits);
  assertPositiveInt8("depth", depth);
  const outBytes = assertMaxBytes8("eqnnOut", numQubits, 8);
  assertMaxBytes8("sharedW", depth * 2, 8);
  if (x2.length !== numQubits) {
    throw new DomainError(
      `x length (${x2.length}) must equal numQubits (${numQubits})`,
      -1
    );
  }
  if (sharedW.length !== depth * 2) {
    throw new DomainError(
      `sharedW length (${sharedW.length}) must equal depth * 2 (${depth * 2})`,
      -1
    );
  }
  const mod = await getModule(loadOptions);
  let xPtr = 0;
  let wPtr = 0;
  let outPtr = 0;
  try {
    xPtr = writeFloat64Array(mod, x2);
    wPtr = writeFloat64Array(mod, sharedW);
    outPtr = mallocOrThrow(mod, outBytes);
    const rc = mod._moonlab_ml_eqnn_forward(numQubits, depth, xPtr, wPtr, outPtr);
    if (rc !== 0) throw new DomainError(`moonlab_ml_eqnn_forward failed (${rc})`, rc);
    return readFloat64Array(mod, outPtr, numQubits);
  } finally {
    if (outPtr) mod._free(outPtr);
    if (wPtr) mod._free(wPtr);
    if (xPtr) mod._free(xPtr);
  }
}
async function mlQrcFeatures(numQubits, timeSeries, couplingJ, seed = BigInt(1), loadOptions) {
  assertPositiveInt8("numQubits", numQubits);
  const seqLen = timeSeries.length;
  if (seqLen < 1) {
    throw new DomainError(
      `mlQrcFeatures requires non-empty timeSeries (got ${seqLen})`,
      -1
    );
  }
  assertMaxBytes8("timeSeries", seqLen, 8);
  const outBytes = assertMaxBytes8("qrcFeatures", seqLen * numQubits, 8);
  const mod = await getModule(loadOptions);
  let tsPtr = 0;
  let outPtr = 0;
  try {
    tsPtr = writeFloat64Array(mod, timeSeries);
    outPtr = mallocOrThrow(mod, Math.max(8, outBytes));
    const rc = mod._moonlab_ml_qrc_features(
      numQubits,
      seqLen,
      tsPtr,
      couplingJ,
      BigInt(seed),
      outPtr
    );
    if (rc !== 0) throw new DomainError(`moonlab_ml_qrc_features failed (${rc})`, rc);
    return readFloat64Array(mod, outPtr, seqLen * numQubits);
  } finally {
    if (outPtr) mod._free(outPtr);
    if (tsPtr) mod._free(tsPtr);
  }
}
async function mlQbmFreeEnergy(numQubits, beta, fieldsZ, fieldsX, couplingsZz, loadOptions) {
  assertPositiveInt8("numQubits", numQubits);
  if (!Number.isFinite(beta) || beta <= 0) {
    throw new DomainError(`beta (${beta}) must be a positive finite number`, -1);
  }
  const zExpBytes = assertMaxBytes8("zExpectations", numQubits, 8);
  assertMaxBytes8("couplingsZz", numQubits * numQubits, 8);
  if (fieldsZ.length !== numQubits) {
    throw new DomainError(
      `fieldsZ length (${fieldsZ.length}) must equal numQubits (${numQubits})`,
      -1
    );
  }
  if (fieldsX.length !== numQubits) {
    throw new DomainError(
      `fieldsX length (${fieldsX.length}) must equal numQubits (${numQubits})`,
      -1
    );
  }
  if (couplingsZz.length !== numQubits * numQubits) {
    throw new DomainError(
      `couplingsZz length (${couplingsZz.length}) must equal numQubits^2 (${numQubits * numQubits})`,
      -1
    );
  }
  const mod = await getModule(loadOptions);
  let fzPtr = 0;
  let fxPtr = 0;
  let zzPtr = 0;
  let fePtr = 0;
  let zExpPtr = 0;
  try {
    fzPtr = writeFloat64Array(mod, fieldsZ);
    fxPtr = writeFloat64Array(mod, fieldsX);
    zzPtr = writeFloat64Array(mod, couplingsZz);
    fePtr = mallocOrThrow(mod, 8);
    zExpPtr = mallocOrThrow(mod, zExpBytes);
    const rc = mod._moonlab_ml_qbm_free_energy(
      numQubits,
      beta,
      fzPtr,
      fxPtr,
      zzPtr,
      fePtr,
      zExpPtr
    );
    if (rc !== 0) throw new DomainError(`moonlab_ml_qbm_free_energy failed (${rc})`, rc);
    return {
      freeEnergy: readF64(mod, fePtr),
      zExpectations: readFloat64Array(mod, zExpPtr, numQubits)
    };
  } finally {
    if (zExpPtr) mod._free(zExpPtr);
    if (fePtr) mod._free(fePtr);
    if (zzPtr) mod._free(zzPtr);
    if (fxPtr) mod._free(fxPtr);
    if (fzPtr) mod._free(fzPtr);
  }
}
async function shorEcdlpEstimate(curve, loadOptions) {
  if (curve !== "secp256k1" && curve !== "p256" && curve !== "curve25519") {
    throw new DomainError(`Unsupported ECDLP curve: ${String(curve)}`, -1);
  }
  const mod = await getModule(loadOptions);
  let pPtr = 0;
  let outPtr = 0;
  try {
    pPtr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_shor_ecdlp_params());
    outPtr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_shor_ecdlp_resources());
    if (curve === "secp256k1") mod._shor_ecdlp_params_secp256k1(pPtr);
    else if (curve === "p256") mod._shor_ecdlp_params_p256(pPtr);
    else mod._shor_ecdlp_params_curve25519(pPtr);
    const rc = mod._shor_ecdlp_estimate(pPtr, outPtr);
    if (rc !== 0) throw new DomainError(`shor_ecdlp_estimate failed (${rc})`, rc);
    const view = dv(mod);
    return {
      logicalQubits: readU32(mod, outPtr),
      toffoliCount: view.getBigUint64(outPtr + 8, true),
      cnotCount: view.getBigUint64(outPtr + 16, true),
      tCount: view.getBigUint64(outPtr + 24, true),
      measurementCount: view.getBigUint64(outPtr + 32, true),
      circuitDepthToffolis: view.getFloat64(outPtr + 40, true),
      successProbability: view.getFloat64(outPtr + 48, true)
    };
  } finally {
    if (outPtr) mod._free(outPtr);
    if (pPtr) mod._free(pPtr);
  }
}
async function quantumVolumeRun(width, numTrials, seed = BigInt(1), loadOptions) {
  assertPositiveInt8("width", width);
  assertPositiveInt8("numTrials", numTrials);
  const mod = await getModule(loadOptions);
  let outPtr = 0;
  try {
    outPtr = mallocOrThrow(mod, mod._moonlab_wasm_sizeof_qv_result());
    const rc = mod._quantum_volume_run(width, numTrials, BigInt(seed), outPtr);
    if (rc !== 0) throw new DomainError(`quantum_volume_run failed (${rc})`, rc);
    return {
      width: readU32(mod, outPtr),
      numTrials: readU32(mod, outPtr + 4),
      meanHop: readF64(mod, outPtr + 8),
      stddevHop: readF64(mod, outPtr + 16),
      lowerCi97p5: readF64(mod, outPtr + 24),
      passed: readI32(mod, outPtr + 32) !== 0
    };
  } finally {
    if (outPtr) mod._free(outPtr);
  }
}

// src/index.ts
var VERSION = "1.4.0";
export {
  BITVEC_BYTES,
  BellState,
  BornMachine,
  CaMps,
  CaPeps,
  Circuit,
  CliffordTableau,
  ControlPlaneError,
  CryptoTarget,
  DecoderError,
  DecoderNotBuiltError,
  DecoderSlot,
  DemUfDecoder,
  DomainError,
  EvolutionType,
  Fcidump,
  FermionMap,
  FndsaLevel,
  FusedCircuit,
  GPUBackendSession,
  GPU_BACKEND_AUTO,
  GPU_BACKEND_CUDA,
  GPU_BACKEND_CUQUANTUM,
  GPU_BACKEND_METAL,
  GPU_BACKEND_NONE,
  GPU_BACKEND_OPENCL,
  GPU_BACKEND_VULKAN,
  GPU_BACKEND_WEBGPU,
  Graph,
  HqcLevel,
  I,
  Ipeps,
  IrCircuit,
  IrError,
  IrOpKind,
  IsingModel,
  Job,
  LibirrepError,
  LibirrepNotBuiltError,
  LibirrepQecCode,
  MOONLAB_CONTROL_AUTH_BAD,
  MOONLAB_CONTROL_AUTH_REQUIRED,
  MOONLAB_CONTROL_BAD_ARG,
  MOONLAB_CONTROL_IO_ERROR,
  MOONLAB_CONTROL_OK,
  MOONLAB_CONTROL_OOM,
  MOONLAB_CONTROL_RATE_LIMITED,
  MOONLAB_CONTROL_REJECTED,
  MOONLAB_CONTROL_SERVER_BUSY,
  MOONLAB_DECODER_BAD_ARG,
  MOONLAB_DECODER_INFEASIBLE,
  MOONLAB_DECODER_NOT_BUILT,
  MOONLAB_DECODER_OK,
  MOONLAB_DECODER_OOM,
  MOONLAB_LIBIRREP_BAD_ARG,
  MOONLAB_LIBIRREP_INTERNAL,
  MOONLAB_LIBIRREP_NOT_BUILT,
  MOONLAB_LIBIRREP_OK,
  MOONLAB_LIBIRREP_OOM,
  MOONLAB_QGTL_BAD_ARG,
  MOONLAB_QGTL_INTERNAL,
  MOONLAB_QGTL_OK,
  MOONLAB_QGTL_OOM,
  MOONLAB_QGTL_UNSUPPORTED,
  MOONLAB_SCHED_BAD_ARG,
  MOONLAB_SCHED_BUFFER_TOO_SMALL,
  MOONLAB_SCHED_INTERNAL,
  MOONLAB_SCHED_OK,
  MOONLAB_SCHED_OOM,
  MWPM_BOUNDARY,
  MldsaLevel,
  MlkemLevel,
  Mpdo,
  MwpmDecoder,
  MwpmMode,
  NdPauli,
  NdStatus,
  NonDenseError,
  NonDenseState,
  ONE,
  OpenSystemsError,
  OptimizerType,
  PAULI_MAX_QUBITS,
  PAULI_STR_BYTES,
  PAULI_WORDS,
  ParityMatrix,
  PauliCode,
  PauliHamiltonian,
  PauliHamiltonianBuilder,
  PauliSparseError,
  PauliStr,
  PauliSum,
  PfOpKind,
  PqcError,
  QaoaSolver,
  QecFrontierError,
  QgtlCircuit,
  QgtlError,
  GateType as QgtlGateType,
  QldpcDecoderKind,
  Qtci,
  QuantumState,
  SchedulerError,
  SlhdsaLevel,
  SparsePauliOp,
  StateRep,
  StatusModule,
  StimCircuit,
  StimDem,
  StimParseError,
  SurfaceCode,
  TdvpEngine,
  TensorNetworkState,
  TnFrontierError,
  TrainabilityStatus,
  UF_BOUNDARY,
  UfDecoder,
  VERSION,
  VqeSolver,
  Wannier90Model,
  Warmstart,
  WasmMemory,
  ZERO,
  ZneMethod,
  add,
  annealIsing,
  annealIsingWithModule,
  annealQubo,
  annealQuboWithModule,
  backendTypeName,
  bhzZ2,
  bioFmo7SiteTransfer,
  bioQuantumBattery,
  bitvecFromBigInt,
  bitvecToBigInt,
  buildFermionHamiltonian,
  chemAdaptSelectOperator,
  chemAimdNuclearForce,
  chemSkqdSolve,
  chemSqdSolve,
  chemVibronicHolstein,
  chernQwzParallelTransport,
  chernQwzProj,
  chshTest,
  clearCompletionHook,
  complex,
  conjugate,
  submitCircuit as controlPlaneSubmitCircuit,
  submitHealth as controlPlaneSubmitHealth,
  submitMetrics as controlPlaneSubmitMetrics,
  submitShots as controlPlaneSubmitShots,
  submitShotsWithSeed as controlPlaneSubmitShotsWithSeed,
  createBellState,
  decodeByName,
  decode as decoderDecode,
  decoderRegistryAvailable,
  slotAvailable as decoderSlotAvailable,
  slotName as decoderSlotName,
  divide,
  dmftHubbardBethe,
  dmrgTFIMGroundState,
  eatDiqrngCertify,
  entanglement_exports as entanglement,
  equals,
  eriDoubleFactorize,
  eriThcCompress,
  estimateCryptanalysis,
  exp,
  fermionOperator,
  fndsaKeygen,
  fndsaSign,
  fndsaVerify,
  fromInterleaved,
  fromPolar,
  gaugeWarmstart,
  getActiveTensorGPUBackend,
  getModule,
  getRuntimeCapabilities,
  grapeEvalGrad,
  grapeOptimize,
  groverOptimalIterations,
  groverSearch,
  gstReconstruct1q,
  heomEvolve,
  hepNeutrinoOscillations,
  hepSykOtoc,
  hofstadterChern,
  hqcDecaps,
  hqcEncaps,
  hqcKeygen,
  hwRydbergBlockade,
  hwTrappedIonMsGate,
  initializeWebGPUBackend,
  innerProduct,
  iqaeEstimate,
  isLoaded,
  isTensorGPUAvailable,
  isUnifiedGPUApiAvailable,
  isWebGPUAvailable,
  kaneMeleZ2,
  kitaevChainZ2,
  krotovOptimize,
  lgtSchwingerExact,
  lgtSunPlaquette,
  lindbladEvolve,
  listDecoders,
  listVendorNoiseProfiles,
  lookupDecoder,
  lookupVendorNoiseProfile,
  magicStateCultivationEstimate,
  magnitude,
  magnitudeSquared,
  materialsFlatbandSuperfluid,
  mcwfEvolve,
  merminGhzTest,
  merminKlyshkoTest,
  mlDiagnoseTrainability,
  mlEqnnForward,
  mlProjectedQuantumKernel,
  mlQbmFreeEnergy,
  mlQnnForwardBackwardBatch,
  mlQnnHvp,
  mlQrcFeatures,
  mlTtLoraCompress,
  mlTtLoraForwardBackward,
  mldsaKeygen,
  mldsaSign,
  mldsaVerify,
  mlkemCheckDk,
  mlkemCheckEk,
  mlkemDecaps,
  mlkemEncaps,
  mlkemKeygen,
  mpdoTruncatePositive,
  multiply,
  netQkdRates,
  netRepeaterChain,
  noise_exports as noise,
  norm,
  normalize,
  numDecoders,
  nvMagnetometryRamsey,
  pauli_frame_exports as pauliFrame,
  pdeCarlemanBurgersOde,
  pdeSchrodingerisationHeat1d,
  peaAmplifiedRate,
  pecCircuitOverhead,
  pecDecomposeDepolarizing1q,
  pecDecomposeDepolarizing2q,
  phase,
  photonicGkpLogicalError,
  photonicPermanentRyser,
  planContraction,
  preload,
  qfiDensityMatrix,
  qrngBytes,
  qrngDiMinEntropyFromChsh,
  qrngDiRawBytesForOutput,
  qrngDiToeplitzExtract,
  qrngProbeOsEntropy,
  qspEvalWx,
  qsvtApplyHermitian,
  quantumVolumeRun,
  qwzChern,
  registerDecoder,
  registerVendorNoiseProfile,
  resetModule,
  resolveOptimizer,
  scale,
  setCompletionHook,
  sha3_256,
  shadowsCollectPauli,
  shadowsPredictPauli,
  shake256,
  shorEcdlpEstimate,
  slhdsaKeygen,
  slhdsaSign,
  slhdsaVerify,
  spdTfim2dQuench,
  spinSqueezingWineland,
  sshWinding,
  statusString,
  subtract,
  synthesizeRzCliffordT,
  taperZ2,
  tcadFabYieldMc,
  tcadFluxoniumSolve,
  tcadPyeprExtract,
  tcadSigeValleySplitting,
  tcadTlsT1Budget,
  tcadTransmonSolve,
  tempoSpinBoson,
  toInterleaved,
  toPolar,
  toString,
  unregisterDecoder,
  unregisterVendorNoiseProfile,
  varDRun,
  vendorNoiseProfileRegistryAvailable,
  z2Lgt1dBuild,
  z2Lgt1dGaussLaw,
  zneExponential,
  zneExtrapolate,
  zneMitigate,
  zneRichardson
};
