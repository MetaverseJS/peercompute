// This code implements the `-sMODULARIZE` settings by taking the generated
// JS program code (INNER_JS_CODE) and wrapping it in a factory function.

// Single threaded MINIMAL_RUNTIME programs do not need access to
// document.currentScript, so a simple export declaration is enough.
var MoonlabModule = (() => {
  // When MODULARIZE this JS may be executed later,
  // after document.currentScript is gone, so we save it.
  // In EXPORT_ES6 mode we can just use 'import.meta.url'.
  var _scriptName = globalThis.document?.currentScript?.src;
  return async function(moduleArg = {}) {
    var moduleRtn;

// include: shell.js
// include: minimum_runtime_check.js
(function() {
  // "30.0.0" -> 300000
  function humanReadableVersionToPacked(str) {
    str = str.split('-')[0]; // Remove any trailing part from e.g. "12.53.3-alpha"
    var vers = str.split('.').slice(0, 3);
    while(vers.length < 3) vers.push('00');
    vers = vers.map((n, i, arr) => n.padStart(2, '0'));
    return vers.join('');
  }
  // 300000 -> "30.0.0"
  var packedVersionToHumanReadable = n => [n / 10000 | 0, (n / 100 | 0) % 100, n % 100].join('.');

  var TARGET_NOT_SUPPORTED = 2147483647;

  // Note: We use a typeof check here instead of optional chaining using
  // globalThis because older browsers might not have globalThis defined.
  var currentNodeVersion = typeof process !== 'undefined' && process.versions?.node ? humanReadableVersionToPacked(process.versions.node) : TARGET_NOT_SUPPORTED;
  if (currentNodeVersion < 160000) {
    throw new Error(`This emscripten-generated code requires node v${ packedVersionToHumanReadable(160000) } (detected v${packedVersionToHumanReadable(currentNodeVersion)})`);
  }

  var userAgent = typeof navigator !== 'undefined' && navigator.userAgent;
  if (!userAgent) {
    return;
  }

  var currentSafariVersion = userAgent.includes("Safari/") && !userAgent.includes("Chrome/") && userAgent.match(/Version\/(\d+\.?\d*\.?\d*)/) ? humanReadableVersionToPacked(userAgent.match(/Version\/(\d+\.?\d*\.?\d*)/)[1]) : TARGET_NOT_SUPPORTED;
  if (currentSafariVersion < 150000) {
    throw new Error(`This emscripten-generated code requires Safari v${ packedVersionToHumanReadable(150000) } (detected v${currentSafariVersion})`);
  }

  var currentFirefoxVersion = userAgent.match(/Firefox\/(\d+(?:\.\d+)?)/) ? parseFloat(userAgent.match(/Firefox\/(\d+(?:\.\d+)?)/)[1]) : TARGET_NOT_SUPPORTED;
  if (currentFirefoxVersion < 79) {
    throw new Error(`This emscripten-generated code requires Firefox v79 (detected v${currentFirefoxVersion})`);
  }

  var currentChromeVersion = userAgent.match(/Chrome\/(\d+(?:\.\d+)?)/) ? parseFloat(userAgent.match(/Chrome\/(\d+(?:\.\d+)?)/)[1]) : TARGET_NOT_SUPPORTED;
  if (currentChromeVersion < 85) {
    throw new Error(`This emscripten-generated code requires Chrome v85 (detected v${currentChromeVersion})`);
  }
})();

// end include: minimum_runtime_check.js
// The Module object: Our interface to the outside world. We import
// and export values on it. There are various ways Module can be used:
// 1. Not defined. We create it here
// 2. A function parameter, function(moduleArg) => Promise<Module>
// 3. pre-run appended it, var Module = {}; ..generated code..
// 4. External script tag defines var Module.
// We need to check if Module already exists (e.g. case 3 above).
// Substitution will be replaced with actual code on later stage of the build,
// this way Closure Compiler will not mangle it (e.g. case 4. above).
// Note that if you want to run closure, and also to use Module
// after the generated code, you will need to define   var Module = {};
// before the code. Then that object will be used in the code, and you
// can continue to use Module afterwards as well.
var Module = moduleArg;

// Determine the runtime environment we are in. You can customize this by
// setting the ENVIRONMENT setting at compile time (see settings.js).

// Attempt to auto-detect the environment
var ENVIRONMENT_IS_WEB = !!globalThis.window;
var ENVIRONMENT_IS_WORKER = !!globalThis.WorkerGlobalScope;
// N.b. Electron.js environment is simultaneously a NODE-environment, but
// also a web environment.
var ENVIRONMENT_IS_NODE = globalThis.process?.versions?.node && globalThis.process?.type != 'renderer';
var ENVIRONMENT_IS_SHELL = !ENVIRONMENT_IS_WEB && !ENVIRONMENT_IS_NODE && !ENVIRONMENT_IS_WORKER;

// --pre-jses are emitted after the Module integration code, so that they can
// refer to Module (if they choose; they can also define Module)
// include: pre.js
/**
 * Moonlab WASM Pre-initialization Script
 *
 * This runs before the WASM module is loaded.
 * IMPORTANT: onRuntimeInitialized MUST be set here, not in post.js,
 * because Emscripten marks it as "consumed" once it's called.
 */

// Store ready promise resolver
Module['_readyResolve'] = null;
Module['_readyReject'] = null;

// Create ready promise
Module['ready'] = new Promise(function(resolve, reject) {
  Module['_readyResolve'] = resolve;
  Module['_readyReject'] = reject;
});

// Track initialization state
Module['_initialized'] = false;

// Store callbacks
Module['_onReady'] = function() {
  Module['_initialized'] = true;
  if (Module['_readyResolve']) {
    Module['_readyResolve'](Module);
  }
};

// Error handling
Module['_onError'] = function(error) {
  console.error('[Moonlab WASM] Initialization error:', error);
  if (Module['_readyReject']) {
    Module['_readyReject'](error);
  }
};

// Set up the runtime initialization callback HERE (before module loads)
// This MUST be in pre.js, not post.js, because Emscripten consumes the
// callback once it's invoked and rejects any later assignment attempts.
Module['onRuntimeInitialized'] = function() {
  Module['_onReady']();
};
// end include: pre.js


var arguments_ = [];
var thisProgram = './this.program';
var quit_ = (status, toThrow) => {
  throw toThrow;
};

if (typeof __filename != 'undefined') { // Node
  _scriptName = __filename;
} else
if (ENVIRONMENT_IS_WORKER) {
  _scriptName = self.location.href;
}

// `/` should be present at the end if `scriptDirectory` is not empty
var scriptDirectory = '';
function locateFile(path) {
  if (Module['locateFile']) {
    return Module['locateFile'](path, scriptDirectory);
  }
  return scriptDirectory + path;
}

// Hooks that are implemented differently in different runtime environments.
var readAsync, readBinary;

if (ENVIRONMENT_IS_NODE) {
  const isNode = globalThis.process?.versions?.node && globalThis.process?.type != 'renderer';
  if (!isNode) throw new Error('not compiled for this environment (did you build to HTML and try to run it not on the web, or set ENVIRONMENT to something - like node - and run it someplace else - like on the web?)');

  // These modules will usually be used on Node.js. Load them eagerly to avoid
  // the complexity of lazy-loading.
  var fs = require('fs');

  scriptDirectory = __dirname + '/';

// include: node_shell_read.js
readBinary = (filename) => {
  // We need to re-wrap `file://` strings to URLs.
  filename = isFileURI(filename) ? new URL(filename) : filename;
  var ret = fs.readFileSync(filename);
  assert(Buffer.isBuffer(ret));
  return ret;
};

readAsync = async (filename, binary = true) => {
  // See the comment in the `readBinary` function.
  filename = isFileURI(filename) ? new URL(filename) : filename;
  var ret = fs.readFileSync(filename, binary ? undefined : 'utf8');
  assert(binary ? Buffer.isBuffer(ret) : typeof ret == 'string');
  return ret;
};
// end include: node_shell_read.js
  if (process.argv.length > 1) {
    thisProgram = process.argv[1].replace(/\\/g, '/');
  }

  arguments_ = process.argv.slice(2);

  quit_ = (status, toThrow) => {
    process.exitCode = status;
    throw toThrow;
  };

} else
if (ENVIRONMENT_IS_SHELL) {

} else

// Note that this includes Node.js workers when relevant (pthreads is enabled).
// Node.js workers are detected as a combination of ENVIRONMENT_IS_WORKER and
// ENVIRONMENT_IS_NODE.
if (ENVIRONMENT_IS_WEB || ENVIRONMENT_IS_WORKER) {
  try {
    scriptDirectory = new URL('.', _scriptName).href; // includes trailing slash
  } catch {
    // Must be a `blob:` or `data:` URL (e.g. `blob:http://site.com/etc/etc`), we cannot
    // infer anything from them.
  }

  if (!(globalThis.window || globalThis.WorkerGlobalScope)) throw new Error('not compiled for this environment (did you build to HTML and try to run it not on the web, or set ENVIRONMENT to something - like node - and run it someplace else - like on the web?)');

  {
// include: web_or_worker_shell_read.js
if (ENVIRONMENT_IS_WORKER) {
    readBinary = (url) => {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', url, false);
      xhr.responseType = 'arraybuffer';
      xhr.send(null);
      return new Uint8Array(/** @type{!ArrayBuffer} */(xhr.response));
    };
  }

  readAsync = async (url) => {
    assert(!isFileURI(url), "readAsync does not work with file:// URLs");
    var response = await fetch(url, { credentials: 'same-origin' });
    if (response.ok) {
      return response.arrayBuffer();
    }
    throw new Error(response.status + ' : ' + response.url);
  };
// end include: web_or_worker_shell_read.js
  }
} else
{
  throw new Error('environment detection error');
}

var out = console.log.bind(console);
var err = console.error.bind(console);

var IDBFS = 'IDBFS is no longer included by default; build with -lidbfs.js';
var PROXYFS = 'PROXYFS is no longer included by default; build with -lproxyfs.js';
var WORKERFS = 'WORKERFS is no longer included by default; build with -lworkerfs.js';
var FETCHFS = 'FETCHFS is no longer included by default; build with -lfetchfs.js';
var ICASEFS = 'ICASEFS is no longer included by default; build with -licasefs.js';
var JSFILEFS = 'JSFILEFS is no longer included by default; build with -ljsfilefs.js';
var OPFS = 'OPFS is no longer included by default; build with -lopfs.js';

var NODEFS = 'NODEFS is no longer included by default; build with -lnodefs.js';

// perform assertions in shell.js after we set up out() and err(), as otherwise
// if an assertion fails it cannot print the message

assert(!ENVIRONMENT_IS_SHELL, 'shell environment detected but not enabled at build time.  Add `shell` to `-sENVIRONMENT` to enable.');

// end include: shell.js

// include: preamble.js
// === Preamble library stuff ===

// Documentation for the public APIs defined in this file must be updated in:
//    site/source/docs/api_reference/preamble.js.rst
// A prebuilt local version of the documentation is available at:
//    site/build/text/docs/api_reference/preamble.js.txt
// You can also build docs locally as HTML or other formats in site/
// An online HTML version (which may be of a different version of Emscripten)
//    is up at http://kripken.github.io/emscripten-site/docs/api_reference/preamble.js.html

var wasmBinary;

if (!globalThis.WebAssembly) {
  err('no native wasm support detected');
}

// Wasm globals

//========================================
// Runtime essentials
//========================================

// whether we are quitting the application. no code should run after this.
// set in exit() and abort()
var ABORT = false;

// set by exit() and abort().  Passed to 'onExit' handler.
// NOTE: This is also used as the process return code code in shell environments
// but only when noExitRuntime is false.
var EXITSTATUS;

// In STRICT mode, we only define assert() when ASSERTIONS is set.  i.e. we
// don't define it at all in release modes.  This matches the behaviour of
// MINIMAL_RUNTIME.
// TODO(sbc): Make this the default even without STRICT enabled.
/** @type {function(*, string=)} */
function assert(condition, text) {
  if (!condition) {
    abort('Assertion failed' + (text ? ': ' + text : ''));
  }
}

// We used to include malloc/free by default in the past. Show a helpful error in
// builds with assertions.

/**
 * Indicates whether filename is delivered via file protocol (as opposed to http/https)
 * @noinline
 */
var isFileURI = (filename) => filename.startsWith('file://');

// include: runtime_common.js
// include: runtime_stack_check.js
// Initializes the stack cookie. Called at the startup of main and at the startup of each thread in pthreads mode.
function writeStackCookie() {
  var max = _emscripten_stack_get_end();
  assert((max & 3) == 0);
  // If the stack ends at address zero we write our cookies 4 bytes into the
  // stack.  This prevents interference with SAFE_HEAP and ASAN which also
  // monitor writes to address zero.
  if (max == 0) {
    max += 4;
  }
  // The stack grow downwards towards _emscripten_stack_get_end.
  // We write cookies to the final two words in the stack and detect if they are
  // ever overwritten.
  HEAPU32[((max)>>2)] = 0x02135467;
  HEAPU32[(((max)+(4))>>2)] = 0x89BACDFE;
  // Also test the global address 0 for integrity.
  HEAPU32[((0)>>2)] = 1668509029;
}

function checkStackCookie() {
  if (ABORT) return;
  var max = _emscripten_stack_get_end();
  // See writeStackCookie().
  if (max == 0) {
    max += 4;
  }
  var cookie1 = HEAPU32[((max)>>2)];
  var cookie2 = HEAPU32[(((max)+(4))>>2)];
  if (cookie1 != 0x02135467 || cookie2 != 0x89BACDFE) {
    abort(`Stack overflow! Stack cookie has been overwritten at ${ptrToString(max)}, expected hex dwords 0x89BACDFE and 0x2135467, but received ${ptrToString(cookie2)} ${ptrToString(cookie1)}`);
  }
  // Also test the global address 0 for integrity.
  if (HEAPU32[((0)>>2)] != 0x63736d65 /* 'emsc' */) {
    abort('Runtime error: The application has corrupted its heap memory area (address zero)!');
  }
}
// end include: runtime_stack_check.js
// include: runtime_exceptions.js
// end include: runtime_exceptions.js
// include: runtime_debug.js
var runtimeDebug = true; // Switch to false at runtime to disable logging at the right times

// Used by XXXXX_DEBUG settings to output debug messages.
function dbg(...args) {
  if (!runtimeDebug && typeof runtimeDebug != 'undefined') return;
  // TODO(sbc): Make this configurable somehow.  Its not always convenient for
  // logging to show up as warnings.
  console.warn(...args);
}

// Endianness check
(() => {
  var h16 = new Int16Array(1);
  var h8 = new Int8Array(h16.buffer);
  h16[0] = 0x6373;
  if (h8[0] !== 0x73 || h8[1] !== 0x63) abort('Runtime error: expected the system to be little-endian! (Run with -sSUPPORT_BIG_ENDIAN to bypass)');
})();

function consumedModuleProp(prop) {
  if (!Object.getOwnPropertyDescriptor(Module, prop)) {
    Object.defineProperty(Module, prop, {
      configurable: true,
      set() {
        abort(`Attempt to set \`Module.${prop}\` after it has already been processed.  This can happen, for example, when code is injected via '--post-js' rather than '--pre-js'`);

      }
    });
  }
}

function makeInvalidEarlyAccess(name) {
  return () => assert(false, `call to '${name}' via reference taken before Wasm module initialization`);

}

function ignoredModuleProp(prop) {
  if (Object.getOwnPropertyDescriptor(Module, prop)) {
    abort(`\`Module.${prop}\` was supplied but \`${prop}\` not included in INCOMING_MODULE_JS_API`);
  }
}

// forcing the filesystem exports a few things by default
function isExportedByForceFilesystem(name) {
  return name === 'FS_createPath' ||
         name === 'FS_createDataFile' ||
         name === 'FS_createPreloadedFile' ||
         name === 'FS_preloadFile' ||
         name === 'FS_unlink' ||
         name === 'addRunDependency' ||
         // The old FS has some functionality that WasmFS lacks.
         name === 'FS_createLazyFile' ||
         name === 'FS_createDevice' ||
         name === 'removeRunDependency';
}

function missingLibrarySymbol(sym) {

  // Any symbol that is not included from the JS library is also (by definition)
  // not exported on the Module object.
  unexportedRuntimeSymbol(sym);
}

function unexportedRuntimeSymbol(sym) {
  if (!Object.getOwnPropertyDescriptor(Module, sym)) {
    Object.defineProperty(Module, sym, {
      configurable: true,
      get() {
        var msg = `'${sym}' was not exported. add it to EXPORTED_RUNTIME_METHODS (see the Emscripten FAQ)`;
        if (isExportedByForceFilesystem(sym)) {
          msg += '. Alternatively, forcing filesystem support (-sFORCE_FILESYSTEM) can export this for you';
        }
        abort(msg);
      },
    });
  }
}

// end include: runtime_debug.js
var readyPromiseResolve, readyPromiseReject;

// Memory management
var
/** @type {!Int8Array} */
  HEAP8,
/** @type {!Uint8Array} */
  HEAPU8,
/** @type {!Int16Array} */
  HEAP16,
/** @type {!Uint16Array} */
  HEAPU16,
/** @type {!Int32Array} */
  HEAP32,
/** @type {!Uint32Array} */
  HEAPU32,
/** @type {!Float32Array} */
  HEAPF32,
/** @type {!Float64Array} */
  HEAPF64;

// BigInt64Array type is not correctly defined in closure
var
/** not-@type {!BigInt64Array} */
  HEAP64,
/* BigUint64Array type is not correctly defined in closure
/** not-@type {!BigUint64Array} */
  HEAPU64;

var runtimeInitialized = false;



function updateMemoryViews() {
  var b = wasmMemory.buffer;
  Module['HEAP8'] = HEAP8 = new Int8Array(b);
  HEAP16 = new Int16Array(b);
  Module['HEAPU8'] = HEAPU8 = new Uint8Array(b);
  HEAPU16 = new Uint16Array(b);
  Module['HEAP32'] = HEAP32 = new Int32Array(b);
  Module['HEAPU32'] = HEAPU32 = new Uint32Array(b);
  Module['HEAPF32'] = HEAPF32 = new Float32Array(b);
  Module['HEAPF64'] = HEAPF64 = new Float64Array(b);
  Module['HEAP64'] = HEAP64 = new BigInt64Array(b);
  Module['HEAPU64'] = HEAPU64 = new BigUint64Array(b);
}

// include: memoryprofiler.js
// end include: memoryprofiler.js
// end include: runtime_common.js
assert(globalThis.Int32Array && globalThis.Float64Array && Int32Array.prototype.subarray && Int32Array.prototype.set,
       'JS engine does not provide full typed array support');

function preRun() {
  if (Module['preRun']) {
    if (typeof Module['preRun'] == 'function') Module['preRun'] = [Module['preRun']];
    while (Module['preRun'].length) {
      addOnPreRun(Module['preRun'].shift());
    }
  }
  consumedModuleProp('preRun');
  // Begin ATPRERUNS hooks
  callRuntimeCallbacks(onPreRuns);
  // End ATPRERUNS hooks
}

function initRuntime() {
  assert(!runtimeInitialized);
  runtimeInitialized = true;

  checkStackCookie();

  // No ATINITS hooks

  wasmExports['__wasm_call_ctors']();

  // No ATPOSTCTORS hooks
}

function postRun() {
  checkStackCookie();
   // PThreads reuse the runtime from the main thread.

  if (Module['postRun']) {
    if (typeof Module['postRun'] == 'function') Module['postRun'] = [Module['postRun']];
    while (Module['postRun'].length) {
      addOnPostRun(Module['postRun'].shift());
    }
  }
  consumedModuleProp('postRun');

  // Begin ATPOSTRUNS hooks
  callRuntimeCallbacks(onPostRuns);
  // End ATPOSTRUNS hooks
}

/** @param {string|number=} what */
function abort(what) {
  Module['onAbort']?.(what);

  what = 'Aborted(' + what + ')';
  // TODO(sbc): Should we remove printing and leave it up to whoever
  // catches the exception?
  err(what);

  ABORT = true;

  if (what.indexOf('RuntimeError: unreachable') >= 0) {
    what += '. "unreachable" may be due to ASYNCIFY_STACK_SIZE not being large enough (try increasing it)';
  }

  // Use a wasm runtime error, because a JS error might be seen as a foreign
  // exception, which means we'd run destructors on it. We need the error to
  // simply make the program stop.
  // FIXME This approach does not work in Wasm EH because it currently does not assume
  // all RuntimeErrors are from traps; it decides whether a RuntimeError is from
  // a trap or not based on a hidden field within the object. So at the moment
  // we don't have a way of throwing a wasm trap from JS. TODO Make a JS API that
  // allows this in the wasm spec.

  // Suppress closure compiler warning here. Closure compiler's builtin extern
  // definition for WebAssembly.RuntimeError claims it takes no arguments even
  // though it can.
  // TODO(https://github.com/google/closure-compiler/pull/3913): Remove if/when upstream closure gets fixed.
  /** @suppress {checkTypes} */
  var e = new WebAssembly.RuntimeError(what);

  readyPromiseReject?.(e);
  // Throw the error whether or not MODULARIZE is set because abort is used
  // in code paths apart from instantiation where an exception is expected
  // to be thrown when abort is called.
  throw e;
}

// show errors on likely calls to FS when it was not included
var FS = {
  error() {
    abort('Filesystem support (FS) was not included. The problem is that you are using files from JS, but files were not used from C/C++, so filesystem support was not auto-included. You can force-include filesystem support with -sFORCE_FILESYSTEM');
  },
  init() { FS.error() },
  createDataFile() { FS.error() },
  createPreloadedFile() { FS.error() },
  createLazyFile() { FS.error() },
  open() { FS.error() },
  mkdev() { FS.error() },
  registerDevice() { FS.error() },
  analyzePath() { FS.error() },

  ErrnoError() { FS.error() },
};


function createExportWrapper(name, nargs) {
  return (...args) => {
    assert(runtimeInitialized, `native function \`${name}\` called before runtime initialization`);
    var f = wasmExports[name];
    assert(f, `exported native function \`${name}\` not found`);
    // Only assert for too many arguments. Too few can be valid since the missing arguments will be zero filled.
    assert(args.length <= nargs, `native function \`${name}\` called with ${args.length} args but expects ${nargs}`);
    return f(...args);
  };
}

var wasmBinaryFile;

function findWasmBinary() {
  return locateFile('moonlab.wasm');
}

function getBinarySync(file) {
  if (file == wasmBinaryFile && wasmBinary) {
    return new Uint8Array(wasmBinary);
  }
  if (readBinary) {
    return readBinary(file);
  }
  // Throwing a plain string here, even though it not normally adviables since
  // this gets turning into an `abort` in instantiateArrayBuffer.
  throw 'both async and sync fetching of the wasm failed';
}

async function getWasmBinary(binaryFile) {
  // If we don't have the binary yet, load it asynchronously using readAsync.
  if (!wasmBinary) {
    // Fetch the binary using readAsync
    try {
      var response = await readAsync(binaryFile);
      return new Uint8Array(response);
    } catch {
      // Fall back to getBinarySync below;
    }
  }

  // Otherwise, getBinarySync should be able to get it synchronously
  return getBinarySync(binaryFile);
}

async function instantiateArrayBuffer(binaryFile, imports) {
  try {
    var binary = await getWasmBinary(binaryFile);
    var instance = await WebAssembly.instantiate(binary, imports);
    return instance;
  } catch (reason) {
    err(`failed to asynchronously prepare wasm: ${reason}`);

    // Warn on some common problems.
    if (isFileURI(binaryFile)) {
      err(`warning: Loading from a file URI (${binaryFile}) is not supported in most browsers. See https://emscripten.org/docs/getting_started/FAQ.html#how-do-i-run-a-local-webserver-for-testing-why-does-my-program-stall-in-downloading-or-preparing`);
    }
    abort(reason);
  }
}

async function instantiateAsync(binary, binaryFile, imports) {
  if (!binary
      // Avoid instantiateStreaming() on Node.js environment for now, as while
      // Node.js v18.1.0 implements it, it does not have a full fetch()
      // implementation yet.
      //
      // Reference:
      //   https://github.com/emscripten-core/emscripten/pull/16917
      && !ENVIRONMENT_IS_NODE
     ) {
    try {
      var response = fetch(binaryFile, { credentials: 'same-origin' });
      var instantiationResult = await WebAssembly.instantiateStreaming(response, imports);
      return instantiationResult;
    } catch (reason) {
      // We expect the most common failure cause to be a bad MIME type for the binary,
      // in which case falling back to ArrayBuffer instantiation should work.
      err(`wasm streaming compile failed: ${reason}`);
      err('falling back to ArrayBuffer instantiation');
      // fall back of instantiateArrayBuffer below
    };
  }
  return instantiateArrayBuffer(binaryFile, imports);
}

function getWasmImports() {
  // instrumenting imports is used in asyncify in two ways: to add assertions
  // that check for proper import use, and for ASYNCIFY=2 we use them to set up
  // the Promise API on the import side.
  Asyncify.instrumentWasmImports(wasmImports);
  // prepare imports
  var imports = {
    'env': wasmImports,
    'wasi_snapshot_preview1': wasmImports,
  };
  return imports;
}

// Create the wasm instance.
// Receives the wasm imports, returns the exports.
async function createWasm() {
  // Load the wasm module and create an instance of using native support in the JS engine.
  // handle a generated wasm instance, receiving its exports and
  // performing other necessary setup
  /** @param {WebAssembly.Module=} module*/
  function receiveInstance(instance, module) {
    wasmExports = instance.exports;

    wasmExports = Asyncify.instrumentWasmExports(wasmExports);

    assignWasmExports(wasmExports);

    updateMemoryViews();

    return wasmExports;
  }

  // Prefer streaming instantiation if available.
  // Async compilation can be confusing when an error on the page overwrites Module
  // (for example, if the order of elements is wrong, and the one defining Module is
  // later), so we save Module and check it later.
  var trueModule = Module;
  function receiveInstantiationResult(result) {
    // 'result' is a ResultObject object which has both the module and instance.
    // receiveInstance() will swap in the exports (to Module.asm) so they can be called
    assert(Module === trueModule, 'the Module object should not be replaced during async compilation - perhaps the order of HTML elements is wrong?');
    trueModule = null;
    // TODO: Due to Closure regression https://github.com/google/closure-compiler/issues/3193, the above line no longer optimizes out down to the following line.
    // When the regression is fixed, can restore the above PTHREADS-enabled path.
    return receiveInstance(result['instance']);
  }

  var info = getWasmImports();

  // User shell pages can write their own Module.instantiateWasm = function(imports, successCallback) callback
  // to manually instantiate the Wasm module themselves. This allows pages to
  // run the instantiation parallel to any other async startup actions they are
  // performing.
  // Also pthreads and wasm workers initialize the wasm instance through this
  // path.
  if (Module['instantiateWasm']) {
    return new Promise((resolve, reject) => {
      try {
        Module['instantiateWasm'](info, (inst, mod) => {
          resolve(receiveInstance(inst, mod));
        });
      } catch(e) {
        err(`Module.instantiateWasm callback failed with error: ${e}`);
        reject(e);
      }
    });
  }

  wasmBinaryFile ??= findWasmBinary();
  var result = await instantiateAsync(wasmBinary, wasmBinaryFile, info);
  var exports = receiveInstantiationResult(result);
  return exports;
}

// end include: preamble.js

// Begin JS library code


  class ExitStatus {
      name = 'ExitStatus';
      constructor(status) {
        this.message = `Program terminated with exit(${status})`;
        this.status = status;
      }
    }

  var callRuntimeCallbacks = (callbacks) => {
      while (callbacks.length > 0) {
        // Pass the module as the first argument.
        callbacks.shift()(Module);
      }
    };
  var onPostRuns = [];
  var addOnPostRun = (cb) => onPostRuns.push(cb);

  var onPreRuns = [];
  var addOnPreRun = (cb) => onPreRuns.push(cb);


  var dynCalls = {
  };
  var dynCallLegacy = (sig, ptr, args) => {
      sig = sig.replace(/p/g, 'i')
      assert(sig in dynCalls, `bad function pointer type - sig is not in dynCalls: '${sig}'`);
      if (args?.length) {
        // j (64-bit integer) is fine, and is implemented as a BigInt. Without
        // legalization, the number of parameters should match (j is not expanded
        // into two i's).
        assert(args.length === sig.length - 1);
      } else {
        assert(sig.length == 1);
      }
      var f = dynCalls[sig];
      return f(ptr, ...args);
    };
  var dynCall = (sig, ptr, args = [], promising = false) => {
      assert(ptr, `null function pointer in dynCall`);
      assert(!promising, 'async dynCall is not supported in this mode')
      var rtn = dynCallLegacy(sig, ptr, args);
  
      function convert(rtn) {
        return rtn;
      }
  
      return convert(rtn);
    };

  
    /**
     * @param {number} ptr
     * @param {string} type
     */
  function getValue(ptr, type = 'i8') {
    if (type.endsWith('*')) type = '*';
    switch (type) {
      case 'i1': return HEAP8[ptr];
      case 'i8': return HEAP8[ptr];
      case 'i16': return HEAP16[((ptr)>>1)];
      case 'i32': return HEAP32[((ptr)>>2)];
      case 'i64': return HEAP64[((ptr)>>3)];
      case 'float': return HEAPF32[((ptr)>>2)];
      case 'double': return HEAPF64[((ptr)>>3)];
      case '*': return HEAPU32[((ptr)>>2)];
      default: abort(`invalid type for getValue: ${type}`);
    }
  }

  var noExitRuntime = true;

  var ptrToString = (ptr) => {
      assert(typeof ptr === 'number', `ptrToString expects a number, got ${typeof ptr}`);
      // Convert to 32-bit unsigned value
      ptr >>>= 0;
      return '0x' + ptr.toString(16).padStart(8, '0');
    };

  
    /**
     * @param {number} ptr
     * @param {number} value
     * @param {string} type
     */
  function setValue(ptr, value, type = 'i8') {
    if (type.endsWith('*')) type = '*';
    switch (type) {
      case 'i1': HEAP8[ptr] = value; break;
      case 'i8': HEAP8[ptr] = value; break;
      case 'i16': HEAP16[((ptr)>>1)] = value; break;
      case 'i32': HEAP32[((ptr)>>2)] = value; break;
      case 'i64': HEAP64[((ptr)>>3)] = BigInt(value); break;
      case 'float': HEAPF32[((ptr)>>2)] = value; break;
      case 'double': HEAPF64[((ptr)>>3)] = value; break;
      case '*': HEAPU32[((ptr)>>2)] = value; break;
      default: abort(`invalid type for setValue: ${type}`);
    }
  }

  var stackRestore = (val) => __emscripten_stack_restore(val);

  var stackSave = () => _emscripten_stack_get_current();

  var warnOnce = (text) => {
      warnOnce.shown ||= {};
      if (!warnOnce.shown[text]) {
        warnOnce.shown[text] = 1;
        if (ENVIRONMENT_IS_NODE) text = 'warning: ' + text;
        err(text);
      }
    };

  

  var UTF8Decoder = globalThis.TextDecoder && new TextDecoder();
  
  var findStringEnd = (heapOrArray, idx, maxBytesToRead, ignoreNul) => {
      var maxIdx = idx + maxBytesToRead;
      if (ignoreNul) return maxIdx;
      // TextDecoder needs to know the byte length in advance, it doesn't stop on
      // null terminator by itself.
      // As a tiny code save trick, compare idx against maxIdx using a negation,
      // so that maxBytesToRead=undefined/NaN means Infinity.
      while (heapOrArray[idx] && !(idx >= maxIdx)) ++idx;
      return idx;
    };
  
  
    /**
     * Given a pointer 'idx' to a null-terminated UTF8-encoded string in the given
     * array that contains uint8 values, returns a copy of that string as a
     * Javascript String object.
     * heapOrArray is either a regular array, or a JavaScript typed array view.
     * @param {number=} idx
     * @param {number=} maxBytesToRead
     * @param {boolean=} ignoreNul - If true, the function will not stop on a NUL character.
     * @return {string}
     */
  var UTF8ArrayToString = (heapOrArray, idx = 0, maxBytesToRead, ignoreNul) => {
  
      var endPtr = findStringEnd(heapOrArray, idx, maxBytesToRead, ignoreNul);
  
      // When using conditional TextDecoder, skip it for short strings as the overhead of the native call is not worth it.
      if (endPtr - idx > 16 && heapOrArray.buffer && UTF8Decoder) {
        return UTF8Decoder.decode(heapOrArray.subarray(idx, endPtr));
      }
      var str = '';
      while (idx < endPtr) {
        // For UTF8 byte structure, see:
        // http://en.wikipedia.org/wiki/UTF-8#Description
        // https://www.ietf.org/rfc/rfc2279.txt
        // https://tools.ietf.org/html/rfc3629
        var u0 = heapOrArray[idx++];
        if (!(u0 & 0x80)) { str += String.fromCharCode(u0); continue; }
        var u1 = heapOrArray[idx++] & 63;
        if ((u0 & 0xE0) == 0xC0) { str += String.fromCharCode(((u0 & 31) << 6) | u1); continue; }
        var u2 = heapOrArray[idx++] & 63;
        if ((u0 & 0xF0) == 0xE0) {
          u0 = ((u0 & 15) << 12) | (u1 << 6) | u2;
        } else {
          if ((u0 & 0xF8) != 0xF0) warnOnce('Invalid UTF-8 leading byte ' + ptrToString(u0) + ' encountered when deserializing a UTF-8 string in wasm memory to a JS string!');
          u0 = ((u0 & 7) << 18) | (u1 << 12) | (u2 << 6) | (heapOrArray[idx++] & 63);
        }
  
        if (u0 < 0x10000) {
          str += String.fromCharCode(u0);
        } else {
          var ch = u0 - 0x10000;
          str += String.fromCharCode(0xD800 | (ch >> 10), 0xDC00 | (ch & 0x3FF));
        }
      }
      return str;
    };
  
    /**
     * Given a pointer 'ptr' to a null-terminated UTF8-encoded string in the
     * emscripten HEAP, returns a copy of that string as a Javascript String object.
     *
     * @param {number} ptr
     * @param {number=} maxBytesToRead - An optional length that specifies the
     *   maximum number of bytes to read. You can omit this parameter to scan the
     *   string until the first 0 byte. If maxBytesToRead is passed, and the string
     *   at [ptr, ptr+maxBytesToReadr[ contains a null byte in the middle, then the
     *   string will cut short at that byte index.
     * @param {boolean=} ignoreNul - If true, the function will not stop on a NUL character.
     * @return {string}
     */
  var UTF8ToString = (ptr, maxBytesToRead, ignoreNul) => {
      assert(typeof ptr == 'number', `UTF8ToString expects a number (got ${typeof ptr})`);
      return ptr ? UTF8ArrayToString(HEAPU8, ptr, maxBytesToRead, ignoreNul) : '';
    };
  var SYSCALLS = {
  varargs:undefined,
  getStr(ptr) {
        var ret = UTF8ToString(ptr);
        return ret;
      },
  };
  var ___syscall_dup3 = (fd, newfd, flags) => {
  abort('it should not be possible to operate on streams when !SYSCALLS_REQUIRE_FILESYSTEM');
  };

  var ___syscall_faccessat = (dirfd, path, amode, flags) => {
  abort('it should not be possible to operate on streams when !SYSCALLS_REQUIRE_FILESYSTEM');
  };

  function ___syscall_fcntl64(fd, cmd, varargs) {
  SYSCALLS.varargs = varargs;
  
      return 0;
    }

  var ___syscall_fstat64 = (fd, buf) => {
  abort('it should not be possible to operate on streams when !SYSCALLS_REQUIRE_FILESYSTEM');
  };

  
  var INT53_MAX = 9007199254740992;
  
  var INT53_MIN = -9007199254740992;
  var bigintToI53Checked = (num) => (num < INT53_MIN || num > INT53_MAX) ? NaN : Number(num);
  function ___syscall_ftruncate64(fd, length) {
    length = bigintToI53Checked(length);
  
  
  abort('it should not be possible to operate on streams when !SYSCALLS_REQUIRE_FILESYSTEM');
  ;
  }

  function ___syscall_ioctl(fd, op, varargs) {
  SYSCALLS.varargs = varargs;
  
      return 0;
    }

  var ___syscall_lstat64 = (path, buf) => {
  abort('it should not be possible to operate on streams when !SYSCALLS_REQUIRE_FILESYSTEM');
  };

  var ___syscall_newfstatat = (dirfd, path, buf, flags) => {
  abort('it should not be possible to operate on streams when !SYSCALLS_REQUIRE_FILESYSTEM');
  };

  function ___syscall_openat(dirfd, path, flags, varargs) {
  SYSCALLS.varargs = varargs;
  
  abort('it should not be possible to operate on streams when !SYSCALLS_REQUIRE_FILESYSTEM');
  }

  var ___syscall_stat64 = (path, buf) => {
  abort('it should not be possible to operate on streams when !SYSCALLS_REQUIRE_FILESYSTEM');
  };

  var ___syscall_unlinkat = (dirfd, path, flags) => {
  abort('it should not be possible to operate on streams when !SYSCALLS_REQUIRE_FILESYSTEM');
  };

  var __abort_js = () =>
      abort('native code called abort()');

  var _emscripten_get_now = () => performance.now();
  
  var _emscripten_date_now = () => Date.now();
  
  var nowIsMonotonic = 1;
  
  var checkWasiClock = (clock_id) => clock_id >= 0 && clock_id <= 3;
  
  function _clock_time_get(clk_id, ignored_precision, ptime) {
    ignored_precision = bigintToI53Checked(ignored_precision);
  
  
      if (!checkWasiClock(clk_id)) {
        return 28;
      }
      var now;
      // all wasi clocks but realtime are monotonic
      if (clk_id === 0) {
        now = _emscripten_date_now();
      } else if (nowIsMonotonic) {
        now = _emscripten_get_now();
      } else {
        return 52;
      }
      // "now" is in ms, and wasi times are in ns.
      var nsec = Math.round(now * 1000 * 1000);
      HEAP64[((ptime)>>3)] = BigInt(nsec);
      return 0;
    ;
  }



  var getHeapMax = () =>
      // Stay one Wasm page short of 4GB: while e.g. Chrome is able to allocate
      // full 4GB Wasm memories, the size will wrap back to 0 bytes in Wasm side
      // for any code that deals with heap sizes, which would require special
      // casing all heap size related code to treat 0 specially.
      2147483648;
  
  var alignMemory = (size, alignment) => {
      assert(alignment, "alignment argument is required");
      return Math.ceil(size / alignment) * alignment;
    };
  
  var growMemory = (size) => {
      var oldHeapSize = wasmMemory.buffer.byteLength;
      var pages = ((size - oldHeapSize + 65535) / 65536) | 0;
      try {
        // round size grow request up to wasm page size (fixed 64KB per spec)
        wasmMemory.grow(pages); // .grow() takes a delta compared to the previous size
        updateMemoryViews();
        return 1 /*success*/;
      } catch(e) {
        err(`growMemory: Attempted to grow heap from ${oldHeapSize} bytes to ${size} bytes, but got error: ${e}`);
      }
      // implicit 0 return to save code size (caller will cast "undefined" into 0
      // anyhow)
    };
  var _emscripten_resize_heap = (requestedSize) => {
      var oldSize = HEAPU8.length;
      // With CAN_ADDRESS_2GB or MEMORY64, pointers are already unsigned.
      requestedSize >>>= 0;
      // With multithreaded builds, races can happen (another thread might increase the size
      // in between), so return a failure, and let the caller retry.
      assert(requestedSize > oldSize);
  
      // Memory resize rules:
      // 1.  Always increase heap size to at least the requested size, rounded up
      //     to next page multiple.
      // 2a. If MEMORY_GROWTH_LINEAR_STEP == -1, excessively resize the heap
      //     geometrically: increase the heap size according to
      //     MEMORY_GROWTH_GEOMETRIC_STEP factor (default +20%), At most
      //     overreserve by MEMORY_GROWTH_GEOMETRIC_CAP bytes (default 96MB).
      // 2b. If MEMORY_GROWTH_LINEAR_STEP != -1, excessively resize the heap
      //     linearly: increase the heap size by at least
      //     MEMORY_GROWTH_LINEAR_STEP bytes.
      // 3.  Max size for the heap is capped at 2048MB-WASM_PAGE_SIZE, or by
      //     MAXIMUM_MEMORY, or by ASAN limit, depending on which is smallest
      // 4.  If we were unable to allocate as much memory, it may be due to
      //     over-eager decision to excessively reserve due to (3) above.
      //     Hence if an allocation fails, cut down on the amount of excess
      //     growth, in an attempt to succeed to perform a smaller allocation.
  
      // A limit is set for how much we can grow. We should not exceed that
      // (the wasm binary specifies it, so if we tried, we'd fail anyhow).
      var maxHeapSize = getHeapMax();
      if (requestedSize > maxHeapSize) {
        err(`Cannot enlarge memory, requested ${requestedSize} bytes, but the limit is ${maxHeapSize} bytes!`);
        return false;
      }
  
      // Loop through potential heap size increases. If we attempt a too eager
      // reservation that fails, cut down on the attempted size and reserve a
      // smaller bump instead. (max 3 times, chosen somewhat arbitrarily)
      for (var cutDown = 1; cutDown <= 4; cutDown *= 2) {
        var overGrownHeapSize = oldSize * (1 + 0.2 / cutDown); // ensure geometric growth
        // but limit overreserving (default to capping at +96MB overgrowth at most)
        overGrownHeapSize = Math.min(overGrownHeapSize, requestedSize + 100663296 );
  
        var newSize = Math.min(maxHeapSize, alignMemory(Math.max(requestedSize, overGrownHeapSize), 65536));
  
        var replacement = growMemory(newSize);
        if (replacement) {
  
          return true;
        }
      }
      err(`Failed to grow the heap from ${oldSize} bytes to ${newSize} bytes, not enough memory!`);
      return false;
    };

  var ENV = {
  };
  
  var getExecutableName = () => thisProgram || './this.program';
  var getEnvStrings = () => {
      if (!getEnvStrings.strings) {
        // Default values.
        // Browser language detection #8751
        var lang = (globalThis.navigator?.language ?? 'C').replace('-', '_') + '.UTF-8';
        var env = {
          'USER': 'web_user',
          'LOGNAME': 'web_user',
          'PATH': '/',
          'PWD': '/',
          'HOME': '/home/web_user',
          'LANG': lang,
          '_': getExecutableName()
        };
        // Apply the user-provided values, if any.
        for (var x in ENV) {
          // x is a key in ENV; if ENV[x] is undefined, that means it was
          // explicitly set to be so. We allow user code to do that to
          // force variables with default values to remain unset.
          if (ENV[x] === undefined) delete env[x];
          else env[x] = ENV[x];
        }
        var strings = [];
        for (var x in env) {
          strings.push(`${x}=${env[x]}`);
        }
        getEnvStrings.strings = strings;
      }
      return getEnvStrings.strings;
    };
  
  var stringToUTF8Array = (str, heap, outIdx, maxBytesToWrite) => {
      assert(typeof str === 'string', `stringToUTF8Array expects a string (got ${typeof str})`);
      // Parameter maxBytesToWrite is not optional. Negative values, 0, null,
      // undefined and false each don't write out any bytes.
      if (!(maxBytesToWrite > 0))
        return 0;
  
      var startIdx = outIdx;
      var endIdx = outIdx + maxBytesToWrite - 1; // -1 for string null terminator.
      for (var i = 0; i < str.length; ++i) {
        // For UTF8 byte structure, see http://en.wikipedia.org/wiki/UTF-8#Description
        // and https://www.ietf.org/rfc/rfc2279.txt
        // and https://tools.ietf.org/html/rfc3629
        var u = str.codePointAt(i);
        if (u <= 0x7F) {
          if (outIdx >= endIdx) break;
          heap[outIdx++] = u;
        } else if (u <= 0x7FF) {
          if (outIdx + 1 >= endIdx) break;
          heap[outIdx++] = 0xC0 | (u >> 6);
          heap[outIdx++] = 0x80 | (u & 63);
        } else if (u <= 0xFFFF) {
          if (outIdx + 2 >= endIdx) break;
          heap[outIdx++] = 0xE0 | (u >> 12);
          heap[outIdx++] = 0x80 | ((u >> 6) & 63);
          heap[outIdx++] = 0x80 | (u & 63);
        } else {
          if (outIdx + 3 >= endIdx) break;
          if (u > 0x10FFFF) warnOnce('Invalid Unicode code point ' + ptrToString(u) + ' encountered when serializing a JS string to a UTF-8 string in wasm memory! (Valid unicode code points should be in range 0-0x10FFFF).');
          heap[outIdx++] = 0xF0 | (u >> 18);
          heap[outIdx++] = 0x80 | ((u >> 12) & 63);
          heap[outIdx++] = 0x80 | ((u >> 6) & 63);
          heap[outIdx++] = 0x80 | (u & 63);
          // Gotcha: if codePoint is over 0xFFFF, it is represented as a surrogate pair in UTF-16.
          // We need to manually skip over the second code unit for correct iteration.
          i++;
        }
      }
      // Null-terminate the pointer to the buffer.
      heap[outIdx] = 0;
      return outIdx - startIdx;
    };
  var stringToUTF8 = (str, outPtr, maxBytesToWrite) => {
      assert(typeof maxBytesToWrite == 'number', 'stringToUTF8(str, outPtr, maxBytesToWrite) is missing the third parameter that specifies the length of the output buffer!');
      return stringToUTF8Array(str, HEAPU8, outPtr, maxBytesToWrite);
    };
  var _environ_get = (__environ, environ_buf) => {
      var bufSize = 0;
      var envp = 0;
      for (var string of getEnvStrings()) {
        var ptr = environ_buf + bufSize;
        HEAPU32[(((__environ)+(envp))>>2)] = ptr;
        bufSize += stringToUTF8(string, ptr, Infinity) + 1;
        envp += 4;
      }
      return 0;
    };

  
  var lengthBytesUTF8 = (str) => {
      var len = 0;
      for (var i = 0; i < str.length; ++i) {
        // Gotcha: charCodeAt returns a 16-bit word that is a UTF-16 encoded code
        // unit, not a Unicode code point of the character! So decode
        // UTF16->UTF32->UTF8.
        // See http://unicode.org/faq/utf_bom.html#utf16-3
        var c = str.charCodeAt(i); // possibly a lead surrogate
        if (c <= 0x7F) {
          len++;
        } else if (c <= 0x7FF) {
          len += 2;
        } else if (c >= 0xD800 && c <= 0xDFFF) {
          len += 4; ++i;
        } else {
          len += 3;
        }
      }
      return len;
    };
  var _environ_sizes_get = (penviron_count, penviron_buf_size) => {
      var strings = getEnvStrings();
      HEAPU32[((penviron_count)>>2)] = strings.length;
      var bufSize = 0;
      for (var string of strings) {
        bufSize += lengthBytesUTF8(string) + 1;
      }
      HEAPU32[((penviron_buf_size)>>2)] = bufSize;
      return 0;
    };

  
  var runtimeKeepaliveCounter = 0;
  var keepRuntimeAlive = () => noExitRuntime || runtimeKeepaliveCounter > 0;
  var _proc_exit = (code) => {
      EXITSTATUS = code;
      if (!keepRuntimeAlive()) {
        Module['onExit']?.(code);
        ABORT = true;
      }
      quit_(code, new ExitStatus(code));
    };
  
  
  /** @param {boolean|number=} implicit */
  var exitJS = (status, implicit) => {
      EXITSTATUS = status;
  
      checkUnflushedContent();
  
      // if exit() was called explicitly, warn the user if the runtime isn't actually being shut down
      if (keepRuntimeAlive() && !implicit) {
        var msg = `program exited (with status: ${status}), but keepRuntimeAlive() is set (counter=${runtimeKeepaliveCounter}) due to an async operation, so halting execution but not exiting the runtime or preventing further async execution (you can use emscripten_force_exit, if you want to force a true shutdown)`;
        readyPromiseReject?.(msg);
        err(msg);
      }
  
      _proc_exit(status);
    };
  var _exit = exitJS;

  var _fd_close = (fd) => {
      abort('fd_close called without SYSCALLS_REQUIRE_FILESYSTEM');
    };

  var _fd_fdstat_get = (fd, pbuf) => {
      var rightsBase = 0;
      var rightsInheriting = 0;
      var flags = 0;
      {
        // Hack to support printf in SYSCALLS_REQUIRE_FILESYSTEM=0. We support at
        // least stdin, stdout, stderr in a simple way.
        assert(fd == 0 || fd == 1 || fd == 2);
        var type = 2;
        if (fd == 0) {
          rightsBase = 2;
        } else if (fd == 1 || fd == 2) {
          rightsBase = 64;
        }
        flags = 1;
      }
      HEAP8[pbuf] = type;
      HEAP16[(((pbuf)+(2))>>1)] = flags;
      HEAP64[(((pbuf)+(8))>>3)] = BigInt(rightsBase);
      HEAP64[(((pbuf)+(16))>>3)] = BigInt(rightsInheriting);
      return 0;
    };

  var _fd_read = (fd, iov, iovcnt, pnum) => {
      abort('fd_read called without SYSCALLS_REQUIRE_FILESYSTEM');
    };

  function _fd_seek(fd, offset, whence, newOffset) {
    offset = bigintToI53Checked(offset);
  
  
      return 70;
    ;
  }

  var printCharBuffers = [null,[],[]];
  
  var printChar = (stream, curr) => {
      var buffer = printCharBuffers[stream];
      assert(buffer);
      if (curr === 0 || curr === 10) {
        (stream === 1 ? out : err)(UTF8ArrayToString(buffer));
        buffer.length = 0;
      } else {
        buffer.push(curr);
      }
    };
  
  var flush_NO_FILESYSTEM = () => {
      // flush anything remaining in the buffers during shutdown
      _fflush(0);
      if (printCharBuffers[1].length) printChar(1, 10);
      if (printCharBuffers[2].length) printChar(2, 10);
    };
  
  
  var _fd_write = (fd, iov, iovcnt, pnum) => {
      // hack to support printf in SYSCALLS_REQUIRE_FILESYSTEM=0
      var num = 0;
      for (var i = 0; i < iovcnt; i++) {
        var ptr = HEAPU32[((iov)>>2)];
        var len = HEAPU32[(((iov)+(4))>>2)];
        iov += 8;
        for (var j = 0; j < len; j++) {
          printChar(fd, HEAPU8[ptr+j]);
        }
        num += len;
      }
      HEAPU32[((pnum)>>2)] = num;
      return 0;
    };

  var initRandomFill = () => {
      // This block is not needed on v19+ since crypto.getRandomValues is builtin
      if (ENVIRONMENT_IS_NODE) {
        var nodeCrypto = require('crypto');
        return (view) => nodeCrypto.randomFillSync(view);
      }
  
      return (view) => crypto.getRandomValues(view);
    };
  var randomFill = (view) => {
      // Lazily init on the first invocation.
      (randomFill = initRandomFill())(view);
    };
  var _random_get = (buffer, size) => {
      randomFill(HEAPU8.subarray(buffer, buffer + size));
      return 0;
    };

  var runAndAbortIfError = (func) => {
      try {
        return func();
      } catch (e) {
        abort(e);
      }
    };
  
  var handleException = (e) => {
      // Certain exception types we do not treat as errors since they are used for
      // internal control flow.
      // 1. ExitStatus, which is thrown by exit()
      // 2. "unwind", which is thrown by emscripten_unwind_to_js_event_loop() and others
      //    that wish to return to JS event loop.
      if (e instanceof ExitStatus || e == 'unwind') {
        return EXITSTATUS;
      }
      checkStackCookie();
      if (e instanceof WebAssembly.RuntimeError) {
        if (_emscripten_stack_get_current() <= 0) {
          err('Stack overflow detected.  You can try increasing -sSTACK_SIZE (currently set to 5242880)');
        }
      }
      quit_(1, e);
    };
  
  
  
  var maybeExit = () => {
      if (!keepRuntimeAlive()) {
        try {
          _exit(EXITSTATUS);
        } catch (e) {
          handleException(e);
        }
      }
    };
  var callUserCallback = (func) => {
      if (ABORT) {
        err('user callback triggered after runtime exited or application aborted.  Ignoring.');
        return;
      }
      try {
        func();
        maybeExit();
      } catch (e) {
        handleException(e);
      }
    };
  
  var createNamedFunction = (name, func) => Object.defineProperty(func, 'name', { value: name });
  
  var runtimeKeepalivePush = () => {
      runtimeKeepaliveCounter += 1;
    };
  
  var runtimeKeepalivePop = () => {
      assert(runtimeKeepaliveCounter > 0);
      runtimeKeepaliveCounter -= 1;
    };
  
  
  var Asyncify = {
  instrumentWasmImports(imports) {
        var importPattern = /^(invoke_.*|__asyncjs__.*)$/;
  
        for (let [x, original] of Object.entries(imports)) {
          if (typeof original == 'function') {
            let isAsyncifyImport = original.isAsync || importPattern.test(x);
            imports[x] = (...args) => {
              var originalAsyncifyState = Asyncify.state;
              try {
                return original(...args);
              } finally {
                // Only asyncify-declared imports are allowed to change the
                // state.
                // Changing the state from normal to disabled is allowed (in any
                // function) as that is what shutdown does (and we don't have an
                // explicit list of shutdown imports).
                var changedToDisabled =
                      originalAsyncifyState === Asyncify.State.Normal &&
                      Asyncify.state        === Asyncify.State.Disabled;
                // invoke_* functions are allowed to change the state if we do
                // not ignore indirect calls.
                var ignoredInvoke = x.startsWith('invoke_') &&
                                    true;
                if (Asyncify.state !== originalAsyncifyState &&
                    !isAsyncifyImport &&
                    !changedToDisabled &&
                    !ignoredInvoke) {
                  abort(`import ${x} was not in ASYNCIFY_IMPORTS, but changed the state`);
                }
              }
            };
          }
        }
      },
  instrumentFunction(original) {
        var wrapper = (...args) => {
          Asyncify.exportCallStack.push(original);
          try {
            return original(...args);
          } finally {
            if (!ABORT) {
              var top = Asyncify.exportCallStack.pop();
              assert(top === original);
              Asyncify.maybeStopUnwind();
            }
          }
        };
        Asyncify.funcWrappers.set(original, wrapper);
        wrapper = createNamedFunction(`__asyncify_wrapper_${original.name}`, wrapper);
        return wrapper;
      },
  instrumentWasmExports(exports) {
        var ret = {};
        for (let [x, original] of Object.entries(exports)) {
          if (typeof original == 'function') {
            var wrapper = Asyncify.instrumentFunction(original);
            ret[x] = wrapper;
  
         } else {
            ret[x] = original;
          }
        }
        return ret;
      },
  State:{
  Normal:0,
  Unwinding:1,
  Rewinding:2,
  Disabled:3,
  },
  state:0,
  StackSize:8388608,
  currData:null,
  handleSleepReturnValue:0,
  exportCallStack:[],
  callstackFuncToId:new Map,
  callStackIdToFunc:new Map,
  funcWrappers:new Map,
  callStackId:0,
  asyncPromiseHandlers:null,
  sleepCallbacks:[],
  getCallStackId(func) {
        assert(func);
        if (!Asyncify.callstackFuncToId.has(func)) {
          var id = Asyncify.callStackId++;
          Asyncify.callstackFuncToId.set(func, id);
          Asyncify.callStackIdToFunc.set(id, func);
        }
        return Asyncify.callstackFuncToId.get(func);
      },
  maybeStopUnwind() {
        if (Asyncify.currData &&
            Asyncify.state === Asyncify.State.Unwinding &&
            Asyncify.exportCallStack.length === 0) {
          // We just finished unwinding.
          // Be sure to set the state before calling any other functions to avoid
          // possible infinite recursion here (For example in debug pthread builds
          // the dbg() function itself can call back into WebAssembly to get the
          // current pthread_self() pointer).
          Asyncify.state = Asyncify.State.Normal;
          
          // Keep the runtime alive so that a re-wind can be done later.
          runAndAbortIfError(_asyncify_stop_unwind);
          if (typeof Fibers != 'undefined') {
            Fibers.trampoline();
          }
        }
      },
  whenDone() {
        assert(Asyncify.currData, 'Tried to wait for an async operation when none is in progress.');
        assert(!Asyncify.asyncPromiseHandlers, 'Cannot have multiple async operations in flight at once');
        return new Promise((resolve, reject) => {
          Asyncify.asyncPromiseHandlers = { resolve, reject };
        });
      },
  allocateData() {
        // An asyncify data structure has three fields:
        //  0  current stack pos
        //  4  max stack pos
        //  8  id of function at bottom of the call stack (callStackIdToFunc[id] == wasm func)
        //
        // The Asyncify ABI only interprets the first two fields, the rest is for the runtime.
        // We also embed a stack in the same memory region here, right next to the structure.
        // This struct is also defined as asyncify_data_t in emscripten/fiber.h
        var ptr = _malloc(12 + Asyncify.StackSize);
        Asyncify.setDataHeader(ptr, ptr + 12, Asyncify.StackSize);
        Asyncify.setDataRewindFunc(ptr);
        return ptr;
      },
  setDataHeader(ptr, stack, stackSize) {
        HEAPU32[((ptr)>>2)] = stack;
        HEAPU32[(((ptr)+(4))>>2)] = stack + stackSize;
      },
  setDataRewindFunc(ptr) {
        var bottomOfCallStack = Asyncify.exportCallStack[0];
        assert(bottomOfCallStack, 'exportCallStack is empty');
        var rewindId = Asyncify.getCallStackId(bottomOfCallStack);
        HEAP32[(((ptr)+(8))>>2)] = rewindId;
      },
  getDataRewindFunc(ptr) {
        var id = HEAP32[(((ptr)+(8))>>2)];
        var func = Asyncify.callStackIdToFunc.get(id);
        assert(func, `id ${id} not found in callStackIdToFunc`);
        return func;
      },
  doRewind(ptr) {
        var original = Asyncify.getDataRewindFunc(ptr);
        var func = Asyncify.funcWrappers.get(original);
        assert(original);
        assert(func);
        // Once we have rewound and the stack we no longer need to artificially
        // keep the runtime alive.
        
        return func();
      },
  handleSleep(startAsync) {
        assert(Asyncify.state !== Asyncify.State.Disabled, 'Asyncify cannot be done during or after the runtime exits');
        if (ABORT) return;
        if (Asyncify.state === Asyncify.State.Normal) {
          // Prepare to sleep. Call startAsync, and see what happens:
          // if the code decided to call our callback synchronously,
          // then no async operation was in fact begun, and we don't
          // need to do anything.
          var reachedCallback = false;
          var reachedAfterCallback = false;
          startAsync((handleSleepReturnValue = 0) => {
            assert(!handleSleepReturnValue || typeof handleSleepReturnValue == 'number' || typeof handleSleepReturnValue == 'boolean'); // old emterpretify API supported other stuff
            if (ABORT) return;
            Asyncify.handleSleepReturnValue = handleSleepReturnValue;
            reachedCallback = true;
            if (!reachedAfterCallback) {
              // We are happening synchronously, so no need for async.
              return;
            }
            // This async operation did not happen synchronously, so we did
            // unwind. In that case there can be no compiled code on the stack,
            // as it might break later operations (we can rewind ok now, but if
            // we unwind again, we would unwind through the extra compiled code
            // too).
            assert(!Asyncify.exportCallStack.length, 'Waking up (starting to rewind) must be done from JS, without compiled code on the stack.');
            Asyncify.state = Asyncify.State.Rewinding;
            runAndAbortIfError(() => _asyncify_start_rewind(Asyncify.currData));
            if (typeof MainLoop != 'undefined' && MainLoop.func) {
              MainLoop.resume();
            }
            var asyncWasmReturnValue, isError = false;
            try {
              asyncWasmReturnValue = Asyncify.doRewind(Asyncify.currData);
            } catch (err) {
              asyncWasmReturnValue = err;
              isError = true;
            }
            // Track whether the return value was handled by any promise handlers.
            var handled = false;
            if (!Asyncify.currData) {
              // All asynchronous execution has finished.
              // `asyncWasmReturnValue` now contains the final
              // return value of the exported async WASM function.
              //
              // Note: `asyncWasmReturnValue` is distinct from
              // `Asyncify.handleSleepReturnValue`.
              // `Asyncify.handleSleepReturnValue` contains the return
              // value of the last C function to have executed
              // `Asyncify.handleSleep()`, where as `asyncWasmReturnValue`
              // contains the return value of the exported WASM function
              // that may have called C functions that
              // call `Asyncify.handleSleep()`.
              var asyncPromiseHandlers = Asyncify.asyncPromiseHandlers;
              if (asyncPromiseHandlers) {
                Asyncify.asyncPromiseHandlers = null;
                (isError ? asyncPromiseHandlers.reject : asyncPromiseHandlers.resolve)(asyncWasmReturnValue);
                handled = true;
              }
            }
            if (isError && !handled) {
              // If there was an error and it was not handled by now, we have no choice but to
              // rethrow that error into the global scope where it can be caught only by
              // `onerror` or `onunhandledpromiserejection`.
              throw asyncWasmReturnValue;
            }
          });
          reachedAfterCallback = true;
          if (!reachedCallback) {
            // A true async operation was begun; start a sleep.
            Asyncify.state = Asyncify.State.Unwinding;
            // TODO: reuse, don't alloc/free every sleep
            Asyncify.currData = Asyncify.allocateData();
            if (typeof MainLoop != 'undefined' && MainLoop.func) {
              MainLoop.pause();
            }
            runAndAbortIfError(() => _asyncify_start_unwind(Asyncify.currData));
          }
        } else if (Asyncify.state === Asyncify.State.Rewinding) {
          // Stop a resume.
          Asyncify.state = Asyncify.State.Normal;
          runAndAbortIfError(_asyncify_stop_rewind);
          _free(Asyncify.currData);
          Asyncify.currData = null;
          // Call all sleep callbacks now that the sleep-resume is all done.
          Asyncify.sleepCallbacks.forEach(callUserCallback);
        } else {
          abort(`invalid state: ${Asyncify.state}`);
        }
        return Asyncify.handleSleepReturnValue;
      },
  handleAsync:(startAsync) => Asyncify.handleSleep((wakeUp) => {
        // TODO: add error handling as a second param when handleSleep implements it.
        startAsync().then(wakeUp);
      }),
  };

  var getCFunc = (ident) => {
      var func = Module['_' + ident]; // closure exported function
      assert(func, 'Cannot call unknown function ' + ident + ', make sure it is exported');
      return func;
    };
  
  var writeArrayToMemory = (array, buffer) => {
      assert(array.length >= 0, 'writeArrayToMemory array must have a length (should be an array or typed array)')
      HEAP8.set(array, buffer);
    };
  
  
  
  var stackAlloc = (sz) => __emscripten_stack_alloc(sz);
  var stringToUTF8OnStack = (str) => {
      var size = lengthBytesUTF8(str) + 1;
      var ret = stackAlloc(size);
      stringToUTF8(str, ret, size);
      return ret;
    };
  
  
  
  
  
  
  
    /**
     * @param {string|null=} returnType
     * @param {Array=} argTypes
     * @param {Array=} args
     * @param {Object=} opts
     */
  var ccall = (ident, returnType, argTypes, args, opts) => {
      // For fast lookup of conversion functions
      var toC = {
        'string': (str) => {
          var ret = 0;
          if (str !== null && str !== undefined && str !== 0) { // null string
            ret = stringToUTF8OnStack(str);
          }
          return ret;
        },
        'array': (arr) => {
          var ret = stackAlloc(arr.length);
          writeArrayToMemory(arr, ret);
          return ret;
        }
      };
  
      function convertReturnValue(ret) {
        if (returnType === 'string') {
          return UTF8ToString(ret);
        }
        if (returnType === 'boolean') return Boolean(ret);
        return ret;
      }
  
      var func = getCFunc(ident);
      var cArgs = [];
      var stack = 0;
      assert(returnType !== 'array', 'Return type should not be "array".');
      if (args) {
        for (var i = 0; i < args.length; i++) {
          var converter = toC[argTypes[i]];
          if (converter) {
            if (stack === 0) stack = stackSave();
            cArgs[i] = converter(args[i]);
          } else {
            cArgs[i] = args[i];
          }
        }
      }
      // Data for a previous async operation that was in flight before us.
      var previousAsync = Asyncify.currData;
      var ret = func(...cArgs);
      function onDone(ret) {
        runtimeKeepalivePop();
        if (stack !== 0) stackRestore(stack);
        return convertReturnValue(ret);
      }
    var asyncMode = opts?.async;
  
      // Keep the runtime alive through all calls. Note that this call might not be
      // async, but for simplicity we push and pop in all calls.
      runtimeKeepalivePush();
      if (Asyncify.currData != previousAsync) {
        // A change in async operation happened. If there was already an async
        // operation in flight before us, that is an error: we should not start
        // another async operation while one is active, and we should not stop one
        // either. The only valid combination is to have no change in the async
        // data (so we either had one in flight and left it alone, or we didn't have
        // one), or to have nothing in flight and to start one.
        assert(!(previousAsync && Asyncify.currData), 'We cannot start an async operation when one is already flight');
        assert(!(previousAsync && !Asyncify.currData), 'We cannot stop an async operation in flight');
        // This is a new async operation. The wasm is paused and has unwound its stack.
        // We need to return a Promise that resolves the return value
        // once the stack is rewound and execution finishes.
        assert(asyncMode, 'The call to ' + ident + ' is running asynchronously. If this was intended, add the async option to the ccall/cwrap call.');
        return Asyncify.whenDone().then(onDone);
      }
  
      ret = onDone(ret);
      // If this is an async ccall, ensure we return a promise
      if (asyncMode) return Promise.resolve(ret);
      return ret;
    };

  
    /**
     * @param {string=} returnType
     * @param {Array=} argTypes
     * @param {Object=} opts
     */
  var cwrap = (ident, returnType, argTypes, opts) => {
      return (...args) => ccall(ident, returnType, argTypes, args, opts);
    };






  var wasmTableMirror = [];
  
  
  var getWasmTableEntry = (funcPtr) => {
      var func = wasmTableMirror[funcPtr];
      if (!func) {
        /** @suppress {checkTypes} */
        wasmTableMirror[funcPtr] = func = wasmTable.get(funcPtr);
      }
      /** @suppress {checkTypes} */
      assert(wasmTable.get(funcPtr) == func, 'JavaScript-side Wasm function table mirror is out of date!');
      return func;
    };
  
  var updateTableMap = (offset, count) => {
      if (functionsInTableMap) {
        for (var i = offset; i < offset + count; i++) {
          var item = getWasmTableEntry(i);
          // Ignore null values.
          if (item) {
            functionsInTableMap.set(item, i);
          }
        }
      }
    };
  
  var functionsInTableMap;
  
  var getFunctionAddress = (func) => {
      // First, create the map if this is the first use.
      if (!functionsInTableMap) {
        functionsInTableMap = new WeakMap();
        updateTableMap(0, wasmTable.length);
      }
      return functionsInTableMap.get(func) || 0;
    };
  
  
  var freeTableIndexes = [];
  
  var getEmptyTableSlot = () => {
      // Reuse a free index if there is one, otherwise grow.
      if (freeTableIndexes.length) {
        return freeTableIndexes.pop();
      }
      try {
        // Grow the table
        return wasmTable['grow'](1);
      } catch (err) {
        if (!(err instanceof RangeError)) {
          throw err;
        }
        abort('Unable to grow wasm table. Set ALLOW_TABLE_GROWTH.');
      }
    };
  
  
  var setWasmTableEntry = (idx, func) => {
      /** @suppress {checkTypes} */
      wasmTable.set(idx, func);
      // With ABORT_ON_WASM_EXCEPTIONS wasmTable.get is overridden to return wrapped
      // functions so we need to call it here to retrieve the potential wrapper correctly
      // instead of just storing 'func' directly into wasmTableMirror
      /** @suppress {checkTypes} */
      wasmTableMirror[idx] = wasmTable.get(idx);
    };
  
  var uleb128EncodeWithLen = (arr) => {
      const n = arr.length;
      assert(n < 16384);
      // Note: this LEB128 length encoding produces extra byte for n < 128,
      // but we don't care as it's only used in a temporary representation.
      return [(n % 128) | 128, n >> 7, ...arr];
    };
  
  
  var wasmTypeCodes = {
      'i': 0x7f, // i32
      'p': 0x7f, // i32
      'j': 0x7e, // i64
      'f': 0x7d, // f32
      'd': 0x7c, // f64
      'e': 0x6f, // externref
    };
  var generateTypePack = (types) => uleb128EncodeWithLen(Array.from(types, (type) => {
      var code = wasmTypeCodes[type];
      assert(code, `invalid signature char: ${type}`);
      return code;
    }));
  var convertJsFunctionToWasm = (func, sig) => {
  
      // Rest of the module is static
      var bytes = Uint8Array.of(
        0x00, 0x61, 0x73, 0x6d, // magic ("\0asm")
        0x01, 0x00, 0x00, 0x00, // version: 1
        0x01, // Type section code
          // The module is static, with the exception of the type section, which is
          // generated based on the signature passed in.
          ...uleb128EncodeWithLen([
            0x01, // count: 1
            0x60 /* form: func */,
            // param types
            ...generateTypePack(sig.slice(1)),
            // return types (for now only supporting [] if `void` and single [T] otherwise)
            ...generateTypePack(sig[0] === 'v' ? '' : sig[0])
          ]),
        // The rest of the module is static
        0x02, 0x07, // import section
          // (import "e" "f" (func 0 (type 0)))
          0x01, 0x01, 0x65, 0x01, 0x66, 0x00, 0x00,
        0x07, 0x05, // export section
          // (export "f" (func 0 (type 0)))
          0x01, 0x01, 0x66, 0x00, 0x00,
      );
  
      // We can compile this wasm module synchronously because it is very small.
      // This accepts an import (at "e.f"), that it reroutes to an export (at "f")
      var module = new WebAssembly.Module(bytes);
      var instance = new WebAssembly.Instance(module, { 'e': { 'f': func } });
      var wrappedFunc = instance.exports['f'];
      return wrappedFunc;
    };
  /** @param {string=} sig */
  var addFunction = (func, sig) => {
      assert(typeof func != 'undefined');
      // Check if the function is already in the table, to ensure each function
      // gets a unique index.
      var rtn = getFunctionAddress(func);
      if (rtn) {
        return rtn;
      }
  
      // It's not in the table, add it now.
  
      var ret = getEmptyTableSlot();
  
      // Set the new value.
      try {
        // Attempting to call this with JS function will cause of table.set() to fail
        setWasmTableEntry(ret, func);
      } catch (err) {
        if (!(err instanceof TypeError)) {
          throw err;
        }
        assert(typeof sig != 'undefined', 'Missing signature argument to addFunction: ' + func);
        var wrapped = convertJsFunctionToWasm(func, sig);
        setWasmTableEntry(ret, wrapped);
      }
  
      functionsInTableMap.set(func, ret);
  
      return ret;
    };

  
  
  
  
  var removeFunction = (index) => {
      functionsInTableMap.delete(getWasmTableEntry(index));
      setWasmTableEntry(index, null);
      freeTableIndexes.push(index);
    };
// End JS library code

// include: postlibrary.js
// This file is included after the automatically-generated JS library code
// but before the wasm module is created.

{

  // Begin ATMODULES hooks
  if (Module['noExitRuntime']) noExitRuntime = Module['noExitRuntime'];
if (Module['print']) out = Module['print'];
if (Module['printErr']) err = Module['printErr'];
if (Module['wasmBinary']) wasmBinary = Module['wasmBinary'];

Module['FS_createDataFile'] = FS.createDataFile;
Module['FS_createPreloadedFile'] = FS.createPreloadedFile;

  // End ATMODULES hooks

  checkIncomingModuleAPI();

  if (Module['arguments']) arguments_ = Module['arguments'];
  if (Module['thisProgram']) thisProgram = Module['thisProgram'];

  // Assertions on removed incoming Module JS APIs.
  assert(typeof Module['memoryInitializerPrefixURL'] == 'undefined', 'Module.memoryInitializerPrefixURL option was removed, use Module.locateFile instead');
  assert(typeof Module['pthreadMainPrefixURL'] == 'undefined', 'Module.pthreadMainPrefixURL option was removed, use Module.locateFile instead');
  assert(typeof Module['cdInitializerPrefixURL'] == 'undefined', 'Module.cdInitializerPrefixURL option was removed, use Module.locateFile instead');
  assert(typeof Module['filePackagePrefixURL'] == 'undefined', 'Module.filePackagePrefixURL option was removed, use Module.locateFile instead');
  assert(typeof Module['read'] == 'undefined', 'Module.read option was removed');
  assert(typeof Module['readAsync'] == 'undefined', 'Module.readAsync option was removed (modify readAsync in JS)');
  assert(typeof Module['readBinary'] == 'undefined', 'Module.readBinary option was removed (modify readBinary in JS)');
  assert(typeof Module['setWindowTitle'] == 'undefined', 'Module.setWindowTitle option was removed (modify emscripten_set_window_title in JS)');
  assert(typeof Module['TOTAL_MEMORY'] == 'undefined', 'Module.TOTAL_MEMORY has been renamed Module.INITIAL_MEMORY');
  assert(typeof Module['ENVIRONMENT'] == 'undefined', 'Module.ENVIRONMENT has been deprecated. To force the environment, use the ENVIRONMENT compile-time option (for example, -sENVIRONMENT=web or -sENVIRONMENT=node)');
  assert(typeof Module['STACK_SIZE'] == 'undefined', 'STACK_SIZE can no longer be set at runtime.  Use -sSTACK_SIZE at link time')
  // If memory is defined in wasm, the user can't provide it, or set INITIAL_MEMORY
  assert(typeof Module['wasmMemory'] == 'undefined', 'Use of `wasmMemory` detected.  Use -sIMPORTED_MEMORY to define wasmMemory externally');
  assert(typeof Module['INITIAL_MEMORY'] == 'undefined', 'Detected runtime INITIAL_MEMORY setting.  Use -sIMPORTED_MEMORY to define wasmMemory dynamically');

  if (Module['preInit']) {
    if (typeof Module['preInit'] == 'function') Module['preInit'] = [Module['preInit']];
    while (Module['preInit'].length > 0) {
      Module['preInit'].shift()();
    }
  }
  consumedModuleProp('preInit');
}

// Begin runtime exports
  Module['ccall'] = ccall;
  Module['cwrap'] = cwrap;
  Module['addFunction'] = addFunction;
  Module['removeFunction'] = removeFunction;
  Module['setValue'] = setValue;
  Module['getValue'] = getValue;
  Module['UTF8ToString'] = UTF8ToString;
  Module['stringToUTF8'] = stringToUTF8;
  Module['lengthBytesUTF8'] = lengthBytesUTF8;
  var missingLibrarySymbols = [
  'writeI53ToI64',
  'writeI53ToI64Clamped',
  'writeI53ToI64Signaling',
  'writeI53ToU64Clamped',
  'writeI53ToU64Signaling',
  'readI53FromI64',
  'readI53FromU64',
  'convertI32PairToI53',
  'convertI32PairToI53Checked',
  'convertU32PairToI53',
  'getTempRet0',
  'setTempRet0',
  'zeroMemory',
  'withStackSave',
  'strError',
  'inetPton4',
  'inetNtop4',
  'inetPton6',
  'inetNtop6',
  'readSockaddr',
  'writeSockaddr',
  'readEmAsmArgs',
  'jstoi_q',
  'autoResumeAudioContext',
  'getDynCaller',
  'asyncLoad',
  'asmjsMangle',
  'mmapAlloc',
  'HandleAllocator',
  'getUniqueRunDependency',
  'addRunDependency',
  'removeRunDependency',
  'addOnInit',
  'addOnPostCtor',
  'addOnPreMain',
  'addOnExit',
  'STACK_SIZE',
  'STACK_ALIGN',
  'POINTER_SIZE',
  'ASSERTIONS',
  'intArrayFromString',
  'intArrayToString',
  'AsciiToString',
  'stringToAscii',
  'UTF16ToString',
  'stringToUTF16',
  'lengthBytesUTF16',
  'UTF32ToString',
  'stringToUTF32',
  'lengthBytesUTF32',
  'stringToNewUTF8',
  'registerKeyEventCallback',
  'maybeCStringToJsString',
  'findEventTarget',
  'getBoundingClientRect',
  'fillMouseEventData',
  'registerMouseEventCallback',
  'registerWheelEventCallback',
  'registerUiEventCallback',
  'registerFocusEventCallback',
  'fillDeviceOrientationEventData',
  'registerDeviceOrientationEventCallback',
  'fillDeviceMotionEventData',
  'registerDeviceMotionEventCallback',
  'screenOrientation',
  'fillOrientationChangeEventData',
  'registerOrientationChangeEventCallback',
  'fillFullscreenChangeEventData',
  'registerFullscreenChangeEventCallback',
  'JSEvents_requestFullscreen',
  'JSEvents_resizeCanvasForFullscreen',
  'registerRestoreOldStyle',
  'hideEverythingExceptGivenElement',
  'restoreHiddenElements',
  'setLetterbox',
  'softFullscreenResizeWebGLRenderTarget',
  'doRequestFullscreen',
  'fillPointerlockChangeEventData',
  'registerPointerlockChangeEventCallback',
  'registerPointerlockErrorEventCallback',
  'requestPointerLock',
  'fillVisibilityChangeEventData',
  'registerVisibilityChangeEventCallback',
  'registerTouchEventCallback',
  'fillGamepadEventData',
  'registerGamepadEventCallback',
  'registerBeforeUnloadEventCallback',
  'fillBatteryEventData',
  'registerBatteryEventCallback',
  'setCanvasElementSize',
  'getCanvasElementSize',
  'jsStackTrace',
  'getCallstack',
  'convertPCtoSourceLocation',
  'wasiRightsToMuslOFlags',
  'wasiOFlagsToMuslOFlags',
  'safeSetTimeout',
  'setImmediateWrapped',
  'safeRequestAnimationFrame',
  'clearImmediateWrapped',
  'registerPostMainLoop',
  'registerPreMainLoop',
  'getPromise',
  'makePromise',
  'idsToPromises',
  'makePromiseCallback',
  'ExceptionInfo',
  'findMatchingCatch',
  'Browser_asyncPrepareDataCounter',
  'isLeapYear',
  'ydayFromDate',
  'arraySum',
  'addDays',
  'getSocketFromFD',
  'getSocketAddress',
  'heapObjectForWebGLType',
  'toTypedArrayIndex',
  'webgl_enable_ANGLE_instanced_arrays',
  'webgl_enable_OES_vertex_array_object',
  'webgl_enable_WEBGL_draw_buffers',
  'webgl_enable_WEBGL_multi_draw',
  'webgl_enable_EXT_polygon_offset_clamp',
  'webgl_enable_EXT_clip_control',
  'webgl_enable_WEBGL_polygon_mode',
  'emscriptenWebGLGet',
  'computeUnpackAlignedImageSize',
  'colorChannelsInGlTextureFormat',
  'emscriptenWebGLGetTexPixelData',
  'emscriptenWebGLGetUniform',
  'webglGetUniformLocation',
  'webglPrepareUniformLocationsBeforeFirstUse',
  'webglGetLeftBracePos',
  'emscriptenWebGLGetVertexAttrib',
  '__glGetActiveAttribOrUniform',
  'writeGLArray',
  'registerWebGlEventCallback',
  'ALLOC_NORMAL',
  'ALLOC_STACK',
  'allocate',
  'writeStringToMemory',
  'writeAsciiToMemory',
  'allocateUTF8',
  'allocateUTF8OnStack',
  'demangle',
  'stackTrace',
  'getNativeTypeSize',
];
missingLibrarySymbols.forEach(missingLibrarySymbol)

  var unexportedSymbols = [
  'run',
  'out',
  'err',
  'callMain',
  'abort',
  'wasmExports',
  'HEAP16',
  'HEAPU16',
  'writeStackCookie',
  'checkStackCookie',
  'INT53_MAX',
  'INT53_MIN',
  'bigintToI53Checked',
  'stackSave',
  'stackRestore',
  'stackAlloc',
  'createNamedFunction',
  'ptrToString',
  'exitJS',
  'getHeapMax',
  'growMemory',
  'ENV',
  'ERRNO_CODES',
  'DNS',
  'Protocols',
  'Sockets',
  'timers',
  'warnOnce',
  'readEmAsmArgsArray',
  'getExecutableName',
  'dynCallLegacy',
  'dynCall',
  'handleException',
  'keepRuntimeAlive',
  'runtimeKeepalivePush',
  'runtimeKeepalivePop',
  'callUserCallback',
  'maybeExit',
  'alignMemory',
  'wasmTable',
  'wasmMemory',
  'noExitRuntime',
  'addOnPreRun',
  'addOnPostRun',
  'convertJsFunctionToWasm',
  'freeTableIndexes',
  'functionsInTableMap',
  'getEmptyTableSlot',
  'updateTableMap',
  'getFunctionAddress',
  'PATH',
  'PATH_FS',
  'UTF8Decoder',
  'UTF8ArrayToString',
  'stringToUTF8Array',
  'UTF16Decoder',
  'stringToUTF8OnStack',
  'writeArrayToMemory',
  'JSEvents',
  'specialHTMLTargets',
  'findCanvasEventTarget',
  'currentFullscreenStrategy',
  'restoreOldWindowedStyle',
  'UNWIND_CACHE',
  'ExitStatus',
  'getEnvStrings',
  'checkWasiClock',
  'flush_NO_FILESYSTEM',
  'initRandomFill',
  'randomFill',
  'emSetImmediate',
  'emClearImmediate_deps',
  'emClearImmediate',
  'promiseMap',
  'uncaughtExceptionCount',
  'exceptionLast',
  'exceptionCaught',
  'Browser',
  'requestFullscreen',
  'requestFullScreen',
  'setCanvasSize',
  'getUserMedia',
  'createContext',
  'getPreloadedImageData__data',
  'wget',
  'MONTH_DAYS_REGULAR',
  'MONTH_DAYS_LEAP',
  'MONTH_DAYS_REGULAR_CUMULATIVE',
  'MONTH_DAYS_LEAP_CUMULATIVE',
  'SYSCALLS',
  'tempFixedLengthArray',
  'miniTempWebGLFloatBuffers',
  'miniTempWebGLIntBuffers',
  'GL',
  'AL',
  'GLUT',
  'EGL',
  'GLEW',
  'IDBStore',
  'runAndAbortIfError',
  'Asyncify',
  'Fibers',
  'SDL',
  'SDL_gfx',
  'print',
  'printErr',
  'jstoi_s',
];
unexportedSymbols.forEach(unexportedRuntimeSymbol);

  // End runtime exports
  // Begin JS library exports
  // End JS library exports

// end include: postlibrary.js

function checkIncomingModuleAPI() {
  ignoredModuleProp('fetchSettings');
}
function moonlab_webgpu_runtime_available() { try { if (typeof navigator === 'undefined' || !navigator.gpu) { return 0; } if (typeof self !== 'undefined' && self.isSecureContext === false) { return 0; } return 1; } catch (err) { return 0; } }
function moonlab_webgpu_native_dispatch_supported() { try { if (typeof navigator === 'undefined' || !navigator.gpu) { return 0; } if (typeof Deno !== 'undefined' && Deno.env && typeof Deno.env.get === 'function') { try { if (Deno.env.get('MOONLAB_WEBGPU_ENABLE_DENO_NATIVE') !== '1') { return 0; } if (Deno.env.get('MOONLAB_WEBGPU_DISABLE_DENO_NATIVE') === '1') { return 0; } } catch (_err) { return 0; } } return 1; } catch (err) { return 0; } }
function moonlab_webgpu_tn_native_dispatch_supported() { try { if (!moonlab_webgpu_native_dispatch_supported()) { return 0; } if (typeof Deno !== 'undefined' && Deno.env && typeof Deno.env.get === 'function') { try { if (Deno.env.get('MOONLAB_WEBGPU_ENABLE_DENO_NATIVE_TN') !== '1') { return 0; } if (Deno.env.get('MOONLAB_WEBGPU_DISABLE_DENO_NATIVE_TN') === '1') { return 0; } } catch (_err) { return 0; } } return 1; } catch (err) { return 0; } }
function moonlab_webgpu_init_async() { return (async () => { try { if (typeof navigator === 'undefined' || !navigator.gpu) { return 0; } const state = Module.__moonlabWebGPU || (Module.__moonlabWebGPU = {}); if (state.device && state.hadamardPipeline && state.pauliXPipeline && state.pauliZPipeline && state.cnotPipeline && state.rzPipeline && state.czPipeline && state.swapPipeline && state.probabilitiesPipeline && state.mpsApplyGateThetaPipeline && state.mpsExpectationZCanonicalPipeline) { return 1; } if (!state.initPromise) { state.initPromise = (async () => { const adapter = await navigator.gpu.requestAdapter(); if (!adapter) { state.lastInitError = 'navigator.gpu.requestAdapter() returned null'; return 0; } const device = await adapter.requestDevice(); const shaderCode = ` struct HadamardParams { qubit: u32, state_dim: u32, _pad0: u32, _pad1: u32, }; @group(0) @binding(0) var<storage, read> hadamard_src: array<vec2<f32>>; @group(0) @binding(1) var<storage, read_write> hadamard_dst: array<vec2<f32>>; @group(0) @binding(2) var<uniform> hadamard_params: HadamardParams; @compute @workgroup_size(256) fn hadamard_kernel(@builtin(global_invocation_id) gid: vec3<u32>) { let pair_index = gid.x; let pair_count = hadamard_params.state_dim / 2u; if (pair_index >= pair_count) { return; } let stride = 1u << hadamard_params.qubit; let i0 = (pair_index / stride) * (2u * stride) + (pair_index % stride); let i1 = i0 + stride; let v0 = hadamard_src[i0]; let v1 = hadamard_src[i1]; let inv_sqrt2 = 0.7071067811865476; hadamard_dst[i0] = (v0 + v1) * inv_sqrt2; hadamard_dst[i1] = (v0 - v1) * inv_sqrt2; } struct PauliXParams { qubit: u32, state_dim: u32, _pad0: u32, _pad1: u32, }; @group(0) @binding(0) var<storage, read> pauli_x_src: array<vec2<f32>>; @group(0) @binding(1) var<storage, read_write> pauli_x_dst: array<vec2<f32>>; @group(0) @binding(2) var<uniform> pauli_x_params: PauliXParams; @compute @workgroup_size(256) fn pauli_x_kernel(@builtin(global_invocation_id) gid: vec3<u32>) { let pair_index = gid.x; let pair_count = pauli_x_params.state_dim / 2u; if (pair_index >= pair_count) { return; } let stride = 1u << pauli_x_params.qubit; let i0 = (pair_index / stride) * (2u * stride) + (pair_index % stride); let i1 = i0 + stride; pauli_x_dst[i0] = pauli_x_src[i1]; pauli_x_dst[i1] = pauli_x_src[i0]; } struct PauliZParams { qubit: u32, state_dim: u32, _pad0: u32, _pad1: u32, }; @group(0) @binding(0) var<storage, read> pauli_z_src: array<vec2<f32>>; @group(0) @binding(1) var<storage, read_write> pauli_z_dst: array<vec2<f32>>; @group(0) @binding(2) var<uniform> pauli_z_params: PauliZParams; @compute @workgroup_size(256) fn pauli_z_kernel(@builtin(global_invocation_id) gid: vec3<u32>) { let i = gid.x; if (i >= pauli_z_params.state_dim) { return; } var v = pauli_z_src[i]; if ((i & (1u << pauli_z_params.qubit)) != 0u) { v = -v; } pauli_z_dst[i] = v; } struct PhaseRzParams { qubit: u32, state_dim: u32, cos_half: f32, sin_half: f32, }; @group(0) @binding(0) var<storage, read> rz_src: array<vec2<f32>>; @group(0) @binding(1) var<storage, read_write> rz_dst: array<vec2<f32>>; @group(0) @binding(2) var<uniform> rz_params: PhaseRzParams; @compute @workgroup_size(256) fn rz_kernel(@builtin(global_invocation_id) gid: vec3<u32>) { let i = gid.x; if (i >= rz_params.state_dim) { return; } let v = rz_src[i]; let bit = (i & (1u << rz_params.qubit)) != 0u; let s = select(-1.0, 1.0, bit); let c = rz_params.cos_half; let ssin = s * rz_params.sin_half; rz_dst[i] = vec2<f32>( c * v.x - ssin * v.y, c * v.y + ssin * v.x ); } struct SwapParams { qubit_a: u32, qubit_b: u32, state_dim: u32, _pad0: u32, }; @group(0) @binding(0) var<storage, read> swap_src: array<vec2<f32>>; @group(0) @binding(1) var<storage, read_write> swap_dst: array<vec2<f32>>; @group(0) @binding(2) var<uniform> swap_params: SwapParams; @compute @workgroup_size(256) fn swap_kernel(@builtin(global_invocation_id) gid: vec3<u32>) { let i = gid.x; if (i >= swap_params.state_dim) { return; } let bit_a = (i >> swap_params.qubit_a) & 1u; let bit_b = (i >> swap_params.qubit_b) & 1u; if (bit_a == bit_b) { swap_dst[i] = swap_src[i]; return; } let j = i ^ (1u << swap_params.qubit_a) ^ (1u << swap_params.qubit_b); swap_dst[i] = swap_src[j]; } struct CzParams { control: u32, target_qubit: u32, state_dim: u32, _pad0: u32, }; @group(0) @binding(0) var<storage, read> cz_src: array<vec2<f32>>; @group(0) @binding(1) var<storage, read_write> cz_dst: array<vec2<f32>>; @group(0) @binding(2) var<uniform> cz_params: CzParams; @compute @workgroup_size(256) fn cz_kernel(@builtin(global_invocation_id) gid: vec3<u32>) { let i = gid.x; if (i >= cz_params.state_dim) { return; } let bit_c = (i >> cz_params.control) & 1u; let bit_t = (i >> cz_params.target_qubit) & 1u; var v = cz_src[i]; if (bit_c == 1u && bit_t == 1u) { v = -v; } cz_dst[i] = v; } struct CnotParams { control: u32, target_qubit: u32, state_dim: u32, _pad0: u32, }; @group(0) @binding(0) var<storage, read> cnot_src: array<vec2<f32>>; @group(0) @binding(1) var<storage, read_write> cnot_dst: array<vec2<f32>>; @group(0) @binding(2) var<uniform> cnot_params: CnotParams; @compute @workgroup_size(256) fn cnot_kernel(@builtin(global_invocation_id) gid: vec3<u32>) { let pair_index = gid.x; let pair_count = cnot_params.state_dim / 2u; if (pair_index >= pair_count) { return; } let target_stride = 1u << cnot_params.target_qubit; let i0 = (pair_index / target_stride) * (2u * target_stride) + (pair_index % target_stride); let i1 = i0 + target_stride; if ((i0 & (1u << cnot_params.control)) != 0u) { cnot_dst[i0] = cnot_src[i1]; cnot_dst[i1] = cnot_src[i0]; } else { cnot_dst[i0] = cnot_src[i0]; cnot_dst[i1] = cnot_src[i1]; } } struct ProbabilityParams { state_dim: u32, _pad0: u32, _pad1: u32, _pad2: u32, }; @group(0) @binding(0) var<storage, read> prob_src: array<vec2<f32>>; @group(0) @binding(1) var<storage, read_write> prob_dst: array<vec2<f32>>; @group(0) @binding(2) var<uniform> prob_params: ProbabilityParams; @compute @workgroup_size(256) fn probabilities_kernel(@builtin(global_invocation_id) gid: vec3<u32>) { let i = gid.x; if (i >= prob_params.state_dim) { return; } let amp = prob_src[i]; prob_dst[i] = vec2<f32>(dot(amp, amp), 0.0); } fn complex_mul(a: vec2<f32>, b: vec2<f32>) -> vec2<f32> { return vec2<f32>( a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x ); } struct MpsGateParams { chi_l: u32, chi_r: u32, _pad0: u32, _pad1: u32, }; @group(0) @binding(0) var<storage, read> mps_theta_src: array<vec2<f32>>; @group(0) @binding(1) var<storage, read_write> mps_theta_dst: array<vec2<f32>>; @group(0) @binding(2) var<storage, read> mps_gate: array<vec2<f32>>; @group(0) @binding(3) var<uniform> mps_gate_params: MpsGateParams; @compute @workgroup_size(256) fn mps_apply_gate_theta_kernel(@builtin(global_invocation_id) gid: vec3<u32>) { let pair = gid.x; let total_pairs = mps_gate_params.chi_l * mps_gate_params.chi_r; if (pair >= total_pairs) { return; } let base = pair * 4u; let t0 = mps_theta_src[base + 0u]; let t1 = mps_theta_src[base + 1u]; let t2 = mps_theta_src[base + 2u]; let t3 = mps_theta_src[base + 3u]; let g00 = mps_gate[0u]; let g01 = mps_gate[1u]; let g02 = mps_gate[2u]; let g03 = mps_gate[3u]; let g10 = mps_gate[4u]; let g11 = mps_gate[5u]; let g12 = mps_gate[6u]; let g13 = mps_gate[7u]; let g20 = mps_gate[8u]; let g21 = mps_gate[9u]; let g22 = mps_gate[10u]; let g23 = mps_gate[11u]; let g30 = mps_gate[12u]; let g31 = mps_gate[13u]; let g32 = mps_gate[14u]; let g33 = mps_gate[15u]; mps_theta_dst[base + 0u] = complex_mul(g00, t0) + complex_mul(g01, t1) + complex_mul(g02, t2) + complex_mul(g03, t3); mps_theta_dst[base + 1u] = complex_mul(g10, t0) + complex_mul(g11, t1) + complex_mul(g12, t2) + complex_mul(g13, t3); mps_theta_dst[base + 2u] = complex_mul(g20, t0) + complex_mul(g21, t1) + complex_mul(g22, t2) + complex_mul(g23, t3); mps_theta_dst[base + 3u] = complex_mul(g30, t0) + complex_mul(g31, t1) + complex_mul(g32, t2) + complex_mul(g33, t3); } struct MpsExpectationParams { chi_l: u32, chi_r: u32, _pad0: u32, _pad1: u32, }; @group(0) @binding(0) var<storage, read> mps_tensor: array<vec2<f32>>; @group(0) @binding(1) var<storage, read_write> mps_pair_probs: array<vec2<f32>>; @group(0) @binding(2) var<uniform> mps_expect_params: MpsExpectationParams; @compute @workgroup_size(256) fn mps_expectation_z_canonical_kernel(@builtin(global_invocation_id) gid: vec3<u32>) { let pair = gid.x; let total_pairs = mps_expect_params.chi_l * mps_expect_params.chi_r; if (pair >= total_pairs) { return; } let base = pair * 2u; let a0 = mps_tensor[base + 0u]; let a1 = mps_tensor[base + 1u]; let p0 = dot(a0, a0); let p1 = dot(a1, a1); mps_pair_probs[pair] = vec2<f32>(p0, p1); } `; const shaderModule = device.createShaderModule({ code: shaderCode }); const hadamardPipeline = device.createComputePipeline({ layout: 'auto', compute: { module: shaderModule, entryPoint: 'hadamard_kernel', }, }); const pauliXPipeline = device.createComputePipeline({ layout: 'auto', compute: { module: shaderModule, entryPoint: 'pauli_x_kernel', }, }); const pauliZPipeline = device.createComputePipeline({ layout: 'auto', compute: { module: shaderModule, entryPoint: 'pauli_z_kernel', }, }); const cnotPipeline = device.createComputePipeline({ layout: 'auto', compute: { module: shaderModule, entryPoint: 'cnot_kernel', }, }); const rzPipeline = device.createComputePipeline({ layout: 'auto', compute: { module: shaderModule, entryPoint: 'rz_kernel', }, }); const czPipeline = device.createComputePipeline({ layout: 'auto', compute: { module: shaderModule, entryPoint: 'cz_kernel', }, }); const swapPipeline = device.createComputePipeline({ layout: 'auto', compute: { module: shaderModule, entryPoint: 'swap_kernel', }, }); const probabilitiesPipeline = device.createComputePipeline({ layout: 'auto', compute: { module: shaderModule, entryPoint: 'probabilities_kernel', }, }); const mpsApplyGateThetaPipeline = device.createComputePipeline({ layout: 'auto', compute: { module: shaderModule, entryPoint: 'mps_apply_gate_theta_kernel', }, }); const mpsExpectationZCanonicalPipeline = device.createComputePipeline({ layout: 'auto', compute: { module: shaderModule, entryPoint: 'mps_expectation_z_canonical_kernel', }, }); state.adapter = adapter; state.device = device; state.hadamardPipeline = hadamardPipeline; state.pauliXPipeline = pauliXPipeline; state.pauliZPipeline = pauliZPipeline; state.cnotPipeline = cnotPipeline; state.rzPipeline = rzPipeline; state.czPipeline = czPipeline; state.swapPipeline = swapPipeline; state.probabilitiesPipeline = probabilitiesPipeline; state.mpsApplyGateThetaPipeline = mpsApplyGateThetaPipeline; state.mpsExpectationZCanonicalPipeline = mpsExpectationZCanonicalPipeline; state.workgroupSize = 256; return 1; })().catch((err) => { state.lastInitError = String((err && err.message) || err); return 0; }); } const ok = await state.initPromise; if (!ok) { state.initPromise = null; } return ok ? 1 : 0; } catch (err) { return 0; } })(); }
function __asyncjs__moonlab_webgpu_hadamard_dispatch_async(amplitudes_ptr,qubit_index,state_dim) { return Asyncify.handleAsync(async () => { try { const initialized = await moonlab_webgpu_init_async(); if (!initialized) { return 0; } const state = Module.__moonlabWebGPU; const device = state.device; const n = state_dim >>> 0; const valueCount = n * 2; const heapOffset = amplitudes_ptr >>> 3; const amplitudesF32 = new Float32Array(valueCount); for (let i = 0; i < valueCount; i++) { amplitudesF32[i] = HEAPF64[heapOffset + i]; } const amplitudesBytes = amplitudesF32.byteLength; const src = device.createBuffer({ size: amplitudesBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, }); const dst = device.createBuffer({ size: amplitudesBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC, }); const readback = device.createBuffer({ size: amplitudesBytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ, }); const params = new Uint32Array([qubit_index >>> 0, n, 0, 0]); const paramsBuf = device.createBuffer({ size: params.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, }); device.queue.writeBuffer(src, 0, amplitudesF32.buffer, amplitudesF32.byteOffset, amplitudesF32.byteLength); device.queue.writeBuffer(paramsBuf, 0, params.buffer, params.byteOffset, params.byteLength); const bindGroup = device.createBindGroup({ layout: state.hadamardPipeline.getBindGroupLayout(0), entries: [ { binding: 0, resource: { buffer: src } }, { binding: 1, resource: { buffer: dst } }, { binding: 2, resource: { buffer: paramsBuf } }, ], }); const encoder = device.createCommandEncoder(); const pass = encoder.beginComputePass(); pass.setPipeline(state.hadamardPipeline); pass.setBindGroup(0, bindGroup); const pairs = n >>> 1; const workgroups = Math.max(1, Math.ceil(pairs / state.workgroupSize)); pass.dispatchWorkgroups(workgroups); pass.end(); encoder.copyBufferToBuffer(dst, 0, readback, 0, amplitudesBytes); device.queue.submit([encoder.finish()]); await readback.mapAsync(GPUMapMode.READ); const mapped = readback.getMappedRange(); const resultF32 = new Float32Array(mapped.slice(0)); readback.unmap(); for (let i = 0; i < valueCount; i++) { HEAPF64[heapOffset + i] = resultF32[i]; } if (typeof src.destroy === 'function') src.destroy(); if (typeof dst.destroy === 'function') dst.destroy(); if (typeof readback.destroy === 'function') readback.destroy(); if (typeof paramsBuf.destroy === 'function') paramsBuf.destroy(); Module.__moonlabWebGPU.nativeDispatches = (Module.__moonlabWebGPU.nativeDispatches || 0) + 1; return 1; } catch (err) { const state = Module.__moonlabWebGPU || (Module.__moonlabWebGPU = {}); state.lastDispatchError = String((err && err.message) || err); return 0; } }); }
function __asyncjs__moonlab_webgpu_pauli_x_dispatch_async(amplitudes_ptr,qubit_index,state_dim) { return Asyncify.handleAsync(async () => { try { const initialized = await moonlab_webgpu_init_async(); if (!initialized) { return 0; } const state = Module.__moonlabWebGPU; const device = state.device; const n = state_dim >>> 0; const valueCount = n * 2; const heapOffset = amplitudes_ptr >>> 3; const amplitudesF32 = new Float32Array(valueCount); for (let i = 0; i < valueCount; i++) { amplitudesF32[i] = HEAPF64[heapOffset + i]; } const amplitudesBytes = amplitudesF32.byteLength; const src = device.createBuffer({ size: amplitudesBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, }); const dst = device.createBuffer({ size: amplitudesBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC, }); const readback = device.createBuffer({ size: amplitudesBytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ, }); const params = new Uint32Array([qubit_index >>> 0, n, 0, 0]); const paramsBuf = device.createBuffer({ size: params.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, }); device.queue.writeBuffer(src, 0, amplitudesF32.buffer, amplitudesF32.byteOffset, amplitudesF32.byteLength); device.queue.writeBuffer(paramsBuf, 0, params.buffer, params.byteOffset, params.byteLength); const bindGroup = device.createBindGroup({ layout: state.pauliXPipeline.getBindGroupLayout(0), entries: [ { binding: 0, resource: { buffer: src } }, { binding: 1, resource: { buffer: dst } }, { binding: 2, resource: { buffer: paramsBuf } }, ], }); const encoder = device.createCommandEncoder(); const pass = encoder.beginComputePass(); pass.setPipeline(state.pauliXPipeline); pass.setBindGroup(0, bindGroup); const pairs = n >>> 1; const workgroups = Math.max(1, Math.ceil(pairs / state.workgroupSize)); pass.dispatchWorkgroups(workgroups); pass.end(); encoder.copyBufferToBuffer(dst, 0, readback, 0, amplitudesBytes); device.queue.submit([encoder.finish()]); await readback.mapAsync(GPUMapMode.READ); const mapped = readback.getMappedRange(); const resultF32 = new Float32Array(mapped.slice(0)); readback.unmap(); for (let i = 0; i < valueCount; i++) { HEAPF64[heapOffset + i] = resultF32[i]; } if (typeof src.destroy === 'function') src.destroy(); if (typeof dst.destroy === 'function') dst.destroy(); if (typeof readback.destroy === 'function') readback.destroy(); if (typeof paramsBuf.destroy === 'function') paramsBuf.destroy(); Module.__moonlabWebGPU.nativeDispatches = (Module.__moonlabWebGPU.nativeDispatches || 0) + 1; return 1; } catch (err) { const state = Module.__moonlabWebGPU || (Module.__moonlabWebGPU = {}); state.lastDispatchError = String((err && err.message) || err); return 0; } }); }
function __asyncjs__moonlab_webgpu_pauli_z_dispatch_async(amplitudes_ptr,qubit_index,state_dim) { return Asyncify.handleAsync(async () => { try { const initialized = await moonlab_webgpu_init_async(); if (!initialized) { return 0; } const state = Module.__moonlabWebGPU; const device = state.device; const n = state_dim >>> 0; const valueCount = n * 2; const heapOffset = amplitudes_ptr >>> 3; const amplitudesF32 = new Float32Array(valueCount); for (let i = 0; i < valueCount; i++) { amplitudesF32[i] = HEAPF64[heapOffset + i]; } const amplitudesBytes = amplitudesF32.byteLength; const src = device.createBuffer({ size: amplitudesBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, }); const dst = device.createBuffer({ size: amplitudesBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC, }); const readback = device.createBuffer({ size: amplitudesBytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ, }); const params = new Uint32Array([qubit_index >>> 0, n, 0, 0]); const paramsBuf = device.createBuffer({ size: params.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, }); device.queue.writeBuffer(src, 0, amplitudesF32.buffer, amplitudesF32.byteOffset, amplitudesF32.byteLength); device.queue.writeBuffer(paramsBuf, 0, params.buffer, params.byteOffset, params.byteLength); const bindGroup = device.createBindGroup({ layout: state.pauliZPipeline.getBindGroupLayout(0), entries: [ { binding: 0, resource: { buffer: src } }, { binding: 1, resource: { buffer: dst } }, { binding: 2, resource: { buffer: paramsBuf } }, ], }); const encoder = device.createCommandEncoder(); const pass = encoder.beginComputePass(); pass.setPipeline(state.pauliZPipeline); pass.setBindGroup(0, bindGroup); const workgroups = Math.max(1, Math.ceil(n / state.workgroupSize)); pass.dispatchWorkgroups(workgroups); pass.end(); encoder.copyBufferToBuffer(dst, 0, readback, 0, amplitudesBytes); device.queue.submit([encoder.finish()]); await readback.mapAsync(GPUMapMode.READ); const mapped = readback.getMappedRange(); const resultF32 = new Float32Array(mapped.slice(0)); readback.unmap(); for (let i = 0; i < valueCount; i++) { HEAPF64[heapOffset + i] = resultF32[i]; } if (typeof src.destroy === 'function') src.destroy(); if (typeof dst.destroy === 'function') dst.destroy(); if (typeof readback.destroy === 'function') readback.destroy(); if (typeof paramsBuf.destroy === 'function') paramsBuf.destroy(); Module.__moonlabWebGPU.nativeDispatches = (Module.__moonlabWebGPU.nativeDispatches || 0) + 1; return 1; } catch (err) { const state = Module.__moonlabWebGPU || (Module.__moonlabWebGPU = {}); state.lastDispatchError = String((err && err.message) || err); return 0; } }); }
function __asyncjs__moonlab_webgpu_cnot_dispatch_async(amplitudes_ptr,control,target,state_dim) { return Asyncify.handleAsync(async () => { try { const initialized = await moonlab_webgpu_init_async(); if (!initialized) { return 0; } const state = Module.__moonlabWebGPU; const device = state.device; const n = state_dim >>> 0; const valueCount = n * 2; const heapOffset = amplitudes_ptr >>> 3; const amplitudesF32 = new Float32Array(valueCount); for (let i = 0; i < valueCount; i++) { amplitudesF32[i] = HEAPF64[heapOffset + i]; } const amplitudesBytes = amplitudesF32.byteLength; const src = device.createBuffer({ size: amplitudesBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, }); const dst = device.createBuffer({ size: amplitudesBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC, }); const readback = device.createBuffer({ size: amplitudesBytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ, }); const params = new Uint32Array([control >>> 0, target >>> 0, n, 0]); const paramsBuf = device.createBuffer({ size: params.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, }); device.queue.writeBuffer(src, 0, amplitudesF32.buffer, amplitudesF32.byteOffset, amplitudesF32.byteLength); device.queue.writeBuffer(paramsBuf, 0, params.buffer, params.byteOffset, params.byteLength); const bindGroup = device.createBindGroup({ layout: state.cnotPipeline.getBindGroupLayout(0), entries: [ { binding: 0, resource: { buffer: src } }, { binding: 1, resource: { buffer: dst } }, { binding: 2, resource: { buffer: paramsBuf } }, ], }); const encoder = device.createCommandEncoder(); const pass = encoder.beginComputePass(); pass.setPipeline(state.cnotPipeline); pass.setBindGroup(0, bindGroup); const pairs = n >>> 1; const workgroups = Math.max(1, Math.ceil(pairs / state.workgroupSize)); pass.dispatchWorkgroups(workgroups); pass.end(); encoder.copyBufferToBuffer(dst, 0, readback, 0, amplitudesBytes); device.queue.submit([encoder.finish()]); await readback.mapAsync(GPUMapMode.READ); const mapped = readback.getMappedRange(); const resultF32 = new Float32Array(mapped.slice(0)); readback.unmap(); for (let i = 0; i < valueCount; i++) { HEAPF64[heapOffset + i] = resultF32[i]; } if (typeof src.destroy === 'function') src.destroy(); if (typeof dst.destroy === 'function') dst.destroy(); if (typeof readback.destroy === 'function') readback.destroy(); if (typeof paramsBuf.destroy === 'function') paramsBuf.destroy(); Module.__moonlabWebGPU.nativeDispatches = (Module.__moonlabWebGPU.nativeDispatches || 0) + 1; return 1; } catch (err) { const state = Module.__moonlabWebGPU || (Module.__moonlabWebGPU = {}); state.lastDispatchError = String((err && err.message) || err); return 0; } }); }
function __asyncjs__moonlab_webgpu_rz_dispatch_async(amplitudes_ptr,qubit_index,cos_half,sin_half,state_dim) { return Asyncify.handleAsync(async () => { try { const initialized = await moonlab_webgpu_init_async(); if (!initialized) { return 0; } const state = Module.__moonlabWebGPU; const device = state.device; const n = state_dim >>> 0; const valueCount = n * 2; const heapOffset = amplitudes_ptr >>> 3; const amplitudesF32 = new Float32Array(valueCount); for (let i = 0; i < valueCount; i++) { amplitudesF32[i] = HEAPF64[heapOffset + i]; } const amplitudesBytes = amplitudesF32.byteLength; const src = device.createBuffer({ size: amplitudesBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, }); const dst = device.createBuffer({ size: amplitudesBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC, }); const readback = device.createBuffer({ size: amplitudesBytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ, }); const paramsBytes = 16; const paramsBuf = device.createBuffer({ size: paramsBytes, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, }); const paramsAB = new ArrayBuffer(paramsBytes); const paramsU32 = new Uint32Array(paramsAB); const paramsF32 = new Float32Array(paramsAB); paramsU32[0] = qubit_index >>> 0; paramsU32[1] = n; paramsF32[2] = cos_half; paramsF32[3] = sin_half; device.queue.writeBuffer(src, 0, amplitudesF32.buffer, amplitudesF32.byteOffset, amplitudesF32.byteLength); device.queue.writeBuffer(paramsBuf, 0, paramsAB, 0, paramsBytes); const bindGroup = device.createBindGroup({ layout: state.rzPipeline.getBindGroupLayout(0), entries: [ { binding: 0, resource: { buffer: src } }, { binding: 1, resource: { buffer: dst } }, { binding: 2, resource: { buffer: paramsBuf } }, ], }); const encoder = device.createCommandEncoder(); const pass = encoder.beginComputePass(); pass.setPipeline(state.rzPipeline); pass.setBindGroup(0, bindGroup); const workgroups = Math.max(1, Math.ceil(n / state.workgroupSize)); pass.dispatchWorkgroups(workgroups); pass.end(); encoder.copyBufferToBuffer(dst, 0, readback, 0, amplitudesBytes); device.queue.submit([encoder.finish()]); await readback.mapAsync(GPUMapMode.READ); const mapped = readback.getMappedRange(); const resultF32 = new Float32Array(mapped.slice(0)); readback.unmap(); for (let i = 0; i < valueCount; i++) { HEAPF64[heapOffset + i] = resultF32[i]; } if (typeof src.destroy === 'function') src.destroy(); if (typeof dst.destroy === 'function') dst.destroy(); if (typeof readback.destroy === 'function') readback.destroy(); if (typeof paramsBuf.destroy === 'function') paramsBuf.destroy(); Module.__moonlabWebGPU.nativeDispatches = (Module.__moonlabWebGPU.nativeDispatches || 0) + 1; return 1; } catch (err) { const state = Module.__moonlabWebGPU || (Module.__moonlabWebGPU = {}); state.lastDispatchError = String((err && err.message) || err); return 0; } }); }
function __asyncjs__moonlab_webgpu_cz_dispatch_async(amplitudes_ptr,control,target,state_dim) { return Asyncify.handleAsync(async () => { try { const initialized = await moonlab_webgpu_init_async(); if (!initialized) { return 0; } const state = Module.__moonlabWebGPU; const device = state.device; const n = state_dim >>> 0; const valueCount = n * 2; const heapOffset = amplitudes_ptr >>> 3; const amplitudesF32 = new Float32Array(valueCount); for (let i = 0; i < valueCount; i++) { amplitudesF32[i] = HEAPF64[heapOffset + i]; } const amplitudesBytes = amplitudesF32.byteLength; const src = device.createBuffer({ size: amplitudesBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, }); const dst = device.createBuffer({ size: amplitudesBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC, }); const readback = device.createBuffer({ size: amplitudesBytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ, }); const params = new Uint32Array([control >>> 0, target >>> 0, n, 0]); const paramsBuf = device.createBuffer({ size: params.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, }); device.queue.writeBuffer(src, 0, amplitudesF32.buffer, amplitudesF32.byteOffset, amplitudesF32.byteLength); device.queue.writeBuffer(paramsBuf, 0, params.buffer, params.byteOffset, params.byteLength); const bindGroup = device.createBindGroup({ layout: state.czPipeline.getBindGroupLayout(0), entries: [ { binding: 0, resource: { buffer: src } }, { binding: 1, resource: { buffer: dst } }, { binding: 2, resource: { buffer: paramsBuf } }, ], }); const encoder = device.createCommandEncoder(); const pass = encoder.beginComputePass(); pass.setPipeline(state.czPipeline); pass.setBindGroup(0, bindGroup); const workgroups = Math.max(1, Math.ceil(n / state.workgroupSize)); pass.dispatchWorkgroups(workgroups); pass.end(); encoder.copyBufferToBuffer(dst, 0, readback, 0, amplitudesBytes); device.queue.submit([encoder.finish()]); await readback.mapAsync(GPUMapMode.READ); const mapped = readback.getMappedRange(); const resultF32 = new Float32Array(mapped.slice(0)); readback.unmap(); for (let i = 0; i < valueCount; i++) { HEAPF64[heapOffset + i] = resultF32[i]; } if (typeof src.destroy === 'function') src.destroy(); if (typeof dst.destroy === 'function') dst.destroy(); if (typeof readback.destroy === 'function') readback.destroy(); if (typeof paramsBuf.destroy === 'function') paramsBuf.destroy(); Module.__moonlabWebGPU.nativeDispatches = (Module.__moonlabWebGPU.nativeDispatches || 0) + 1; return 1; } catch (err) { const state = Module.__moonlabWebGPU || (Module.__moonlabWebGPU = {}); state.lastDispatchError = String((err && err.message) || err); return 0; } }); }
function __asyncjs__moonlab_webgpu_swap_dispatch_async(amplitudes_ptr,qubit_a,qubit_b,state_dim) { return Asyncify.handleAsync(async () => { try { const initialized = await moonlab_webgpu_init_async(); if (!initialized) { return 0; } const state = Module.__moonlabWebGPU; const device = state.device; const n = state_dim >>> 0; const valueCount = n * 2; const heapOffset = amplitudes_ptr >>> 3; const amplitudesF32 = new Float32Array(valueCount); for (let i = 0; i < valueCount; i++) { amplitudesF32[i] = HEAPF64[heapOffset + i]; } const amplitudesBytes = amplitudesF32.byteLength; const src = device.createBuffer({ size: amplitudesBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, }); const dst = device.createBuffer({ size: amplitudesBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC, }); const readback = device.createBuffer({ size: amplitudesBytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ, }); const params = new Uint32Array([qubit_a >>> 0, qubit_b >>> 0, n, 0]); const paramsBuf = device.createBuffer({ size: params.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, }); device.queue.writeBuffer(src, 0, amplitudesF32.buffer, amplitudesF32.byteOffset, amplitudesF32.byteLength); device.queue.writeBuffer(paramsBuf, 0, params.buffer, params.byteOffset, params.byteLength); const bindGroup = device.createBindGroup({ layout: state.swapPipeline.getBindGroupLayout(0), entries: [ { binding: 0, resource: { buffer: src } }, { binding: 1, resource: { buffer: dst } }, { binding: 2, resource: { buffer: paramsBuf } }, ], }); const encoder = device.createCommandEncoder(); const pass = encoder.beginComputePass(); pass.setPipeline(state.swapPipeline); pass.setBindGroup(0, bindGroup); const workgroups = Math.max(1, Math.ceil(n / state.workgroupSize)); pass.dispatchWorkgroups(workgroups); pass.end(); encoder.copyBufferToBuffer(dst, 0, readback, 0, amplitudesBytes); device.queue.submit([encoder.finish()]); await readback.mapAsync(GPUMapMode.READ); const mapped = readback.getMappedRange(); const resultF32 = new Float32Array(mapped.slice(0)); readback.unmap(); for (let i = 0; i < valueCount; i++) { HEAPF64[heapOffset + i] = resultF32[i]; } if (typeof src.destroy === 'function') src.destroy(); if (typeof dst.destroy === 'function') dst.destroy(); if (typeof readback.destroy === 'function') readback.destroy(); if (typeof paramsBuf.destroy === 'function') paramsBuf.destroy(); Module.__moonlabWebGPU.nativeDispatches = (Module.__moonlabWebGPU.nativeDispatches || 0) + 1; return 1; } catch (err) { const state = Module.__moonlabWebGPU || (Module.__moonlabWebGPU = {}); state.lastDispatchError = String((err && err.message) || err); return 0; } }); }
function __asyncjs__moonlab_webgpu_probabilities_dispatch_async(amplitudes_ptr,probabilities_ptr,state_dim) { return Asyncify.handleAsync(async () => { try { const initialized = await moonlab_webgpu_init_async(); if (!initialized) { return 0; } const state = Module.__moonlabWebGPU; const device = state.device; const n = state_dim >>> 0; const amplitudesCount = n * 2; const amplitudesHeapOffset = amplitudes_ptr >>> 3; const probabilitiesHeapOffset = probabilities_ptr >>> 3; const amplitudesF32 = new Float32Array(amplitudesCount); for (let i = 0; i < amplitudesCount; i++) { amplitudesF32[i] = HEAPF64[amplitudesHeapOffset + i]; } const amplitudesBytes = amplitudesF32.byteLength; const probabilitiesBytes = n * 8; const src = device.createBuffer({ size: amplitudesBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, }); const dst = device.createBuffer({ size: probabilitiesBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC, }); const readback = device.createBuffer({ size: probabilitiesBytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ, }); const params = new Uint32Array([n, 0, 0, 0]); const paramsBuf = device.createBuffer({ size: params.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, }); device.queue.writeBuffer(src, 0, amplitudesF32.buffer, amplitudesF32.byteOffset, amplitudesF32.byteLength); device.queue.writeBuffer(paramsBuf, 0, params.buffer, params.byteOffset, params.byteLength); const bindGroup = device.createBindGroup({ layout: state.probabilitiesPipeline.getBindGroupLayout(0), entries: [ { binding: 0, resource: { buffer: src } }, { binding: 1, resource: { buffer: dst } }, { binding: 2, resource: { buffer: paramsBuf } }, ], }); const encoder = device.createCommandEncoder(); const pass = encoder.beginComputePass(); pass.setPipeline(state.probabilitiesPipeline); pass.setBindGroup(0, bindGroup); const workgroups = Math.max(1, Math.ceil(n / state.workgroupSize)); pass.dispatchWorkgroups(workgroups); pass.end(); encoder.copyBufferToBuffer(dst, 0, readback, 0, probabilitiesBytes); device.queue.submit([encoder.finish()]); if (typeof device.queue.onSubmittedWorkDone === 'function') { await device.queue.onSubmittedWorkDone(); } await readback.mapAsync(GPUMapMode.READ); const mapped = readback.getMappedRange(); const resultF32 = new Float32Array(mapped.slice(0)); readback.unmap(); for (let i = 0; i < n; i++) { HEAPF64[probabilitiesHeapOffset + i] = resultF32[i * 2]; } if (typeof src.destroy === 'function') src.destroy(); if (typeof dst.destroy === 'function') dst.destroy(); if (typeof readback.destroy === 'function') readback.destroy(); if (typeof paramsBuf.destroy === 'function') paramsBuf.destroy(); Module.__moonlabWebGPU.nativeDispatches = (Module.__moonlabWebGPU.nativeDispatches || 0) + 1; return 1; } catch (err) { const state = Module.__moonlabWebGPU || (Module.__moonlabWebGPU = {}); state.lastDispatchError = String((err && err.message) || err); return 0; } }); }
function __asyncjs__moonlab_webgpu_mps_apply_gate_theta_dispatch_async(theta_ptr,gate_ptr,chi_l,chi_r) { return Asyncify.handleAsync(async () => { try { const initialized = await moonlab_webgpu_init_async(); if (!initialized) { return 0; } const state = Module.__moonlabWebGPU; const device = state.device; const pairs = (chi_l >>> 0) * (chi_r >>> 0); const thetaComplexCount = pairs * 4; const thetaValueCount = thetaComplexCount * 2; const thetaHeapOffset = theta_ptr >>> 3; const gateHeapOffset = gate_ptr >>> 3; const thetaF32 = new Float32Array(thetaValueCount); for (let i = 0; i < thetaValueCount; i++) { thetaF32[i] = HEAPF64[thetaHeapOffset + i]; } const gateF32 = new Float32Array(32); for (let i = 0; i < 32; i++) { gateF32[i] = HEAPF64[gateHeapOffset + i]; } const thetaBytes = thetaF32.byteLength; const src = device.createBuffer({ size: thetaBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, }); const dst = device.createBuffer({ size: thetaBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC, }); const readback = device.createBuffer({ size: thetaBytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ, }); const gateBuf = device.createBuffer({ size: gateF32.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, }); const params = new Uint32Array([chi_l >>> 0, chi_r >>> 0, 0, 0]); const paramsBuf = device.createBuffer({ size: params.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, }); device.queue.writeBuffer(src, 0, thetaF32.buffer, thetaF32.byteOffset, thetaF32.byteLength); device.queue.writeBuffer(gateBuf, 0, gateF32.buffer, gateF32.byteOffset, gateF32.byteLength); device.queue.writeBuffer(paramsBuf, 0, params.buffer, params.byteOffset, params.byteLength); const bindGroup = device.createBindGroup({ layout: state.mpsApplyGateThetaPipeline.getBindGroupLayout(0), entries: [ { binding: 0, resource: { buffer: src } }, { binding: 1, resource: { buffer: dst } }, { binding: 2, resource: { buffer: gateBuf } }, { binding: 3, resource: { buffer: paramsBuf } }, ], }); const encoder = device.createCommandEncoder(); const pass = encoder.beginComputePass(); pass.setPipeline(state.mpsApplyGateThetaPipeline); pass.setBindGroup(0, bindGroup); const workgroups = Math.max(1, Math.ceil(pairs / state.workgroupSize)); pass.dispatchWorkgroups(workgroups); pass.end(); encoder.copyBufferToBuffer(dst, 0, readback, 0, thetaBytes); device.queue.submit([encoder.finish()]); await readback.mapAsync(GPUMapMode.READ); const mapped = readback.getMappedRange(); const resultF32 = new Float32Array(mapped.slice(0)); readback.unmap(); for (let i = 0; i < thetaValueCount; i++) { HEAPF64[thetaHeapOffset + i] = resultF32[i]; } if (typeof src.destroy === 'function') src.destroy(); if (typeof dst.destroy === 'function') dst.destroy(); if (typeof readback.destroy === 'function') readback.destroy(); if (typeof gateBuf.destroy === 'function') gateBuf.destroy(); if (typeof paramsBuf.destroy === 'function') paramsBuf.destroy(); Module.__moonlabWebGPU.nativeDispatches = (Module.__moonlabWebGPU.nativeDispatches || 0) + 1; return 1; } catch (err) { const state = Module.__moonlabWebGPU || (Module.__moonlabWebGPU = {}); state.lastDispatchError = String((err && err.message) || err); return 0; } }); }
function __asyncjs__moonlab_webgpu_mps_expectation_z_canonical_dispatch_async(tensor_ptr,chi_l,chi_r,expectation_out_ptr) { return Asyncify.handleAsync(async () => { try { const initialized = await moonlab_webgpu_init_async(); if (!initialized) { return 0; } const state = Module.__moonlabWebGPU; const device = state.device; const pairs = (chi_l >>> 0) * (chi_r >>> 0); const tensorComplexCount = pairs * 2; const tensorValueCount = tensorComplexCount * 2; const tensorHeapOffset = tensor_ptr >>> 3; const outHeapOffset = expectation_out_ptr >>> 3; const tensorF32 = new Float32Array(tensorValueCount); for (let i = 0; i < tensorValueCount; i++) { tensorF32[i] = HEAPF64[tensorHeapOffset + i]; } const tensorBytes = tensorF32.byteLength; const pairBytes = pairs * 8; const src = device.createBuffer({ size: tensorBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, }); const dst = device.createBuffer({ size: pairBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC, }); const readback = device.createBuffer({ size: pairBytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ, }); const params = new Uint32Array([chi_l >>> 0, chi_r >>> 0, 0, 0]); const paramsBuf = device.createBuffer({ size: params.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, }); device.queue.writeBuffer(src, 0, tensorF32.buffer, tensorF32.byteOffset, tensorF32.byteLength); device.queue.writeBuffer(paramsBuf, 0, params.buffer, params.byteOffset, params.byteLength); const bindGroup = device.createBindGroup({ layout: state.mpsExpectationZCanonicalPipeline.getBindGroupLayout(0), entries: [ { binding: 0, resource: { buffer: src } }, { binding: 1, resource: { buffer: dst } }, { binding: 2, resource: { buffer: paramsBuf } }, ], }); const encoder = device.createCommandEncoder(); const pass = encoder.beginComputePass(); pass.setPipeline(state.mpsExpectationZCanonicalPipeline); pass.setBindGroup(0, bindGroup); const workgroups = Math.max(1, Math.ceil(pairs / state.workgroupSize)); pass.dispatchWorkgroups(workgroups); pass.end(); encoder.copyBufferToBuffer(dst, 0, readback, 0, pairBytes); device.queue.submit([encoder.finish()]); await readback.mapAsync(GPUMapMode.READ); const mapped = readback.getMappedRange(); const pairProbs = new Float32Array(mapped.slice(0)); readback.unmap(); let numerator = 0.0; let denominator = 0.0; for (let i = 0; i < pairs; i++) { const p0 = pairProbs[i * 2]; const p1 = pairProbs[i * 2 + 1]; numerator += p0 - p1; denominator += p0 + p1; } HEAPF64[outHeapOffset] = denominator > 1e-30 ? (numerator / denominator) : 0.0; if (typeof src.destroy === 'function') src.destroy(); if (typeof dst.destroy === 'function') dst.destroy(); if (typeof readback.destroy === 'function') readback.destroy(); if (typeof paramsBuf.destroy === 'function') paramsBuf.destroy(); Module.__moonlabWebGPU.nativeDispatches = (Module.__moonlabWebGPU.nativeDispatches || 0) + 1; return 1; } catch (err) { const state = Module.__moonlabWebGPU || (Module.__moonlabWebGPU = {}); state.lastDispatchError = String((err && err.message) || err); return 0; } }); }

// Imports from the Wasm binary.
var _quantum_state_init = Module['_quantum_state_init'] = makeInvalidEarlyAccess('_quantum_state_init');
var _free = Module['_free'] = makeInvalidEarlyAccess('_free');
var _quantum_state_free = Module['_quantum_state_free'] = makeInvalidEarlyAccess('_quantum_state_free');
var _quantum_state_from_amplitudes = Module['_quantum_state_from_amplitudes'] = makeInvalidEarlyAccess('_quantum_state_from_amplitudes');
var _quantum_state_normalize = Module['_quantum_state_normalize'] = makeInvalidEarlyAccess('_quantum_state_normalize');
var _quantum_state_clone = Module['_quantum_state_clone'] = makeInvalidEarlyAccess('_quantum_state_clone');
var _quantum_state_reset = Module['_quantum_state_reset'] = makeInvalidEarlyAccess('_quantum_state_reset');
var _quantum_state_entropy = Module['_quantum_state_entropy'] = makeInvalidEarlyAccess('_quantum_state_entropy');
var _quantum_state_purity = Module['_quantum_state_purity'] = makeInvalidEarlyAccess('_quantum_state_purity');
var _quantum_state_fidelity = Module['_quantum_state_fidelity'] = makeInvalidEarlyAccess('_quantum_state_fidelity');
var _quantum_state_get_probability = Module['_quantum_state_get_probability'] = makeInvalidEarlyAccess('_quantum_state_get_probability');
var _gate_pauli_x = Module['_gate_pauli_x'] = makeInvalidEarlyAccess('_gate_pauli_x');
var _gate_pauli_y = Module['_gate_pauli_y'] = makeInvalidEarlyAccess('_gate_pauli_y');
var _gate_pauli_z = Module['_gate_pauli_z'] = makeInvalidEarlyAccess('_gate_pauli_z');
var _gate_hadamard = Module['_gate_hadamard'] = makeInvalidEarlyAccess('_gate_hadamard');
var _gate_s = Module['_gate_s'] = makeInvalidEarlyAccess('_gate_s');
var _gate_s_dagger = Module['_gate_s_dagger'] = makeInvalidEarlyAccess('_gate_s_dagger');
var _gate_t = Module['_gate_t'] = makeInvalidEarlyAccess('_gate_t');
var _gate_t_dagger = Module['_gate_t_dagger'] = makeInvalidEarlyAccess('_gate_t_dagger');
var _gate_phase = Module['_gate_phase'] = makeInvalidEarlyAccess('_gate_phase');
var _gate_rx = Module['_gate_rx'] = makeInvalidEarlyAccess('_gate_rx');
var _gate_ry = Module['_gate_ry'] = makeInvalidEarlyAccess('_gate_ry');
var _gate_rz = Module['_gate_rz'] = makeInvalidEarlyAccess('_gate_rz');
var _gate_u3 = Module['_gate_u3'] = makeInvalidEarlyAccess('_gate_u3');
var _gate_cnot = Module['_gate_cnot'] = makeInvalidEarlyAccess('_gate_cnot');
var _gate_cz = Module['_gate_cz'] = makeInvalidEarlyAccess('_gate_cz');
var _gate_cy = Module['_gate_cy'] = makeInvalidEarlyAccess('_gate_cy');
var _gate_swap = Module['_gate_swap'] = makeInvalidEarlyAccess('_gate_swap');
var _gate_cphase = Module['_gate_cphase'] = makeInvalidEarlyAccess('_gate_cphase');
var _gate_crx = Module['_gate_crx'] = makeInvalidEarlyAccess('_gate_crx');
var _gate_cry = Module['_gate_cry'] = makeInvalidEarlyAccess('_gate_cry');
var _gate_crz = Module['_gate_crz'] = makeInvalidEarlyAccess('_gate_crz');
var _gate_toffoli = Module['_gate_toffoli'] = makeInvalidEarlyAccess('_gate_toffoli');
var _gate_fredkin = Module['_gate_fredkin'] = makeInvalidEarlyAccess('_gate_fredkin');
var _gate_qft = Module['_gate_qft'] = makeInvalidEarlyAccess('_gate_qft');
var _gate_iqft = Module['_gate_iqft'] = makeInvalidEarlyAccess('_gate_iqft');
var _measurement_probability_one = Module['_measurement_probability_one'] = makeInvalidEarlyAccess('_measurement_probability_one');
var _measurement_probability_zero = Module['_measurement_probability_zero'] = makeInvalidEarlyAccess('_measurement_probability_zero');
var _measurement_all_probabilities = Module['_measurement_all_probabilities'] = makeInvalidEarlyAccess('_measurement_all_probabilities');
var _measurement_probability_distribution = Module['_measurement_probability_distribution'] = makeInvalidEarlyAccess('_measurement_probability_distribution');
var _measurement_single_qubit = Module['_measurement_single_qubit'] = makeInvalidEarlyAccess('_measurement_single_qubit');
var _measurement_all_qubits = Module['_measurement_all_qubits'] = makeInvalidEarlyAccess('_measurement_all_qubits');
var _measurement_expectation_z = Module['_measurement_expectation_z'] = makeInvalidEarlyAccess('_measurement_expectation_z');
var _measurement_expectation_x = Module['_measurement_expectation_x'] = makeInvalidEarlyAccess('_measurement_expectation_x');
var _measurement_expectation_y = Module['_measurement_expectation_y'] = makeInvalidEarlyAccess('_measurement_expectation_y');
var _measurement_correlation_zz = Module['_measurement_correlation_zz'] = makeInvalidEarlyAccess('_measurement_correlation_zz');
var _malloc = Module['_malloc'] = makeInvalidEarlyAccess('_malloc');
var _entanglement_entropy_bipartition = Module['_entanglement_entropy_bipartition'] = makeInvalidEarlyAccess('_entanglement_entropy_bipartition');
var _entanglement_mutual_information = Module['_entanglement_mutual_information'] = makeInvalidEarlyAccess('_entanglement_mutual_information');
var _entanglement_concurrence_2qubit = Module['_entanglement_concurrence_2qubit'] = makeInvalidEarlyAccess('_entanglement_concurrence_2qubit');
var _entanglement_negativity_2qubit = Module['_entanglement_negativity_2qubit'] = makeInvalidEarlyAccess('_entanglement_negativity_2qubit');
var _noise_model_create = Module['_noise_model_create'] = makeInvalidEarlyAccess('_noise_model_create');
var _noise_model_destroy = Module['_noise_model_destroy'] = makeInvalidEarlyAccess('_noise_model_destroy');
var _noise_model_copy = Module['_noise_model_copy'] = makeInvalidEarlyAccess('_noise_model_copy');
var _noise_depolarizing_single = Module['_noise_depolarizing_single'] = makeInvalidEarlyAccess('_noise_depolarizing_single');
var _noise_depolarizing_two_qubit = Module['_noise_depolarizing_two_qubit'] = makeInvalidEarlyAccess('_noise_depolarizing_two_qubit');
var _noise_amplitude_damping = Module['_noise_amplitude_damping'] = makeInvalidEarlyAccess('_noise_amplitude_damping');
var _noise_phase_damping = Module['_noise_phase_damping'] = makeInvalidEarlyAccess('_noise_phase_damping');
var _noise_pure_dephasing = Module['_noise_pure_dephasing'] = makeInvalidEarlyAccess('_noise_pure_dephasing');
var _noise_bit_flip = Module['_noise_bit_flip'] = makeInvalidEarlyAccess('_noise_bit_flip');
var _noise_phase_flip = Module['_noise_phase_flip'] = makeInvalidEarlyAccess('_noise_phase_flip');
var _noise_bit_phase_flip = Module['_noise_bit_phase_flip'] = makeInvalidEarlyAccess('_noise_bit_phase_flip');
var _noise_thermal_relaxation = Module['_noise_thermal_relaxation'] = makeInvalidEarlyAccess('_noise_thermal_relaxation');
var _noise_readout_error = Module['_noise_readout_error'] = makeInvalidEarlyAccess('_noise_readout_error');
var _noise_apply_model = Module['_noise_apply_model'] = makeInvalidEarlyAccess('_noise_apply_model');
var _noise_apply_model_two_qubit = Module['_noise_apply_model_two_qubit'] = makeInvalidEarlyAccess('_noise_apply_model_two_qubit');
var _noise_model_set_depolarizing = Module['_noise_model_set_depolarizing'] = makeInvalidEarlyAccess('_noise_model_set_depolarizing');
var _noise_model_set_amplitude_damping = Module['_noise_model_set_amplitude_damping'] = makeInvalidEarlyAccess('_noise_model_set_amplitude_damping');
var _noise_model_set_phase_damping = Module['_noise_model_set_phase_damping'] = makeInvalidEarlyAccess('_noise_model_set_phase_damping');
var _noise_model_set_thermal = Module['_noise_model_set_thermal'] = makeInvalidEarlyAccess('_noise_model_set_thermal');
var _noise_model_set_gate_time = Module['_noise_model_set_gate_time'] = makeInvalidEarlyAccess('_noise_model_set_gate_time');
var _noise_model_set_readout_error = Module['_noise_model_set_readout_error'] = makeInvalidEarlyAccess('_noise_model_set_readout_error');
var _noise_model_set_enabled = Module['_noise_model_set_enabled'] = makeInvalidEarlyAccess('_noise_model_set_enabled');
var _noise_model_create_realistic = Module['_noise_model_create_realistic'] = makeInvalidEarlyAccess('_noise_model_create_realistic');
var _moonlab_mpdo_create = Module['_moonlab_mpdo_create'] = makeInvalidEarlyAccess('_moonlab_mpdo_create');
var _moonlab_mpdo_free = Module['_moonlab_mpdo_free'] = makeInvalidEarlyAccess('_moonlab_mpdo_free');
var _moonlab_mpdo_clone = Module['_moonlab_mpdo_clone'] = makeInvalidEarlyAccess('_moonlab_mpdo_clone');
var _moonlab_mpdo_num_qubits = Module['_moonlab_mpdo_num_qubits'] = makeInvalidEarlyAccess('_moonlab_mpdo_num_qubits');
var _moonlab_mpdo_max_bond_dim = Module['_moonlab_mpdo_max_bond_dim'] = makeInvalidEarlyAccess('_moonlab_mpdo_max_bond_dim');
var _moonlab_mpdo_current_bond_dim = Module['_moonlab_mpdo_current_bond_dim'] = makeInvalidEarlyAccess('_moonlab_mpdo_current_bond_dim');
var _moonlab_mpdo_trace = Module['_moonlab_mpdo_trace'] = makeInvalidEarlyAccess('_moonlab_mpdo_trace');
var _moonlab_mpdo_apply_kraus_1q = Module['_moonlab_mpdo_apply_kraus_1q'] = makeInvalidEarlyAccess('_moonlab_mpdo_apply_kraus_1q');
var _moonlab_mpdo_apply_depolarizing_1q = Module['_moonlab_mpdo_apply_depolarizing_1q'] = makeInvalidEarlyAccess('_moonlab_mpdo_apply_depolarizing_1q');
var _moonlab_mpdo_apply_amplitude_damping_1q = Module['_moonlab_mpdo_apply_amplitude_damping_1q'] = makeInvalidEarlyAccess('_moonlab_mpdo_apply_amplitude_damping_1q');
var _moonlab_mpdo_apply_phase_damping_1q = Module['_moonlab_mpdo_apply_phase_damping_1q'] = makeInvalidEarlyAccess('_moonlab_mpdo_apply_phase_damping_1q');
var _moonlab_mpdo_apply_bit_flip_1q = Module['_moonlab_mpdo_apply_bit_flip_1q'] = makeInvalidEarlyAccess('_moonlab_mpdo_apply_bit_flip_1q');
var _moonlab_mpdo_apply_phase_flip_1q = Module['_moonlab_mpdo_apply_phase_flip_1q'] = makeInvalidEarlyAccess('_moonlab_mpdo_apply_phase_flip_1q');
var _moonlab_mpdo_apply_bit_phase_flip_1q = Module['_moonlab_mpdo_apply_bit_phase_flip_1q'] = makeInvalidEarlyAccess('_moonlab_mpdo_apply_bit_phase_flip_1q');
var _moonlab_mpdo_expect_pauli_1q = Module['_moonlab_mpdo_expect_pauli_1q'] = makeInvalidEarlyAccess('_moonlab_mpdo_expect_pauli_1q');
var _grover_oracle = Module['_grover_oracle'] = makeInvalidEarlyAccess('_grover_oracle');
var _grover_diffusion = Module['_grover_diffusion'] = makeInvalidEarlyAccess('_grover_diffusion');
var _grover_iteration = Module['_grover_iteration'] = makeInvalidEarlyAccess('_grover_iteration');
var _grover_optimal_iterations = Module['_grover_optimal_iterations'] = makeInvalidEarlyAccess('_grover_optimal_iterations');
var _grover_search = Module['_grover_search'] = makeInvalidEarlyAccess('_grover_search');
var _pauli_hamiltonian_create = Module['_pauli_hamiltonian_create'] = makeInvalidEarlyAccess('_pauli_hamiltonian_create');
var _pauli_hamiltonian_free = Module['_pauli_hamiltonian_free'] = makeInvalidEarlyAccess('_pauli_hamiltonian_free');
var _vqe_exact_ground_state_energy = Module['_vqe_exact_ground_state_energy'] = makeInvalidEarlyAccess('_vqe_exact_ground_state_energy');
var _pauli_hamiltonian_add_term = Module['_pauli_hamiltonian_add_term'] = makeInvalidEarlyAccess('_pauli_hamiltonian_add_term');
var _vqe_create_h2_hamiltonian = Module['_vqe_create_h2_hamiltonian'] = makeInvalidEarlyAccess('_vqe_create_h2_hamiltonian');
var _vqe_create_lih_hamiltonian = Module['_vqe_create_lih_hamiltonian'] = makeInvalidEarlyAccess('_vqe_create_lih_hamiltonian');
var _vqe_create_h2o_hamiltonian = Module['_vqe_create_h2o_hamiltonian'] = makeInvalidEarlyAccess('_vqe_create_h2o_hamiltonian');
var _vqe_create_hardware_efficient_ansatz = Module['_vqe_create_hardware_efficient_ansatz'] = makeInvalidEarlyAccess('_vqe_create_hardware_efficient_ansatz');
var _vqe_create_uccsd_ansatz = Module['_vqe_create_uccsd_ansatz'] = makeInvalidEarlyAccess('_vqe_create_uccsd_ansatz');
var _vqe_ansatz_free = Module['_vqe_ansatz_free'] = makeInvalidEarlyAccess('_vqe_ansatz_free');
var _vqe_apply_ansatz = Module['_vqe_apply_ansatz'] = makeInvalidEarlyAccess('_vqe_apply_ansatz');
var _vqe_optimizer_create = Module['_vqe_optimizer_create'] = makeInvalidEarlyAccess('_vqe_optimizer_create');
var _vqe_optimizer_set_hyperparams = Module['_vqe_optimizer_set_hyperparams'] = makeInvalidEarlyAccess('_vqe_optimizer_set_hyperparams');
var _vqe_optimizer_free = Module['_vqe_optimizer_free'] = makeInvalidEarlyAccess('_vqe_optimizer_free');
var _vqe_solver_create = Module['_vqe_solver_create'] = makeInvalidEarlyAccess('_vqe_solver_create');
var _vqe_result_free = Module['_vqe_result_free'] = makeInvalidEarlyAccess('_vqe_result_free');
var _vqe_solver_free = Module['_vqe_solver_free'] = makeInvalidEarlyAccess('_vqe_solver_free');
var _vqe_compute_energy = Module['_vqe_compute_energy'] = makeInvalidEarlyAccess('_vqe_compute_energy');
var _vqe_solve = Module['_vqe_solve'] = makeInvalidEarlyAccess('_vqe_solve');
var _vqe_hartree_to_kcalmol = Module['_vqe_hartree_to_kcalmol'] = makeInvalidEarlyAccess('_vqe_hartree_to_kcalmol');
var _ising_model_create = Module['_ising_model_create'] = makeInvalidEarlyAccess('_ising_model_create');
var _ising_model_free = Module['_ising_model_free'] = makeInvalidEarlyAccess('_ising_model_free');
var _ising_model_set_coupling = Module['_ising_model_set_coupling'] = makeInvalidEarlyAccess('_ising_model_set_coupling');
var _ising_model_set_field = Module['_ising_model_set_field'] = makeInvalidEarlyAccess('_ising_model_set_field');
var _ising_model_evaluate = Module['_ising_model_evaluate'] = makeInvalidEarlyAccess('_ising_model_evaluate');
var _graph_create = Module['_graph_create'] = makeInvalidEarlyAccess('_graph_create');
var _graph_free = Module['_graph_free'] = makeInvalidEarlyAccess('_graph_free');
var _graph_add_edge = Module['_graph_add_edge'] = makeInvalidEarlyAccess('_graph_add_edge');
var _ising_encode_maxcut = Module['_ising_encode_maxcut'] = makeInvalidEarlyAccess('_ising_encode_maxcut');
var _qaoa_solver_create = Module['_qaoa_solver_create'] = makeInvalidEarlyAccess('_qaoa_solver_create');
var _qaoa_solver_free = Module['_qaoa_solver_free'] = makeInvalidEarlyAccess('_qaoa_solver_free');
var _qaoa_apply_circuit = Module['_qaoa_apply_circuit'] = makeInvalidEarlyAccess('_qaoa_apply_circuit');
var _qaoa_compute_expectation = Module['_qaoa_compute_expectation'] = makeInvalidEarlyAccess('_qaoa_compute_expectation');
var _qaoa_solve = Module['_qaoa_solve'] = makeInvalidEarlyAccess('_qaoa_solve');
var _create_bell_state_phi_plus = Module['_create_bell_state_phi_plus'] = makeInvalidEarlyAccess('_create_bell_state_phi_plus');
var _create_bell_state_phi_minus = Module['_create_bell_state_phi_minus'] = makeInvalidEarlyAccess('_create_bell_state_phi_minus');
var _create_bell_state_psi_plus = Module['_create_bell_state_psi_plus'] = makeInvalidEarlyAccess('_create_bell_state_psi_plus');
var _create_bell_state_psi_minus = Module['_create_bell_state_psi_minus'] = makeInvalidEarlyAccess('_create_bell_state_psi_minus');
var _create_bell_state = Module['_create_bell_state'] = makeInvalidEarlyAccess('_create_bell_state');
var _calculate_chsh_parameter = Module['_calculate_chsh_parameter'] = makeInvalidEarlyAccess('_calculate_chsh_parameter');
var _bell_test_chsh = Module['_bell_test_chsh'] = makeInvalidEarlyAccess('_bell_test_chsh');
var _bell_get_optimal_settings = Module['_bell_get_optimal_settings'] = makeInvalidEarlyAccess('_bell_get_optimal_settings');
var _bell_test_mermin_ghz = Module['_bell_test_mermin_ghz'] = makeInvalidEarlyAccess('_bell_test_mermin_ghz');
var _bell_test_mermin_klyshko = Module['_bell_test_mermin_klyshko'] = makeInvalidEarlyAccess('_bell_test_mermin_klyshko');
var _dmrg_result_free = Module['_dmrg_result_free'] = makeInvalidEarlyAccess('_dmrg_result_free');
var _dmrg_tfim_ground_state = Module['_dmrg_tfim_ground_state'] = makeInvalidEarlyAccess('_dmrg_tfim_ground_state');
var _tn_mps_free = Module['_tn_mps_free'] = makeInvalidEarlyAccess('_tn_mps_free');
var _dmrg_compute_energy = Module['_dmrg_compute_energy'] = makeInvalidEarlyAccess('_dmrg_compute_energy');
var _dmrg_energy_variance = Module['_dmrg_energy_variance'] = makeInvalidEarlyAccess('_dmrg_energy_variance');
var _tn_mps_copy = Module['_tn_mps_copy'] = makeInvalidEarlyAccess('_tn_mps_copy');
var _tn_mps_overlap = Module['_tn_mps_overlap'] = makeInvalidEarlyAccess('_tn_mps_overlap');
var _tn_mps_create_zero = Module['_tn_mps_create_zero'] = makeInvalidEarlyAccess('_tn_mps_create_zero');
var _tn_mps_right_canonicalize = Module['_tn_mps_right_canonicalize'] = makeInvalidEarlyAccess('_tn_mps_right_canonicalize');
var _tensor_gpu_available = Module['_tensor_gpu_available'] = makeInvalidEarlyAccess('_tensor_gpu_available');
var _tensor_gpu_get_context = Module['_tensor_gpu_get_context'] = makeInvalidEarlyAccess('_tensor_gpu_get_context');
var _tensor_gpu_backend_type = Module['_tensor_gpu_backend_type'] = makeInvalidEarlyAccess('_tensor_gpu_backend_type');
var _tensor_gpu_webgpu_available = Module['_tensor_gpu_webgpu_available'] = makeInvalidEarlyAccess('_tensor_gpu_webgpu_available');
var _tn_apply_x = Module['_tn_apply_x'] = makeInvalidEarlyAccess('_tn_apply_x');
var _tn_apply_y = Module['_tn_apply_y'] = makeInvalidEarlyAccess('_tn_apply_y');
var _tn_apply_z = Module['_tn_apply_z'] = makeInvalidEarlyAccess('_tn_apply_z');
var _tn_apply_h = Module['_tn_apply_h'] = makeInvalidEarlyAccess('_tn_apply_h');
var _tn_apply_s = Module['_tn_apply_s'] = makeInvalidEarlyAccess('_tn_apply_s');
var _tn_apply_t = Module['_tn_apply_t'] = makeInvalidEarlyAccess('_tn_apply_t');
var _tn_apply_rx = Module['_tn_apply_rx'] = makeInvalidEarlyAccess('_tn_apply_rx');
var _tn_apply_ry = Module['_tn_apply_ry'] = makeInvalidEarlyAccess('_tn_apply_ry');
var _tn_apply_rz = Module['_tn_apply_rz'] = makeInvalidEarlyAccess('_tn_apply_rz');
var _tn_mps_mixed_canonicalize = Module['_tn_mps_mixed_canonicalize'] = makeInvalidEarlyAccess('_tn_mps_mixed_canonicalize');
var _tn_apply_cnot = Module['_tn_apply_cnot'] = makeInvalidEarlyAccess('_tn_apply_cnot');
var _tn_apply_cz = Module['_tn_apply_cz'] = makeInvalidEarlyAccess('_tn_apply_cz');
var _tn_apply_swap = Module['_tn_apply_swap'] = makeInvalidEarlyAccess('_tn_apply_swap');
var _tn_apply_rzz = Module['_tn_apply_rzz'] = makeInvalidEarlyAccess('_tn_apply_rzz');
var _tn_apply_toffoli = Module['_tn_apply_toffoli'] = makeInvalidEarlyAccess('_tn_apply_toffoli');
var _tn_mps_truncate = Module['_tn_mps_truncate'] = makeInvalidEarlyAccess('_tn_mps_truncate');
var _tn_measure_probability = Module['_tn_measure_probability'] = makeInvalidEarlyAccess('_tn_measure_probability');
var _tn_measure_bitstring_probability = Module['_tn_measure_bitstring_probability'] = makeInvalidEarlyAccess('_tn_measure_bitstring_probability');
var _tn_mps_amplitude = Module['_tn_mps_amplitude'] = makeInvalidEarlyAccess('_tn_mps_amplitude');
var _tn_sample_auto = Module['_tn_sample_auto'] = makeInvalidEarlyAccess('_tn_sample_auto');
var _tn_mps_move_center = Module['_tn_mps_move_center'] = makeInvalidEarlyAccess('_tn_mps_move_center');
var _tn_mps_create_basis = Module['_tn_mps_create_basis'] = makeInvalidEarlyAccess('_tn_mps_create_basis');
var _tn_mps_normalize = Module['_tn_mps_normalize'] = makeInvalidEarlyAccess('_tn_mps_normalize');
var _tn_mps_num_qubits = Module['_tn_mps_num_qubits'] = makeInvalidEarlyAccess('_tn_mps_num_qubits');
var _tn_mps_amplitudes = Module['_tn_mps_amplitudes'] = makeInvalidEarlyAccess('_tn_mps_amplitudes');
var _tn_mps_to_statevector = Module['_tn_mps_to_statevector'] = makeInvalidEarlyAccess('_tn_mps_to_statevector');
var _tn_mps_left_canonicalize = Module['_tn_mps_left_canonicalize'] = makeInvalidEarlyAccess('_tn_mps_left_canonicalize');
var _tn_mps_truncate_bond = Module['_tn_mps_truncate_bond'] = makeInvalidEarlyAccess('_tn_mps_truncate_bond');
var _tn_mps_grow_bond = Module['_tn_mps_grow_bond'] = makeInvalidEarlyAccess('_tn_mps_grow_bond');
var _tn_mps_fidelity = Module['_tn_mps_fidelity'] = makeInvalidEarlyAccess('_tn_mps_fidelity');
var _moonlab_ca_mps_create = Module['_moonlab_ca_mps_create'] = makeInvalidEarlyAccess('_moonlab_ca_mps_create');
var _clifford_tableau_create = Module['_clifford_tableau_create'] = makeInvalidEarlyAccess('_clifford_tableau_create');
var _clifford_tableau_free = Module['_clifford_tableau_free'] = makeInvalidEarlyAccess('_clifford_tableau_free');
var _moonlab_ca_mps_free = Module['_moonlab_ca_mps_free'] = makeInvalidEarlyAccess('_moonlab_ca_mps_free');
var _moonlab_ca_mps_clone = Module['_moonlab_ca_mps_clone'] = makeInvalidEarlyAccess('_moonlab_ca_mps_clone');
var _moonlab_ca_mps_num_qubits = Module['_moonlab_ca_mps_num_qubits'] = makeInvalidEarlyAccess('_moonlab_ca_mps_num_qubits');
var _moonlab_ca_mps_max_bond_dim = Module['_moonlab_ca_mps_max_bond_dim'] = makeInvalidEarlyAccess('_moonlab_ca_mps_max_bond_dim');
var _moonlab_ca_mps_current_bond_dim = Module['_moonlab_ca_mps_current_bond_dim'] = makeInvalidEarlyAccess('_moonlab_ca_mps_current_bond_dim');
var _moonlab_ca_mps_h = Module['_moonlab_ca_mps_h'] = makeInvalidEarlyAccess('_moonlab_ca_mps_h');
var _clifford_h = Module['_clifford_h'] = makeInvalidEarlyAccess('_clifford_h');
var _moonlab_ca_mps_s = Module['_moonlab_ca_mps_s'] = makeInvalidEarlyAccess('_moonlab_ca_mps_s');
var _clifford_s = Module['_clifford_s'] = makeInvalidEarlyAccess('_clifford_s');
var _moonlab_ca_mps_sdag = Module['_moonlab_ca_mps_sdag'] = makeInvalidEarlyAccess('_moonlab_ca_mps_sdag');
var _clifford_s_dag = Module['_clifford_s_dag'] = makeInvalidEarlyAccess('_clifford_s_dag');
var _moonlab_ca_mps_x = Module['_moonlab_ca_mps_x'] = makeInvalidEarlyAccess('_moonlab_ca_mps_x');
var _clifford_x = Module['_clifford_x'] = makeInvalidEarlyAccess('_clifford_x');
var _moonlab_ca_mps_y = Module['_moonlab_ca_mps_y'] = makeInvalidEarlyAccess('_moonlab_ca_mps_y');
var _clifford_y = Module['_clifford_y'] = makeInvalidEarlyAccess('_clifford_y');
var _moonlab_ca_mps_z = Module['_moonlab_ca_mps_z'] = makeInvalidEarlyAccess('_moonlab_ca_mps_z');
var _clifford_z = Module['_clifford_z'] = makeInvalidEarlyAccess('_clifford_z');
var _moonlab_ca_mps_cnot = Module['_moonlab_ca_mps_cnot'] = makeInvalidEarlyAccess('_moonlab_ca_mps_cnot');
var _clifford_cnot = Module['_clifford_cnot'] = makeInvalidEarlyAccess('_clifford_cnot');
var _moonlab_ca_mps_cz = Module['_moonlab_ca_mps_cz'] = makeInvalidEarlyAccess('_moonlab_ca_mps_cz');
var _clifford_cz = Module['_clifford_cz'] = makeInvalidEarlyAccess('_clifford_cz');
var _moonlab_ca_mps_swap = Module['_moonlab_ca_mps_swap'] = makeInvalidEarlyAccess('_moonlab_ca_mps_swap');
var _clifford_swap = Module['_clifford_swap'] = makeInvalidEarlyAccess('_clifford_swap');
var _moonlab_ca_mps_rx = Module['_moonlab_ca_mps_rx'] = makeInvalidEarlyAccess('_moonlab_ca_mps_rx');
var _moonlab_ca_mps_ry = Module['_moonlab_ca_mps_ry'] = makeInvalidEarlyAccess('_moonlab_ca_mps_ry');
var _moonlab_ca_mps_rz = Module['_moonlab_ca_mps_rz'] = makeInvalidEarlyAccess('_moonlab_ca_mps_rz');
var _moonlab_ca_mps_t_gate = Module['_moonlab_ca_mps_t_gate'] = makeInvalidEarlyAccess('_moonlab_ca_mps_t_gate');
var _moonlab_ca_mps_t_dagger = Module['_moonlab_ca_mps_t_dagger'] = makeInvalidEarlyAccess('_moonlab_ca_mps_t_dagger');
var _moonlab_ca_mps_phase = Module['_moonlab_ca_mps_phase'] = makeInvalidEarlyAccess('_moonlab_ca_mps_phase');
var _moonlab_ca_mps_sample_z = Module['_moonlab_ca_mps_sample_z'] = makeInvalidEarlyAccess('_moonlab_ca_mps_sample_z');
var _moonlab_ca_mps_normalize = Module['_moonlab_ca_mps_normalize'] = makeInvalidEarlyAccess('_moonlab_ca_mps_normalize');
var _moonlab_ca_mps_norm = Module['_moonlab_ca_mps_norm'] = makeInvalidEarlyAccess('_moonlab_ca_mps_norm');
var _moonlab_ca_mps_conjugate_pauli = Module['_moonlab_ca_mps_conjugate_pauli'] = makeInvalidEarlyAccess('_moonlab_ca_mps_conjugate_pauli');
var _moonlab_ca_mps_optimize_var_d_clifford_only = Module['_moonlab_ca_mps_optimize_var_d_clifford_only'] = makeInvalidEarlyAccess('_moonlab_ca_mps_optimize_var_d_clifford_only');
var _moonlab_ca_mps_optimize_var_d_alternating = Module['_moonlab_ca_mps_optimize_var_d_alternating'] = makeInvalidEarlyAccess('_moonlab_ca_mps_optimize_var_d_alternating');
var _moonlab_ca_mps_apply_stab_subgroup_warmstart = Module['_moonlab_ca_mps_apply_stab_subgroup_warmstart'] = makeInvalidEarlyAccess('_moonlab_ca_mps_apply_stab_subgroup_warmstart');
var _moonlab_ca_peps_create = Module['_moonlab_ca_peps_create'] = makeInvalidEarlyAccess('_moonlab_ca_peps_create');
var _moonlab_ca_peps_free = Module['_moonlab_ca_peps_free'] = makeInvalidEarlyAccess('_moonlab_ca_peps_free');
var _moonlab_ca_peps_clone = Module['_moonlab_ca_peps_clone'] = makeInvalidEarlyAccess('_moonlab_ca_peps_clone');
var _moonlab_ca_peps_lx = Module['_moonlab_ca_peps_lx'] = makeInvalidEarlyAccess('_moonlab_ca_peps_lx');
var _moonlab_ca_peps_ly = Module['_moonlab_ca_peps_ly'] = makeInvalidEarlyAccess('_moonlab_ca_peps_ly');
var _moonlab_ca_peps_num_qubits = Module['_moonlab_ca_peps_num_qubits'] = makeInvalidEarlyAccess('_moonlab_ca_peps_num_qubits');
var _moonlab_ca_peps_max_bond_dim = Module['_moonlab_ca_peps_max_bond_dim'] = makeInvalidEarlyAccess('_moonlab_ca_peps_max_bond_dim');
var _moonlab_ca_peps_current_bond_dim = Module['_moonlab_ca_peps_current_bond_dim'] = makeInvalidEarlyAccess('_moonlab_ca_peps_current_bond_dim');
var _moonlab_ca_peps_max_half_cut_entropy = Module['_moonlab_ca_peps_max_half_cut_entropy'] = makeInvalidEarlyAccess('_moonlab_ca_peps_max_half_cut_entropy');
var _moonlab_ca_peps_h = Module['_moonlab_ca_peps_h'] = makeInvalidEarlyAccess('_moonlab_ca_peps_h');
var _moonlab_ca_peps_s = Module['_moonlab_ca_peps_s'] = makeInvalidEarlyAccess('_moonlab_ca_peps_s');
var _moonlab_ca_peps_sdag = Module['_moonlab_ca_peps_sdag'] = makeInvalidEarlyAccess('_moonlab_ca_peps_sdag');
var _moonlab_ca_peps_x = Module['_moonlab_ca_peps_x'] = makeInvalidEarlyAccess('_moonlab_ca_peps_x');
var _moonlab_ca_peps_y = Module['_moonlab_ca_peps_y'] = makeInvalidEarlyAccess('_moonlab_ca_peps_y');
var _moonlab_ca_peps_z = Module['_moonlab_ca_peps_z'] = makeInvalidEarlyAccess('_moonlab_ca_peps_z');
var _moonlab_ca_peps_cnot = Module['_moonlab_ca_peps_cnot'] = makeInvalidEarlyAccess('_moonlab_ca_peps_cnot');
var _moonlab_ca_peps_cz = Module['_moonlab_ca_peps_cz'] = makeInvalidEarlyAccess('_moonlab_ca_peps_cz');
var _moonlab_ca_peps_rx = Module['_moonlab_ca_peps_rx'] = makeInvalidEarlyAccess('_moonlab_ca_peps_rx');
var _moonlab_ca_peps_ry = Module['_moonlab_ca_peps_ry'] = makeInvalidEarlyAccess('_moonlab_ca_peps_ry');
var _moonlab_ca_peps_rz = Module['_moonlab_ca_peps_rz'] = makeInvalidEarlyAccess('_moonlab_ca_peps_rz');
var _moonlab_ca_peps_phase = Module['_moonlab_ca_peps_phase'] = makeInvalidEarlyAccess('_moonlab_ca_peps_phase');
var _moonlab_ca_peps_t_gate = Module['_moonlab_ca_peps_t_gate'] = makeInvalidEarlyAccess('_moonlab_ca_peps_t_gate');
var _moonlab_ca_peps_t_dagger = Module['_moonlab_ca_peps_t_dagger'] = makeInvalidEarlyAccess('_moonlab_ca_peps_t_dagger');
var _moonlab_ca_peps_normalize = Module['_moonlab_ca_peps_normalize'] = makeInvalidEarlyAccess('_moonlab_ca_peps_normalize');
var _moonlab_ca_peps_norm = Module['_moonlab_ca_peps_norm'] = makeInvalidEarlyAccess('_moonlab_ca_peps_norm');
var _moonlab_ca_peps_expect_pauli = Module['_moonlab_ca_peps_expect_pauli'] = makeInvalidEarlyAccess('_moonlab_ca_peps_expect_pauli');
var _moonlab_ca_peps_prob_z = Module['_moonlab_ca_peps_prob_z'] = makeInvalidEarlyAccess('_moonlab_ca_peps_prob_z');
var _clifford_num_qubits = Module['_clifford_num_qubits'] = makeInvalidEarlyAccess('_clifford_num_qubits');
var _clifford_measure = Module['_clifford_measure'] = makeInvalidEarlyAccess('_clifford_measure');
var _clifford_sample_all = Module['_clifford_sample_all'] = makeInvalidEarlyAccess('_clifford_sample_all');
var _pauli_frame_simd_backend = Module['_pauli_frame_simd_backend'] = makeInvalidEarlyAccess('_pauli_frame_simd_backend');
var _pauli_frame_simd_lanes = Module['_pauli_frame_simd_lanes'] = makeInvalidEarlyAccess('_pauli_frame_simd_lanes');
var _pauli_frame_circuit_num_measurements = Module['_pauli_frame_circuit_num_measurements'] = makeInvalidEarlyAccess('_pauli_frame_circuit_num_measurements');
var _pauli_frame_batch_sample_circuit = Module['_pauli_frame_batch_sample_circuit'] = makeInvalidEarlyAccess('_pauli_frame_batch_sample_circuit');
var _pauli_frame_batch_sample_detectors = Module['_pauli_frame_batch_sample_detectors'] = makeInvalidEarlyAccess('_pauli_frame_batch_sample_detectors');
var _moonlab_uf_decoder_new = Module['_moonlab_uf_decoder_new'] = makeInvalidEarlyAccess('_moonlab_uf_decoder_new');
var _moonlab_uf_decoder_free = Module['_moonlab_uf_decoder_free'] = makeInvalidEarlyAccess('_moonlab_uf_decoder_free');
var _moonlab_uf_decoder_new_correlated = Module['_moonlab_uf_decoder_new_correlated'] = makeInvalidEarlyAccess('_moonlab_uf_decoder_new_correlated');
var _moonlab_uf_decoder_num_edges = Module['_moonlab_uf_decoder_num_edges'] = makeInvalidEarlyAccess('_moonlab_uf_decoder_num_edges');
var _moonlab_uf_decode_batch = Module['_moonlab_uf_decode_batch'] = makeInvalidEarlyAccess('_moonlab_uf_decode_batch');
var _surface_code_clifford_create = Module['_surface_code_clifford_create'] = makeInvalidEarlyAccess('_surface_code_clifford_create');
var _surface_code_clifford_free = Module['_surface_code_clifford_free'] = makeInvalidEarlyAccess('_surface_code_clifford_free');
var _surface_code_clifford_data_index = Module['_surface_code_clifford_data_index'] = makeInvalidEarlyAccess('_surface_code_clifford_data_index');
var _surface_code_clifford_apply_error = Module['_surface_code_clifford_apply_error'] = makeInvalidEarlyAccess('_surface_code_clifford_apply_error');
var _surface_code_clifford_measure_z_syndromes = Module['_surface_code_clifford_measure_z_syndromes'] = makeInvalidEarlyAccess('_surface_code_clifford_measure_z_syndromes');
var _surface_code_clifford_measure_x_syndromes = Module['_surface_code_clifford_measure_x_syndromes'] = makeInvalidEarlyAccess('_surface_code_clifford_measure_x_syndromes');
var _surface_code_clifford_syndrome_weight = Module['_surface_code_clifford_syndrome_weight'] = makeInvalidEarlyAccess('_surface_code_clifford_syndrome_weight');
var _z2_lgt_1d_num_qubits = Module['_z2_lgt_1d_num_qubits'] = makeInvalidEarlyAccess('_z2_lgt_1d_num_qubits');
var _z2_lgt_1d_build_pauli_sum = Module['_z2_lgt_1d_build_pauli_sum'] = makeInvalidEarlyAccess('_z2_lgt_1d_build_pauli_sum');
var _z2_lgt_1d_gauss_law_pauli = Module['_z2_lgt_1d_gauss_law_pauli'] = makeInvalidEarlyAccess('_z2_lgt_1d_gauss_law_pauli');
var _moonlab_abi_version = Module['_moonlab_abi_version'] = makeInvalidEarlyAccess('_moonlab_abi_version');
var _moonlab_get_runtime_capabilities = Module['_moonlab_get_runtime_capabilities'] = makeInvalidEarlyAccess('_moonlab_get_runtime_capabilities');
var _moonlab_qwz_chern = Module['_moonlab_qwz_chern'] = makeInvalidEarlyAccess('_moonlab_qwz_chern');
var _moonlab_dmrg_tfim_energy = Module['_moonlab_dmrg_tfim_energy'] = makeInvalidEarlyAccess('_moonlab_dmrg_tfim_energy');
var _moonlab_dmrg_heisenberg_energy = Module['_moonlab_dmrg_heisenberg_energy'] = makeInvalidEarlyAccess('_moonlab_dmrg_heisenberg_energy');
var _moonlab_ssh_winding = Module['_moonlab_ssh_winding'] = makeInvalidEarlyAccess('_moonlab_ssh_winding');
var _moonlab_kitaev_chain_z2 = Module['_moonlab_kitaev_chain_z2'] = makeInvalidEarlyAccess('_moonlab_kitaev_chain_z2');
var _moonlab_chern_qwz_proj = Module['_moonlab_chern_qwz_proj'] = makeInvalidEarlyAccess('_moonlab_chern_qwz_proj');
var _moonlab_chern_qwz_pt = Module['_moonlab_chern_qwz_pt'] = makeInvalidEarlyAccess('_moonlab_chern_qwz_pt');
var _moonlab_kane_mele_z2 = Module['_moonlab_kane_mele_z2'] = makeInvalidEarlyAccess('_moonlab_kane_mele_z2');
var _moonlab_bhz_z2 = Module['_moonlab_bhz_z2'] = makeInvalidEarlyAccess('_moonlab_bhz_z2');
var _moonlab_hofstadter_chern = Module['_moonlab_hofstadter_chern'] = makeInvalidEarlyAccess('_moonlab_hofstadter_chern');
var _moonlab_status_to_string = Module['_moonlab_status_to_string'] = makeInvalidEarlyAccess('_moonlab_status_to_string');
var _moonlab_tdvp_create_heisenberg = Module['_moonlab_tdvp_create_heisenberg'] = makeInvalidEarlyAccess('_moonlab_tdvp_create_heisenberg');
var _moonlab_tdvp_create_tfim = Module['_moonlab_tdvp_create_tfim'] = makeInvalidEarlyAccess('_moonlab_tdvp_create_tfim');
var _moonlab_tdvp_step = Module['_moonlab_tdvp_step'] = makeInvalidEarlyAccess('_moonlab_tdvp_step');
var _moonlab_tdvp_evolve_to = Module['_moonlab_tdvp_evolve_to'] = makeInvalidEarlyAccess('_moonlab_tdvp_evolve_to');
var _moonlab_tdvp_current_time = Module['_moonlab_tdvp_current_time'] = makeInvalidEarlyAccess('_moonlab_tdvp_current_time');
var _moonlab_tdvp_current_energy = Module['_moonlab_tdvp_current_energy'] = makeInvalidEarlyAccess('_moonlab_tdvp_current_energy');
var _moonlab_tdvp_current_norm = Module['_moonlab_tdvp_current_norm'] = makeInvalidEarlyAccess('_moonlab_tdvp_current_norm');
var _moonlab_tdvp_current_max_bond_dim = Module['_moonlab_tdvp_current_max_bond_dim'] = makeInvalidEarlyAccess('_moonlab_tdvp_current_max_bond_dim');
var _moonlab_tdvp_num_bonds = Module['_moonlab_tdvp_num_bonds'] = makeInvalidEarlyAccess('_moonlab_tdvp_num_bonds');
var _moonlab_tdvp_bond_chi = Module['_moonlab_tdvp_bond_chi'] = makeInvalidEarlyAccess('_moonlab_tdvp_bond_chi');
var _moonlab_tdvp_history_num_steps = Module['_moonlab_tdvp_history_num_steps'] = makeInvalidEarlyAccess('_moonlab_tdvp_history_num_steps');
var _moonlab_tdvp_history_get_step = Module['_moonlab_tdvp_history_get_step'] = makeInvalidEarlyAccess('_moonlab_tdvp_history_get_step');
var _moonlab_tdvp_history_get_bond_chi = Module['_moonlab_tdvp_history_get_bond_chi'] = makeInvalidEarlyAccess('_moonlab_tdvp_history_get_bond_chi');
var _moonlab_tdvp_engine_free = Module['_moonlab_tdvp_engine_free'] = makeInvalidEarlyAccess('_moonlab_tdvp_engine_free');
var _moonlab_anneal_ising_v1 = Module['_moonlab_anneal_ising_v1'] = makeInvalidEarlyAccess('_moonlab_anneal_ising_v1');
var _moonlab_anneal_qubo_v1 = Module['_moonlab_anneal_qubo_v1'] = makeInvalidEarlyAccess('_moonlab_anneal_qubo_v1');
var _moonlab_libirrep_available = Module['_moonlab_libirrep_available'] = makeInvalidEarlyAccess('_moonlab_libirrep_available');
var _moonlab_libirrep_kagome12_e0 = Module['_moonlab_libirrep_kagome12_e0'] = makeInvalidEarlyAccess('_moonlab_libirrep_kagome12_e0');
var _moonlab_libirrep_heisenberg_sector_e0 = Module['_moonlab_libirrep_heisenberg_sector_e0'] = makeInvalidEarlyAccess('_moonlab_libirrep_heisenberg_sector_e0');
var _moonlab_libirrep_surface_code_new = Module['_moonlab_libirrep_surface_code_new'] = makeInvalidEarlyAccess('_moonlab_libirrep_surface_code_new');
var _moonlab_libirrep_toric_code_new = Module['_moonlab_libirrep_toric_code_new'] = makeInvalidEarlyAccess('_moonlab_libirrep_toric_code_new');
var _moonlab_libirrep_color_steane_new = Module['_moonlab_libirrep_color_steane_new'] = makeInvalidEarlyAccess('_moonlab_libirrep_color_steane_new');
var _moonlab_libirrep_color_hamming_15_7_3_new = Module['_moonlab_libirrep_color_hamming_15_7_3_new'] = makeInvalidEarlyAccess('_moonlab_libirrep_color_hamming_15_7_3_new');
var _moonlab_libirrep_bb_72_12_6_new = Module['_moonlab_libirrep_bb_72_12_6_new'] = makeInvalidEarlyAccess('_moonlab_libirrep_bb_72_12_6_new');
var _moonlab_libirrep_bb_144_12_12_new = Module['_moonlab_libirrep_bb_144_12_12_new'] = makeInvalidEarlyAccess('_moonlab_libirrep_bb_144_12_12_new');
var _moonlab_libirrep_bb_288_12_18_new = Module['_moonlab_libirrep_bb_288_12_18_new'] = makeInvalidEarlyAccess('_moonlab_libirrep_bb_288_12_18_new');
var _moonlab_libirrep_hgp_repetition_new = Module['_moonlab_libirrep_hgp_repetition_new'] = makeInvalidEarlyAccess('_moonlab_libirrep_hgp_repetition_new');
var _moonlab_libirrep_qec_free = Module['_moonlab_libirrep_qec_free'] = makeInvalidEarlyAccess('_moonlab_libirrep_qec_free');
var _moonlab_libirrep_qec_n_qubits = Module['_moonlab_libirrep_qec_n_qubits'] = makeInvalidEarlyAccess('_moonlab_libirrep_qec_n_qubits');
var _moonlab_libirrep_qec_n_x_stabs = Module['_moonlab_libirrep_qec_n_x_stabs'] = makeInvalidEarlyAccess('_moonlab_libirrep_qec_n_x_stabs');
var _moonlab_libirrep_qec_n_z_stabs = Module['_moonlab_libirrep_qec_n_z_stabs'] = makeInvalidEarlyAccess('_moonlab_libirrep_qec_n_z_stabs');
var _moonlab_libirrep_qec_logical_qubits = Module['_moonlab_libirrep_qec_logical_qubits'] = makeInvalidEarlyAccess('_moonlab_libirrep_qec_logical_qubits');
var _moonlab_libirrep_qec_distance = Module['_moonlab_libirrep_qec_distance'] = makeInvalidEarlyAccess('_moonlab_libirrep_qec_distance');
var _moonlab_libirrep_qec_get_x_check_row = Module['_moonlab_libirrep_qec_get_x_check_row'] = makeInvalidEarlyAccess('_moonlab_libirrep_qec_get_x_check_row');
var _moonlab_libirrep_qec_get_z_check_row = Module['_moonlab_libirrep_qec_get_z_check_row'] = makeInvalidEarlyAccess('_moonlab_libirrep_qec_get_z_check_row');
var _moonlab_qgtl_circuit_create = Module['_moonlab_qgtl_circuit_create'] = makeInvalidEarlyAccess('_moonlab_qgtl_circuit_create');
var _moonlab_qgtl_circuit_free = Module['_moonlab_qgtl_circuit_free'] = makeInvalidEarlyAccess('_moonlab_qgtl_circuit_free');
var _moonlab_qgtl_circuit_num_qubits = Module['_moonlab_qgtl_circuit_num_qubits'] = makeInvalidEarlyAccess('_moonlab_qgtl_circuit_num_qubits');
var _moonlab_qgtl_circuit_num_gates = Module['_moonlab_qgtl_circuit_num_gates'] = makeInvalidEarlyAccess('_moonlab_qgtl_circuit_num_gates');
var _moonlab_qgtl_add_gate = Module['_moonlab_qgtl_add_gate'] = makeInvalidEarlyAccess('_moonlab_qgtl_add_gate');
var _moonlab_qgtl_add_gate2 = Module['_moonlab_qgtl_add_gate2'] = makeInvalidEarlyAccess('_moonlab_qgtl_add_gate2');
var _moonlab_qgtl_execute = Module['_moonlab_qgtl_execute'] = makeInvalidEarlyAccess('_moonlab_qgtl_execute');
var _moonlab_qgtl_results_free = Module['_moonlab_qgtl_results_free'] = makeInvalidEarlyAccess('_moonlab_qgtl_results_free');
var _moonlab_qgtl_circuit_serialize = Module['_moonlab_qgtl_circuit_serialize'] = makeInvalidEarlyAccess('_moonlab_qgtl_circuit_serialize');
var _moonlab_qgtl_circuit_deserialize = Module['_moonlab_qgtl_circuit_deserialize'] = makeInvalidEarlyAccess('_moonlab_qgtl_circuit_deserialize');
var _moonlab_decoder_slot_name = Module['_moonlab_decoder_slot_name'] = makeInvalidEarlyAccess('_moonlab_decoder_slot_name');
var _moonlab_decoder_slot_available = Module['_moonlab_decoder_slot_available'] = makeInvalidEarlyAccess('_moonlab_decoder_slot_available');
var _moonlab_register_decoder = Module['_moonlab_register_decoder'] = makeInvalidEarlyAccess('_moonlab_register_decoder');
var _moonlab_unregister_decoder = Module['_moonlab_unregister_decoder'] = makeInvalidEarlyAccess('_moonlab_unregister_decoder');
var _moonlab_lookup_decoder = Module['_moonlab_lookup_decoder'] = makeInvalidEarlyAccess('_moonlab_lookup_decoder');
var _moonlab_num_decoders = Module['_moonlab_num_decoders'] = makeInvalidEarlyAccess('_moonlab_num_decoders');
var _moonlab_list_decoders = Module['_moonlab_list_decoders'] = makeInvalidEarlyAccess('_moonlab_list_decoders');
var _moonlab_decoder_decode_by_name = Module['_moonlab_decoder_decode_by_name'] = makeInvalidEarlyAccess('_moonlab_decoder_decode_by_name');
var _moonlab_decoder_decode = Module['_moonlab_decoder_decode'] = makeInvalidEarlyAccess('_moonlab_decoder_decode');
var _moonlab_register_vendor_noise_profile = Module['_moonlab_register_vendor_noise_profile'] = makeInvalidEarlyAccess('_moonlab_register_vendor_noise_profile');
var _moonlab_unregister_vendor_noise_profile = Module['_moonlab_unregister_vendor_noise_profile'] = makeInvalidEarlyAccess('_moonlab_unregister_vendor_noise_profile');
var _moonlab_lookup_vendor_noise_profile = Module['_moonlab_lookup_vendor_noise_profile'] = makeInvalidEarlyAccess('_moonlab_lookup_vendor_noise_profile');
var _moonlab_num_vendor_noise_profiles = Module['_moonlab_num_vendor_noise_profiles'] = makeInvalidEarlyAccess('_moonlab_num_vendor_noise_profiles');
var _moonlab_list_vendor_noise_profiles = Module['_moonlab_list_vendor_noise_profiles'] = makeInvalidEarlyAccess('_moonlab_list_vendor_noise_profiles');
var _moonlab_register_vendor_noise_backend_with_profile = Module['_moonlab_register_vendor_noise_backend_with_profile'] = makeInvalidEarlyAccess('_moonlab_register_vendor_noise_backend_with_profile');
var _moonlab_register_backend = Module['_moonlab_register_backend'] = makeInvalidEarlyAccess('_moonlab_register_backend');
var _moonlab_job_to_json = Module['_moonlab_job_to_json'] = makeInvalidEarlyAccess('_moonlab_job_to_json');
var _moonlab_find_backend = Module['_moonlab_find_backend'] = makeInvalidEarlyAccess('_moonlab_find_backend');
var _moonlab_register_vendor_noise_backends = Module['_moonlab_register_vendor_noise_backends'] = makeInvalidEarlyAccess('_moonlab_register_vendor_noise_backends');
var _moonlab_job_create = Module['_moonlab_job_create'] = makeInvalidEarlyAccess('_moonlab_job_create');
var _moonlab_job_free = Module['_moonlab_job_free'] = makeInvalidEarlyAccess('_moonlab_job_free');
var _moonlab_job_num_qubits = Module['_moonlab_job_num_qubits'] = makeInvalidEarlyAccess('_moonlab_job_num_qubits');
var _moonlab_job_num_gates = Module['_moonlab_job_num_gates'] = makeInvalidEarlyAccess('_moonlab_job_num_gates');
var _moonlab_job_num_shots = Module['_moonlab_job_num_shots'] = makeInvalidEarlyAccess('_moonlab_job_num_shots');
var _moonlab_job_num_workers = Module['_moonlab_job_num_workers'] = makeInvalidEarlyAccess('_moonlab_job_num_workers');
var _moonlab_job_add_gate = Module['_moonlab_job_add_gate'] = makeInvalidEarlyAccess('_moonlab_job_add_gate');
var _moonlab_job_set_num_shots = Module['_moonlab_job_set_num_shots'] = makeInvalidEarlyAccess('_moonlab_job_set_num_shots');
var _moonlab_job_set_num_workers = Module['_moonlab_job_set_num_workers'] = makeInvalidEarlyAccess('_moonlab_job_set_num_workers');
var _moonlab_job_set_rng_seed = Module['_moonlab_job_set_rng_seed'] = makeInvalidEarlyAccess('_moonlab_job_set_rng_seed');
var _moonlab_unregister_backend = Module['_moonlab_unregister_backend'] = makeInvalidEarlyAccess('_moonlab_unregister_backend');
var _moonlab_num_backends = Module['_moonlab_num_backends'] = makeInvalidEarlyAccess('_moonlab_num_backends');
var _moonlab_list_backends = Module['_moonlab_list_backends'] = makeInvalidEarlyAccess('_moonlab_list_backends');
var _moonlab_job_set_backend = Module['_moonlab_job_set_backend'] = makeInvalidEarlyAccess('_moonlab_job_set_backend');
var _moonlab_job_backend = Module['_moonlab_job_backend'] = makeInvalidEarlyAccess('_moonlab_job_backend');
var _moonlab_scheduler_set_completion_hook = Module['_moonlab_scheduler_set_completion_hook'] = makeInvalidEarlyAccess('_moonlab_scheduler_set_completion_hook');
var _moonlab_scheduler_run = Module['_moonlab_scheduler_run'] = makeInvalidEarlyAccess('_moonlab_scheduler_run');
var _moonlab_job_results_free = Module['_moonlab_job_results_free'] = makeInvalidEarlyAccess('_moonlab_job_results_free');
var _quantum_entropy_ctx_create_hw = Module['_quantum_entropy_ctx_create_hw'] = makeInvalidEarlyAccess('_quantum_entropy_ctx_create_hw');
var _quantum_entropy_ctx_destroy = Module['_quantum_entropy_ctx_destroy'] = makeInvalidEarlyAccess('_quantum_entropy_ctx_destroy');
var _fuse_circuit_create = Module['_fuse_circuit_create'] = makeInvalidEarlyAccess('_fuse_circuit_create');
var _fuse_circuit_free = Module['_fuse_circuit_free'] = makeInvalidEarlyAccess('_fuse_circuit_free');
var _fuse_circuit_len = Module['_fuse_circuit_len'] = makeInvalidEarlyAccess('_fuse_circuit_len');
var _fuse_circuit_num_qubits = Module['_fuse_circuit_num_qubits'] = makeInvalidEarlyAccess('_fuse_circuit_num_qubits');
var _fuse_append_h = Module['_fuse_append_h'] = makeInvalidEarlyAccess('_fuse_append_h');
var _fuse_append_x = Module['_fuse_append_x'] = makeInvalidEarlyAccess('_fuse_append_x');
var _fuse_append_y = Module['_fuse_append_y'] = makeInvalidEarlyAccess('_fuse_append_y');
var _fuse_append_z = Module['_fuse_append_z'] = makeInvalidEarlyAccess('_fuse_append_z');
var _fuse_append_s = Module['_fuse_append_s'] = makeInvalidEarlyAccess('_fuse_append_s');
var _fuse_append_sdg = Module['_fuse_append_sdg'] = makeInvalidEarlyAccess('_fuse_append_sdg');
var _fuse_append_t = Module['_fuse_append_t'] = makeInvalidEarlyAccess('_fuse_append_t');
var _fuse_append_tdg = Module['_fuse_append_tdg'] = makeInvalidEarlyAccess('_fuse_append_tdg');
var _fuse_append_phase = Module['_fuse_append_phase'] = makeInvalidEarlyAccess('_fuse_append_phase');
var _fuse_append_rx = Module['_fuse_append_rx'] = makeInvalidEarlyAccess('_fuse_append_rx');
var _fuse_append_ry = Module['_fuse_append_ry'] = makeInvalidEarlyAccess('_fuse_append_ry');
var _fuse_append_rz = Module['_fuse_append_rz'] = makeInvalidEarlyAccess('_fuse_append_rz');
var _fuse_append_u3 = Module['_fuse_append_u3'] = makeInvalidEarlyAccess('_fuse_append_u3');
var _fuse_append_cnot = Module['_fuse_append_cnot'] = makeInvalidEarlyAccess('_fuse_append_cnot');
var _fuse_append_cz = Module['_fuse_append_cz'] = makeInvalidEarlyAccess('_fuse_append_cz');
var _fuse_append_cy = Module['_fuse_append_cy'] = makeInvalidEarlyAccess('_fuse_append_cy');
var _fuse_append_swap = Module['_fuse_append_swap'] = makeInvalidEarlyAccess('_fuse_append_swap');
var _fuse_append_cphase = Module['_fuse_append_cphase'] = makeInvalidEarlyAccess('_fuse_append_cphase');
var _fuse_append_crx = Module['_fuse_append_crx'] = makeInvalidEarlyAccess('_fuse_append_crx');
var _fuse_append_cry = Module['_fuse_append_cry'] = makeInvalidEarlyAccess('_fuse_append_cry');
var _fuse_append_crz = Module['_fuse_append_crz'] = makeInvalidEarlyAccess('_fuse_append_crz');
var _fuse_compile = Module['_fuse_compile'] = makeInvalidEarlyAccess('_fuse_compile');
var _fuse_execute = Module['_fuse_execute'] = makeInvalidEarlyAccess('_fuse_execute');
var _gpu_compute_init = Module['_gpu_compute_init'] = makeInvalidEarlyAccess('_gpu_compute_init');
var _gpu_compute_free = Module['_gpu_compute_free'] = makeInvalidEarlyAccess('_gpu_compute_free');
var _gpu_is_available = Module['_gpu_is_available'] = makeInvalidEarlyAccess('_gpu_is_available');
var _gpu_get_backend_type = Module['_gpu_get_backend_type'] = makeInvalidEarlyAccess('_gpu_get_backend_type');
var _gpu_is_native_accelerated = Module['_gpu_is_native_accelerated'] = makeInvalidEarlyAccess('_gpu_is_native_accelerated');
var _gpu_buffer_create = Module['_gpu_buffer_create'] = makeInvalidEarlyAccess('_gpu_buffer_create');
var _gpu_buffer_create_from_data = Module['_gpu_buffer_create_from_data'] = makeInvalidEarlyAccess('_gpu_buffer_create_from_data');
var _gpu_buffer_write = Module['_gpu_buffer_write'] = makeInvalidEarlyAccess('_gpu_buffer_write');
var _gpu_buffer_read = Module['_gpu_buffer_read'] = makeInvalidEarlyAccess('_gpu_buffer_read');
var _gpu_buffer_free = Module['_gpu_buffer_free'] = makeInvalidEarlyAccess('_gpu_buffer_free');
var _gpu_hadamard = Module['_gpu_hadamard'] = makeInvalidEarlyAccess('_gpu_hadamard');
var _gpu_hadamard_all = Module['_gpu_hadamard_all'] = makeInvalidEarlyAccess('_gpu_hadamard_all');
var _gpu_pauli_x = Module['_gpu_pauli_x'] = makeInvalidEarlyAccess('_gpu_pauli_x');
var _gpu_pauli_z = Module['_gpu_pauli_z'] = makeInvalidEarlyAccess('_gpu_pauli_z');
var _gpu_phase = Module['_gpu_phase'] = makeInvalidEarlyAccess('_gpu_phase');
var _gpu_cnot = Module['_gpu_cnot'] = makeInvalidEarlyAccess('_gpu_cnot');
var _gpu_rz = Module['_gpu_rz'] = makeInvalidEarlyAccess('_gpu_rz');
var _gpu_cz = Module['_gpu_cz'] = makeInvalidEarlyAccess('_gpu_cz');
var _gpu_swap = Module['_gpu_swap'] = makeInvalidEarlyAccess('_gpu_swap');
var _gpu_compute_probabilities = Module['_gpu_compute_probabilities'] = makeInvalidEarlyAccess('_gpu_compute_probabilities');
var _gpu_normalize = Module['_gpu_normalize'] = makeInvalidEarlyAccess('_gpu_normalize');
var _gpu_sum_squared_magnitudes = Module['_gpu_sum_squared_magnitudes'] = makeInvalidEarlyAccess('_gpu_sum_squared_magnitudes');
var _gpu_hadamard_u32 = Module['_gpu_hadamard_u32'] = makeInvalidEarlyAccess('_gpu_hadamard_u32');
var _gpu_hadamard_all_u32 = Module['_gpu_hadamard_all_u32'] = makeInvalidEarlyAccess('_gpu_hadamard_all_u32');
var _gpu_pauli_x_u32 = Module['_gpu_pauli_x_u32'] = makeInvalidEarlyAccess('_gpu_pauli_x_u32');
var _gpu_pauli_z_u32 = Module['_gpu_pauli_z_u32'] = makeInvalidEarlyAccess('_gpu_pauli_z_u32');
var _gpu_phase_u32 = Module['_gpu_phase_u32'] = makeInvalidEarlyAccess('_gpu_phase_u32');
var _gpu_cnot_u32 = Module['_gpu_cnot_u32'] = makeInvalidEarlyAccess('_gpu_cnot_u32');
var _gpu_rz_u32 = Module['_gpu_rz_u32'] = makeInvalidEarlyAccess('_gpu_rz_u32');
var _gpu_cz_u32 = Module['_gpu_cz_u32'] = makeInvalidEarlyAccess('_gpu_cz_u32');
var _gpu_swap_u32 = Module['_gpu_swap_u32'] = makeInvalidEarlyAccess('_gpu_swap_u32');
var _gpu_compute_probabilities_u32 = Module['_gpu_compute_probabilities_u32'] = makeInvalidEarlyAccess('_gpu_compute_probabilities_u32');
var _gpu_normalize_u32 = Module['_gpu_normalize_u32'] = makeInvalidEarlyAccess('_gpu_normalize_u32');
var _gpu_sum_squared_magnitudes_u32 = Module['_gpu_sum_squared_magnitudes_u32'] = makeInvalidEarlyAccess('_gpu_sum_squared_magnitudes_u32');
var _moonlab_nd_config_default = Module['_moonlab_nd_config_default'] = makeInvalidEarlyAccess('_moonlab_nd_config_default');
var _moonlab_nd_state_create = Module['_moonlab_nd_state_create'] = makeInvalidEarlyAccess('_moonlab_nd_state_create');
var _moonlab_nd_state_create_sector = Module['_moonlab_nd_state_create_sector'] = makeInvalidEarlyAccess('_moonlab_nd_state_create_sector');
var _moonlab_nd_state_free = Module['_moonlab_nd_state_free'] = makeInvalidEarlyAccess('_moonlab_nd_state_free');
var _moonlab_nd_state_clone = Module['_moonlab_nd_state_clone'] = makeInvalidEarlyAccess('_moonlab_nd_state_clone');
var _moonlab_nd_set_basis = Module['_moonlab_nd_set_basis'] = makeInvalidEarlyAccess('_moonlab_nd_set_basis');
var _moonlab_nd_get_amplitude = Module['_moonlab_nd_get_amplitude'] = makeInvalidEarlyAccess('_moonlab_nd_get_amplitude');
var _moonlab_nd_apply_2q = Module['_moonlab_nd_apply_2q'] = makeInvalidEarlyAccess('_moonlab_nd_apply_2q');
var _moonlab_nd_apply_mcx = Module['_moonlab_nd_apply_mcx'] = makeInvalidEarlyAccess('_moonlab_nd_apply_mcx');
var _moonlab_nd_apply_x = Module['_moonlab_nd_apply_x'] = makeInvalidEarlyAccess('_moonlab_nd_apply_x');
var _moonlab_nd_apply_y = Module['_moonlab_nd_apply_y'] = makeInvalidEarlyAccess('_moonlab_nd_apply_y');
var _moonlab_nd_apply_z = Module['_moonlab_nd_apply_z'] = makeInvalidEarlyAccess('_moonlab_nd_apply_z');
var _moonlab_nd_apply_h = Module['_moonlab_nd_apply_h'] = makeInvalidEarlyAccess('_moonlab_nd_apply_h');
var _moonlab_nd_apply_s = Module['_moonlab_nd_apply_s'] = makeInvalidEarlyAccess('_moonlab_nd_apply_s');
var _moonlab_nd_apply_t = Module['_moonlab_nd_apply_t'] = makeInvalidEarlyAccess('_moonlab_nd_apply_t');
var _moonlab_nd_apply_rx = Module['_moonlab_nd_apply_rx'] = makeInvalidEarlyAccess('_moonlab_nd_apply_rx');
var _moonlab_nd_apply_ry = Module['_moonlab_nd_apply_ry'] = makeInvalidEarlyAccess('_moonlab_nd_apply_ry');
var _moonlab_nd_apply_rz = Module['_moonlab_nd_apply_rz'] = makeInvalidEarlyAccess('_moonlab_nd_apply_rz');
var _moonlab_nd_apply_cnot = Module['_moonlab_nd_apply_cnot'] = makeInvalidEarlyAccess('_moonlab_nd_apply_cnot');
var _moonlab_nd_apply_cz = Module['_moonlab_nd_apply_cz'] = makeInvalidEarlyAccess('_moonlab_nd_apply_cz');
var _moonlab_nd_apply_swap = Module['_moonlab_nd_apply_swap'] = makeInvalidEarlyAccess('_moonlab_nd_apply_swap');
var _moonlab_nd_apply_givens = Module['_moonlab_nd_apply_givens'] = makeInvalidEarlyAccess('_moonlab_nd_apply_givens');
var _moonlab_nd_flush = Module['_moonlab_nd_flush'] = makeInvalidEarlyAccess('_moonlab_nd_flush');
var _moonlab_nd_expectation_pauli = Module['_moonlab_nd_expectation_pauli'] = makeInvalidEarlyAccess('_moonlab_nd_expectation_pauli');
var _moonlab_nd_norm_sq = Module['_moonlab_nd_norm_sq'] = makeInvalidEarlyAccess('_moonlab_nd_norm_sq');
var _moonlab_nd_inner_product = Module['_moonlab_nd_inner_product'] = makeInvalidEarlyAccess('_moonlab_nd_inner_product');
var _moonlab_nd_sample = Module['_moonlab_nd_sample'] = makeInvalidEarlyAccess('_moonlab_nd_sample');
var _moonlab_nd_convert = Module['_moonlab_nd_convert'] = makeInvalidEarlyAccess('_moonlab_nd_convert');
var _moonlab_nd_telemetry = Module['_moonlab_nd_telemetry'] = makeInvalidEarlyAccess('_moonlab_nd_telemetry');
var _moonlab_pauli_identity = Module['_moonlab_pauli_identity'] = makeInvalidEarlyAccess('_moonlab_pauli_identity');
var _moonlab_pauli_set = Module['_moonlab_pauli_set'] = makeInvalidEarlyAccess('_moonlab_pauli_set');
var _moonlab_pauli_get = Module['_moonlab_pauli_get'] = makeInvalidEarlyAccess('_moonlab_pauli_get');
var _moonlab_pauli_weight = Module['_moonlab_pauli_weight'] = makeInvalidEarlyAccess('_moonlab_pauli_weight');
var _moonlab_pauli_is_diagonal = Module['_moonlab_pauli_is_diagonal'] = makeInvalidEarlyAccess('_moonlab_pauli_is_diagonal');
var _moonlab_pauli_commutes = Module['_moonlab_pauli_commutes'] = makeInvalidEarlyAccess('_moonlab_pauli_commutes');
var _moonlab_pauli_mul = Module['_moonlab_pauli_mul'] = makeInvalidEarlyAccess('_moonlab_pauli_mul');
var _moonlab_pauli_sum_create = Module['_moonlab_pauli_sum_create'] = makeInvalidEarlyAccess('_moonlab_pauli_sum_create');
var _moonlab_pauli_sum_free = Module['_moonlab_pauli_sum_free'] = makeInvalidEarlyAccess('_moonlab_pauli_sum_free');
var _moonlab_pauli_sum_clone = Module['_moonlab_pauli_sum_clone'] = makeInvalidEarlyAccess('_moonlab_pauli_sum_clone');
var _moonlab_pauli_sum_mul = Module['_moonlab_pauli_sum_mul'] = makeInvalidEarlyAccess('_moonlab_pauli_sum_mul');
var _moonlab_pauli_sum_l1_norm = Module['_moonlab_pauli_sum_l1_norm'] = makeInvalidEarlyAccess('_moonlab_pauli_sum_l1_norm');
var _moonlab_pauli_sum_export = Module['_moonlab_pauli_sum_export'] = makeInvalidEarlyAccess('_moonlab_pauli_sum_export');
var _moonlab_spd_config_default = Module['_moonlab_spd_config_default'] = makeInvalidEarlyAccess('_moonlab_spd_config_default');
var _moonlab_spd_apply_h = Module['_moonlab_spd_apply_h'] = makeInvalidEarlyAccess('_moonlab_spd_apply_h');
var _moonlab_spd_apply_s = Module['_moonlab_spd_apply_s'] = makeInvalidEarlyAccess('_moonlab_spd_apply_s');
var _moonlab_spd_apply_sdg = Module['_moonlab_spd_apply_sdg'] = makeInvalidEarlyAccess('_moonlab_spd_apply_sdg');
var _moonlab_spd_apply_cnot = Module['_moonlab_spd_apply_cnot'] = makeInvalidEarlyAccess('_moonlab_spd_apply_cnot');
var _moonlab_spd_apply_cz = Module['_moonlab_spd_apply_cz'] = makeInvalidEarlyAccess('_moonlab_spd_apply_cz');
var _moonlab_spd_apply_pauli_rot = Module['_moonlab_spd_apply_pauli_rot'] = makeInvalidEarlyAccess('_moonlab_spd_apply_pauli_rot');
var _moonlab_spd_apply_depolarizing = Module['_moonlab_spd_apply_depolarizing'] = makeInvalidEarlyAccess('_moonlab_spd_apply_depolarizing');
var _moonlab_spd_apply_dephasing = Module['_moonlab_spd_apply_dephasing'] = makeInvalidEarlyAccess('_moonlab_spd_apply_dephasing');
var _moonlab_spd_apply_amplitude_damping = Module['_moonlab_spd_apply_amplitude_damping'] = makeInvalidEarlyAccess('_moonlab_spd_apply_amplitude_damping');
var _moonlab_spd_expect_zero = Module['_moonlab_spd_expect_zero'] = makeInvalidEarlyAccess('_moonlab_spd_expect_zero');
var _moonlab_spd_tfim_2d_quench = Module['_moonlab_spd_tfim_2d_quench'] = makeInvalidEarlyAccess('_moonlab_spd_tfim_2d_quench');
var _moonlab_fermion_operator = Module['_moonlab_fermion_operator'] = makeInvalidEarlyAccess('_moonlab_fermion_operator');
var _moonlab_fermion_build_hamiltonian = Module['_moonlab_fermion_build_hamiltonian'] = makeInvalidEarlyAccess('_moonlab_fermion_build_hamiltonian');
var _moonlab_fermion_taper_z2 = Module['_moonlab_fermion_taper_z2'] = makeInvalidEarlyAccess('_moonlab_fermion_taper_z2');
var _moonlab_eri_double_factorize = Module['_moonlab_eri_double_factorize'] = makeInvalidEarlyAccess('_moonlab_eri_double_factorize');
var _moonlab_eri_df_free = Module['_moonlab_eri_df_free'] = makeInvalidEarlyAccess('_moonlab_eri_df_free');
var _moonlab_eri_thc_compress = Module['_moonlab_eri_thc_compress'] = makeInvalidEarlyAccess('_moonlab_eri_thc_compress');
var _moonlab_eri_thc_free = Module['_moonlab_eri_thc_free'] = makeInvalidEarlyAccess('_moonlab_eri_thc_free');
var _moonlab_pec_decompose_depolarizing_1q = Module['_moonlab_pec_decompose_depolarizing_1q'] = makeInvalidEarlyAccess('_moonlab_pec_decompose_depolarizing_1q');
var _moonlab_pec_decompose_depolarizing_2q = Module['_moonlab_pec_decompose_depolarizing_2q'] = makeInvalidEarlyAccess('_moonlab_pec_decompose_depolarizing_2q');
var _moonlab_pec_circuit_overhead = Module['_moonlab_pec_circuit_overhead'] = makeInvalidEarlyAccess('_moonlab_pec_circuit_overhead');
var _moonlab_zne_richardson = Module['_moonlab_zne_richardson'] = makeInvalidEarlyAccess('_moonlab_zne_richardson');
var _moonlab_zne_exponential = Module['_moonlab_zne_exponential'] = makeInvalidEarlyAccess('_moonlab_zne_exponential');
var _moonlab_pea_amplified_rate = Module['_moonlab_pea_amplified_rate'] = makeInvalidEarlyAccess('_moonlab_pea_amplified_rate');
var _moonlab_tem_invert_depolarizing_spd = Module['_moonlab_tem_invert_depolarizing_spd'] = makeInvalidEarlyAccess('_moonlab_tem_invert_depolarizing_spd');
var _zne_extrapolate = Module['_zne_extrapolate'] = makeInvalidEarlyAccess('_zne_extrapolate');
var _pec_one_norm_cost = Module['_pec_one_norm_cost'] = makeInvalidEarlyAccess('_pec_one_norm_cost');
var _pec_sample_index = Module['_pec_sample_index'] = makeInvalidEarlyAccess('_pec_sample_index');
var _pec_aggregate = Module['_pec_aggregate'] = makeInvalidEarlyAccess('_pec_aggregate');
var _zne_mitigate = Module['_zne_mitigate'] = makeInvalidEarlyAccess('_zne_mitigate');
var _moonlab_tn_plan_contraction = Module['_moonlab_tn_plan_contraction'] = makeInvalidEarlyAccess('_moonlab_tn_plan_contraction');
var _moonlab_tn_plan_free = Module['_moonlab_tn_plan_free'] = makeInvalidEarlyAccess('_moonlab_tn_plan_free');
var _moonlab_mpdo_truncate_positive = Module['_moonlab_mpdo_truncate_positive'] = makeInvalidEarlyAccess('_moonlab_mpdo_truncate_positive');
var _moonlab_ipeps_create = Module['_moonlab_ipeps_create'] = makeInvalidEarlyAccess('_moonlab_ipeps_create');
var _moonlab_ipeps_free = Module['_moonlab_ipeps_free'] = makeInvalidEarlyAccess('_moonlab_ipeps_free');
var _moonlab_ipeps_set_product = Module['_moonlab_ipeps_set_product'] = makeInvalidEarlyAccess('_moonlab_ipeps_set_product');
var _moonlab_ipeps_simple_update_tfim = Module['_moonlab_ipeps_simple_update_tfim'] = makeInvalidEarlyAccess('_moonlab_ipeps_simple_update_tfim');
var _moonlab_ipeps_ctmrg_expect = Module['_moonlab_ipeps_ctmrg_expect'] = makeInvalidEarlyAccess('_moonlab_ipeps_ctmrg_expect');
var _moonlab_qtci_build = Module['_moonlab_qtci_build'] = makeInvalidEarlyAccess('_moonlab_qtci_build');
var _moonlab_qtci_free = Module['_moonlab_qtci_free'] = makeInvalidEarlyAccess('_moonlab_qtci_free');
var _moonlab_qtci_eval_index = Module['_moonlab_qtci_eval_index'] = makeInvalidEarlyAccess('_moonlab_qtci_eval_index');
var _moonlab_qtci_integrate = Module['_moonlab_qtci_integrate'] = makeInvalidEarlyAccess('_moonlab_qtci_integrate');
var _moonlab_lindblad_evolve = Module['_moonlab_lindblad_evolve'] = makeInvalidEarlyAccess('_moonlab_lindblad_evolve');
var _moonlab_mcwf_evolve = Module['_moonlab_mcwf_evolve'] = makeInvalidEarlyAccess('_moonlab_mcwf_evolve');
var _moonlab_heom_evolve = Module['_moonlab_heom_evolve'] = makeInvalidEarlyAccess('_moonlab_heom_evolve');
var _moonlab_tempo_spin_boson = Module['_moonlab_tempo_spin_boson'] = makeInvalidEarlyAccess('_moonlab_tempo_spin_boson');
var _moonlab_grape_eval_grad = Module['_moonlab_grape_eval_grad'] = makeInvalidEarlyAccess('_moonlab_grape_eval_grad');
var _moonlab_grape_optimize = Module['_moonlab_grape_optimize'] = makeInvalidEarlyAccess('_moonlab_grape_optimize');
var _moonlab_krotov_optimize = Module['_moonlab_krotov_optimize'] = makeInvalidEarlyAccess('_moonlab_krotov_optimize');
var _moonlab_qfi_density_matrix = Module['_moonlab_qfi_density_matrix'] = makeInvalidEarlyAccess('_moonlab_qfi_density_matrix');
var _moonlab_spin_squeezing_wineland = Module['_moonlab_spin_squeezing_wineland'] = makeInvalidEarlyAccess('_moonlab_spin_squeezing_wineland');
var _moonlab_nv_magnetometry_ramsey = Module['_moonlab_nv_magnetometry_ramsey'] = makeInvalidEarlyAccess('_moonlab_nv_magnetometry_ramsey');
var _moonlab_parity_from_dense = Module['_moonlab_parity_from_dense'] = makeInvalidEarlyAccess('_moonlab_parity_from_dense');
var _moonlab_parity_free = Module['_moonlab_parity_free'] = makeInvalidEarlyAccess('_moonlab_parity_free');
var _moonlab_parity_steane_7_1_3 = Module['_moonlab_parity_steane_7_1_3'] = makeInvalidEarlyAccess('_moonlab_parity_steane_7_1_3');
var _moonlab_parity_bivariate_bicycle_72_12_6 = Module['_moonlab_parity_bivariate_bicycle_72_12_6'] = makeInvalidEarlyAccess('_moonlab_parity_bivariate_bicycle_72_12_6');
var _moonlab_parity_syndrome = Module['_moonlab_parity_syndrome'] = makeInvalidEarlyAccess('_moonlab_parity_syndrome');
var _moonlab_qldpc_config_default = Module['_moonlab_qldpc_config_default'] = makeInvalidEarlyAccess('_moonlab_qldpc_config_default');
var _moonlab_qldpc_decode = Module['_moonlab_qldpc_decode'] = makeInvalidEarlyAccess('_moonlab_qldpc_decode');
var _moonlab_qldpc_decode_erasure = Module['_moonlab_qldpc_decode_erasure'] = makeInvalidEarlyAccess('_moonlab_qldpc_decode_erasure');
var _moonlab_magic_state_cultivation_estimate = Module['_moonlab_magic_state_cultivation_estimate'] = makeInvalidEarlyAccess('_moonlab_magic_state_cultivation_estimate');
var _moonlab_mwpm_decoder_new = Module['_moonlab_mwpm_decoder_new'] = makeInvalidEarlyAccess('_moonlab_mwpm_decoder_new');
var _moonlab_mwpm_decoder_free = Module['_moonlab_mwpm_decoder_free'] = makeInvalidEarlyAccess('_moonlab_mwpm_decoder_free');
var _moonlab_mwpm_decoder_new_sparse = Module['_moonlab_mwpm_decoder_new_sparse'] = makeInvalidEarlyAccess('_moonlab_mwpm_decoder_new_sparse');
var _moonlab_mwpm_decoder_new_correlated = Module['_moonlab_mwpm_decoder_new_correlated'] = makeInvalidEarlyAccess('_moonlab_mwpm_decoder_new_correlated');
var _moonlab_mwpm_decoder_new_sparse_correlated = Module['_moonlab_mwpm_decoder_new_sparse_correlated'] = makeInvalidEarlyAccess('_moonlab_mwpm_decoder_new_sparse_correlated');
var _moonlab_mwpm_decoder_set_weight_mode = Module['_moonlab_mwpm_decoder_set_weight_mode'] = makeInvalidEarlyAccess('_moonlab_mwpm_decoder_set_weight_mode');
var _moonlab_mwpm_decoder_weight_mode = Module['_moonlab_mwpm_decoder_weight_mode'] = makeInvalidEarlyAccess('_moonlab_mwpm_decoder_weight_mode');
var _moonlab_mwpm_decoder_num_edges = Module['_moonlab_mwpm_decoder_num_edges'] = makeInvalidEarlyAccess('_moonlab_mwpm_decoder_num_edges');
var _moonlab_mwpm_decode_batch_weights = Module['_moonlab_mwpm_decode_batch_weights'] = makeInvalidEarlyAccess('_moonlab_mwpm_decode_batch_weights');
var _moonlab_mwpm_decode_batch = Module['_moonlab_mwpm_decode_batch'] = makeInvalidEarlyAccess('_moonlab_mwpm_decode_batch');
var _moonlab_stim_circuit_parse = Module['_moonlab_stim_circuit_parse'] = makeInvalidEarlyAccess('_moonlab_stim_circuit_parse');
var _moonlab_stim_circuit_free = Module['_moonlab_stim_circuit_free'] = makeInvalidEarlyAccess('_moonlab_stim_circuit_free');
var _moonlab_stim_circuit_parse_file = Module['_moonlab_stim_circuit_parse_file'] = makeInvalidEarlyAccess('_moonlab_stim_circuit_parse_file');
var _moonlab_stim_circuit_num_qubits = Module['_moonlab_stim_circuit_num_qubits'] = makeInvalidEarlyAccess('_moonlab_stim_circuit_num_qubits');
var _moonlab_stim_circuit_num_measurements = Module['_moonlab_stim_circuit_num_measurements'] = makeInvalidEarlyAccess('_moonlab_stim_circuit_num_measurements');
var _moonlab_stim_circuit_num_detectors = Module['_moonlab_stim_circuit_num_detectors'] = makeInvalidEarlyAccess('_moonlab_stim_circuit_num_detectors');
var _moonlab_stim_circuit_num_observables = Module['_moonlab_stim_circuit_num_observables'] = makeInvalidEarlyAccess('_moonlab_stim_circuit_num_observables');
var _moonlab_stim_circuit_num_ticks = Module['_moonlab_stim_circuit_num_ticks'] = makeInvalidEarlyAccess('_moonlab_stim_circuit_num_ticks');
var _moonlab_stim_circuit_qubit_coords = Module['_moonlab_stim_circuit_qubit_coords'] = makeInvalidEarlyAccess('_moonlab_stim_circuit_qubit_coords');
var _moonlab_stim_circuit_detector_coords = Module['_moonlab_stim_circuit_detector_coords'] = makeInvalidEarlyAccess('_moonlab_stim_circuit_detector_coords');
var _moonlab_stim_circuit_num_ops = Module['_moonlab_stim_circuit_num_ops'] = makeInvalidEarlyAccess('_moonlab_stim_circuit_num_ops');
var _moonlab_stim_circuit_num_channel_args = Module['_moonlab_stim_circuit_num_channel_args'] = makeInvalidEarlyAccess('_moonlab_stim_circuit_num_channel_args');
var _moonlab_stim_circuit_lower = Module['_moonlab_stim_circuit_lower'] = makeInvalidEarlyAccess('_moonlab_stim_circuit_lower');
var _moonlab_stim_circuit_detector_csr = Module['_moonlab_stim_circuit_detector_csr'] = makeInvalidEarlyAccess('_moonlab_stim_circuit_detector_csr');
var _moonlab_stim_circuit_observable_csr = Module['_moonlab_stim_circuit_observable_csr'] = makeInvalidEarlyAccess('_moonlab_stim_circuit_observable_csr');
var _moonlab_stim_circuit_measurement_inversions = Module['_moonlab_stim_circuit_measurement_inversions'] = makeInvalidEarlyAccess('_moonlab_stim_circuit_measurement_inversions');
var _moonlab_stim_circuit_to_text = Module['_moonlab_stim_circuit_to_text'] = makeInvalidEarlyAccess('_moonlab_stim_circuit_to_text');
var _moonlab_stim_text_free = Module['_moonlab_stim_text_free'] = makeInvalidEarlyAccess('_moonlab_stim_text_free');
var _moonlab_stim_circuit_sample_measurements = Module['_moonlab_stim_circuit_sample_measurements'] = makeInvalidEarlyAccess('_moonlab_stim_circuit_sample_measurements');
var _moonlab_stim_circuit_sample_detectors = Module['_moonlab_stim_circuit_sample_detectors'] = makeInvalidEarlyAccess('_moonlab_stim_circuit_sample_detectors');
var _moonlab_dem_free = Module['_moonlab_dem_free'] = makeInvalidEarlyAccess('_moonlab_dem_free');
var _moonlab_dem_parse = Module['_moonlab_dem_parse'] = makeInvalidEarlyAccess('_moonlab_dem_parse');
var _moonlab_dem_parse_file = Module['_moonlab_dem_parse_file'] = makeInvalidEarlyAccess('_moonlab_dem_parse_file');
var _moonlab_dem_num_detectors = Module['_moonlab_dem_num_detectors'] = makeInvalidEarlyAccess('_moonlab_dem_num_detectors');
var _moonlab_dem_num_observables = Module['_moonlab_dem_num_observables'] = makeInvalidEarlyAccess('_moonlab_dem_num_observables');
var _moonlab_dem_num_edges = Module['_moonlab_dem_num_edges'] = makeInvalidEarlyAccess('_moonlab_dem_num_edges');
var _moonlab_dem_num_correlations = Module['_moonlab_dem_num_correlations'] = makeInvalidEarlyAccess('_moonlab_dem_num_correlations');
var _moonlab_dem_num_hyperedges = Module['_moonlab_dem_num_hyperedges'] = makeInvalidEarlyAccess('_moonlab_dem_num_hyperedges');
var _moonlab_dem_num_detectorless = Module['_moonlab_dem_num_detectorless'] = makeInvalidEarlyAccess('_moonlab_dem_num_detectorless');
var _moonlab_dem_edges = Module['_moonlab_dem_edges'] = makeInvalidEarlyAccess('_moonlab_dem_edges');
var _moonlab_dem_correlations = Module['_moonlab_dem_correlations'] = makeInvalidEarlyAccess('_moonlab_dem_correlations');
var _moonlab_dem_detector_coords = Module['_moonlab_dem_detector_coords'] = makeInvalidEarlyAccess('_moonlab_dem_detector_coords');
var _moonlab_dem_make_uf_decoder = Module['_moonlab_dem_make_uf_decoder'] = makeInvalidEarlyAccess('_moonlab_dem_make_uf_decoder');
var _moonlab_dem_to_text = Module['_moonlab_dem_to_text'] = makeInvalidEarlyAccess('_moonlab_dem_to_text');
var _moonlab_dem_text_from_edges = Module['_moonlab_dem_text_from_edges'] = makeInvalidEarlyAccess('_moonlab_dem_text_from_edges');
var _moonlab_ir_create = Module['_moonlab_ir_create'] = makeInvalidEarlyAccess('_moonlab_ir_create');
var _moonlab_ir_free = Module['_moonlab_ir_free'] = makeInvalidEarlyAccess('_moonlab_ir_free');
var _moonlab_ir_clone = Module['_moonlab_ir_clone'] = makeInvalidEarlyAccess('_moonlab_ir_clone');
var _moonlab_ir_append = Module['_moonlab_ir_append'] = makeInvalidEarlyAccess('_moonlab_ir_append');
var _moonlab_ir_parse_qasm3 = Module['_moonlab_ir_parse_qasm3'] = makeInvalidEarlyAccess('_moonlab_ir_parse_qasm3');
var _moonlab_ir_emit_qasm3 = Module['_moonlab_ir_emit_qasm3'] = makeInvalidEarlyAccess('_moonlab_ir_emit_qasm3');
var _moonlab_ir_emit_qir = Module['_moonlab_ir_emit_qir'] = makeInvalidEarlyAccess('_moonlab_ir_emit_qir');
var _moonlab_ir_optimize_zx = Module['_moonlab_ir_optimize_zx'] = makeInvalidEarlyAccess('_moonlab_ir_optimize_zx');
var _moonlab_ir_synthesize_rz_clifford_t = Module['_moonlab_ir_synthesize_rz_clifford_t'] = makeInvalidEarlyAccess('_moonlab_ir_synthesize_rz_clifford_t');
var _moonlab_ir_route_sabre = Module['_moonlab_ir_route_sabre'] = makeInvalidEarlyAccess('_moonlab_ir_route_sabre');
var _moonlab_ir_check_equivalence = Module['_moonlab_ir_check_equivalence'] = makeInvalidEarlyAccess('_moonlab_ir_check_equivalence');
var _moonlab_ir_execute_k0 = Module['_moonlab_ir_execute_k0'] = makeInvalidEarlyAccess('_moonlab_ir_execute_k0');
var _moonlab_qre_estimate_circuit = Module['_moonlab_qre_estimate_circuit'] = makeInvalidEarlyAccess('_moonlab_qre_estimate_circuit');
var _moonlab_cryptanalysis_estimate = Module['_moonlab_cryptanalysis_estimate'] = makeInvalidEarlyAccess('_moonlab_cryptanalysis_estimate');
var _sha3_update = Module['_sha3_update'] = makeInvalidEarlyAccess('_sha3_update');
var _sha3_256_init = Module['_sha3_256_init'] = makeInvalidEarlyAccess('_sha3_256_init');
var _sha3_512_init = Module['_sha3_512_init'] = makeInvalidEarlyAccess('_sha3_512_init');
var _sha3_final = Module['_sha3_final'] = makeInvalidEarlyAccess('_sha3_final');
var _sha3_256 = Module['_sha3_256'] = makeInvalidEarlyAccess('_sha3_256');
var _sha3_512 = Module['_sha3_512'] = makeInvalidEarlyAccess('_sha3_512');
var _sha3_224 = Module['_sha3_224'] = makeInvalidEarlyAccess('_sha3_224');
var _sha3_384 = Module['_sha3_384'] = makeInvalidEarlyAccess('_sha3_384');
var _shake128_init = Module['_shake128_init'] = makeInvalidEarlyAccess('_shake128_init');
var _shake256_init = Module['_shake256_init'] = makeInvalidEarlyAccess('_shake256_init');
var _shake_squeeze = Module['_shake_squeeze'] = makeInvalidEarlyAccess('_shake_squeeze');
var _shake128 = Module['_shake128'] = makeInvalidEarlyAccess('_shake128');
var _shake256 = Module['_shake256'] = makeInvalidEarlyAccess('_shake256');
var _aes256_init = Module['_aes256_init'] = makeInvalidEarlyAccess('_aes256_init');
var _aes256_encrypt_block = Module['_aes256_encrypt_block'] = makeInvalidEarlyAccess('_aes256_encrypt_block');
var _ctr_drbg_init = Module['_ctr_drbg_init'] = makeInvalidEarlyAccess('_ctr_drbg_init');
var _ctr_drbg_generate = Module['_ctr_drbg_generate'] = makeInvalidEarlyAccess('_ctr_drbg_generate');
var _moonlab_mlkem512_keygen = Module['_moonlab_mlkem512_keygen'] = makeInvalidEarlyAccess('_moonlab_mlkem512_keygen');
var _moonlab_mlkem512_encaps = Module['_moonlab_mlkem512_encaps'] = makeInvalidEarlyAccess('_moonlab_mlkem512_encaps');
var _moonlab_mlkem512_decaps = Module['_moonlab_mlkem512_decaps'] = makeInvalidEarlyAccess('_moonlab_mlkem512_decaps');
var _moonlab_mlkem768_keygen = Module['_moonlab_mlkem768_keygen'] = makeInvalidEarlyAccess('_moonlab_mlkem768_keygen');
var _moonlab_mlkem768_encaps = Module['_moonlab_mlkem768_encaps'] = makeInvalidEarlyAccess('_moonlab_mlkem768_encaps');
var _moonlab_mlkem768_decaps = Module['_moonlab_mlkem768_decaps'] = makeInvalidEarlyAccess('_moonlab_mlkem768_decaps');
var _moonlab_mlkem1024_keygen = Module['_moonlab_mlkem1024_keygen'] = makeInvalidEarlyAccess('_moonlab_mlkem1024_keygen');
var _moonlab_mlkem1024_encaps = Module['_moonlab_mlkem1024_encaps'] = makeInvalidEarlyAccess('_moonlab_mlkem1024_encaps');
var _moonlab_mlkem1024_decaps = Module['_moonlab_mlkem1024_decaps'] = makeInvalidEarlyAccess('_moonlab_mlkem1024_decaps');
var _moonlab_mlkem512_check_ek = Module['_moonlab_mlkem512_check_ek'] = makeInvalidEarlyAccess('_moonlab_mlkem512_check_ek');
var _moonlab_mlkem512_check_dk = Module['_moonlab_mlkem512_check_dk'] = makeInvalidEarlyAccess('_moonlab_mlkem512_check_dk');
var _moonlab_mlkem768_check_ek = Module['_moonlab_mlkem768_check_ek'] = makeInvalidEarlyAccess('_moonlab_mlkem768_check_ek');
var _moonlab_mlkem768_check_dk = Module['_moonlab_mlkem768_check_dk'] = makeInvalidEarlyAccess('_moonlab_mlkem768_check_dk');
var _moonlab_mlkem1024_check_ek = Module['_moonlab_mlkem1024_check_ek'] = makeInvalidEarlyAccess('_moonlab_mlkem1024_check_ek');
var _moonlab_mlkem1024_check_dk = Module['_moonlab_mlkem1024_check_dk'] = makeInvalidEarlyAccess('_moonlab_mlkem1024_check_dk');
var _moonlab_mlkem512_keygen_qrng = Module['_moonlab_mlkem512_keygen_qrng'] = makeInvalidEarlyAccess('_moonlab_mlkem512_keygen_qrng');
var _moonlab_qrng_bytes = Module['_moonlab_qrng_bytes'] = makeInvalidEarlyAccess('_moonlab_qrng_bytes');
var _moonlab_mlkem512_encaps_qrng = Module['_moonlab_mlkem512_encaps_qrng'] = makeInvalidEarlyAccess('_moonlab_mlkem512_encaps_qrng');
var _moonlab_mlkem768_keygen_qrng = Module['_moonlab_mlkem768_keygen_qrng'] = makeInvalidEarlyAccess('_moonlab_mlkem768_keygen_qrng');
var _moonlab_mlkem768_encaps_qrng = Module['_moonlab_mlkem768_encaps_qrng'] = makeInvalidEarlyAccess('_moonlab_mlkem768_encaps_qrng');
var _moonlab_mlkem1024_keygen_qrng = Module['_moonlab_mlkem1024_keygen_qrng'] = makeInvalidEarlyAccess('_moonlab_mlkem1024_keygen_qrng');
var _moonlab_mlkem1024_encaps_qrng = Module['_moonlab_mlkem1024_encaps_qrng'] = makeInvalidEarlyAccess('_moonlab_mlkem1024_encaps_qrng');
var _moonlab_mldsa_keygen = Module['_moonlab_mldsa_keygen'] = makeInvalidEarlyAccess('_moonlab_mldsa_keygen');
var _moonlab_mldsa_sign = Module['_moonlab_mldsa_sign'] = makeInvalidEarlyAccess('_moonlab_mldsa_sign');
var _moonlab_mldsa_verify = Module['_moonlab_mldsa_verify'] = makeInvalidEarlyAccess('_moonlab_mldsa_verify');
var _moonlab_slhdsa_keygen = Module['_moonlab_slhdsa_keygen'] = makeInvalidEarlyAccess('_moonlab_slhdsa_keygen');
var _moonlab_slhdsa_sign = Module['_moonlab_slhdsa_sign'] = makeInvalidEarlyAccess('_moonlab_slhdsa_sign');
var _moonlab_slhdsa_verify = Module['_moonlab_slhdsa_verify'] = makeInvalidEarlyAccess('_moonlab_slhdsa_verify');
var _moonlab_fndsa_keygen = Module['_moonlab_fndsa_keygen'] = makeInvalidEarlyAccess('_moonlab_fndsa_keygen');
var _moonlab_fndsa_sign = Module['_moonlab_fndsa_sign'] = makeInvalidEarlyAccess('_moonlab_fndsa_sign');
var _moonlab_fndsa_verify = Module['_moonlab_fndsa_verify'] = makeInvalidEarlyAccess('_moonlab_fndsa_verify');
var _moonlab_hqc_keygen = Module['_moonlab_hqc_keygen'] = makeInvalidEarlyAccess('_moonlab_hqc_keygen');
var _moonlab_hqc_encaps = Module['_moonlab_hqc_encaps'] = makeInvalidEarlyAccess('_moonlab_hqc_encaps');
var _moonlab_hqc_decaps = Module['_moonlab_hqc_decaps'] = makeInvalidEarlyAccess('_moonlab_hqc_decaps');
var _moonlab_eat_diqrng_certify = Module['_moonlab_eat_diqrng_certify'] = makeInvalidEarlyAccess('_moonlab_eat_diqrng_certify');
var _qrng_di_min_entropy_from_chsh = Module['_qrng_di_min_entropy_from_chsh'] = makeInvalidEarlyAccess('_qrng_di_min_entropy_from_chsh');
var _qrng_di_toeplitz_extract = Module['_qrng_di_toeplitz_extract'] = makeInvalidEarlyAccess('_qrng_di_toeplitz_extract');
var _qrng_di_raw_bytes_for_output = Module['_qrng_di_raw_bytes_for_output'] = makeInvalidEarlyAccess('_qrng_di_raw_bytes_for_output');
var _moonlab_chem_adapt_select_operator = Module['_moonlab_chem_adapt_select_operator'] = makeInvalidEarlyAccess('_moonlab_chem_adapt_select_operator');
var _moonlab_tcad_transmon_solve = Module['_moonlab_tcad_transmon_solve'] = makeInvalidEarlyAccess('_moonlab_tcad_transmon_solve');
var _moonlab_tcad_fluxonium_solve = Module['_moonlab_tcad_fluxonium_solve'] = makeInvalidEarlyAccess('_moonlab_tcad_fluxonium_solve');
var _moonlab_tcad_pyepr_extract = Module['_moonlab_tcad_pyepr_extract'] = makeInvalidEarlyAccess('_moonlab_tcad_pyepr_extract');
var _moonlab_tcad_tls_t1_budget = Module['_moonlab_tcad_tls_t1_budget'] = makeInvalidEarlyAccess('_moonlab_tcad_tls_t1_budget');
var _moonlab_tcad_fab_yield_mc = Module['_moonlab_tcad_fab_yield_mc'] = makeInvalidEarlyAccess('_moonlab_tcad_fab_yield_mc');
var _moonlab_tcad_sige_valley_splitting = Module['_moonlab_tcad_sige_valley_splitting'] = makeInvalidEarlyAccess('_moonlab_tcad_sige_valley_splitting');
var _moonlab_hw_rydberg_blockade = Module['_moonlab_hw_rydberg_blockade'] = makeInvalidEarlyAccess('_moonlab_hw_rydberg_blockade');
var _moonlab_hw_trapped_ion_ms_gate = Module['_moonlab_hw_trapped_ion_ms_gate'] = makeInvalidEarlyAccess('_moonlab_hw_trapped_ion_ms_gate');
var _moonlab_photonic_gkp_logical_error = Module['_moonlab_photonic_gkp_logical_error'] = makeInvalidEarlyAccess('_moonlab_photonic_gkp_logical_error');
var _moonlab_dmft_hubbard_bethe = Module['_moonlab_dmft_hubbard_bethe'] = makeInvalidEarlyAccess('_moonlab_dmft_hubbard_bethe');
var _moonlab_wannier90_parse_hr_dat = Module['_moonlab_wannier90_parse_hr_dat'] = makeInvalidEarlyAccess('_moonlab_wannier90_parse_hr_dat');
var _moonlab_wannier90_free = Module['_moonlab_wannier90_free'] = makeInvalidEarlyAccess('_moonlab_wannier90_free');
var _moonlab_materials_flatband_superfluid = Module['_moonlab_materials_flatband_superfluid'] = makeInvalidEarlyAccess('_moonlab_materials_flatband_superfluid');
var _moonlab_lgt_schwinger_exact = Module['_moonlab_lgt_schwinger_exact'] = makeInvalidEarlyAccess('_moonlab_lgt_schwinger_exact');
var _moonlab_lgt_sun_plaquette = Module['_moonlab_lgt_sun_plaquette'] = makeInvalidEarlyAccess('_moonlab_lgt_sun_plaquette');
var _moonlab_fcidump_parse = Module['_moonlab_fcidump_parse'] = makeInvalidEarlyAccess('_moonlab_fcidump_parse');
var _moonlab_fcidump_free = Module['_moonlab_fcidump_free'] = makeInvalidEarlyAccess('_moonlab_fcidump_free');
var _moonlab_chem_sqd_solve = Module['_moonlab_chem_sqd_solve'] = makeInvalidEarlyAccess('_moonlab_chem_sqd_solve');
var _moonlab_chem_skqd_solve = Module['_moonlab_chem_skqd_solve'] = makeInvalidEarlyAccess('_moonlab_chem_skqd_solve');
var _moonlab_chem_aimd_nuclear_force = Module['_moonlab_chem_aimd_nuclear_force'] = makeInvalidEarlyAccess('_moonlab_chem_aimd_nuclear_force');
var _moonlab_chem_vibronic_holstein = Module['_moonlab_chem_vibronic_holstein'] = makeInvalidEarlyAccess('_moonlab_chem_vibronic_holstein');
var _moonlab_qsvt_apply_hermitian = Module['_moonlab_qsvt_apply_hermitian'] = makeInvalidEarlyAccess('_moonlab_qsvt_apply_hermitian');
var _moonlab_pde_carleman_burgers_ode = Module['_moonlab_pde_carleman_burgers_ode'] = makeInvalidEarlyAccess('_moonlab_pde_carleman_burgers_ode');
var _moonlab_pde_schrodingerisation_heat_1d = Module['_moonlab_pde_schrodingerisation_heat_1d'] = makeInvalidEarlyAccess('_moonlab_pde_schrodingerisation_heat_1d');
var _moonlab_iqae_estimate = Module['_moonlab_iqae_estimate'] = makeInvalidEarlyAccess('_moonlab_iqae_estimate');
var _moonlab_shadows_collect_pauli = Module['_moonlab_shadows_collect_pauli'] = makeInvalidEarlyAccess('_moonlab_shadows_collect_pauli');
var _moonlab_shadows_predict_pauli = Module['_moonlab_shadows_predict_pauli'] = makeInvalidEarlyAccess('_moonlab_shadows_predict_pauli');
var _moonlab_gst_reconstruct_1q = Module['_moonlab_gst_reconstruct_1q'] = makeInvalidEarlyAccess('_moonlab_gst_reconstruct_1q');
var _moonlab_net_repeater_chain = Module['_moonlab_net_repeater_chain'] = makeInvalidEarlyAccess('_moonlab_net_repeater_chain');
var _moonlab_net_qkd_rates = Module['_moonlab_net_qkd_rates'] = makeInvalidEarlyAccess('_moonlab_net_qkd_rates');
var _moonlab_hep_neutrino_oscillations = Module['_moonlab_hep_neutrino_oscillations'] = makeInvalidEarlyAccess('_moonlab_hep_neutrino_oscillations');
var _moonlab_hep_syk_otoc = Module['_moonlab_hep_syk_otoc'] = makeInvalidEarlyAccess('_moonlab_hep_syk_otoc');
var _moonlab_bio_fmo_7site_transfer = Module['_moonlab_bio_fmo_7site_transfer'] = makeInvalidEarlyAccess('_moonlab_bio_fmo_7site_transfer');
var _moonlab_bio_quantum_battery = Module['_moonlab_bio_quantum_battery'] = makeInvalidEarlyAccess('_moonlab_bio_quantum_battery');
var _moonlab_ml_qnn_forward_backward_batch = Module['_moonlab_ml_qnn_forward_backward_batch'] = makeInvalidEarlyAccess('_moonlab_ml_qnn_forward_backward_batch');
var _moonlab_ml_qnn_hvp = Module['_moonlab_ml_qnn_hvp'] = makeInvalidEarlyAccess('_moonlab_ml_qnn_hvp');
var _moonlab_ml_tt_lora_compress = Module['_moonlab_ml_tt_lora_compress'] = makeInvalidEarlyAccess('_moonlab_ml_tt_lora_compress');
var _moonlab_ml_tt_lora_forward_backward = Module['_moonlab_ml_tt_lora_forward_backward'] = makeInvalidEarlyAccess('_moonlab_ml_tt_lora_forward_backward');
var _moonlab_ml_born_create = Module['_moonlab_ml_born_create'] = makeInvalidEarlyAccess('_moonlab_ml_born_create');
var _moonlab_ml_born_free = Module['_moonlab_ml_born_free'] = makeInvalidEarlyAccess('_moonlab_ml_born_free');
var _moonlab_ml_born_prob = Module['_moonlab_ml_born_prob'] = makeInvalidEarlyAccess('_moonlab_ml_born_prob');
var _moonlab_ml_born_sample = Module['_moonlab_ml_born_sample'] = makeInvalidEarlyAccess('_moonlab_ml_born_sample');
var _moonlab_ml_diagnose_trainability = Module['_moonlab_ml_diagnose_trainability'] = makeInvalidEarlyAccess('_moonlab_ml_diagnose_trainability');
var _moonlab_ml_projected_quantum_kernel = Module['_moonlab_ml_projected_quantum_kernel'] = makeInvalidEarlyAccess('_moonlab_ml_projected_quantum_kernel');
var _moonlab_ml_eqnn_forward = Module['_moonlab_ml_eqnn_forward'] = makeInvalidEarlyAccess('_moonlab_ml_eqnn_forward');
var _moonlab_ml_qrc_features = Module['_moonlab_ml_qrc_features'] = makeInvalidEarlyAccess('_moonlab_ml_qrc_features');
var _moonlab_ml_qbm_free_energy = Module['_moonlab_ml_qbm_free_energy'] = makeInvalidEarlyAccess('_moonlab_ml_qbm_free_energy');
var _shor_ecdlp_estimate = Module['_shor_ecdlp_estimate'] = makeInvalidEarlyAccess('_shor_ecdlp_estimate');
var _shor_ecdlp_ftqc_estimate = Module['_shor_ecdlp_ftqc_estimate'] = makeInvalidEarlyAccess('_shor_ecdlp_ftqc_estimate');
var _shor_ecdlp_params_secp256k1 = Module['_shor_ecdlp_params_secp256k1'] = makeInvalidEarlyAccess('_shor_ecdlp_params_secp256k1');
var _shor_ecdlp_params_p256 = Module['_shor_ecdlp_params_p256'] = makeInvalidEarlyAccess('_shor_ecdlp_params_p256');
var _shor_ecdlp_params_curve25519 = Module['_shor_ecdlp_params_curve25519'] = makeInvalidEarlyAccess('_shor_ecdlp_params_curve25519');
var _unitary_operator_create = Module['_unitary_operator_create'] = makeInvalidEarlyAccess('_unitary_operator_create');
var _unitary_operator_free = Module['_unitary_operator_free'] = makeInvalidEarlyAccess('_unitary_operator_free');
var _eigenstate_create = Module['_eigenstate_create'] = makeInvalidEarlyAccess('_eigenstate_create');
var _eigenstate_free = Module['_eigenstate_free'] = makeInvalidEarlyAccess('_eigenstate_free');
var _qpe_apply_controlled_unitary_power = Module['_qpe_apply_controlled_unitary_power'] = makeInvalidEarlyAccess('_qpe_apply_controlled_unitary_power');
var _qpe_bitstring_to_phase = Module['_qpe_bitstring_to_phase'] = makeInvalidEarlyAccess('_qpe_bitstring_to_phase');
var _qpe_create_phase_gate = Module['_qpe_create_phase_gate'] = makeInvalidEarlyAccess('_qpe_create_phase_gate');
var _qpe_create_t_gate = Module['_qpe_create_t_gate'] = makeInvalidEarlyAccess('_qpe_create_t_gate');
var _qpe_create_rz_gate = Module['_qpe_create_rz_gate'] = makeInvalidEarlyAccess('_qpe_create_rz_gate');
var _jw_operator_free = Module['_jw_operator_free'] = makeInvalidEarlyAccess('_jw_operator_free');
var _pauli_string_free = Module['_pauli_string_free'] = makeInvalidEarlyAccess('_pauli_string_free');
var _molecular_hamiltonian_create = Module['_molecular_hamiltonian_create'] = makeInvalidEarlyAccess('_molecular_hamiltonian_create');
var _molecular_hamiltonian_add_h1 = Module['_molecular_hamiltonian_add_h1'] = makeInvalidEarlyAccess('_molecular_hamiltonian_add_h1');
var _molecular_hamiltonian_add_h2 = Module['_molecular_hamiltonian_add_h2'] = makeInvalidEarlyAccess('_molecular_hamiltonian_add_h2');
var _molecular_to_qubit_hamiltonian = Module['_molecular_to_qubit_hamiltonian'] = makeInvalidEarlyAccess('_molecular_to_qubit_hamiltonian');
var _molecular_hamiltonian_free = Module['_molecular_hamiltonian_free'] = makeInvalidEarlyAccess('_molecular_hamiltonian_free');
var _qubit_hamiltonian_free = Module['_qubit_hamiltonian_free'] = makeInvalidEarlyAccess('_qubit_hamiltonian_free');
var _qubit_hamiltonian_expectation = Module['_qubit_hamiltonian_expectation'] = makeInvalidEarlyAccess('_qubit_hamiltonian_expectation');
var _uccsd_config_create = Module['_uccsd_config_create'] = makeInvalidEarlyAccess('_uccsd_config_create');
var _uccsd_config_free = Module['_uccsd_config_free'] = makeInvalidEarlyAccess('_uccsd_config_free');
var _uccsd_apply_single = Module['_uccsd_apply_single'] = makeInvalidEarlyAccess('_uccsd_apply_single');
var _uccsd_apply_double = Module['_uccsd_apply_double'] = makeInvalidEarlyAccess('_uccsd_apply_double');
var _uccsd_apply = Module['_uccsd_apply'] = makeInvalidEarlyAccess('_uccsd_apply');
var _hartree_fock_state = Module['_hartree_fock_state'] = makeInvalidEarlyAccess('_hartree_fock_state');
var _molecule_create = Module['_molecule_create'] = makeInvalidEarlyAccess('_molecule_create');
var _molecule_free = Module['_molecule_free'] = makeInvalidEarlyAccess('_molecule_free');
var _molecule_nuclear_repulsion = Module['_molecule_nuclear_repulsion'] = makeInvalidEarlyAccess('_molecule_nuclear_repulsion');
var _molecule_h2 = Module['_molecule_h2'] = makeInvalidEarlyAccess('_molecule_h2');
var _molecule_lih = Module['_molecule_lih'] = makeInvalidEarlyAccess('_molecule_lih');
var _molecule_h2o = Module['_molecule_h2o'] = makeInvalidEarlyAccess('_molecule_h2o');
var _chern_qwz_create = Module['_chern_qwz_create'] = makeInvalidEarlyAccess('_chern_qwz_create');
var _chern_system_free = Module['_chern_system_free'] = makeInvalidEarlyAccess('_chern_system_free');
var _chern_build_projector = Module['_chern_build_projector'] = makeInvalidEarlyAccess('_chern_build_projector');
var _chern_local_marker = Module['_chern_local_marker'] = makeInvalidEarlyAccess('_chern_local_marker');
var _chern_bulk_sum = Module['_chern_bulk_sum'] = makeInvalidEarlyAccess('_chern_bulk_sum');
var _chern_kpm_create = Module['_chern_kpm_create'] = makeInvalidEarlyAccess('_chern_kpm_create');
var _chern_kpm_free = Module['_chern_kpm_free'] = makeInvalidEarlyAccess('_chern_kpm_free');
var _chern_kpm_set_modulation = Module['_chern_kpm_set_modulation'] = makeInvalidEarlyAccess('_chern_kpm_set_modulation');
var _chern_kpm_cn_modulation = Module['_chern_kpm_cn_modulation'] = makeInvalidEarlyAccess('_chern_kpm_cn_modulation');
var _chern_kpm_local_marker = Module['_chern_kpm_local_marker'] = makeInvalidEarlyAccess('_chern_kpm_local_marker');
var _chern_kpm_bulk_sum = Module['_chern_kpm_bulk_sum'] = makeInvalidEarlyAccess('_chern_kpm_bulk_sum');
var _chern_kpm_bulk_map = Module['_chern_kpm_bulk_map'] = makeInvalidEarlyAccess('_chern_kpm_bulk_map');
var _chern_fhs_two_band = Module['_chern_fhs_two_band'] = makeInvalidEarlyAccess('_chern_fhs_two_band');
var _chern_fhs_qwz = Module['_chern_fhs_qwz'] = makeInvalidEarlyAccess('_chern_fhs_qwz');
var _mpo_kpm_jackson_weights = Module['_mpo_kpm_jackson_weights'] = makeInvalidEarlyAccess('_mpo_kpm_jackson_weights');
var _mpo_kpm_sign_coefficients = Module['_mpo_kpm_sign_coefficients'] = makeInvalidEarlyAccess('_mpo_kpm_sign_coefficients');
var _mpo_kpm_mpo_to_tn_mpo = Module['_mpo_kpm_mpo_to_tn_mpo'] = makeInvalidEarlyAccess('_mpo_kpm_mpo_to_tn_mpo');
var _mpo_kpm_chebyshev_moments = Module['_mpo_kpm_chebyshev_moments'] = makeInvalidEarlyAccess('_mpo_kpm_chebyshev_moments');
var _mpo_kpm_apply_sign = Module['_mpo_kpm_apply_sign'] = makeInvalidEarlyAccess('_mpo_kpm_apply_sign');
var _mpo_kpm_apply_projector = Module['_mpo_kpm_apply_projector'] = makeInvalidEarlyAccess('_mpo_kpm_apply_projector');
var _mpo_kpm_diagonal_sum_mpo = Module['_mpo_kpm_diagonal_sum_mpo'] = makeInvalidEarlyAccess('_mpo_kpm_diagonal_sum_mpo');
var _mpo_kpm_apply_mpo = Module['_mpo_kpm_apply_mpo'] = makeInvalidEarlyAccess('_mpo_kpm_apply_mpo');
var _mpo_kpm_identity_mpo = Module['_mpo_kpm_identity_mpo'] = makeInvalidEarlyAccess('_mpo_kpm_identity_mpo');
var _mpo_kpm_mpo_multiply = Module['_mpo_kpm_mpo_multiply'] = makeInvalidEarlyAccess('_mpo_kpm_mpo_multiply');
var _mpo_kpm_sign_mpo = Module['_mpo_kpm_sign_mpo'] = makeInvalidEarlyAccess('_mpo_kpm_sign_mpo');
var _mpo_kpm_projector_mpo = Module['_mpo_kpm_projector_mpo'] = makeInvalidEarlyAccess('_mpo_kpm_projector_mpo');
var _mpo_kpm_mpo_from_dense = Module['_mpo_kpm_mpo_from_dense'] = makeInvalidEarlyAccess('_mpo_kpm_mpo_from_dense');
var _sp800_22_monobit = Module['_sp800_22_monobit'] = makeInvalidEarlyAccess('_sp800_22_monobit');
var _sp800_22_block_frequency = Module['_sp800_22_block_frequency'] = makeInvalidEarlyAccess('_sp800_22_block_frequency');
var _sp800_22_runs = Module['_sp800_22_runs'] = makeInvalidEarlyAccess('_sp800_22_runs');
var _sp800_22_longest_run = Module['_sp800_22_longest_run'] = makeInvalidEarlyAccess('_sp800_22_longest_run');
var _sp800_22_rank = Module['_sp800_22_rank'] = makeInvalidEarlyAccess('_sp800_22_rank');
var _sp800_22_dft = Module['_sp800_22_dft'] = makeInvalidEarlyAccess('_sp800_22_dft');
var _sp800_22_non_overlapping_template = Module['_sp800_22_non_overlapping_template'] = makeInvalidEarlyAccess('_sp800_22_non_overlapping_template');
var _sp800_22_overlapping_template = Module['_sp800_22_overlapping_template'] = makeInvalidEarlyAccess('_sp800_22_overlapping_template');
var _sp800_22_universal = Module['_sp800_22_universal'] = makeInvalidEarlyAccess('_sp800_22_universal');
var _sp800_22_linear_complexity = Module['_sp800_22_linear_complexity'] = makeInvalidEarlyAccess('_sp800_22_linear_complexity');
var _sp800_22_serial = Module['_sp800_22_serial'] = makeInvalidEarlyAccess('_sp800_22_serial');
var _sp800_22_approximate_entropy = Module['_sp800_22_approximate_entropy'] = makeInvalidEarlyAccess('_sp800_22_approximate_entropy');
var _sp800_22_cusum_forward = Module['_sp800_22_cusum_forward'] = makeInvalidEarlyAccess('_sp800_22_cusum_forward');
var _sp800_22_cusum_reverse = Module['_sp800_22_cusum_reverse'] = makeInvalidEarlyAccess('_sp800_22_cusum_reverse');
var _sp800_22_random_excursions = Module['_sp800_22_random_excursions'] = makeInvalidEarlyAccess('_sp800_22_random_excursions');
var _sp800_22_random_excursions_variant = Module['_sp800_22_random_excursions_variant'] = makeInvalidEarlyAccess('_sp800_22_random_excursions_variant');
var _sp800_22_run_all = Module['_sp800_22_run_all'] = makeInvalidEarlyAccess('_sp800_22_run_all');
var _quantum_volume_run = Module['_quantum_volume_run'] = makeInvalidEarlyAccess('_quantum_volume_run');
var _moonlab_wasm_qrng_probe_os_entropy = Module['_moonlab_wasm_qrng_probe_os_entropy'] = makeInvalidEarlyAccess('_moonlab_wasm_qrng_probe_os_entropy');
var _moonlab_wasm_aligned_alloc = Module['_moonlab_wasm_aligned_alloc'] = makeInvalidEarlyAccess('_moonlab_wasm_aligned_alloc');
var _moonlab_wasm_aligned_free = Module['_moonlab_wasm_aligned_free'] = makeInvalidEarlyAccess('_moonlab_wasm_aligned_free');
var _moonlab_wasm_is_aligned = Module['_moonlab_wasm_is_aligned'] = makeInvalidEarlyAccess('_moonlab_wasm_is_aligned');
var _moonlab_wasm_nd_apply_1q = Module['_moonlab_wasm_nd_apply_1q'] = makeInvalidEarlyAccess('_moonlab_wasm_nd_apply_1q');
var _moonlab_wasm_pauli_sum_add = Module['_moonlab_wasm_pauli_sum_add'] = makeInvalidEarlyAccess('_moonlab_wasm_pauli_sum_add');
var _moonlab_wasm_pauli_sum_get = Module['_moonlab_wasm_pauli_sum_get'] = makeInvalidEarlyAccess('_moonlab_wasm_pauli_sum_get');
var _moonlab_wasm_pauli_sum_scale = Module['_moonlab_wasm_pauli_sum_scale'] = makeInvalidEarlyAccess('_moonlab_wasm_pauli_sum_scale');
var _moonlab_wasm_photonic_permanent_ryser = Module['_moonlab_wasm_photonic_permanent_ryser'] = makeInvalidEarlyAccess('_moonlab_wasm_photonic_permanent_ryser');
var _moonlab_wasm_qsp_eval_wx = Module['_moonlab_wasm_qsp_eval_wx'] = makeInvalidEarlyAccess('_moonlab_wasm_qsp_eval_wx');
var _moonlab_wasm_quantum_state_get_amplitude = Module['_moonlab_wasm_quantum_state_get_amplitude'] = makeInvalidEarlyAccess('_moonlab_wasm_quantum_state_get_amplitude');
var _moonlab_wasm_mpo_kpm_mps_combine = Module['_moonlab_wasm_mpo_kpm_mps_combine'] = makeInvalidEarlyAccess('_moonlab_wasm_mpo_kpm_mps_combine');
var _moonlab_wasm_mpo_kpm_sign_matrix_element = Module['_moonlab_wasm_mpo_kpm_sign_matrix_element'] = makeInvalidEarlyAccess('_moonlab_wasm_mpo_kpm_sign_matrix_element');
var _moonlab_wasm_mpo_kpm_projector_matrix_element = Module['_moonlab_wasm_mpo_kpm_projector_matrix_element'] = makeInvalidEarlyAccess('_moonlab_wasm_mpo_kpm_projector_matrix_element');
var _moonlab_wasm_mpo_kpm_mpo_combine = Module['_moonlab_wasm_mpo_kpm_mpo_combine'] = makeInvalidEarlyAccess('_moonlab_wasm_mpo_kpm_mpo_combine');
var _moonlab_wasm_mpo_kpm_params_default = Module['_moonlab_wasm_mpo_kpm_params_default'] = makeInvalidEarlyAccess('_moonlab_wasm_mpo_kpm_params_default');
var _moonlab_wasm_qpe_estimate_phase = Module['_moonlab_wasm_qpe_estimate_phase'] = makeInvalidEarlyAccess('_moonlab_wasm_qpe_estimate_phase');
var _moonlab_wasm_jw_transform_single = Module['_moonlab_wasm_jw_transform_single'] = makeInvalidEarlyAccess('_moonlab_wasm_jw_transform_single');
var _moonlab_wasm_jw_transform_product = Module['_moonlab_wasm_jw_transform_product'] = makeInvalidEarlyAccess('_moonlab_wasm_jw_transform_product');
var _moonlab_wasm_jw_operator_free = Module['_moonlab_wasm_jw_operator_free'] = makeInvalidEarlyAccess('_moonlab_wasm_jw_operator_free');
var _moonlab_wasm_sizeof_runtime_capabilities_v1 = Module['_moonlab_wasm_sizeof_runtime_capabilities_v1'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_runtime_capabilities_v1');
var _moonlab_wasm_sizeof_bitvec = Module['_moonlab_wasm_sizeof_bitvec'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_bitvec');
var _moonlab_wasm_sizeof_nd_config = Module['_moonlab_wasm_sizeof_nd_config'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_nd_config');
var _moonlab_wasm_sizeof_nd_telemetry = Module['_moonlab_wasm_sizeof_nd_telemetry'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_nd_telemetry');
var _moonlab_wasm_sizeof_pauli_str = Module['_moonlab_wasm_sizeof_pauli_str'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_pauli_str');
var _moonlab_wasm_sizeof_pauli_term = Module['_moonlab_wasm_sizeof_pauli_term'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_pauli_term');
var _moonlab_wasm_sizeof_spd_config = Module['_moonlab_wasm_sizeof_spd_config'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_spd_config');
var _moonlab_wasm_sizeof_eri_df = Module['_moonlab_wasm_sizeof_eri_df'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_eri_df');
var _moonlab_wasm_sizeof_eri_thc = Module['_moonlab_wasm_sizeof_eri_thc'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_eri_thc');
var _moonlab_wasm_sizeof_pec_1q_qpd = Module['_moonlab_wasm_sizeof_pec_1q_qpd'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_pec_1q_qpd');
var _moonlab_wasm_sizeof_tn_hypergraph = Module['_moonlab_wasm_sizeof_tn_hypergraph'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_tn_hypergraph');
var _moonlab_wasm_sizeof_tn_pair = Module['_moonlab_wasm_sizeof_tn_pair'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_tn_pair');
var _moonlab_wasm_sizeof_tn_plan = Module['_moonlab_wasm_sizeof_tn_plan'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_tn_plan');
var _moonlab_wasm_sizeof_mpdo_trunc_result = Module['_moonlab_wasm_sizeof_mpdo_trunc_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_mpdo_trunc_result');
var _moonlab_wasm_sizeof_grape_result = Module['_moonlab_wasm_sizeof_grape_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_grape_result');
var _moonlab_wasm_sizeof_nv_sensitivity = Module['_moonlab_wasm_sizeof_nv_sensitivity'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_nv_sensitivity');
var _moonlab_wasm_sizeof_qldpc_decode_config = Module['_moonlab_wasm_sizeof_qldpc_decode_config'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_qldpc_decode_config');
var _moonlab_wasm_sizeof_qldpc_decode_result = Module['_moonlab_wasm_sizeof_qldpc_decode_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_qldpc_decode_result');
var _moonlab_wasm_sizeof_cultivation_result = Module['_moonlab_wasm_sizeof_cultivation_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_cultivation_result');
var _moonlab_wasm_sizeof_stim_error = Module['_moonlab_wasm_sizeof_stim_error'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_stim_error');
var _moonlab_wasm_sizeof_ir_op = Module['_moonlab_wasm_sizeof_ir_op'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_ir_op');
var _moonlab_wasm_sizeof_opt_stats = Module['_moonlab_wasm_sizeof_opt_stats'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_opt_stats');
var _moonlab_wasm_sizeof_rz_synth_result = Module['_moonlab_wasm_sizeof_rz_synth_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_rz_synth_result');
var _moonlab_wasm_sizeof_coupling_map = Module['_moonlab_wasm_sizeof_coupling_map'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_coupling_map');
var _moonlab_wasm_sizeof_sabre_result = Module['_moonlab_wasm_sizeof_sabre_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_sabre_result');
var _moonlab_wasm_sizeof_ftqc_resource_est = Module['_moonlab_wasm_sizeof_ftqc_resource_est'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_ftqc_resource_est');
var _moonlab_wasm_sizeof_cryptanalysis_report = Module['_moonlab_wasm_sizeof_cryptanalysis_report'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_cryptanalysis_report');
var _moonlab_wasm_sizeof_mldsa_pk = Module['_moonlab_wasm_sizeof_mldsa_pk'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_mldsa_pk');
var _moonlab_wasm_sizeof_mldsa_sk = Module['_moonlab_wasm_sizeof_mldsa_sk'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_mldsa_sk');
var _moonlab_wasm_sizeof_mldsa_sig = Module['_moonlab_wasm_sizeof_mldsa_sig'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_mldsa_sig');
var _moonlab_wasm_sizeof_slhdsa_pk = Module['_moonlab_wasm_sizeof_slhdsa_pk'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_slhdsa_pk');
var _moonlab_wasm_sizeof_slhdsa_sk = Module['_moonlab_wasm_sizeof_slhdsa_sk'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_slhdsa_sk');
var _moonlab_wasm_sizeof_slhdsa_sig = Module['_moonlab_wasm_sizeof_slhdsa_sig'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_slhdsa_sig');
var _moonlab_wasm_sizeof_fndsa_pk = Module['_moonlab_wasm_sizeof_fndsa_pk'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_fndsa_pk');
var _moonlab_wasm_sizeof_fndsa_sk = Module['_moonlab_wasm_sizeof_fndsa_sk'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_fndsa_sk');
var _moonlab_wasm_sizeof_fndsa_sig = Module['_moonlab_wasm_sizeof_fndsa_sig'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_fndsa_sig');
var _moonlab_wasm_sizeof_hqc_pk = Module['_moonlab_wasm_sizeof_hqc_pk'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_hqc_pk');
var _moonlab_wasm_sizeof_hqc_sk = Module['_moonlab_wasm_sizeof_hqc_sk'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_hqc_sk');
var _moonlab_wasm_sizeof_hqc_ct = Module['_moonlab_wasm_sizeof_hqc_ct'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_hqc_ct');
var _moonlab_wasm_sizeof_eat_diqrng_report = Module['_moonlab_wasm_sizeof_eat_diqrng_report'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_eat_diqrng_report');
var _moonlab_wasm_sizeof_transmon_spectrum = Module['_moonlab_wasm_sizeof_transmon_spectrum'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_transmon_spectrum');
var _moonlab_wasm_sizeof_fluxonium_spectrum = Module['_moonlab_wasm_sizeof_fluxonium_spectrum'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_fluxonium_spectrum');
var _moonlab_wasm_sizeof_epr_result = Module['_moonlab_wasm_sizeof_epr_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_epr_result');
var _moonlab_wasm_sizeof_tls_t1_budget = Module['_moonlab_wasm_sizeof_tls_t1_budget'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_tls_t1_budget');
var _moonlab_wasm_sizeof_fab_yield_result = Module['_moonlab_wasm_sizeof_fab_yield_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_fab_yield_result');
var _moonlab_wasm_sizeof_sige_valley_result = Module['_moonlab_wasm_sizeof_sige_valley_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_sige_valley_result');
var _moonlab_wasm_sizeof_rydberg_result = Module['_moonlab_wasm_sizeof_rydberg_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_rydberg_result');
var _moonlab_wasm_sizeof_trapped_ion_result = Module['_moonlab_wasm_sizeof_trapped_ion_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_trapped_ion_result');
var _moonlab_wasm_sizeof_dmft_result = Module['_moonlab_wasm_sizeof_dmft_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_dmft_result');
var _moonlab_wasm_sizeof_flatband_geom_result = Module['_moonlab_wasm_sizeof_flatband_geom_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_flatband_geom_result');
var _moonlab_wasm_sizeof_schwinger_result = Module['_moonlab_wasm_sizeof_schwinger_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_schwinger_result');
var _moonlab_wasm_sizeof_fcidump = Module['_moonlab_wasm_sizeof_fcidump'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_fcidump');
var _moonlab_wasm_sizeof_sqd_result = Module['_moonlab_wasm_sizeof_sqd_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_sqd_result');
var _moonlab_wasm_sizeof_adapt_select = Module['_moonlab_wasm_sizeof_adapt_select'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_adapt_select');
var _moonlab_wasm_sizeof_vibronic_result = Module['_moonlab_wasm_sizeof_vibronic_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_vibronic_result');
var _moonlab_wasm_sizeof_carleman_result = Module['_moonlab_wasm_sizeof_carleman_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_carleman_result');
var _moonlab_wasm_sizeof_iqae_result = Module['_moonlab_wasm_sizeof_iqae_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_iqae_result');
var _moonlab_wasm_sizeof_pauli_shadow_sample = Module['_moonlab_wasm_sizeof_pauli_shadow_sample'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_pauli_shadow_sample');
var _moonlab_wasm_sizeof_gst_result = Module['_moonlab_wasm_sizeof_gst_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_gst_result');
var _moonlab_wasm_sizeof_repeater_result = Module['_moonlab_wasm_sizeof_repeater_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_repeater_result');
var _moonlab_wasm_sizeof_qkd_rates = Module['_moonlab_wasm_sizeof_qkd_rates'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_qkd_rates');
var _moonlab_wasm_sizeof_neutrino_result = Module['_moonlab_wasm_sizeof_neutrino_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_neutrino_result');
var _moonlab_wasm_sizeof_otoc_result = Module['_moonlab_wasm_sizeof_otoc_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_otoc_result');
var _moonlab_wasm_sizeof_fmo_result = Module['_moonlab_wasm_sizeof_fmo_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_fmo_result');
var _moonlab_wasm_sizeof_battery_result = Module['_moonlab_wasm_sizeof_battery_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_battery_result');
var _moonlab_wasm_sizeof_trainability_report = Module['_moonlab_wasm_sizeof_trainability_report'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_trainability_report');
var _moonlab_wasm_sizeof_shor_ecdlp_params = Module['_moonlab_wasm_sizeof_shor_ecdlp_params'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_shor_ecdlp_params');
var _moonlab_wasm_sizeof_shor_ecdlp_resources = Module['_moonlab_wasm_sizeof_shor_ecdlp_resources'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_shor_ecdlp_resources');
var _moonlab_wasm_sizeof_shor_ecdlp_ftqc_params = Module['_moonlab_wasm_sizeof_shor_ecdlp_ftqc_params'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_shor_ecdlp_ftqc_params');
var _moonlab_wasm_sizeof_shor_ecdlp_ftqc_resources = Module['_moonlab_wasm_sizeof_shor_ecdlp_ftqc_resources'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_shor_ecdlp_ftqc_resources');
var _moonlab_wasm_sizeof_mpo_kpm_params = Module['_moonlab_wasm_sizeof_mpo_kpm_params'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_mpo_kpm_params');
var _moonlab_wasm_sizeof_qv_result = Module['_moonlab_wasm_sizeof_qv_result'] = makeInvalidEarlyAccess('_moonlab_wasm_sizeof_qv_result');
var _moonlab_wasm_nd_config_init = Module['_moonlab_wasm_nd_config_init'] = makeInvalidEarlyAccess('_moonlab_wasm_nd_config_init');
var _moonlab_wasm_nd_telemetry_read = Module['_moonlab_wasm_nd_telemetry_read'] = makeInvalidEarlyAccess('_moonlab_wasm_nd_telemetry_read');
var _moonlab_wasm_pauli_sum_info = Module['_moonlab_wasm_pauli_sum_info'] = makeInvalidEarlyAccess('_moonlab_wasm_pauli_sum_info');
var _moonlab_wasm_eri_df_read = Module['_moonlab_wasm_eri_df_read'] = makeInvalidEarlyAccess('_moonlab_wasm_eri_df_read');
var _moonlab_wasm_eri_thc_read = Module['_moonlab_wasm_eri_thc_read'] = makeInvalidEarlyAccess('_moonlab_wasm_eri_thc_read');
var _moonlab_wasm_tn_hypergraph_init = Module['_moonlab_wasm_tn_hypergraph_init'] = makeInvalidEarlyAccess('_moonlab_wasm_tn_hypergraph_init');
var _moonlab_wasm_tn_hypergraph_set_tensor = Module['_moonlab_wasm_tn_hypergraph_set_tensor'] = makeInvalidEarlyAccess('_moonlab_wasm_tn_hypergraph_set_tensor');
var _moonlab_wasm_tn_plan_read = Module['_moonlab_wasm_tn_plan_read'] = makeInvalidEarlyAccess('_moonlab_wasm_tn_plan_read');
var _moonlab_wasm_qtci_read = Module['_moonlab_wasm_qtci_read'] = makeInvalidEarlyAccess('_moonlab_wasm_qtci_read');
var _moonlab_wasm_ipeps_read = Module['_moonlab_wasm_ipeps_read'] = makeInvalidEarlyAccess('_moonlab_wasm_ipeps_read');
var _moonlab_wasm_qldpc_decode_simple = Module['_moonlab_wasm_qldpc_decode_simple'] = makeInvalidEarlyAccess('_moonlab_wasm_qldpc_decode_simple');
var _moonlab_wasm_qldpc_decode_erasure_simple = Module['_moonlab_wasm_qldpc_decode_erasure_simple'] = makeInvalidEarlyAccess('_moonlab_wasm_qldpc_decode_erasure_simple');
var _moonlab_wasm_parity_info = Module['_moonlab_wasm_parity_info'] = makeInvalidEarlyAccess('_moonlab_wasm_parity_info');
var _moonlab_wasm_ir_circuit_info = Module['_moonlab_wasm_ir_circuit_info'] = makeInvalidEarlyAccess('_moonlab_wasm_ir_circuit_info');
var _moonlab_wasm_ir_append_op = Module['_moonlab_wasm_ir_append_op'] = makeInvalidEarlyAccess('_moonlab_wasm_ir_append_op');
var _moonlab_wasm_ir_op_read = Module['_moonlab_wasm_ir_op_read'] = makeInvalidEarlyAccess('_moonlab_wasm_ir_op_read');
var _moonlab_wasm_ir_route_sabre_simple = Module['_moonlab_wasm_ir_route_sabre_simple'] = makeInvalidEarlyAccess('_moonlab_wasm_ir_route_sabre_simple');
var _moonlab_wasm_runtime_capabilities_read = Module['_moonlab_wasm_runtime_capabilities_read'] = makeInvalidEarlyAccess('_moonlab_wasm_runtime_capabilities_read');
var _moonlab_wasm_wannier90_info = Module['_moonlab_wasm_wannier90_info'] = makeInvalidEarlyAccess('_moonlab_wasm_wannier90_info');
var _moonlab_wasm_wannier90_term = Module['_moonlab_wasm_wannier90_term'] = makeInvalidEarlyAccess('_moonlab_wasm_wannier90_term');
var _moonlab_wasm_fcidump_read = Module['_moonlab_wasm_fcidump_read'] = makeInvalidEarlyAccess('_moonlab_wasm_fcidump_read');
var _moonlab_wasm_born_info = Module['_moonlab_wasm_born_info'] = makeInvalidEarlyAccess('_moonlab_wasm_born_info');
var _moonlab_wasm_jw_operator_info = Module['_moonlab_wasm_jw_operator_info'] = makeInvalidEarlyAccess('_moonlab_wasm_jw_operator_info');
var _moonlab_wasm_jw_operator_term = Module['_moonlab_wasm_jw_operator_term'] = makeInvalidEarlyAccess('_moonlab_wasm_jw_operator_term');
var _fflush = makeInvalidEarlyAccess('_fflush');
var _emscripten_stack_get_end = makeInvalidEarlyAccess('_emscripten_stack_get_end');
var _emscripten_stack_get_base = makeInvalidEarlyAccess('_emscripten_stack_get_base');
var _emscripten_stack_init = makeInvalidEarlyAccess('_emscripten_stack_init');
var _emscripten_stack_get_free = makeInvalidEarlyAccess('_emscripten_stack_get_free');
var __emscripten_stack_restore = makeInvalidEarlyAccess('__emscripten_stack_restore');
var __emscripten_stack_alloc = makeInvalidEarlyAccess('__emscripten_stack_alloc');
var _emscripten_stack_get_current = makeInvalidEarlyAccess('_emscripten_stack_get_current');
var dynCall_iiii = makeInvalidEarlyAccess('dynCall_iiii');
var dynCall_viiiii = makeInvalidEarlyAccess('dynCall_viiiii');
var dynCall_viii = makeInvalidEarlyAccess('dynCall_viii');
var dynCall_vdii = makeInvalidEarlyAccess('dynCall_vdii');
var dynCall_v = makeInvalidEarlyAccess('dynCall_v');
var dynCall_iii = makeInvalidEarlyAccess('dynCall_iii');
var dynCall_vi = makeInvalidEarlyAccess('dynCall_vi');
var dynCall_ii = makeInvalidEarlyAccess('dynCall_ii');
var dynCall_iiiiiii = makeInvalidEarlyAccess('dynCall_iiiiiii');
var dynCall_iiiii = makeInvalidEarlyAccess('dynCall_iiiii');
var dynCall_iiiiii = makeInvalidEarlyAccess('dynCall_iiiiii');
var dynCall_iiiji = makeInvalidEarlyAccess('dynCall_iiiji');
var dynCall_iiij = makeInvalidEarlyAccess('dynCall_iiij');
var dynCall_vddii = makeInvalidEarlyAccess('dynCall_vddii');
var dynCall_i = makeInvalidEarlyAccess('dynCall_i');
var dynCall_jiji = makeInvalidEarlyAccess('dynCall_jiji');
var dynCall_iidiiii = makeInvalidEarlyAccess('dynCall_iidiiii');
var dynCall_vii = makeInvalidEarlyAccess('dynCall_vii');
var _asyncify_start_unwind = makeInvalidEarlyAccess('_asyncify_start_unwind');
var _asyncify_stop_unwind = makeInvalidEarlyAccess('_asyncify_stop_unwind');
var _asyncify_start_rewind = makeInvalidEarlyAccess('_asyncify_start_rewind');
var _asyncify_stop_rewind = makeInvalidEarlyAccess('_asyncify_stop_rewind');
var memory = makeInvalidEarlyAccess('memory');
var __indirect_function_table = makeInvalidEarlyAccess('__indirect_function_table');
var wasmMemory = makeInvalidEarlyAccess('wasmMemory');
var wasmTable = makeInvalidEarlyAccess('wasmTable');

function assignWasmExports(wasmExports) {
  assert(typeof wasmExports['quantum_state_init'] != 'undefined', 'missing Wasm export: quantum_state_init');
  assert(typeof wasmExports['free'] != 'undefined', 'missing Wasm export: free');
  assert(typeof wasmExports['quantum_state_free'] != 'undefined', 'missing Wasm export: quantum_state_free');
  assert(typeof wasmExports['quantum_state_from_amplitudes'] != 'undefined', 'missing Wasm export: quantum_state_from_amplitudes');
  assert(typeof wasmExports['quantum_state_normalize'] != 'undefined', 'missing Wasm export: quantum_state_normalize');
  assert(typeof wasmExports['quantum_state_clone'] != 'undefined', 'missing Wasm export: quantum_state_clone');
  assert(typeof wasmExports['quantum_state_reset'] != 'undefined', 'missing Wasm export: quantum_state_reset');
  assert(typeof wasmExports['quantum_state_entropy'] != 'undefined', 'missing Wasm export: quantum_state_entropy');
  assert(typeof wasmExports['quantum_state_purity'] != 'undefined', 'missing Wasm export: quantum_state_purity');
  assert(typeof wasmExports['quantum_state_fidelity'] != 'undefined', 'missing Wasm export: quantum_state_fidelity');
  assert(typeof wasmExports['quantum_state_get_probability'] != 'undefined', 'missing Wasm export: quantum_state_get_probability');
  assert(typeof wasmExports['gate_pauli_x'] != 'undefined', 'missing Wasm export: gate_pauli_x');
  assert(typeof wasmExports['gate_pauli_y'] != 'undefined', 'missing Wasm export: gate_pauli_y');
  assert(typeof wasmExports['gate_pauli_z'] != 'undefined', 'missing Wasm export: gate_pauli_z');
  assert(typeof wasmExports['gate_hadamard'] != 'undefined', 'missing Wasm export: gate_hadamard');
  assert(typeof wasmExports['gate_s'] != 'undefined', 'missing Wasm export: gate_s');
  assert(typeof wasmExports['gate_s_dagger'] != 'undefined', 'missing Wasm export: gate_s_dagger');
  assert(typeof wasmExports['gate_t'] != 'undefined', 'missing Wasm export: gate_t');
  assert(typeof wasmExports['gate_t_dagger'] != 'undefined', 'missing Wasm export: gate_t_dagger');
  assert(typeof wasmExports['gate_phase'] != 'undefined', 'missing Wasm export: gate_phase');
  assert(typeof wasmExports['gate_rx'] != 'undefined', 'missing Wasm export: gate_rx');
  assert(typeof wasmExports['gate_ry'] != 'undefined', 'missing Wasm export: gate_ry');
  assert(typeof wasmExports['gate_rz'] != 'undefined', 'missing Wasm export: gate_rz');
  assert(typeof wasmExports['gate_u3'] != 'undefined', 'missing Wasm export: gate_u3');
  assert(typeof wasmExports['gate_cnot'] != 'undefined', 'missing Wasm export: gate_cnot');
  assert(typeof wasmExports['gate_cz'] != 'undefined', 'missing Wasm export: gate_cz');
  assert(typeof wasmExports['gate_cy'] != 'undefined', 'missing Wasm export: gate_cy');
  assert(typeof wasmExports['gate_swap'] != 'undefined', 'missing Wasm export: gate_swap');
  assert(typeof wasmExports['gate_cphase'] != 'undefined', 'missing Wasm export: gate_cphase');
  assert(typeof wasmExports['gate_crx'] != 'undefined', 'missing Wasm export: gate_crx');
  assert(typeof wasmExports['gate_cry'] != 'undefined', 'missing Wasm export: gate_cry');
  assert(typeof wasmExports['gate_crz'] != 'undefined', 'missing Wasm export: gate_crz');
  assert(typeof wasmExports['gate_toffoli'] != 'undefined', 'missing Wasm export: gate_toffoli');
  assert(typeof wasmExports['gate_fredkin'] != 'undefined', 'missing Wasm export: gate_fredkin');
  assert(typeof wasmExports['gate_qft'] != 'undefined', 'missing Wasm export: gate_qft');
  assert(typeof wasmExports['gate_iqft'] != 'undefined', 'missing Wasm export: gate_iqft');
  assert(typeof wasmExports['measurement_probability_one'] != 'undefined', 'missing Wasm export: measurement_probability_one');
  assert(typeof wasmExports['measurement_probability_zero'] != 'undefined', 'missing Wasm export: measurement_probability_zero');
  assert(typeof wasmExports['measurement_all_probabilities'] != 'undefined', 'missing Wasm export: measurement_all_probabilities');
  assert(typeof wasmExports['measurement_probability_distribution'] != 'undefined', 'missing Wasm export: measurement_probability_distribution');
  assert(typeof wasmExports['measurement_single_qubit'] != 'undefined', 'missing Wasm export: measurement_single_qubit');
  assert(typeof wasmExports['measurement_all_qubits'] != 'undefined', 'missing Wasm export: measurement_all_qubits');
  assert(typeof wasmExports['measurement_expectation_z'] != 'undefined', 'missing Wasm export: measurement_expectation_z');
  assert(typeof wasmExports['measurement_expectation_x'] != 'undefined', 'missing Wasm export: measurement_expectation_x');
  assert(typeof wasmExports['measurement_expectation_y'] != 'undefined', 'missing Wasm export: measurement_expectation_y');
  assert(typeof wasmExports['measurement_correlation_zz'] != 'undefined', 'missing Wasm export: measurement_correlation_zz');
  assert(typeof wasmExports['malloc'] != 'undefined', 'missing Wasm export: malloc');
  assert(typeof wasmExports['entanglement_entropy_bipartition'] != 'undefined', 'missing Wasm export: entanglement_entropy_bipartition');
  assert(typeof wasmExports['entanglement_mutual_information'] != 'undefined', 'missing Wasm export: entanglement_mutual_information');
  assert(typeof wasmExports['entanglement_concurrence_2qubit'] != 'undefined', 'missing Wasm export: entanglement_concurrence_2qubit');
  assert(typeof wasmExports['entanglement_negativity_2qubit'] != 'undefined', 'missing Wasm export: entanglement_negativity_2qubit');
  assert(typeof wasmExports['noise_model_create'] != 'undefined', 'missing Wasm export: noise_model_create');
  assert(typeof wasmExports['noise_model_destroy'] != 'undefined', 'missing Wasm export: noise_model_destroy');
  assert(typeof wasmExports['noise_model_copy'] != 'undefined', 'missing Wasm export: noise_model_copy');
  assert(typeof wasmExports['noise_depolarizing_single'] != 'undefined', 'missing Wasm export: noise_depolarizing_single');
  assert(typeof wasmExports['noise_depolarizing_two_qubit'] != 'undefined', 'missing Wasm export: noise_depolarizing_two_qubit');
  assert(typeof wasmExports['noise_amplitude_damping'] != 'undefined', 'missing Wasm export: noise_amplitude_damping');
  assert(typeof wasmExports['noise_phase_damping'] != 'undefined', 'missing Wasm export: noise_phase_damping');
  assert(typeof wasmExports['noise_pure_dephasing'] != 'undefined', 'missing Wasm export: noise_pure_dephasing');
  assert(typeof wasmExports['noise_bit_flip'] != 'undefined', 'missing Wasm export: noise_bit_flip');
  assert(typeof wasmExports['noise_phase_flip'] != 'undefined', 'missing Wasm export: noise_phase_flip');
  assert(typeof wasmExports['noise_bit_phase_flip'] != 'undefined', 'missing Wasm export: noise_bit_phase_flip');
  assert(typeof wasmExports['noise_thermal_relaxation'] != 'undefined', 'missing Wasm export: noise_thermal_relaxation');
  assert(typeof wasmExports['noise_readout_error'] != 'undefined', 'missing Wasm export: noise_readout_error');
  assert(typeof wasmExports['noise_apply_model'] != 'undefined', 'missing Wasm export: noise_apply_model');
  assert(typeof wasmExports['noise_apply_model_two_qubit'] != 'undefined', 'missing Wasm export: noise_apply_model_two_qubit');
  assert(typeof wasmExports['noise_model_set_depolarizing'] != 'undefined', 'missing Wasm export: noise_model_set_depolarizing');
  assert(typeof wasmExports['noise_model_set_amplitude_damping'] != 'undefined', 'missing Wasm export: noise_model_set_amplitude_damping');
  assert(typeof wasmExports['noise_model_set_phase_damping'] != 'undefined', 'missing Wasm export: noise_model_set_phase_damping');
  assert(typeof wasmExports['noise_model_set_thermal'] != 'undefined', 'missing Wasm export: noise_model_set_thermal');
  assert(typeof wasmExports['noise_model_set_gate_time'] != 'undefined', 'missing Wasm export: noise_model_set_gate_time');
  assert(typeof wasmExports['noise_model_set_readout_error'] != 'undefined', 'missing Wasm export: noise_model_set_readout_error');
  assert(typeof wasmExports['noise_model_set_enabled'] != 'undefined', 'missing Wasm export: noise_model_set_enabled');
  assert(typeof wasmExports['noise_model_create_realistic'] != 'undefined', 'missing Wasm export: noise_model_create_realistic');
  assert(typeof wasmExports['moonlab_mpdo_create'] != 'undefined', 'missing Wasm export: moonlab_mpdo_create');
  assert(typeof wasmExports['moonlab_mpdo_free'] != 'undefined', 'missing Wasm export: moonlab_mpdo_free');
  assert(typeof wasmExports['moonlab_mpdo_clone'] != 'undefined', 'missing Wasm export: moonlab_mpdo_clone');
  assert(typeof wasmExports['moonlab_mpdo_num_qubits'] != 'undefined', 'missing Wasm export: moonlab_mpdo_num_qubits');
  assert(typeof wasmExports['moonlab_mpdo_max_bond_dim'] != 'undefined', 'missing Wasm export: moonlab_mpdo_max_bond_dim');
  assert(typeof wasmExports['moonlab_mpdo_current_bond_dim'] != 'undefined', 'missing Wasm export: moonlab_mpdo_current_bond_dim');
  assert(typeof wasmExports['moonlab_mpdo_trace'] != 'undefined', 'missing Wasm export: moonlab_mpdo_trace');
  assert(typeof wasmExports['moonlab_mpdo_apply_kraus_1q'] != 'undefined', 'missing Wasm export: moonlab_mpdo_apply_kraus_1q');
  assert(typeof wasmExports['moonlab_mpdo_apply_depolarizing_1q'] != 'undefined', 'missing Wasm export: moonlab_mpdo_apply_depolarizing_1q');
  assert(typeof wasmExports['moonlab_mpdo_apply_amplitude_damping_1q'] != 'undefined', 'missing Wasm export: moonlab_mpdo_apply_amplitude_damping_1q');
  assert(typeof wasmExports['moonlab_mpdo_apply_phase_damping_1q'] != 'undefined', 'missing Wasm export: moonlab_mpdo_apply_phase_damping_1q');
  assert(typeof wasmExports['moonlab_mpdo_apply_bit_flip_1q'] != 'undefined', 'missing Wasm export: moonlab_mpdo_apply_bit_flip_1q');
  assert(typeof wasmExports['moonlab_mpdo_apply_phase_flip_1q'] != 'undefined', 'missing Wasm export: moonlab_mpdo_apply_phase_flip_1q');
  assert(typeof wasmExports['moonlab_mpdo_apply_bit_phase_flip_1q'] != 'undefined', 'missing Wasm export: moonlab_mpdo_apply_bit_phase_flip_1q');
  assert(typeof wasmExports['moonlab_mpdo_expect_pauli_1q'] != 'undefined', 'missing Wasm export: moonlab_mpdo_expect_pauli_1q');
  assert(typeof wasmExports['grover_oracle'] != 'undefined', 'missing Wasm export: grover_oracle');
  assert(typeof wasmExports['grover_diffusion'] != 'undefined', 'missing Wasm export: grover_diffusion');
  assert(typeof wasmExports['grover_iteration'] != 'undefined', 'missing Wasm export: grover_iteration');
  assert(typeof wasmExports['grover_optimal_iterations'] != 'undefined', 'missing Wasm export: grover_optimal_iterations');
  assert(typeof wasmExports['grover_search'] != 'undefined', 'missing Wasm export: grover_search');
  assert(typeof wasmExports['pauli_hamiltonian_create'] != 'undefined', 'missing Wasm export: pauli_hamiltonian_create');
  assert(typeof wasmExports['pauli_hamiltonian_free'] != 'undefined', 'missing Wasm export: pauli_hamiltonian_free');
  assert(typeof wasmExports['vqe_exact_ground_state_energy'] != 'undefined', 'missing Wasm export: vqe_exact_ground_state_energy');
  assert(typeof wasmExports['pauli_hamiltonian_add_term'] != 'undefined', 'missing Wasm export: pauli_hamiltonian_add_term');
  assert(typeof wasmExports['vqe_create_h2_hamiltonian'] != 'undefined', 'missing Wasm export: vqe_create_h2_hamiltonian');
  assert(typeof wasmExports['vqe_create_lih_hamiltonian'] != 'undefined', 'missing Wasm export: vqe_create_lih_hamiltonian');
  assert(typeof wasmExports['vqe_create_h2o_hamiltonian'] != 'undefined', 'missing Wasm export: vqe_create_h2o_hamiltonian');
  assert(typeof wasmExports['vqe_create_hardware_efficient_ansatz'] != 'undefined', 'missing Wasm export: vqe_create_hardware_efficient_ansatz');
  assert(typeof wasmExports['vqe_create_uccsd_ansatz'] != 'undefined', 'missing Wasm export: vqe_create_uccsd_ansatz');
  assert(typeof wasmExports['vqe_ansatz_free'] != 'undefined', 'missing Wasm export: vqe_ansatz_free');
  assert(typeof wasmExports['vqe_apply_ansatz'] != 'undefined', 'missing Wasm export: vqe_apply_ansatz');
  assert(typeof wasmExports['vqe_optimizer_create'] != 'undefined', 'missing Wasm export: vqe_optimizer_create');
  assert(typeof wasmExports['vqe_optimizer_set_hyperparams'] != 'undefined', 'missing Wasm export: vqe_optimizer_set_hyperparams');
  assert(typeof wasmExports['vqe_optimizer_free'] != 'undefined', 'missing Wasm export: vqe_optimizer_free');
  assert(typeof wasmExports['vqe_solver_create'] != 'undefined', 'missing Wasm export: vqe_solver_create');
  assert(typeof wasmExports['vqe_result_free'] != 'undefined', 'missing Wasm export: vqe_result_free');
  assert(typeof wasmExports['vqe_solver_free'] != 'undefined', 'missing Wasm export: vqe_solver_free');
  assert(typeof wasmExports['vqe_compute_energy'] != 'undefined', 'missing Wasm export: vqe_compute_energy');
  assert(typeof wasmExports['vqe_solve'] != 'undefined', 'missing Wasm export: vqe_solve');
  assert(typeof wasmExports['vqe_hartree_to_kcalmol'] != 'undefined', 'missing Wasm export: vqe_hartree_to_kcalmol');
  assert(typeof wasmExports['ising_model_create'] != 'undefined', 'missing Wasm export: ising_model_create');
  assert(typeof wasmExports['ising_model_free'] != 'undefined', 'missing Wasm export: ising_model_free');
  assert(typeof wasmExports['ising_model_set_coupling'] != 'undefined', 'missing Wasm export: ising_model_set_coupling');
  assert(typeof wasmExports['ising_model_set_field'] != 'undefined', 'missing Wasm export: ising_model_set_field');
  assert(typeof wasmExports['ising_model_evaluate'] != 'undefined', 'missing Wasm export: ising_model_evaluate');
  assert(typeof wasmExports['graph_create'] != 'undefined', 'missing Wasm export: graph_create');
  assert(typeof wasmExports['graph_free'] != 'undefined', 'missing Wasm export: graph_free');
  assert(typeof wasmExports['graph_add_edge'] != 'undefined', 'missing Wasm export: graph_add_edge');
  assert(typeof wasmExports['ising_encode_maxcut'] != 'undefined', 'missing Wasm export: ising_encode_maxcut');
  assert(typeof wasmExports['qaoa_solver_create'] != 'undefined', 'missing Wasm export: qaoa_solver_create');
  assert(typeof wasmExports['qaoa_solver_free'] != 'undefined', 'missing Wasm export: qaoa_solver_free');
  assert(typeof wasmExports['qaoa_apply_circuit'] != 'undefined', 'missing Wasm export: qaoa_apply_circuit');
  assert(typeof wasmExports['qaoa_compute_expectation'] != 'undefined', 'missing Wasm export: qaoa_compute_expectation');
  assert(typeof wasmExports['qaoa_solve'] != 'undefined', 'missing Wasm export: qaoa_solve');
  assert(typeof wasmExports['create_bell_state_phi_plus'] != 'undefined', 'missing Wasm export: create_bell_state_phi_plus');
  assert(typeof wasmExports['create_bell_state_phi_minus'] != 'undefined', 'missing Wasm export: create_bell_state_phi_minus');
  assert(typeof wasmExports['create_bell_state_psi_plus'] != 'undefined', 'missing Wasm export: create_bell_state_psi_plus');
  assert(typeof wasmExports['create_bell_state_psi_minus'] != 'undefined', 'missing Wasm export: create_bell_state_psi_minus');
  assert(typeof wasmExports['create_bell_state'] != 'undefined', 'missing Wasm export: create_bell_state');
  assert(typeof wasmExports['calculate_chsh_parameter'] != 'undefined', 'missing Wasm export: calculate_chsh_parameter');
  assert(typeof wasmExports['bell_test_chsh'] != 'undefined', 'missing Wasm export: bell_test_chsh');
  assert(typeof wasmExports['bell_get_optimal_settings'] != 'undefined', 'missing Wasm export: bell_get_optimal_settings');
  assert(typeof wasmExports['bell_test_mermin_ghz'] != 'undefined', 'missing Wasm export: bell_test_mermin_ghz');
  assert(typeof wasmExports['bell_test_mermin_klyshko'] != 'undefined', 'missing Wasm export: bell_test_mermin_klyshko');
  assert(typeof wasmExports['dmrg_result_free'] != 'undefined', 'missing Wasm export: dmrg_result_free');
  assert(typeof wasmExports['dmrg_tfim_ground_state'] != 'undefined', 'missing Wasm export: dmrg_tfim_ground_state');
  assert(typeof wasmExports['tn_mps_free'] != 'undefined', 'missing Wasm export: tn_mps_free');
  assert(typeof wasmExports['dmrg_compute_energy'] != 'undefined', 'missing Wasm export: dmrg_compute_energy');
  assert(typeof wasmExports['dmrg_energy_variance'] != 'undefined', 'missing Wasm export: dmrg_energy_variance');
  assert(typeof wasmExports['tn_mps_copy'] != 'undefined', 'missing Wasm export: tn_mps_copy');
  assert(typeof wasmExports['tn_mps_overlap'] != 'undefined', 'missing Wasm export: tn_mps_overlap');
  assert(typeof wasmExports['tn_mps_create_zero'] != 'undefined', 'missing Wasm export: tn_mps_create_zero');
  assert(typeof wasmExports['tn_mps_right_canonicalize'] != 'undefined', 'missing Wasm export: tn_mps_right_canonicalize');
  assert(typeof wasmExports['tensor_gpu_available'] != 'undefined', 'missing Wasm export: tensor_gpu_available');
  assert(typeof wasmExports['tensor_gpu_get_context'] != 'undefined', 'missing Wasm export: tensor_gpu_get_context');
  assert(typeof wasmExports['tensor_gpu_backend_type'] != 'undefined', 'missing Wasm export: tensor_gpu_backend_type');
  assert(typeof wasmExports['tensor_gpu_webgpu_available'] != 'undefined', 'missing Wasm export: tensor_gpu_webgpu_available');
  assert(typeof wasmExports['tn_apply_x'] != 'undefined', 'missing Wasm export: tn_apply_x');
  assert(typeof wasmExports['tn_apply_y'] != 'undefined', 'missing Wasm export: tn_apply_y');
  assert(typeof wasmExports['tn_apply_z'] != 'undefined', 'missing Wasm export: tn_apply_z');
  assert(typeof wasmExports['tn_apply_h'] != 'undefined', 'missing Wasm export: tn_apply_h');
  assert(typeof wasmExports['tn_apply_s'] != 'undefined', 'missing Wasm export: tn_apply_s');
  assert(typeof wasmExports['tn_apply_t'] != 'undefined', 'missing Wasm export: tn_apply_t');
  assert(typeof wasmExports['tn_apply_rx'] != 'undefined', 'missing Wasm export: tn_apply_rx');
  assert(typeof wasmExports['tn_apply_ry'] != 'undefined', 'missing Wasm export: tn_apply_ry');
  assert(typeof wasmExports['tn_apply_rz'] != 'undefined', 'missing Wasm export: tn_apply_rz');
  assert(typeof wasmExports['tn_mps_mixed_canonicalize'] != 'undefined', 'missing Wasm export: tn_mps_mixed_canonicalize');
  assert(typeof wasmExports['tn_apply_cnot'] != 'undefined', 'missing Wasm export: tn_apply_cnot');
  assert(typeof wasmExports['tn_apply_cz'] != 'undefined', 'missing Wasm export: tn_apply_cz');
  assert(typeof wasmExports['tn_apply_swap'] != 'undefined', 'missing Wasm export: tn_apply_swap');
  assert(typeof wasmExports['tn_apply_rzz'] != 'undefined', 'missing Wasm export: tn_apply_rzz');
  assert(typeof wasmExports['tn_apply_toffoli'] != 'undefined', 'missing Wasm export: tn_apply_toffoli');
  assert(typeof wasmExports['tn_mps_truncate'] != 'undefined', 'missing Wasm export: tn_mps_truncate');
  assert(typeof wasmExports['tn_measure_probability'] != 'undefined', 'missing Wasm export: tn_measure_probability');
  assert(typeof wasmExports['tn_measure_bitstring_probability'] != 'undefined', 'missing Wasm export: tn_measure_bitstring_probability');
  assert(typeof wasmExports['tn_mps_amplitude'] != 'undefined', 'missing Wasm export: tn_mps_amplitude');
  assert(typeof wasmExports['tn_sample_auto'] != 'undefined', 'missing Wasm export: tn_sample_auto');
  assert(typeof wasmExports['tn_mps_move_center'] != 'undefined', 'missing Wasm export: tn_mps_move_center');
  assert(typeof wasmExports['tn_mps_create_basis'] != 'undefined', 'missing Wasm export: tn_mps_create_basis');
  assert(typeof wasmExports['tn_mps_normalize'] != 'undefined', 'missing Wasm export: tn_mps_normalize');
  assert(typeof wasmExports['tn_mps_num_qubits'] != 'undefined', 'missing Wasm export: tn_mps_num_qubits');
  assert(typeof wasmExports['tn_mps_amplitudes'] != 'undefined', 'missing Wasm export: tn_mps_amplitudes');
  assert(typeof wasmExports['tn_mps_to_statevector'] != 'undefined', 'missing Wasm export: tn_mps_to_statevector');
  assert(typeof wasmExports['tn_mps_left_canonicalize'] != 'undefined', 'missing Wasm export: tn_mps_left_canonicalize');
  assert(typeof wasmExports['tn_mps_truncate_bond'] != 'undefined', 'missing Wasm export: tn_mps_truncate_bond');
  assert(typeof wasmExports['tn_mps_grow_bond'] != 'undefined', 'missing Wasm export: tn_mps_grow_bond');
  assert(typeof wasmExports['tn_mps_fidelity'] != 'undefined', 'missing Wasm export: tn_mps_fidelity');
  assert(typeof wasmExports['moonlab_ca_mps_create'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_create');
  assert(typeof wasmExports['clifford_tableau_create'] != 'undefined', 'missing Wasm export: clifford_tableau_create');
  assert(typeof wasmExports['clifford_tableau_free'] != 'undefined', 'missing Wasm export: clifford_tableau_free');
  assert(typeof wasmExports['moonlab_ca_mps_free'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_free');
  assert(typeof wasmExports['moonlab_ca_mps_clone'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_clone');
  assert(typeof wasmExports['moonlab_ca_mps_num_qubits'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_num_qubits');
  assert(typeof wasmExports['moonlab_ca_mps_max_bond_dim'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_max_bond_dim');
  assert(typeof wasmExports['moonlab_ca_mps_current_bond_dim'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_current_bond_dim');
  assert(typeof wasmExports['moonlab_ca_mps_h'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_h');
  assert(typeof wasmExports['clifford_h'] != 'undefined', 'missing Wasm export: clifford_h');
  assert(typeof wasmExports['moonlab_ca_mps_s'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_s');
  assert(typeof wasmExports['clifford_s'] != 'undefined', 'missing Wasm export: clifford_s');
  assert(typeof wasmExports['moonlab_ca_mps_sdag'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_sdag');
  assert(typeof wasmExports['clifford_s_dag'] != 'undefined', 'missing Wasm export: clifford_s_dag');
  assert(typeof wasmExports['moonlab_ca_mps_x'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_x');
  assert(typeof wasmExports['clifford_x'] != 'undefined', 'missing Wasm export: clifford_x');
  assert(typeof wasmExports['moonlab_ca_mps_y'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_y');
  assert(typeof wasmExports['clifford_y'] != 'undefined', 'missing Wasm export: clifford_y');
  assert(typeof wasmExports['moonlab_ca_mps_z'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_z');
  assert(typeof wasmExports['clifford_z'] != 'undefined', 'missing Wasm export: clifford_z');
  assert(typeof wasmExports['moonlab_ca_mps_cnot'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_cnot');
  assert(typeof wasmExports['clifford_cnot'] != 'undefined', 'missing Wasm export: clifford_cnot');
  assert(typeof wasmExports['moonlab_ca_mps_cz'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_cz');
  assert(typeof wasmExports['clifford_cz'] != 'undefined', 'missing Wasm export: clifford_cz');
  assert(typeof wasmExports['moonlab_ca_mps_swap'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_swap');
  assert(typeof wasmExports['clifford_swap'] != 'undefined', 'missing Wasm export: clifford_swap');
  assert(typeof wasmExports['moonlab_ca_mps_rx'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_rx');
  assert(typeof wasmExports['moonlab_ca_mps_ry'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_ry');
  assert(typeof wasmExports['moonlab_ca_mps_rz'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_rz');
  assert(typeof wasmExports['moonlab_ca_mps_t_gate'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_t_gate');
  assert(typeof wasmExports['moonlab_ca_mps_t_dagger'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_t_dagger');
  assert(typeof wasmExports['moonlab_ca_mps_phase'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_phase');
  assert(typeof wasmExports['moonlab_ca_mps_sample_z'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_sample_z');
  assert(typeof wasmExports['moonlab_ca_mps_normalize'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_normalize');
  assert(typeof wasmExports['moonlab_ca_mps_norm'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_norm');
  assert(typeof wasmExports['moonlab_ca_mps_conjugate_pauli'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_conjugate_pauli');
  assert(typeof wasmExports['moonlab_ca_mps_optimize_var_d_clifford_only'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_optimize_var_d_clifford_only');
  assert(typeof wasmExports['moonlab_ca_mps_optimize_var_d_alternating'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_optimize_var_d_alternating');
  assert(typeof wasmExports['moonlab_ca_mps_apply_stab_subgroup_warmstart'] != 'undefined', 'missing Wasm export: moonlab_ca_mps_apply_stab_subgroup_warmstart');
  assert(typeof wasmExports['moonlab_ca_peps_create'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_create');
  assert(typeof wasmExports['moonlab_ca_peps_free'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_free');
  assert(typeof wasmExports['moonlab_ca_peps_clone'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_clone');
  assert(typeof wasmExports['moonlab_ca_peps_lx'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_lx');
  assert(typeof wasmExports['moonlab_ca_peps_ly'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_ly');
  assert(typeof wasmExports['moonlab_ca_peps_num_qubits'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_num_qubits');
  assert(typeof wasmExports['moonlab_ca_peps_max_bond_dim'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_max_bond_dim');
  assert(typeof wasmExports['moonlab_ca_peps_current_bond_dim'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_current_bond_dim');
  assert(typeof wasmExports['moonlab_ca_peps_max_half_cut_entropy'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_max_half_cut_entropy');
  assert(typeof wasmExports['moonlab_ca_peps_h'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_h');
  assert(typeof wasmExports['moonlab_ca_peps_s'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_s');
  assert(typeof wasmExports['moonlab_ca_peps_sdag'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_sdag');
  assert(typeof wasmExports['moonlab_ca_peps_x'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_x');
  assert(typeof wasmExports['moonlab_ca_peps_y'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_y');
  assert(typeof wasmExports['moonlab_ca_peps_z'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_z');
  assert(typeof wasmExports['moonlab_ca_peps_cnot'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_cnot');
  assert(typeof wasmExports['moonlab_ca_peps_cz'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_cz');
  assert(typeof wasmExports['moonlab_ca_peps_rx'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_rx');
  assert(typeof wasmExports['moonlab_ca_peps_ry'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_ry');
  assert(typeof wasmExports['moonlab_ca_peps_rz'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_rz');
  assert(typeof wasmExports['moonlab_ca_peps_phase'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_phase');
  assert(typeof wasmExports['moonlab_ca_peps_t_gate'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_t_gate');
  assert(typeof wasmExports['moonlab_ca_peps_t_dagger'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_t_dagger');
  assert(typeof wasmExports['moonlab_ca_peps_normalize'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_normalize');
  assert(typeof wasmExports['moonlab_ca_peps_norm'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_norm');
  assert(typeof wasmExports['moonlab_ca_peps_expect_pauli'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_expect_pauli');
  assert(typeof wasmExports['moonlab_ca_peps_prob_z'] != 'undefined', 'missing Wasm export: moonlab_ca_peps_prob_z');
  assert(typeof wasmExports['clifford_num_qubits'] != 'undefined', 'missing Wasm export: clifford_num_qubits');
  assert(typeof wasmExports['clifford_measure'] != 'undefined', 'missing Wasm export: clifford_measure');
  assert(typeof wasmExports['clifford_sample_all'] != 'undefined', 'missing Wasm export: clifford_sample_all');
  assert(typeof wasmExports['pauli_frame_simd_backend'] != 'undefined', 'missing Wasm export: pauli_frame_simd_backend');
  assert(typeof wasmExports['pauli_frame_simd_lanes'] != 'undefined', 'missing Wasm export: pauli_frame_simd_lanes');
  assert(typeof wasmExports['pauli_frame_circuit_num_measurements'] != 'undefined', 'missing Wasm export: pauli_frame_circuit_num_measurements');
  assert(typeof wasmExports['pauli_frame_batch_sample_circuit'] != 'undefined', 'missing Wasm export: pauli_frame_batch_sample_circuit');
  assert(typeof wasmExports['pauli_frame_batch_sample_detectors'] != 'undefined', 'missing Wasm export: pauli_frame_batch_sample_detectors');
  assert(typeof wasmExports['moonlab_uf_decoder_new'] != 'undefined', 'missing Wasm export: moonlab_uf_decoder_new');
  assert(typeof wasmExports['moonlab_uf_decoder_free'] != 'undefined', 'missing Wasm export: moonlab_uf_decoder_free');
  assert(typeof wasmExports['moonlab_uf_decoder_new_correlated'] != 'undefined', 'missing Wasm export: moonlab_uf_decoder_new_correlated');
  assert(typeof wasmExports['moonlab_uf_decoder_num_edges'] != 'undefined', 'missing Wasm export: moonlab_uf_decoder_num_edges');
  assert(typeof wasmExports['moonlab_uf_decode_batch'] != 'undefined', 'missing Wasm export: moonlab_uf_decode_batch');
  assert(typeof wasmExports['surface_code_clifford_create'] != 'undefined', 'missing Wasm export: surface_code_clifford_create');
  assert(typeof wasmExports['surface_code_clifford_free'] != 'undefined', 'missing Wasm export: surface_code_clifford_free');
  assert(typeof wasmExports['surface_code_clifford_data_index'] != 'undefined', 'missing Wasm export: surface_code_clifford_data_index');
  assert(typeof wasmExports['surface_code_clifford_apply_error'] != 'undefined', 'missing Wasm export: surface_code_clifford_apply_error');
  assert(typeof wasmExports['surface_code_clifford_measure_z_syndromes'] != 'undefined', 'missing Wasm export: surface_code_clifford_measure_z_syndromes');
  assert(typeof wasmExports['surface_code_clifford_measure_x_syndromes'] != 'undefined', 'missing Wasm export: surface_code_clifford_measure_x_syndromes');
  assert(typeof wasmExports['surface_code_clifford_syndrome_weight'] != 'undefined', 'missing Wasm export: surface_code_clifford_syndrome_weight');
  assert(typeof wasmExports['z2_lgt_1d_num_qubits'] != 'undefined', 'missing Wasm export: z2_lgt_1d_num_qubits');
  assert(typeof wasmExports['z2_lgt_1d_build_pauli_sum'] != 'undefined', 'missing Wasm export: z2_lgt_1d_build_pauli_sum');
  assert(typeof wasmExports['z2_lgt_1d_gauss_law_pauli'] != 'undefined', 'missing Wasm export: z2_lgt_1d_gauss_law_pauli');
  assert(typeof wasmExports['moonlab_abi_version'] != 'undefined', 'missing Wasm export: moonlab_abi_version');
  assert(typeof wasmExports['moonlab_get_runtime_capabilities'] != 'undefined', 'missing Wasm export: moonlab_get_runtime_capabilities');
  assert(typeof wasmExports['moonlab_qwz_chern'] != 'undefined', 'missing Wasm export: moonlab_qwz_chern');
  assert(typeof wasmExports['moonlab_dmrg_tfim_energy'] != 'undefined', 'missing Wasm export: moonlab_dmrg_tfim_energy');
  assert(typeof wasmExports['moonlab_dmrg_heisenberg_energy'] != 'undefined', 'missing Wasm export: moonlab_dmrg_heisenberg_energy');
  assert(typeof wasmExports['moonlab_ssh_winding'] != 'undefined', 'missing Wasm export: moonlab_ssh_winding');
  assert(typeof wasmExports['moonlab_kitaev_chain_z2'] != 'undefined', 'missing Wasm export: moonlab_kitaev_chain_z2');
  assert(typeof wasmExports['moonlab_chern_qwz_proj'] != 'undefined', 'missing Wasm export: moonlab_chern_qwz_proj');
  assert(typeof wasmExports['moonlab_chern_qwz_pt'] != 'undefined', 'missing Wasm export: moonlab_chern_qwz_pt');
  assert(typeof wasmExports['moonlab_kane_mele_z2'] != 'undefined', 'missing Wasm export: moonlab_kane_mele_z2');
  assert(typeof wasmExports['moonlab_bhz_z2'] != 'undefined', 'missing Wasm export: moonlab_bhz_z2');
  assert(typeof wasmExports['moonlab_hofstadter_chern'] != 'undefined', 'missing Wasm export: moonlab_hofstadter_chern');
  assert(typeof wasmExports['moonlab_status_to_string'] != 'undefined', 'missing Wasm export: moonlab_status_to_string');
  assert(typeof wasmExports['moonlab_tdvp_create_heisenberg'] != 'undefined', 'missing Wasm export: moonlab_tdvp_create_heisenberg');
  assert(typeof wasmExports['moonlab_tdvp_create_tfim'] != 'undefined', 'missing Wasm export: moonlab_tdvp_create_tfim');
  assert(typeof wasmExports['moonlab_tdvp_step'] != 'undefined', 'missing Wasm export: moonlab_tdvp_step');
  assert(typeof wasmExports['moonlab_tdvp_evolve_to'] != 'undefined', 'missing Wasm export: moonlab_tdvp_evolve_to');
  assert(typeof wasmExports['moonlab_tdvp_current_time'] != 'undefined', 'missing Wasm export: moonlab_tdvp_current_time');
  assert(typeof wasmExports['moonlab_tdvp_current_energy'] != 'undefined', 'missing Wasm export: moonlab_tdvp_current_energy');
  assert(typeof wasmExports['moonlab_tdvp_current_norm'] != 'undefined', 'missing Wasm export: moonlab_tdvp_current_norm');
  assert(typeof wasmExports['moonlab_tdvp_current_max_bond_dim'] != 'undefined', 'missing Wasm export: moonlab_tdvp_current_max_bond_dim');
  assert(typeof wasmExports['moonlab_tdvp_num_bonds'] != 'undefined', 'missing Wasm export: moonlab_tdvp_num_bonds');
  assert(typeof wasmExports['moonlab_tdvp_bond_chi'] != 'undefined', 'missing Wasm export: moonlab_tdvp_bond_chi');
  assert(typeof wasmExports['moonlab_tdvp_history_num_steps'] != 'undefined', 'missing Wasm export: moonlab_tdvp_history_num_steps');
  assert(typeof wasmExports['moonlab_tdvp_history_get_step'] != 'undefined', 'missing Wasm export: moonlab_tdvp_history_get_step');
  assert(typeof wasmExports['moonlab_tdvp_history_get_bond_chi'] != 'undefined', 'missing Wasm export: moonlab_tdvp_history_get_bond_chi');
  assert(typeof wasmExports['moonlab_tdvp_engine_free'] != 'undefined', 'missing Wasm export: moonlab_tdvp_engine_free');
  assert(typeof wasmExports['moonlab_anneal_ising_v1'] != 'undefined', 'missing Wasm export: moonlab_anneal_ising_v1');
  assert(typeof wasmExports['moonlab_anneal_qubo_v1'] != 'undefined', 'missing Wasm export: moonlab_anneal_qubo_v1');
  assert(typeof wasmExports['moonlab_libirrep_available'] != 'undefined', 'missing Wasm export: moonlab_libirrep_available');
  assert(typeof wasmExports['moonlab_libirrep_kagome12_e0'] != 'undefined', 'missing Wasm export: moonlab_libirrep_kagome12_e0');
  assert(typeof wasmExports['moonlab_libirrep_heisenberg_sector_e0'] != 'undefined', 'missing Wasm export: moonlab_libirrep_heisenberg_sector_e0');
  assert(typeof wasmExports['moonlab_libirrep_surface_code_new'] != 'undefined', 'missing Wasm export: moonlab_libirrep_surface_code_new');
  assert(typeof wasmExports['moonlab_libirrep_toric_code_new'] != 'undefined', 'missing Wasm export: moonlab_libirrep_toric_code_new');
  assert(typeof wasmExports['moonlab_libirrep_color_steane_new'] != 'undefined', 'missing Wasm export: moonlab_libirrep_color_steane_new');
  assert(typeof wasmExports['moonlab_libirrep_color_hamming_15_7_3_new'] != 'undefined', 'missing Wasm export: moonlab_libirrep_color_hamming_15_7_3_new');
  assert(typeof wasmExports['moonlab_libirrep_bb_72_12_6_new'] != 'undefined', 'missing Wasm export: moonlab_libirrep_bb_72_12_6_new');
  assert(typeof wasmExports['moonlab_libirrep_bb_144_12_12_new'] != 'undefined', 'missing Wasm export: moonlab_libirrep_bb_144_12_12_new');
  assert(typeof wasmExports['moonlab_libirrep_bb_288_12_18_new'] != 'undefined', 'missing Wasm export: moonlab_libirrep_bb_288_12_18_new');
  assert(typeof wasmExports['moonlab_libirrep_hgp_repetition_new'] != 'undefined', 'missing Wasm export: moonlab_libirrep_hgp_repetition_new');
  assert(typeof wasmExports['moonlab_libirrep_qec_free'] != 'undefined', 'missing Wasm export: moonlab_libirrep_qec_free');
  assert(typeof wasmExports['moonlab_libirrep_qec_n_qubits'] != 'undefined', 'missing Wasm export: moonlab_libirrep_qec_n_qubits');
  assert(typeof wasmExports['moonlab_libirrep_qec_n_x_stabs'] != 'undefined', 'missing Wasm export: moonlab_libirrep_qec_n_x_stabs');
  assert(typeof wasmExports['moonlab_libirrep_qec_n_z_stabs'] != 'undefined', 'missing Wasm export: moonlab_libirrep_qec_n_z_stabs');
  assert(typeof wasmExports['moonlab_libirrep_qec_logical_qubits'] != 'undefined', 'missing Wasm export: moonlab_libirrep_qec_logical_qubits');
  assert(typeof wasmExports['moonlab_libirrep_qec_distance'] != 'undefined', 'missing Wasm export: moonlab_libirrep_qec_distance');
  assert(typeof wasmExports['moonlab_libirrep_qec_get_x_check_row'] != 'undefined', 'missing Wasm export: moonlab_libirrep_qec_get_x_check_row');
  assert(typeof wasmExports['moonlab_libirrep_qec_get_z_check_row'] != 'undefined', 'missing Wasm export: moonlab_libirrep_qec_get_z_check_row');
  assert(typeof wasmExports['moonlab_qgtl_circuit_create'] != 'undefined', 'missing Wasm export: moonlab_qgtl_circuit_create');
  assert(typeof wasmExports['moonlab_qgtl_circuit_free'] != 'undefined', 'missing Wasm export: moonlab_qgtl_circuit_free');
  assert(typeof wasmExports['moonlab_qgtl_circuit_num_qubits'] != 'undefined', 'missing Wasm export: moonlab_qgtl_circuit_num_qubits');
  assert(typeof wasmExports['moonlab_qgtl_circuit_num_gates'] != 'undefined', 'missing Wasm export: moonlab_qgtl_circuit_num_gates');
  assert(typeof wasmExports['moonlab_qgtl_add_gate'] != 'undefined', 'missing Wasm export: moonlab_qgtl_add_gate');
  assert(typeof wasmExports['moonlab_qgtl_add_gate2'] != 'undefined', 'missing Wasm export: moonlab_qgtl_add_gate2');
  assert(typeof wasmExports['moonlab_qgtl_execute'] != 'undefined', 'missing Wasm export: moonlab_qgtl_execute');
  assert(typeof wasmExports['moonlab_qgtl_results_free'] != 'undefined', 'missing Wasm export: moonlab_qgtl_results_free');
  assert(typeof wasmExports['moonlab_qgtl_circuit_serialize'] != 'undefined', 'missing Wasm export: moonlab_qgtl_circuit_serialize');
  assert(typeof wasmExports['moonlab_qgtl_circuit_deserialize'] != 'undefined', 'missing Wasm export: moonlab_qgtl_circuit_deserialize');
  assert(typeof wasmExports['moonlab_decoder_slot_name'] != 'undefined', 'missing Wasm export: moonlab_decoder_slot_name');
  assert(typeof wasmExports['moonlab_decoder_slot_available'] != 'undefined', 'missing Wasm export: moonlab_decoder_slot_available');
  assert(typeof wasmExports['moonlab_register_decoder'] != 'undefined', 'missing Wasm export: moonlab_register_decoder');
  assert(typeof wasmExports['moonlab_unregister_decoder'] != 'undefined', 'missing Wasm export: moonlab_unregister_decoder');
  assert(typeof wasmExports['moonlab_lookup_decoder'] != 'undefined', 'missing Wasm export: moonlab_lookup_decoder');
  assert(typeof wasmExports['moonlab_num_decoders'] != 'undefined', 'missing Wasm export: moonlab_num_decoders');
  assert(typeof wasmExports['moonlab_list_decoders'] != 'undefined', 'missing Wasm export: moonlab_list_decoders');
  assert(typeof wasmExports['moonlab_decoder_decode_by_name'] != 'undefined', 'missing Wasm export: moonlab_decoder_decode_by_name');
  assert(typeof wasmExports['moonlab_decoder_decode'] != 'undefined', 'missing Wasm export: moonlab_decoder_decode');
  assert(typeof wasmExports['moonlab_register_vendor_noise_profile'] != 'undefined', 'missing Wasm export: moonlab_register_vendor_noise_profile');
  assert(typeof wasmExports['moonlab_unregister_vendor_noise_profile'] != 'undefined', 'missing Wasm export: moonlab_unregister_vendor_noise_profile');
  assert(typeof wasmExports['moonlab_lookup_vendor_noise_profile'] != 'undefined', 'missing Wasm export: moonlab_lookup_vendor_noise_profile');
  assert(typeof wasmExports['moonlab_num_vendor_noise_profiles'] != 'undefined', 'missing Wasm export: moonlab_num_vendor_noise_profiles');
  assert(typeof wasmExports['moonlab_list_vendor_noise_profiles'] != 'undefined', 'missing Wasm export: moonlab_list_vendor_noise_profiles');
  assert(typeof wasmExports['moonlab_register_vendor_noise_backend_with_profile'] != 'undefined', 'missing Wasm export: moonlab_register_vendor_noise_backend_with_profile');
  assert(typeof wasmExports['moonlab_register_backend'] != 'undefined', 'missing Wasm export: moonlab_register_backend');
  assert(typeof wasmExports['moonlab_job_to_json'] != 'undefined', 'missing Wasm export: moonlab_job_to_json');
  assert(typeof wasmExports['moonlab_find_backend'] != 'undefined', 'missing Wasm export: moonlab_find_backend');
  assert(typeof wasmExports['moonlab_register_vendor_noise_backends'] != 'undefined', 'missing Wasm export: moonlab_register_vendor_noise_backends');
  assert(typeof wasmExports['moonlab_job_create'] != 'undefined', 'missing Wasm export: moonlab_job_create');
  assert(typeof wasmExports['moonlab_job_free'] != 'undefined', 'missing Wasm export: moonlab_job_free');
  assert(typeof wasmExports['moonlab_job_num_qubits'] != 'undefined', 'missing Wasm export: moonlab_job_num_qubits');
  assert(typeof wasmExports['moonlab_job_num_gates'] != 'undefined', 'missing Wasm export: moonlab_job_num_gates');
  assert(typeof wasmExports['moonlab_job_num_shots'] != 'undefined', 'missing Wasm export: moonlab_job_num_shots');
  assert(typeof wasmExports['moonlab_job_num_workers'] != 'undefined', 'missing Wasm export: moonlab_job_num_workers');
  assert(typeof wasmExports['moonlab_job_add_gate'] != 'undefined', 'missing Wasm export: moonlab_job_add_gate');
  assert(typeof wasmExports['moonlab_job_set_num_shots'] != 'undefined', 'missing Wasm export: moonlab_job_set_num_shots');
  assert(typeof wasmExports['moonlab_job_set_num_workers'] != 'undefined', 'missing Wasm export: moonlab_job_set_num_workers');
  assert(typeof wasmExports['moonlab_job_set_rng_seed'] != 'undefined', 'missing Wasm export: moonlab_job_set_rng_seed');
  assert(typeof wasmExports['moonlab_unregister_backend'] != 'undefined', 'missing Wasm export: moonlab_unregister_backend');
  assert(typeof wasmExports['moonlab_num_backends'] != 'undefined', 'missing Wasm export: moonlab_num_backends');
  assert(typeof wasmExports['moonlab_list_backends'] != 'undefined', 'missing Wasm export: moonlab_list_backends');
  assert(typeof wasmExports['moonlab_job_set_backend'] != 'undefined', 'missing Wasm export: moonlab_job_set_backend');
  assert(typeof wasmExports['moonlab_job_backend'] != 'undefined', 'missing Wasm export: moonlab_job_backend');
  assert(typeof wasmExports['moonlab_scheduler_set_completion_hook'] != 'undefined', 'missing Wasm export: moonlab_scheduler_set_completion_hook');
  assert(typeof wasmExports['moonlab_scheduler_run'] != 'undefined', 'missing Wasm export: moonlab_scheduler_run');
  assert(typeof wasmExports['moonlab_job_results_free'] != 'undefined', 'missing Wasm export: moonlab_job_results_free');
  assert(typeof wasmExports['quantum_entropy_ctx_create_hw'] != 'undefined', 'missing Wasm export: quantum_entropy_ctx_create_hw');
  assert(typeof wasmExports['quantum_entropy_ctx_destroy'] != 'undefined', 'missing Wasm export: quantum_entropy_ctx_destroy');
  assert(typeof wasmExports['fuse_circuit_create'] != 'undefined', 'missing Wasm export: fuse_circuit_create');
  assert(typeof wasmExports['fuse_circuit_free'] != 'undefined', 'missing Wasm export: fuse_circuit_free');
  assert(typeof wasmExports['fuse_circuit_len'] != 'undefined', 'missing Wasm export: fuse_circuit_len');
  assert(typeof wasmExports['fuse_circuit_num_qubits'] != 'undefined', 'missing Wasm export: fuse_circuit_num_qubits');
  assert(typeof wasmExports['fuse_append_h'] != 'undefined', 'missing Wasm export: fuse_append_h');
  assert(typeof wasmExports['fuse_append_x'] != 'undefined', 'missing Wasm export: fuse_append_x');
  assert(typeof wasmExports['fuse_append_y'] != 'undefined', 'missing Wasm export: fuse_append_y');
  assert(typeof wasmExports['fuse_append_z'] != 'undefined', 'missing Wasm export: fuse_append_z');
  assert(typeof wasmExports['fuse_append_s'] != 'undefined', 'missing Wasm export: fuse_append_s');
  assert(typeof wasmExports['fuse_append_sdg'] != 'undefined', 'missing Wasm export: fuse_append_sdg');
  assert(typeof wasmExports['fuse_append_t'] != 'undefined', 'missing Wasm export: fuse_append_t');
  assert(typeof wasmExports['fuse_append_tdg'] != 'undefined', 'missing Wasm export: fuse_append_tdg');
  assert(typeof wasmExports['fuse_append_phase'] != 'undefined', 'missing Wasm export: fuse_append_phase');
  assert(typeof wasmExports['fuse_append_rx'] != 'undefined', 'missing Wasm export: fuse_append_rx');
  assert(typeof wasmExports['fuse_append_ry'] != 'undefined', 'missing Wasm export: fuse_append_ry');
  assert(typeof wasmExports['fuse_append_rz'] != 'undefined', 'missing Wasm export: fuse_append_rz');
  assert(typeof wasmExports['fuse_append_u3'] != 'undefined', 'missing Wasm export: fuse_append_u3');
  assert(typeof wasmExports['fuse_append_cnot'] != 'undefined', 'missing Wasm export: fuse_append_cnot');
  assert(typeof wasmExports['fuse_append_cz'] != 'undefined', 'missing Wasm export: fuse_append_cz');
  assert(typeof wasmExports['fuse_append_cy'] != 'undefined', 'missing Wasm export: fuse_append_cy');
  assert(typeof wasmExports['fuse_append_swap'] != 'undefined', 'missing Wasm export: fuse_append_swap');
  assert(typeof wasmExports['fuse_append_cphase'] != 'undefined', 'missing Wasm export: fuse_append_cphase');
  assert(typeof wasmExports['fuse_append_crx'] != 'undefined', 'missing Wasm export: fuse_append_crx');
  assert(typeof wasmExports['fuse_append_cry'] != 'undefined', 'missing Wasm export: fuse_append_cry');
  assert(typeof wasmExports['fuse_append_crz'] != 'undefined', 'missing Wasm export: fuse_append_crz');
  assert(typeof wasmExports['fuse_compile'] != 'undefined', 'missing Wasm export: fuse_compile');
  assert(typeof wasmExports['fuse_execute'] != 'undefined', 'missing Wasm export: fuse_execute');
  assert(typeof wasmExports['gpu_compute_init'] != 'undefined', 'missing Wasm export: gpu_compute_init');
  assert(typeof wasmExports['gpu_compute_free'] != 'undefined', 'missing Wasm export: gpu_compute_free');
  assert(typeof wasmExports['gpu_is_available'] != 'undefined', 'missing Wasm export: gpu_is_available');
  assert(typeof wasmExports['gpu_get_backend_type'] != 'undefined', 'missing Wasm export: gpu_get_backend_type');
  assert(typeof wasmExports['gpu_is_native_accelerated'] != 'undefined', 'missing Wasm export: gpu_is_native_accelerated');
  assert(typeof wasmExports['gpu_buffer_create'] != 'undefined', 'missing Wasm export: gpu_buffer_create');
  assert(typeof wasmExports['gpu_buffer_create_from_data'] != 'undefined', 'missing Wasm export: gpu_buffer_create_from_data');
  assert(typeof wasmExports['gpu_buffer_write'] != 'undefined', 'missing Wasm export: gpu_buffer_write');
  assert(typeof wasmExports['gpu_buffer_read'] != 'undefined', 'missing Wasm export: gpu_buffer_read');
  assert(typeof wasmExports['gpu_buffer_free'] != 'undefined', 'missing Wasm export: gpu_buffer_free');
  assert(typeof wasmExports['gpu_hadamard'] != 'undefined', 'missing Wasm export: gpu_hadamard');
  assert(typeof wasmExports['gpu_hadamard_all'] != 'undefined', 'missing Wasm export: gpu_hadamard_all');
  assert(typeof wasmExports['gpu_pauli_x'] != 'undefined', 'missing Wasm export: gpu_pauli_x');
  assert(typeof wasmExports['gpu_pauli_z'] != 'undefined', 'missing Wasm export: gpu_pauli_z');
  assert(typeof wasmExports['gpu_phase'] != 'undefined', 'missing Wasm export: gpu_phase');
  assert(typeof wasmExports['gpu_cnot'] != 'undefined', 'missing Wasm export: gpu_cnot');
  assert(typeof wasmExports['gpu_rz'] != 'undefined', 'missing Wasm export: gpu_rz');
  assert(typeof wasmExports['gpu_cz'] != 'undefined', 'missing Wasm export: gpu_cz');
  assert(typeof wasmExports['gpu_swap'] != 'undefined', 'missing Wasm export: gpu_swap');
  assert(typeof wasmExports['gpu_compute_probabilities'] != 'undefined', 'missing Wasm export: gpu_compute_probabilities');
  assert(typeof wasmExports['gpu_normalize'] != 'undefined', 'missing Wasm export: gpu_normalize');
  assert(typeof wasmExports['gpu_sum_squared_magnitudes'] != 'undefined', 'missing Wasm export: gpu_sum_squared_magnitudes');
  assert(typeof wasmExports['gpu_hadamard_u32'] != 'undefined', 'missing Wasm export: gpu_hadamard_u32');
  assert(typeof wasmExports['gpu_hadamard_all_u32'] != 'undefined', 'missing Wasm export: gpu_hadamard_all_u32');
  assert(typeof wasmExports['gpu_pauli_x_u32'] != 'undefined', 'missing Wasm export: gpu_pauli_x_u32');
  assert(typeof wasmExports['gpu_pauli_z_u32'] != 'undefined', 'missing Wasm export: gpu_pauli_z_u32');
  assert(typeof wasmExports['gpu_phase_u32'] != 'undefined', 'missing Wasm export: gpu_phase_u32');
  assert(typeof wasmExports['gpu_cnot_u32'] != 'undefined', 'missing Wasm export: gpu_cnot_u32');
  assert(typeof wasmExports['gpu_rz_u32'] != 'undefined', 'missing Wasm export: gpu_rz_u32');
  assert(typeof wasmExports['gpu_cz_u32'] != 'undefined', 'missing Wasm export: gpu_cz_u32');
  assert(typeof wasmExports['gpu_swap_u32'] != 'undefined', 'missing Wasm export: gpu_swap_u32');
  assert(typeof wasmExports['gpu_compute_probabilities_u32'] != 'undefined', 'missing Wasm export: gpu_compute_probabilities_u32');
  assert(typeof wasmExports['gpu_normalize_u32'] != 'undefined', 'missing Wasm export: gpu_normalize_u32');
  assert(typeof wasmExports['gpu_sum_squared_magnitudes_u32'] != 'undefined', 'missing Wasm export: gpu_sum_squared_magnitudes_u32');
  assert(typeof wasmExports['moonlab_nd_config_default'] != 'undefined', 'missing Wasm export: moonlab_nd_config_default');
  assert(typeof wasmExports['moonlab_nd_state_create'] != 'undefined', 'missing Wasm export: moonlab_nd_state_create');
  assert(typeof wasmExports['moonlab_nd_state_create_sector'] != 'undefined', 'missing Wasm export: moonlab_nd_state_create_sector');
  assert(typeof wasmExports['moonlab_nd_state_free'] != 'undefined', 'missing Wasm export: moonlab_nd_state_free');
  assert(typeof wasmExports['moonlab_nd_state_clone'] != 'undefined', 'missing Wasm export: moonlab_nd_state_clone');
  assert(typeof wasmExports['moonlab_nd_set_basis'] != 'undefined', 'missing Wasm export: moonlab_nd_set_basis');
  assert(typeof wasmExports['moonlab_nd_get_amplitude'] != 'undefined', 'missing Wasm export: moonlab_nd_get_amplitude');
  assert(typeof wasmExports['moonlab_nd_apply_2q'] != 'undefined', 'missing Wasm export: moonlab_nd_apply_2q');
  assert(typeof wasmExports['moonlab_nd_apply_mcx'] != 'undefined', 'missing Wasm export: moonlab_nd_apply_mcx');
  assert(typeof wasmExports['moonlab_nd_apply_x'] != 'undefined', 'missing Wasm export: moonlab_nd_apply_x');
  assert(typeof wasmExports['moonlab_nd_apply_y'] != 'undefined', 'missing Wasm export: moonlab_nd_apply_y');
  assert(typeof wasmExports['moonlab_nd_apply_z'] != 'undefined', 'missing Wasm export: moonlab_nd_apply_z');
  assert(typeof wasmExports['moonlab_nd_apply_h'] != 'undefined', 'missing Wasm export: moonlab_nd_apply_h');
  assert(typeof wasmExports['moonlab_nd_apply_s'] != 'undefined', 'missing Wasm export: moonlab_nd_apply_s');
  assert(typeof wasmExports['moonlab_nd_apply_t'] != 'undefined', 'missing Wasm export: moonlab_nd_apply_t');
  assert(typeof wasmExports['moonlab_nd_apply_rx'] != 'undefined', 'missing Wasm export: moonlab_nd_apply_rx');
  assert(typeof wasmExports['moonlab_nd_apply_ry'] != 'undefined', 'missing Wasm export: moonlab_nd_apply_ry');
  assert(typeof wasmExports['moonlab_nd_apply_rz'] != 'undefined', 'missing Wasm export: moonlab_nd_apply_rz');
  assert(typeof wasmExports['moonlab_nd_apply_cnot'] != 'undefined', 'missing Wasm export: moonlab_nd_apply_cnot');
  assert(typeof wasmExports['moonlab_nd_apply_cz'] != 'undefined', 'missing Wasm export: moonlab_nd_apply_cz');
  assert(typeof wasmExports['moonlab_nd_apply_swap'] != 'undefined', 'missing Wasm export: moonlab_nd_apply_swap');
  assert(typeof wasmExports['moonlab_nd_apply_givens'] != 'undefined', 'missing Wasm export: moonlab_nd_apply_givens');
  assert(typeof wasmExports['moonlab_nd_flush'] != 'undefined', 'missing Wasm export: moonlab_nd_flush');
  assert(typeof wasmExports['moonlab_nd_expectation_pauli'] != 'undefined', 'missing Wasm export: moonlab_nd_expectation_pauli');
  assert(typeof wasmExports['moonlab_nd_norm_sq'] != 'undefined', 'missing Wasm export: moonlab_nd_norm_sq');
  assert(typeof wasmExports['moonlab_nd_inner_product'] != 'undefined', 'missing Wasm export: moonlab_nd_inner_product');
  assert(typeof wasmExports['moonlab_nd_sample'] != 'undefined', 'missing Wasm export: moonlab_nd_sample');
  assert(typeof wasmExports['moonlab_nd_convert'] != 'undefined', 'missing Wasm export: moonlab_nd_convert');
  assert(typeof wasmExports['moonlab_nd_telemetry'] != 'undefined', 'missing Wasm export: moonlab_nd_telemetry');
  assert(typeof wasmExports['moonlab_pauli_identity'] != 'undefined', 'missing Wasm export: moonlab_pauli_identity');
  assert(typeof wasmExports['moonlab_pauli_set'] != 'undefined', 'missing Wasm export: moonlab_pauli_set');
  assert(typeof wasmExports['moonlab_pauli_get'] != 'undefined', 'missing Wasm export: moonlab_pauli_get');
  assert(typeof wasmExports['moonlab_pauli_weight'] != 'undefined', 'missing Wasm export: moonlab_pauli_weight');
  assert(typeof wasmExports['moonlab_pauli_is_diagonal'] != 'undefined', 'missing Wasm export: moonlab_pauli_is_diagonal');
  assert(typeof wasmExports['moonlab_pauli_commutes'] != 'undefined', 'missing Wasm export: moonlab_pauli_commutes');
  assert(typeof wasmExports['moonlab_pauli_mul'] != 'undefined', 'missing Wasm export: moonlab_pauli_mul');
  assert(typeof wasmExports['moonlab_pauli_sum_create'] != 'undefined', 'missing Wasm export: moonlab_pauli_sum_create');
  assert(typeof wasmExports['moonlab_pauli_sum_free'] != 'undefined', 'missing Wasm export: moonlab_pauli_sum_free');
  assert(typeof wasmExports['moonlab_pauli_sum_clone'] != 'undefined', 'missing Wasm export: moonlab_pauli_sum_clone');
  assert(typeof wasmExports['moonlab_pauli_sum_mul'] != 'undefined', 'missing Wasm export: moonlab_pauli_sum_mul');
  assert(typeof wasmExports['moonlab_pauli_sum_l1_norm'] != 'undefined', 'missing Wasm export: moonlab_pauli_sum_l1_norm');
  assert(typeof wasmExports['moonlab_pauli_sum_export'] != 'undefined', 'missing Wasm export: moonlab_pauli_sum_export');
  assert(typeof wasmExports['moonlab_spd_config_default'] != 'undefined', 'missing Wasm export: moonlab_spd_config_default');
  assert(typeof wasmExports['moonlab_spd_apply_h'] != 'undefined', 'missing Wasm export: moonlab_spd_apply_h');
  assert(typeof wasmExports['moonlab_spd_apply_s'] != 'undefined', 'missing Wasm export: moonlab_spd_apply_s');
  assert(typeof wasmExports['moonlab_spd_apply_sdg'] != 'undefined', 'missing Wasm export: moonlab_spd_apply_sdg');
  assert(typeof wasmExports['moonlab_spd_apply_cnot'] != 'undefined', 'missing Wasm export: moonlab_spd_apply_cnot');
  assert(typeof wasmExports['moonlab_spd_apply_cz'] != 'undefined', 'missing Wasm export: moonlab_spd_apply_cz');
  assert(typeof wasmExports['moonlab_spd_apply_pauli_rot'] != 'undefined', 'missing Wasm export: moonlab_spd_apply_pauli_rot');
  assert(typeof wasmExports['moonlab_spd_apply_depolarizing'] != 'undefined', 'missing Wasm export: moonlab_spd_apply_depolarizing');
  assert(typeof wasmExports['moonlab_spd_apply_dephasing'] != 'undefined', 'missing Wasm export: moonlab_spd_apply_dephasing');
  assert(typeof wasmExports['moonlab_spd_apply_amplitude_damping'] != 'undefined', 'missing Wasm export: moonlab_spd_apply_amplitude_damping');
  assert(typeof wasmExports['moonlab_spd_expect_zero'] != 'undefined', 'missing Wasm export: moonlab_spd_expect_zero');
  assert(typeof wasmExports['moonlab_spd_tfim_2d_quench'] != 'undefined', 'missing Wasm export: moonlab_spd_tfim_2d_quench');
  assert(typeof wasmExports['moonlab_fermion_operator'] != 'undefined', 'missing Wasm export: moonlab_fermion_operator');
  assert(typeof wasmExports['moonlab_fermion_build_hamiltonian'] != 'undefined', 'missing Wasm export: moonlab_fermion_build_hamiltonian');
  assert(typeof wasmExports['moonlab_fermion_taper_z2'] != 'undefined', 'missing Wasm export: moonlab_fermion_taper_z2');
  assert(typeof wasmExports['moonlab_eri_double_factorize'] != 'undefined', 'missing Wasm export: moonlab_eri_double_factorize');
  assert(typeof wasmExports['moonlab_eri_df_free'] != 'undefined', 'missing Wasm export: moonlab_eri_df_free');
  assert(typeof wasmExports['moonlab_eri_thc_compress'] != 'undefined', 'missing Wasm export: moonlab_eri_thc_compress');
  assert(typeof wasmExports['moonlab_eri_thc_free'] != 'undefined', 'missing Wasm export: moonlab_eri_thc_free');
  assert(typeof wasmExports['moonlab_pec_decompose_depolarizing_1q'] != 'undefined', 'missing Wasm export: moonlab_pec_decompose_depolarizing_1q');
  assert(typeof wasmExports['moonlab_pec_decompose_depolarizing_2q'] != 'undefined', 'missing Wasm export: moonlab_pec_decompose_depolarizing_2q');
  assert(typeof wasmExports['moonlab_pec_circuit_overhead'] != 'undefined', 'missing Wasm export: moonlab_pec_circuit_overhead');
  assert(typeof wasmExports['moonlab_zne_richardson'] != 'undefined', 'missing Wasm export: moonlab_zne_richardson');
  assert(typeof wasmExports['moonlab_zne_exponential'] != 'undefined', 'missing Wasm export: moonlab_zne_exponential');
  assert(typeof wasmExports['moonlab_pea_amplified_rate'] != 'undefined', 'missing Wasm export: moonlab_pea_amplified_rate');
  assert(typeof wasmExports['moonlab_tem_invert_depolarizing_spd'] != 'undefined', 'missing Wasm export: moonlab_tem_invert_depolarizing_spd');
  assert(typeof wasmExports['zne_extrapolate'] != 'undefined', 'missing Wasm export: zne_extrapolate');
  assert(typeof wasmExports['pec_one_norm_cost'] != 'undefined', 'missing Wasm export: pec_one_norm_cost');
  assert(typeof wasmExports['pec_sample_index'] != 'undefined', 'missing Wasm export: pec_sample_index');
  assert(typeof wasmExports['pec_aggregate'] != 'undefined', 'missing Wasm export: pec_aggregate');
  assert(typeof wasmExports['zne_mitigate'] != 'undefined', 'missing Wasm export: zne_mitigate');
  assert(typeof wasmExports['moonlab_tn_plan_contraction'] != 'undefined', 'missing Wasm export: moonlab_tn_plan_contraction');
  assert(typeof wasmExports['moonlab_tn_plan_free'] != 'undefined', 'missing Wasm export: moonlab_tn_plan_free');
  assert(typeof wasmExports['moonlab_mpdo_truncate_positive'] != 'undefined', 'missing Wasm export: moonlab_mpdo_truncate_positive');
  assert(typeof wasmExports['moonlab_ipeps_create'] != 'undefined', 'missing Wasm export: moonlab_ipeps_create');
  assert(typeof wasmExports['moonlab_ipeps_free'] != 'undefined', 'missing Wasm export: moonlab_ipeps_free');
  assert(typeof wasmExports['moonlab_ipeps_set_product'] != 'undefined', 'missing Wasm export: moonlab_ipeps_set_product');
  assert(typeof wasmExports['moonlab_ipeps_simple_update_tfim'] != 'undefined', 'missing Wasm export: moonlab_ipeps_simple_update_tfim');
  assert(typeof wasmExports['moonlab_ipeps_ctmrg_expect'] != 'undefined', 'missing Wasm export: moonlab_ipeps_ctmrg_expect');
  assert(typeof wasmExports['moonlab_qtci_build'] != 'undefined', 'missing Wasm export: moonlab_qtci_build');
  assert(typeof wasmExports['moonlab_qtci_free'] != 'undefined', 'missing Wasm export: moonlab_qtci_free');
  assert(typeof wasmExports['moonlab_qtci_eval_index'] != 'undefined', 'missing Wasm export: moonlab_qtci_eval_index');
  assert(typeof wasmExports['moonlab_qtci_integrate'] != 'undefined', 'missing Wasm export: moonlab_qtci_integrate');
  assert(typeof wasmExports['moonlab_lindblad_evolve'] != 'undefined', 'missing Wasm export: moonlab_lindblad_evolve');
  assert(typeof wasmExports['moonlab_mcwf_evolve'] != 'undefined', 'missing Wasm export: moonlab_mcwf_evolve');
  assert(typeof wasmExports['moonlab_heom_evolve'] != 'undefined', 'missing Wasm export: moonlab_heom_evolve');
  assert(typeof wasmExports['moonlab_tempo_spin_boson'] != 'undefined', 'missing Wasm export: moonlab_tempo_spin_boson');
  assert(typeof wasmExports['moonlab_grape_eval_grad'] != 'undefined', 'missing Wasm export: moonlab_grape_eval_grad');
  assert(typeof wasmExports['moonlab_grape_optimize'] != 'undefined', 'missing Wasm export: moonlab_grape_optimize');
  assert(typeof wasmExports['moonlab_krotov_optimize'] != 'undefined', 'missing Wasm export: moonlab_krotov_optimize');
  assert(typeof wasmExports['moonlab_qfi_density_matrix'] != 'undefined', 'missing Wasm export: moonlab_qfi_density_matrix');
  assert(typeof wasmExports['moonlab_spin_squeezing_wineland'] != 'undefined', 'missing Wasm export: moonlab_spin_squeezing_wineland');
  assert(typeof wasmExports['moonlab_nv_magnetometry_ramsey'] != 'undefined', 'missing Wasm export: moonlab_nv_magnetometry_ramsey');
  assert(typeof wasmExports['moonlab_parity_from_dense'] != 'undefined', 'missing Wasm export: moonlab_parity_from_dense');
  assert(typeof wasmExports['moonlab_parity_free'] != 'undefined', 'missing Wasm export: moonlab_parity_free');
  assert(typeof wasmExports['moonlab_parity_steane_7_1_3'] != 'undefined', 'missing Wasm export: moonlab_parity_steane_7_1_3');
  assert(typeof wasmExports['moonlab_parity_bivariate_bicycle_72_12_6'] != 'undefined', 'missing Wasm export: moonlab_parity_bivariate_bicycle_72_12_6');
  assert(typeof wasmExports['moonlab_parity_syndrome'] != 'undefined', 'missing Wasm export: moonlab_parity_syndrome');
  assert(typeof wasmExports['moonlab_qldpc_config_default'] != 'undefined', 'missing Wasm export: moonlab_qldpc_config_default');
  assert(typeof wasmExports['moonlab_qldpc_decode'] != 'undefined', 'missing Wasm export: moonlab_qldpc_decode');
  assert(typeof wasmExports['moonlab_qldpc_decode_erasure'] != 'undefined', 'missing Wasm export: moonlab_qldpc_decode_erasure');
  assert(typeof wasmExports['moonlab_magic_state_cultivation_estimate'] != 'undefined', 'missing Wasm export: moonlab_magic_state_cultivation_estimate');
  assert(typeof wasmExports['moonlab_mwpm_decoder_new'] != 'undefined', 'missing Wasm export: moonlab_mwpm_decoder_new');
  assert(typeof wasmExports['moonlab_mwpm_decoder_free'] != 'undefined', 'missing Wasm export: moonlab_mwpm_decoder_free');
  assert(typeof wasmExports['moonlab_mwpm_decoder_new_sparse'] != 'undefined', 'missing Wasm export: moonlab_mwpm_decoder_new_sparse');
  assert(typeof wasmExports['moonlab_mwpm_decoder_new_correlated'] != 'undefined', 'missing Wasm export: moonlab_mwpm_decoder_new_correlated');
  assert(typeof wasmExports['moonlab_mwpm_decoder_new_sparse_correlated'] != 'undefined', 'missing Wasm export: moonlab_mwpm_decoder_new_sparse_correlated');
  assert(typeof wasmExports['moonlab_mwpm_decoder_set_weight_mode'] != 'undefined', 'missing Wasm export: moonlab_mwpm_decoder_set_weight_mode');
  assert(typeof wasmExports['moonlab_mwpm_decoder_weight_mode'] != 'undefined', 'missing Wasm export: moonlab_mwpm_decoder_weight_mode');
  assert(typeof wasmExports['moonlab_mwpm_decoder_num_edges'] != 'undefined', 'missing Wasm export: moonlab_mwpm_decoder_num_edges');
  assert(typeof wasmExports['moonlab_mwpm_decode_batch_weights'] != 'undefined', 'missing Wasm export: moonlab_mwpm_decode_batch_weights');
  assert(typeof wasmExports['moonlab_mwpm_decode_batch'] != 'undefined', 'missing Wasm export: moonlab_mwpm_decode_batch');
  assert(typeof wasmExports['moonlab_stim_circuit_parse'] != 'undefined', 'missing Wasm export: moonlab_stim_circuit_parse');
  assert(typeof wasmExports['moonlab_stim_circuit_free'] != 'undefined', 'missing Wasm export: moonlab_stim_circuit_free');
  assert(typeof wasmExports['moonlab_stim_circuit_parse_file'] != 'undefined', 'missing Wasm export: moonlab_stim_circuit_parse_file');
  assert(typeof wasmExports['moonlab_stim_circuit_num_qubits'] != 'undefined', 'missing Wasm export: moonlab_stim_circuit_num_qubits');
  assert(typeof wasmExports['moonlab_stim_circuit_num_measurements'] != 'undefined', 'missing Wasm export: moonlab_stim_circuit_num_measurements');
  assert(typeof wasmExports['moonlab_stim_circuit_num_detectors'] != 'undefined', 'missing Wasm export: moonlab_stim_circuit_num_detectors');
  assert(typeof wasmExports['moonlab_stim_circuit_num_observables'] != 'undefined', 'missing Wasm export: moonlab_stim_circuit_num_observables');
  assert(typeof wasmExports['moonlab_stim_circuit_num_ticks'] != 'undefined', 'missing Wasm export: moonlab_stim_circuit_num_ticks');
  assert(typeof wasmExports['moonlab_stim_circuit_qubit_coords'] != 'undefined', 'missing Wasm export: moonlab_stim_circuit_qubit_coords');
  assert(typeof wasmExports['moonlab_stim_circuit_detector_coords'] != 'undefined', 'missing Wasm export: moonlab_stim_circuit_detector_coords');
  assert(typeof wasmExports['moonlab_stim_circuit_num_ops'] != 'undefined', 'missing Wasm export: moonlab_stim_circuit_num_ops');
  assert(typeof wasmExports['moonlab_stim_circuit_num_channel_args'] != 'undefined', 'missing Wasm export: moonlab_stim_circuit_num_channel_args');
  assert(typeof wasmExports['moonlab_stim_circuit_lower'] != 'undefined', 'missing Wasm export: moonlab_stim_circuit_lower');
  assert(typeof wasmExports['moonlab_stim_circuit_detector_csr'] != 'undefined', 'missing Wasm export: moonlab_stim_circuit_detector_csr');
  assert(typeof wasmExports['moonlab_stim_circuit_observable_csr'] != 'undefined', 'missing Wasm export: moonlab_stim_circuit_observable_csr');
  assert(typeof wasmExports['moonlab_stim_circuit_measurement_inversions'] != 'undefined', 'missing Wasm export: moonlab_stim_circuit_measurement_inversions');
  assert(typeof wasmExports['moonlab_stim_circuit_to_text'] != 'undefined', 'missing Wasm export: moonlab_stim_circuit_to_text');
  assert(typeof wasmExports['moonlab_stim_text_free'] != 'undefined', 'missing Wasm export: moonlab_stim_text_free');
  assert(typeof wasmExports['moonlab_stim_circuit_sample_measurements'] != 'undefined', 'missing Wasm export: moonlab_stim_circuit_sample_measurements');
  assert(typeof wasmExports['moonlab_stim_circuit_sample_detectors'] != 'undefined', 'missing Wasm export: moonlab_stim_circuit_sample_detectors');
  assert(typeof wasmExports['moonlab_dem_free'] != 'undefined', 'missing Wasm export: moonlab_dem_free');
  assert(typeof wasmExports['moonlab_dem_parse'] != 'undefined', 'missing Wasm export: moonlab_dem_parse');
  assert(typeof wasmExports['moonlab_dem_parse_file'] != 'undefined', 'missing Wasm export: moonlab_dem_parse_file');
  assert(typeof wasmExports['moonlab_dem_num_detectors'] != 'undefined', 'missing Wasm export: moonlab_dem_num_detectors');
  assert(typeof wasmExports['moonlab_dem_num_observables'] != 'undefined', 'missing Wasm export: moonlab_dem_num_observables');
  assert(typeof wasmExports['moonlab_dem_num_edges'] != 'undefined', 'missing Wasm export: moonlab_dem_num_edges');
  assert(typeof wasmExports['moonlab_dem_num_correlations'] != 'undefined', 'missing Wasm export: moonlab_dem_num_correlations');
  assert(typeof wasmExports['moonlab_dem_num_hyperedges'] != 'undefined', 'missing Wasm export: moonlab_dem_num_hyperedges');
  assert(typeof wasmExports['moonlab_dem_num_detectorless'] != 'undefined', 'missing Wasm export: moonlab_dem_num_detectorless');
  assert(typeof wasmExports['moonlab_dem_edges'] != 'undefined', 'missing Wasm export: moonlab_dem_edges');
  assert(typeof wasmExports['moonlab_dem_correlations'] != 'undefined', 'missing Wasm export: moonlab_dem_correlations');
  assert(typeof wasmExports['moonlab_dem_detector_coords'] != 'undefined', 'missing Wasm export: moonlab_dem_detector_coords');
  assert(typeof wasmExports['moonlab_dem_make_uf_decoder'] != 'undefined', 'missing Wasm export: moonlab_dem_make_uf_decoder');
  assert(typeof wasmExports['moonlab_dem_to_text'] != 'undefined', 'missing Wasm export: moonlab_dem_to_text');
  assert(typeof wasmExports['moonlab_dem_text_from_edges'] != 'undefined', 'missing Wasm export: moonlab_dem_text_from_edges');
  assert(typeof wasmExports['moonlab_ir_create'] != 'undefined', 'missing Wasm export: moonlab_ir_create');
  assert(typeof wasmExports['moonlab_ir_free'] != 'undefined', 'missing Wasm export: moonlab_ir_free');
  assert(typeof wasmExports['moonlab_ir_clone'] != 'undefined', 'missing Wasm export: moonlab_ir_clone');
  assert(typeof wasmExports['moonlab_ir_append'] != 'undefined', 'missing Wasm export: moonlab_ir_append');
  assert(typeof wasmExports['moonlab_ir_parse_qasm3'] != 'undefined', 'missing Wasm export: moonlab_ir_parse_qasm3');
  assert(typeof wasmExports['moonlab_ir_emit_qasm3'] != 'undefined', 'missing Wasm export: moonlab_ir_emit_qasm3');
  assert(typeof wasmExports['moonlab_ir_emit_qir'] != 'undefined', 'missing Wasm export: moonlab_ir_emit_qir');
  assert(typeof wasmExports['moonlab_ir_optimize_zx'] != 'undefined', 'missing Wasm export: moonlab_ir_optimize_zx');
  assert(typeof wasmExports['moonlab_ir_synthesize_rz_clifford_t'] != 'undefined', 'missing Wasm export: moonlab_ir_synthesize_rz_clifford_t');
  assert(typeof wasmExports['moonlab_ir_route_sabre'] != 'undefined', 'missing Wasm export: moonlab_ir_route_sabre');
  assert(typeof wasmExports['moonlab_ir_check_equivalence'] != 'undefined', 'missing Wasm export: moonlab_ir_check_equivalence');
  assert(typeof wasmExports['moonlab_ir_execute_k0'] != 'undefined', 'missing Wasm export: moonlab_ir_execute_k0');
  assert(typeof wasmExports['moonlab_qre_estimate_circuit'] != 'undefined', 'missing Wasm export: moonlab_qre_estimate_circuit');
  assert(typeof wasmExports['moonlab_cryptanalysis_estimate'] != 'undefined', 'missing Wasm export: moonlab_cryptanalysis_estimate');
  assert(typeof wasmExports['sha3_update'] != 'undefined', 'missing Wasm export: sha3_update');
  assert(typeof wasmExports['sha3_256_init'] != 'undefined', 'missing Wasm export: sha3_256_init');
  assert(typeof wasmExports['sha3_512_init'] != 'undefined', 'missing Wasm export: sha3_512_init');
  assert(typeof wasmExports['sha3_final'] != 'undefined', 'missing Wasm export: sha3_final');
  assert(typeof wasmExports['sha3_256'] != 'undefined', 'missing Wasm export: sha3_256');
  assert(typeof wasmExports['sha3_512'] != 'undefined', 'missing Wasm export: sha3_512');
  assert(typeof wasmExports['sha3_224'] != 'undefined', 'missing Wasm export: sha3_224');
  assert(typeof wasmExports['sha3_384'] != 'undefined', 'missing Wasm export: sha3_384');
  assert(typeof wasmExports['shake128_init'] != 'undefined', 'missing Wasm export: shake128_init');
  assert(typeof wasmExports['shake256_init'] != 'undefined', 'missing Wasm export: shake256_init');
  assert(typeof wasmExports['shake_squeeze'] != 'undefined', 'missing Wasm export: shake_squeeze');
  assert(typeof wasmExports['shake128'] != 'undefined', 'missing Wasm export: shake128');
  assert(typeof wasmExports['shake256'] != 'undefined', 'missing Wasm export: shake256');
  assert(typeof wasmExports['aes256_init'] != 'undefined', 'missing Wasm export: aes256_init');
  assert(typeof wasmExports['aes256_encrypt_block'] != 'undefined', 'missing Wasm export: aes256_encrypt_block');
  assert(typeof wasmExports['ctr_drbg_init'] != 'undefined', 'missing Wasm export: ctr_drbg_init');
  assert(typeof wasmExports['ctr_drbg_generate'] != 'undefined', 'missing Wasm export: ctr_drbg_generate');
  assert(typeof wasmExports['moonlab_mlkem512_keygen'] != 'undefined', 'missing Wasm export: moonlab_mlkem512_keygen');
  assert(typeof wasmExports['moonlab_mlkem512_encaps'] != 'undefined', 'missing Wasm export: moonlab_mlkem512_encaps');
  assert(typeof wasmExports['moonlab_mlkem512_decaps'] != 'undefined', 'missing Wasm export: moonlab_mlkem512_decaps');
  assert(typeof wasmExports['moonlab_mlkem768_keygen'] != 'undefined', 'missing Wasm export: moonlab_mlkem768_keygen');
  assert(typeof wasmExports['moonlab_mlkem768_encaps'] != 'undefined', 'missing Wasm export: moonlab_mlkem768_encaps');
  assert(typeof wasmExports['moonlab_mlkem768_decaps'] != 'undefined', 'missing Wasm export: moonlab_mlkem768_decaps');
  assert(typeof wasmExports['moonlab_mlkem1024_keygen'] != 'undefined', 'missing Wasm export: moonlab_mlkem1024_keygen');
  assert(typeof wasmExports['moonlab_mlkem1024_encaps'] != 'undefined', 'missing Wasm export: moonlab_mlkem1024_encaps');
  assert(typeof wasmExports['moonlab_mlkem1024_decaps'] != 'undefined', 'missing Wasm export: moonlab_mlkem1024_decaps');
  assert(typeof wasmExports['moonlab_mlkem512_check_ek'] != 'undefined', 'missing Wasm export: moonlab_mlkem512_check_ek');
  assert(typeof wasmExports['moonlab_mlkem512_check_dk'] != 'undefined', 'missing Wasm export: moonlab_mlkem512_check_dk');
  assert(typeof wasmExports['moonlab_mlkem768_check_ek'] != 'undefined', 'missing Wasm export: moonlab_mlkem768_check_ek');
  assert(typeof wasmExports['moonlab_mlkem768_check_dk'] != 'undefined', 'missing Wasm export: moonlab_mlkem768_check_dk');
  assert(typeof wasmExports['moonlab_mlkem1024_check_ek'] != 'undefined', 'missing Wasm export: moonlab_mlkem1024_check_ek');
  assert(typeof wasmExports['moonlab_mlkem1024_check_dk'] != 'undefined', 'missing Wasm export: moonlab_mlkem1024_check_dk');
  assert(typeof wasmExports['moonlab_mlkem512_keygen_qrng'] != 'undefined', 'missing Wasm export: moonlab_mlkem512_keygen_qrng');
  assert(typeof wasmExports['moonlab_qrng_bytes'] != 'undefined', 'missing Wasm export: moonlab_qrng_bytes');
  assert(typeof wasmExports['moonlab_mlkem512_encaps_qrng'] != 'undefined', 'missing Wasm export: moonlab_mlkem512_encaps_qrng');
  assert(typeof wasmExports['moonlab_mlkem768_keygen_qrng'] != 'undefined', 'missing Wasm export: moonlab_mlkem768_keygen_qrng');
  assert(typeof wasmExports['moonlab_mlkem768_encaps_qrng'] != 'undefined', 'missing Wasm export: moonlab_mlkem768_encaps_qrng');
  assert(typeof wasmExports['moonlab_mlkem1024_keygen_qrng'] != 'undefined', 'missing Wasm export: moonlab_mlkem1024_keygen_qrng');
  assert(typeof wasmExports['moonlab_mlkem1024_encaps_qrng'] != 'undefined', 'missing Wasm export: moonlab_mlkem1024_encaps_qrng');
  assert(typeof wasmExports['moonlab_mldsa_keygen'] != 'undefined', 'missing Wasm export: moonlab_mldsa_keygen');
  assert(typeof wasmExports['moonlab_mldsa_sign'] != 'undefined', 'missing Wasm export: moonlab_mldsa_sign');
  assert(typeof wasmExports['moonlab_mldsa_verify'] != 'undefined', 'missing Wasm export: moonlab_mldsa_verify');
  assert(typeof wasmExports['moonlab_slhdsa_keygen'] != 'undefined', 'missing Wasm export: moonlab_slhdsa_keygen');
  assert(typeof wasmExports['moonlab_slhdsa_sign'] != 'undefined', 'missing Wasm export: moonlab_slhdsa_sign');
  assert(typeof wasmExports['moonlab_slhdsa_verify'] != 'undefined', 'missing Wasm export: moonlab_slhdsa_verify');
  assert(typeof wasmExports['moonlab_fndsa_keygen'] != 'undefined', 'missing Wasm export: moonlab_fndsa_keygen');
  assert(typeof wasmExports['moonlab_fndsa_sign'] != 'undefined', 'missing Wasm export: moonlab_fndsa_sign');
  assert(typeof wasmExports['moonlab_fndsa_verify'] != 'undefined', 'missing Wasm export: moonlab_fndsa_verify');
  assert(typeof wasmExports['moonlab_hqc_keygen'] != 'undefined', 'missing Wasm export: moonlab_hqc_keygen');
  assert(typeof wasmExports['moonlab_hqc_encaps'] != 'undefined', 'missing Wasm export: moonlab_hqc_encaps');
  assert(typeof wasmExports['moonlab_hqc_decaps'] != 'undefined', 'missing Wasm export: moonlab_hqc_decaps');
  assert(typeof wasmExports['moonlab_eat_diqrng_certify'] != 'undefined', 'missing Wasm export: moonlab_eat_diqrng_certify');
  assert(typeof wasmExports['qrng_di_min_entropy_from_chsh'] != 'undefined', 'missing Wasm export: qrng_di_min_entropy_from_chsh');
  assert(typeof wasmExports['qrng_di_toeplitz_extract'] != 'undefined', 'missing Wasm export: qrng_di_toeplitz_extract');
  assert(typeof wasmExports['qrng_di_raw_bytes_for_output'] != 'undefined', 'missing Wasm export: qrng_di_raw_bytes_for_output');
  assert(typeof wasmExports['moonlab_chem_adapt_select_operator'] != 'undefined', 'missing Wasm export: moonlab_chem_adapt_select_operator');
  assert(typeof wasmExports['moonlab_tcad_transmon_solve'] != 'undefined', 'missing Wasm export: moonlab_tcad_transmon_solve');
  assert(typeof wasmExports['moonlab_tcad_fluxonium_solve'] != 'undefined', 'missing Wasm export: moonlab_tcad_fluxonium_solve');
  assert(typeof wasmExports['moonlab_tcad_pyepr_extract'] != 'undefined', 'missing Wasm export: moonlab_tcad_pyepr_extract');
  assert(typeof wasmExports['moonlab_tcad_tls_t1_budget'] != 'undefined', 'missing Wasm export: moonlab_tcad_tls_t1_budget');
  assert(typeof wasmExports['moonlab_tcad_fab_yield_mc'] != 'undefined', 'missing Wasm export: moonlab_tcad_fab_yield_mc');
  assert(typeof wasmExports['moonlab_tcad_sige_valley_splitting'] != 'undefined', 'missing Wasm export: moonlab_tcad_sige_valley_splitting');
  assert(typeof wasmExports['moonlab_hw_rydberg_blockade'] != 'undefined', 'missing Wasm export: moonlab_hw_rydberg_blockade');
  assert(typeof wasmExports['moonlab_hw_trapped_ion_ms_gate'] != 'undefined', 'missing Wasm export: moonlab_hw_trapped_ion_ms_gate');
  assert(typeof wasmExports['moonlab_photonic_gkp_logical_error'] != 'undefined', 'missing Wasm export: moonlab_photonic_gkp_logical_error');
  assert(typeof wasmExports['moonlab_dmft_hubbard_bethe'] != 'undefined', 'missing Wasm export: moonlab_dmft_hubbard_bethe');
  assert(typeof wasmExports['moonlab_wannier90_parse_hr_dat'] != 'undefined', 'missing Wasm export: moonlab_wannier90_parse_hr_dat');
  assert(typeof wasmExports['moonlab_wannier90_free'] != 'undefined', 'missing Wasm export: moonlab_wannier90_free');
  assert(typeof wasmExports['moonlab_materials_flatband_superfluid'] != 'undefined', 'missing Wasm export: moonlab_materials_flatband_superfluid');
  assert(typeof wasmExports['moonlab_lgt_schwinger_exact'] != 'undefined', 'missing Wasm export: moonlab_lgt_schwinger_exact');
  assert(typeof wasmExports['moonlab_lgt_sun_plaquette'] != 'undefined', 'missing Wasm export: moonlab_lgt_sun_plaquette');
  assert(typeof wasmExports['moonlab_fcidump_parse'] != 'undefined', 'missing Wasm export: moonlab_fcidump_parse');
  assert(typeof wasmExports['moonlab_fcidump_free'] != 'undefined', 'missing Wasm export: moonlab_fcidump_free');
  assert(typeof wasmExports['moonlab_chem_sqd_solve'] != 'undefined', 'missing Wasm export: moonlab_chem_sqd_solve');
  assert(typeof wasmExports['moonlab_chem_skqd_solve'] != 'undefined', 'missing Wasm export: moonlab_chem_skqd_solve');
  assert(typeof wasmExports['moonlab_chem_aimd_nuclear_force'] != 'undefined', 'missing Wasm export: moonlab_chem_aimd_nuclear_force');
  assert(typeof wasmExports['moonlab_chem_vibronic_holstein'] != 'undefined', 'missing Wasm export: moonlab_chem_vibronic_holstein');
  assert(typeof wasmExports['moonlab_qsvt_apply_hermitian'] != 'undefined', 'missing Wasm export: moonlab_qsvt_apply_hermitian');
  assert(typeof wasmExports['moonlab_pde_carleman_burgers_ode'] != 'undefined', 'missing Wasm export: moonlab_pde_carleman_burgers_ode');
  assert(typeof wasmExports['moonlab_pde_schrodingerisation_heat_1d'] != 'undefined', 'missing Wasm export: moonlab_pde_schrodingerisation_heat_1d');
  assert(typeof wasmExports['moonlab_iqae_estimate'] != 'undefined', 'missing Wasm export: moonlab_iqae_estimate');
  assert(typeof wasmExports['moonlab_shadows_collect_pauli'] != 'undefined', 'missing Wasm export: moonlab_shadows_collect_pauli');
  assert(typeof wasmExports['moonlab_shadows_predict_pauli'] != 'undefined', 'missing Wasm export: moonlab_shadows_predict_pauli');
  assert(typeof wasmExports['moonlab_gst_reconstruct_1q'] != 'undefined', 'missing Wasm export: moonlab_gst_reconstruct_1q');
  assert(typeof wasmExports['moonlab_net_repeater_chain'] != 'undefined', 'missing Wasm export: moonlab_net_repeater_chain');
  assert(typeof wasmExports['moonlab_net_qkd_rates'] != 'undefined', 'missing Wasm export: moonlab_net_qkd_rates');
  assert(typeof wasmExports['moonlab_hep_neutrino_oscillations'] != 'undefined', 'missing Wasm export: moonlab_hep_neutrino_oscillations');
  assert(typeof wasmExports['moonlab_hep_syk_otoc'] != 'undefined', 'missing Wasm export: moonlab_hep_syk_otoc');
  assert(typeof wasmExports['moonlab_bio_fmo_7site_transfer'] != 'undefined', 'missing Wasm export: moonlab_bio_fmo_7site_transfer');
  assert(typeof wasmExports['moonlab_bio_quantum_battery'] != 'undefined', 'missing Wasm export: moonlab_bio_quantum_battery');
  assert(typeof wasmExports['moonlab_ml_qnn_forward_backward_batch'] != 'undefined', 'missing Wasm export: moonlab_ml_qnn_forward_backward_batch');
  assert(typeof wasmExports['moonlab_ml_qnn_hvp'] != 'undefined', 'missing Wasm export: moonlab_ml_qnn_hvp');
  assert(typeof wasmExports['moonlab_ml_tt_lora_compress'] != 'undefined', 'missing Wasm export: moonlab_ml_tt_lora_compress');
  assert(typeof wasmExports['moonlab_ml_tt_lora_forward_backward'] != 'undefined', 'missing Wasm export: moonlab_ml_tt_lora_forward_backward');
  assert(typeof wasmExports['moonlab_ml_born_create'] != 'undefined', 'missing Wasm export: moonlab_ml_born_create');
  assert(typeof wasmExports['moonlab_ml_born_free'] != 'undefined', 'missing Wasm export: moonlab_ml_born_free');
  assert(typeof wasmExports['moonlab_ml_born_prob'] != 'undefined', 'missing Wasm export: moonlab_ml_born_prob');
  assert(typeof wasmExports['moonlab_ml_born_sample'] != 'undefined', 'missing Wasm export: moonlab_ml_born_sample');
  assert(typeof wasmExports['moonlab_ml_diagnose_trainability'] != 'undefined', 'missing Wasm export: moonlab_ml_diagnose_trainability');
  assert(typeof wasmExports['moonlab_ml_projected_quantum_kernel'] != 'undefined', 'missing Wasm export: moonlab_ml_projected_quantum_kernel');
  assert(typeof wasmExports['moonlab_ml_eqnn_forward'] != 'undefined', 'missing Wasm export: moonlab_ml_eqnn_forward');
  assert(typeof wasmExports['moonlab_ml_qrc_features'] != 'undefined', 'missing Wasm export: moonlab_ml_qrc_features');
  assert(typeof wasmExports['moonlab_ml_qbm_free_energy'] != 'undefined', 'missing Wasm export: moonlab_ml_qbm_free_energy');
  assert(typeof wasmExports['shor_ecdlp_estimate'] != 'undefined', 'missing Wasm export: shor_ecdlp_estimate');
  assert(typeof wasmExports['shor_ecdlp_ftqc_estimate'] != 'undefined', 'missing Wasm export: shor_ecdlp_ftqc_estimate');
  assert(typeof wasmExports['shor_ecdlp_params_secp256k1'] != 'undefined', 'missing Wasm export: shor_ecdlp_params_secp256k1');
  assert(typeof wasmExports['shor_ecdlp_params_p256'] != 'undefined', 'missing Wasm export: shor_ecdlp_params_p256');
  assert(typeof wasmExports['shor_ecdlp_params_curve25519'] != 'undefined', 'missing Wasm export: shor_ecdlp_params_curve25519');
  assert(typeof wasmExports['unitary_operator_create'] != 'undefined', 'missing Wasm export: unitary_operator_create');
  assert(typeof wasmExports['unitary_operator_free'] != 'undefined', 'missing Wasm export: unitary_operator_free');
  assert(typeof wasmExports['eigenstate_create'] != 'undefined', 'missing Wasm export: eigenstate_create');
  assert(typeof wasmExports['eigenstate_free'] != 'undefined', 'missing Wasm export: eigenstate_free');
  assert(typeof wasmExports['qpe_apply_controlled_unitary_power'] != 'undefined', 'missing Wasm export: qpe_apply_controlled_unitary_power');
  assert(typeof wasmExports['qpe_bitstring_to_phase'] != 'undefined', 'missing Wasm export: qpe_bitstring_to_phase');
  assert(typeof wasmExports['qpe_create_phase_gate'] != 'undefined', 'missing Wasm export: qpe_create_phase_gate');
  assert(typeof wasmExports['qpe_create_t_gate'] != 'undefined', 'missing Wasm export: qpe_create_t_gate');
  assert(typeof wasmExports['qpe_create_rz_gate'] != 'undefined', 'missing Wasm export: qpe_create_rz_gate');
  assert(typeof wasmExports['jw_operator_free'] != 'undefined', 'missing Wasm export: jw_operator_free');
  assert(typeof wasmExports['pauli_string_free'] != 'undefined', 'missing Wasm export: pauli_string_free');
  assert(typeof wasmExports['molecular_hamiltonian_create'] != 'undefined', 'missing Wasm export: molecular_hamiltonian_create');
  assert(typeof wasmExports['molecular_hamiltonian_add_h1'] != 'undefined', 'missing Wasm export: molecular_hamiltonian_add_h1');
  assert(typeof wasmExports['molecular_hamiltonian_add_h2'] != 'undefined', 'missing Wasm export: molecular_hamiltonian_add_h2');
  assert(typeof wasmExports['molecular_to_qubit_hamiltonian'] != 'undefined', 'missing Wasm export: molecular_to_qubit_hamiltonian');
  assert(typeof wasmExports['molecular_hamiltonian_free'] != 'undefined', 'missing Wasm export: molecular_hamiltonian_free');
  assert(typeof wasmExports['qubit_hamiltonian_free'] != 'undefined', 'missing Wasm export: qubit_hamiltonian_free');
  assert(typeof wasmExports['qubit_hamiltonian_expectation'] != 'undefined', 'missing Wasm export: qubit_hamiltonian_expectation');
  assert(typeof wasmExports['uccsd_config_create'] != 'undefined', 'missing Wasm export: uccsd_config_create');
  assert(typeof wasmExports['uccsd_config_free'] != 'undefined', 'missing Wasm export: uccsd_config_free');
  assert(typeof wasmExports['uccsd_apply_single'] != 'undefined', 'missing Wasm export: uccsd_apply_single');
  assert(typeof wasmExports['uccsd_apply_double'] != 'undefined', 'missing Wasm export: uccsd_apply_double');
  assert(typeof wasmExports['uccsd_apply'] != 'undefined', 'missing Wasm export: uccsd_apply');
  assert(typeof wasmExports['hartree_fock_state'] != 'undefined', 'missing Wasm export: hartree_fock_state');
  assert(typeof wasmExports['molecule_create'] != 'undefined', 'missing Wasm export: molecule_create');
  assert(typeof wasmExports['molecule_free'] != 'undefined', 'missing Wasm export: molecule_free');
  assert(typeof wasmExports['molecule_nuclear_repulsion'] != 'undefined', 'missing Wasm export: molecule_nuclear_repulsion');
  assert(typeof wasmExports['molecule_h2'] != 'undefined', 'missing Wasm export: molecule_h2');
  assert(typeof wasmExports['molecule_lih'] != 'undefined', 'missing Wasm export: molecule_lih');
  assert(typeof wasmExports['molecule_h2o'] != 'undefined', 'missing Wasm export: molecule_h2o');
  assert(typeof wasmExports['chern_qwz_create'] != 'undefined', 'missing Wasm export: chern_qwz_create');
  assert(typeof wasmExports['chern_system_free'] != 'undefined', 'missing Wasm export: chern_system_free');
  assert(typeof wasmExports['chern_build_projector'] != 'undefined', 'missing Wasm export: chern_build_projector');
  assert(typeof wasmExports['chern_local_marker'] != 'undefined', 'missing Wasm export: chern_local_marker');
  assert(typeof wasmExports['chern_bulk_sum'] != 'undefined', 'missing Wasm export: chern_bulk_sum');
  assert(typeof wasmExports['chern_kpm_create'] != 'undefined', 'missing Wasm export: chern_kpm_create');
  assert(typeof wasmExports['chern_kpm_free'] != 'undefined', 'missing Wasm export: chern_kpm_free');
  assert(typeof wasmExports['chern_kpm_set_modulation'] != 'undefined', 'missing Wasm export: chern_kpm_set_modulation');
  assert(typeof wasmExports['chern_kpm_cn_modulation'] != 'undefined', 'missing Wasm export: chern_kpm_cn_modulation');
  assert(typeof wasmExports['chern_kpm_local_marker'] != 'undefined', 'missing Wasm export: chern_kpm_local_marker');
  assert(typeof wasmExports['chern_kpm_bulk_sum'] != 'undefined', 'missing Wasm export: chern_kpm_bulk_sum');
  assert(typeof wasmExports['chern_kpm_bulk_map'] != 'undefined', 'missing Wasm export: chern_kpm_bulk_map');
  assert(typeof wasmExports['chern_fhs_two_band'] != 'undefined', 'missing Wasm export: chern_fhs_two_band');
  assert(typeof wasmExports['chern_fhs_qwz'] != 'undefined', 'missing Wasm export: chern_fhs_qwz');
  assert(typeof wasmExports['mpo_kpm_jackson_weights'] != 'undefined', 'missing Wasm export: mpo_kpm_jackson_weights');
  assert(typeof wasmExports['mpo_kpm_sign_coefficients'] != 'undefined', 'missing Wasm export: mpo_kpm_sign_coefficients');
  assert(typeof wasmExports['mpo_kpm_mpo_to_tn_mpo'] != 'undefined', 'missing Wasm export: mpo_kpm_mpo_to_tn_mpo');
  assert(typeof wasmExports['mpo_kpm_chebyshev_moments'] != 'undefined', 'missing Wasm export: mpo_kpm_chebyshev_moments');
  assert(typeof wasmExports['mpo_kpm_apply_sign'] != 'undefined', 'missing Wasm export: mpo_kpm_apply_sign');
  assert(typeof wasmExports['mpo_kpm_apply_projector'] != 'undefined', 'missing Wasm export: mpo_kpm_apply_projector');
  assert(typeof wasmExports['mpo_kpm_diagonal_sum_mpo'] != 'undefined', 'missing Wasm export: mpo_kpm_diagonal_sum_mpo');
  assert(typeof wasmExports['mpo_kpm_apply_mpo'] != 'undefined', 'missing Wasm export: mpo_kpm_apply_mpo');
  assert(typeof wasmExports['mpo_kpm_identity_mpo'] != 'undefined', 'missing Wasm export: mpo_kpm_identity_mpo');
  assert(typeof wasmExports['mpo_kpm_mpo_multiply'] != 'undefined', 'missing Wasm export: mpo_kpm_mpo_multiply');
  assert(typeof wasmExports['mpo_kpm_sign_mpo'] != 'undefined', 'missing Wasm export: mpo_kpm_sign_mpo');
  assert(typeof wasmExports['mpo_kpm_projector_mpo'] != 'undefined', 'missing Wasm export: mpo_kpm_projector_mpo');
  assert(typeof wasmExports['mpo_kpm_mpo_from_dense'] != 'undefined', 'missing Wasm export: mpo_kpm_mpo_from_dense');
  assert(typeof wasmExports['sp800_22_monobit'] != 'undefined', 'missing Wasm export: sp800_22_monobit');
  assert(typeof wasmExports['sp800_22_block_frequency'] != 'undefined', 'missing Wasm export: sp800_22_block_frequency');
  assert(typeof wasmExports['sp800_22_runs'] != 'undefined', 'missing Wasm export: sp800_22_runs');
  assert(typeof wasmExports['sp800_22_longest_run'] != 'undefined', 'missing Wasm export: sp800_22_longest_run');
  assert(typeof wasmExports['sp800_22_rank'] != 'undefined', 'missing Wasm export: sp800_22_rank');
  assert(typeof wasmExports['sp800_22_dft'] != 'undefined', 'missing Wasm export: sp800_22_dft');
  assert(typeof wasmExports['sp800_22_non_overlapping_template'] != 'undefined', 'missing Wasm export: sp800_22_non_overlapping_template');
  assert(typeof wasmExports['sp800_22_overlapping_template'] != 'undefined', 'missing Wasm export: sp800_22_overlapping_template');
  assert(typeof wasmExports['sp800_22_universal'] != 'undefined', 'missing Wasm export: sp800_22_universal');
  assert(typeof wasmExports['sp800_22_linear_complexity'] != 'undefined', 'missing Wasm export: sp800_22_linear_complexity');
  assert(typeof wasmExports['sp800_22_serial'] != 'undefined', 'missing Wasm export: sp800_22_serial');
  assert(typeof wasmExports['sp800_22_approximate_entropy'] != 'undefined', 'missing Wasm export: sp800_22_approximate_entropy');
  assert(typeof wasmExports['sp800_22_cusum_forward'] != 'undefined', 'missing Wasm export: sp800_22_cusum_forward');
  assert(typeof wasmExports['sp800_22_cusum_reverse'] != 'undefined', 'missing Wasm export: sp800_22_cusum_reverse');
  assert(typeof wasmExports['sp800_22_random_excursions'] != 'undefined', 'missing Wasm export: sp800_22_random_excursions');
  assert(typeof wasmExports['sp800_22_random_excursions_variant'] != 'undefined', 'missing Wasm export: sp800_22_random_excursions_variant');
  assert(typeof wasmExports['sp800_22_run_all'] != 'undefined', 'missing Wasm export: sp800_22_run_all');
  assert(typeof wasmExports['quantum_volume_run'] != 'undefined', 'missing Wasm export: quantum_volume_run');
  assert(typeof wasmExports['moonlab_wasm_qrng_probe_os_entropy'] != 'undefined', 'missing Wasm export: moonlab_wasm_qrng_probe_os_entropy');
  assert(typeof wasmExports['moonlab_wasm_aligned_alloc'] != 'undefined', 'missing Wasm export: moonlab_wasm_aligned_alloc');
  assert(typeof wasmExports['moonlab_wasm_aligned_free'] != 'undefined', 'missing Wasm export: moonlab_wasm_aligned_free');
  assert(typeof wasmExports['moonlab_wasm_is_aligned'] != 'undefined', 'missing Wasm export: moonlab_wasm_is_aligned');
  assert(typeof wasmExports['moonlab_wasm_nd_apply_1q'] != 'undefined', 'missing Wasm export: moonlab_wasm_nd_apply_1q');
  assert(typeof wasmExports['moonlab_wasm_pauli_sum_add'] != 'undefined', 'missing Wasm export: moonlab_wasm_pauli_sum_add');
  assert(typeof wasmExports['moonlab_wasm_pauli_sum_get'] != 'undefined', 'missing Wasm export: moonlab_wasm_pauli_sum_get');
  assert(typeof wasmExports['moonlab_wasm_pauli_sum_scale'] != 'undefined', 'missing Wasm export: moonlab_wasm_pauli_sum_scale');
  assert(typeof wasmExports['moonlab_wasm_photonic_permanent_ryser'] != 'undefined', 'missing Wasm export: moonlab_wasm_photonic_permanent_ryser');
  assert(typeof wasmExports['moonlab_wasm_qsp_eval_wx'] != 'undefined', 'missing Wasm export: moonlab_wasm_qsp_eval_wx');
  assert(typeof wasmExports['moonlab_wasm_quantum_state_get_amplitude'] != 'undefined', 'missing Wasm export: moonlab_wasm_quantum_state_get_amplitude');
  assert(typeof wasmExports['moonlab_wasm_mpo_kpm_mps_combine'] != 'undefined', 'missing Wasm export: moonlab_wasm_mpo_kpm_mps_combine');
  assert(typeof wasmExports['moonlab_wasm_mpo_kpm_sign_matrix_element'] != 'undefined', 'missing Wasm export: moonlab_wasm_mpo_kpm_sign_matrix_element');
  assert(typeof wasmExports['moonlab_wasm_mpo_kpm_projector_matrix_element'] != 'undefined', 'missing Wasm export: moonlab_wasm_mpo_kpm_projector_matrix_element');
  assert(typeof wasmExports['moonlab_wasm_mpo_kpm_mpo_combine'] != 'undefined', 'missing Wasm export: moonlab_wasm_mpo_kpm_mpo_combine');
  assert(typeof wasmExports['moonlab_wasm_mpo_kpm_params_default'] != 'undefined', 'missing Wasm export: moonlab_wasm_mpo_kpm_params_default');
  assert(typeof wasmExports['moonlab_wasm_qpe_estimate_phase'] != 'undefined', 'missing Wasm export: moonlab_wasm_qpe_estimate_phase');
  assert(typeof wasmExports['moonlab_wasm_jw_transform_single'] != 'undefined', 'missing Wasm export: moonlab_wasm_jw_transform_single');
  assert(typeof wasmExports['moonlab_wasm_jw_transform_product'] != 'undefined', 'missing Wasm export: moonlab_wasm_jw_transform_product');
  assert(typeof wasmExports['moonlab_wasm_jw_operator_free'] != 'undefined', 'missing Wasm export: moonlab_wasm_jw_operator_free');
  assert(typeof wasmExports['moonlab_wasm_sizeof_runtime_capabilities_v1'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_runtime_capabilities_v1');
  assert(typeof wasmExports['moonlab_wasm_sizeof_bitvec'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_bitvec');
  assert(typeof wasmExports['moonlab_wasm_sizeof_nd_config'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_nd_config');
  assert(typeof wasmExports['moonlab_wasm_sizeof_nd_telemetry'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_nd_telemetry');
  assert(typeof wasmExports['moonlab_wasm_sizeof_pauli_str'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_pauli_str');
  assert(typeof wasmExports['moonlab_wasm_sizeof_pauli_term'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_pauli_term');
  assert(typeof wasmExports['moonlab_wasm_sizeof_spd_config'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_spd_config');
  assert(typeof wasmExports['moonlab_wasm_sizeof_eri_df'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_eri_df');
  assert(typeof wasmExports['moonlab_wasm_sizeof_eri_thc'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_eri_thc');
  assert(typeof wasmExports['moonlab_wasm_sizeof_pec_1q_qpd'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_pec_1q_qpd');
  assert(typeof wasmExports['moonlab_wasm_sizeof_tn_hypergraph'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_tn_hypergraph');
  assert(typeof wasmExports['moonlab_wasm_sizeof_tn_pair'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_tn_pair');
  assert(typeof wasmExports['moonlab_wasm_sizeof_tn_plan'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_tn_plan');
  assert(typeof wasmExports['moonlab_wasm_sizeof_mpdo_trunc_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_mpdo_trunc_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_grape_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_grape_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_nv_sensitivity'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_nv_sensitivity');
  assert(typeof wasmExports['moonlab_wasm_sizeof_qldpc_decode_config'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_qldpc_decode_config');
  assert(typeof wasmExports['moonlab_wasm_sizeof_qldpc_decode_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_qldpc_decode_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_cultivation_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_cultivation_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_stim_error'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_stim_error');
  assert(typeof wasmExports['moonlab_wasm_sizeof_ir_op'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_ir_op');
  assert(typeof wasmExports['moonlab_wasm_sizeof_opt_stats'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_opt_stats');
  assert(typeof wasmExports['moonlab_wasm_sizeof_rz_synth_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_rz_synth_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_coupling_map'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_coupling_map');
  assert(typeof wasmExports['moonlab_wasm_sizeof_sabre_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_sabre_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_ftqc_resource_est'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_ftqc_resource_est');
  assert(typeof wasmExports['moonlab_wasm_sizeof_cryptanalysis_report'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_cryptanalysis_report');
  assert(typeof wasmExports['moonlab_wasm_sizeof_mldsa_pk'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_mldsa_pk');
  assert(typeof wasmExports['moonlab_wasm_sizeof_mldsa_sk'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_mldsa_sk');
  assert(typeof wasmExports['moonlab_wasm_sizeof_mldsa_sig'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_mldsa_sig');
  assert(typeof wasmExports['moonlab_wasm_sizeof_slhdsa_pk'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_slhdsa_pk');
  assert(typeof wasmExports['moonlab_wasm_sizeof_slhdsa_sk'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_slhdsa_sk');
  assert(typeof wasmExports['moonlab_wasm_sizeof_slhdsa_sig'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_slhdsa_sig');
  assert(typeof wasmExports['moonlab_wasm_sizeof_fndsa_pk'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_fndsa_pk');
  assert(typeof wasmExports['moonlab_wasm_sizeof_fndsa_sk'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_fndsa_sk');
  assert(typeof wasmExports['moonlab_wasm_sizeof_fndsa_sig'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_fndsa_sig');
  assert(typeof wasmExports['moonlab_wasm_sizeof_hqc_pk'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_hqc_pk');
  assert(typeof wasmExports['moonlab_wasm_sizeof_hqc_sk'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_hqc_sk');
  assert(typeof wasmExports['moonlab_wasm_sizeof_hqc_ct'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_hqc_ct');
  assert(typeof wasmExports['moonlab_wasm_sizeof_eat_diqrng_report'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_eat_diqrng_report');
  assert(typeof wasmExports['moonlab_wasm_sizeof_transmon_spectrum'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_transmon_spectrum');
  assert(typeof wasmExports['moonlab_wasm_sizeof_fluxonium_spectrum'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_fluxonium_spectrum');
  assert(typeof wasmExports['moonlab_wasm_sizeof_epr_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_epr_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_tls_t1_budget'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_tls_t1_budget');
  assert(typeof wasmExports['moonlab_wasm_sizeof_fab_yield_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_fab_yield_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_sige_valley_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_sige_valley_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_rydberg_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_rydberg_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_trapped_ion_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_trapped_ion_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_dmft_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_dmft_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_flatband_geom_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_flatband_geom_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_schwinger_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_schwinger_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_fcidump'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_fcidump');
  assert(typeof wasmExports['moonlab_wasm_sizeof_sqd_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_sqd_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_adapt_select'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_adapt_select');
  assert(typeof wasmExports['moonlab_wasm_sizeof_vibronic_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_vibronic_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_carleman_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_carleman_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_iqae_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_iqae_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_pauli_shadow_sample'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_pauli_shadow_sample');
  assert(typeof wasmExports['moonlab_wasm_sizeof_gst_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_gst_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_repeater_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_repeater_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_qkd_rates'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_qkd_rates');
  assert(typeof wasmExports['moonlab_wasm_sizeof_neutrino_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_neutrino_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_otoc_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_otoc_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_fmo_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_fmo_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_battery_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_battery_result');
  assert(typeof wasmExports['moonlab_wasm_sizeof_trainability_report'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_trainability_report');
  assert(typeof wasmExports['moonlab_wasm_sizeof_shor_ecdlp_params'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_shor_ecdlp_params');
  assert(typeof wasmExports['moonlab_wasm_sizeof_shor_ecdlp_resources'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_shor_ecdlp_resources');
  assert(typeof wasmExports['moonlab_wasm_sizeof_shor_ecdlp_ftqc_params'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_shor_ecdlp_ftqc_params');
  assert(typeof wasmExports['moonlab_wasm_sizeof_shor_ecdlp_ftqc_resources'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_shor_ecdlp_ftqc_resources');
  assert(typeof wasmExports['moonlab_wasm_sizeof_mpo_kpm_params'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_mpo_kpm_params');
  assert(typeof wasmExports['moonlab_wasm_sizeof_qv_result'] != 'undefined', 'missing Wasm export: moonlab_wasm_sizeof_qv_result');
  assert(typeof wasmExports['moonlab_wasm_nd_config_init'] != 'undefined', 'missing Wasm export: moonlab_wasm_nd_config_init');
  assert(typeof wasmExports['moonlab_wasm_nd_telemetry_read'] != 'undefined', 'missing Wasm export: moonlab_wasm_nd_telemetry_read');
  assert(typeof wasmExports['moonlab_wasm_pauli_sum_info'] != 'undefined', 'missing Wasm export: moonlab_wasm_pauli_sum_info');
  assert(typeof wasmExports['moonlab_wasm_eri_df_read'] != 'undefined', 'missing Wasm export: moonlab_wasm_eri_df_read');
  assert(typeof wasmExports['moonlab_wasm_eri_thc_read'] != 'undefined', 'missing Wasm export: moonlab_wasm_eri_thc_read');
  assert(typeof wasmExports['moonlab_wasm_tn_hypergraph_init'] != 'undefined', 'missing Wasm export: moonlab_wasm_tn_hypergraph_init');
  assert(typeof wasmExports['moonlab_wasm_tn_hypergraph_set_tensor'] != 'undefined', 'missing Wasm export: moonlab_wasm_tn_hypergraph_set_tensor');
  assert(typeof wasmExports['moonlab_wasm_tn_plan_read'] != 'undefined', 'missing Wasm export: moonlab_wasm_tn_plan_read');
  assert(typeof wasmExports['moonlab_wasm_qtci_read'] != 'undefined', 'missing Wasm export: moonlab_wasm_qtci_read');
  assert(typeof wasmExports['moonlab_wasm_ipeps_read'] != 'undefined', 'missing Wasm export: moonlab_wasm_ipeps_read');
  assert(typeof wasmExports['moonlab_wasm_qldpc_decode_simple'] != 'undefined', 'missing Wasm export: moonlab_wasm_qldpc_decode_simple');
  assert(typeof wasmExports['moonlab_wasm_qldpc_decode_erasure_simple'] != 'undefined', 'missing Wasm export: moonlab_wasm_qldpc_decode_erasure_simple');
  assert(typeof wasmExports['moonlab_wasm_parity_info'] != 'undefined', 'missing Wasm export: moonlab_wasm_parity_info');
  assert(typeof wasmExports['moonlab_wasm_ir_circuit_info'] != 'undefined', 'missing Wasm export: moonlab_wasm_ir_circuit_info');
  assert(typeof wasmExports['moonlab_wasm_ir_append_op'] != 'undefined', 'missing Wasm export: moonlab_wasm_ir_append_op');
  assert(typeof wasmExports['moonlab_wasm_ir_op_read'] != 'undefined', 'missing Wasm export: moonlab_wasm_ir_op_read');
  assert(typeof wasmExports['moonlab_wasm_ir_route_sabre_simple'] != 'undefined', 'missing Wasm export: moonlab_wasm_ir_route_sabre_simple');
  assert(typeof wasmExports['moonlab_wasm_runtime_capabilities_read'] != 'undefined', 'missing Wasm export: moonlab_wasm_runtime_capabilities_read');
  assert(typeof wasmExports['moonlab_wasm_wannier90_info'] != 'undefined', 'missing Wasm export: moonlab_wasm_wannier90_info');
  assert(typeof wasmExports['moonlab_wasm_wannier90_term'] != 'undefined', 'missing Wasm export: moonlab_wasm_wannier90_term');
  assert(typeof wasmExports['moonlab_wasm_fcidump_read'] != 'undefined', 'missing Wasm export: moonlab_wasm_fcidump_read');
  assert(typeof wasmExports['moonlab_wasm_born_info'] != 'undefined', 'missing Wasm export: moonlab_wasm_born_info');
  assert(typeof wasmExports['moonlab_wasm_jw_operator_info'] != 'undefined', 'missing Wasm export: moonlab_wasm_jw_operator_info');
  assert(typeof wasmExports['moonlab_wasm_jw_operator_term'] != 'undefined', 'missing Wasm export: moonlab_wasm_jw_operator_term');
  assert(typeof wasmExports['fflush'] != 'undefined', 'missing Wasm export: fflush');
  assert(typeof wasmExports['emscripten_stack_get_end'] != 'undefined', 'missing Wasm export: emscripten_stack_get_end');
  assert(typeof wasmExports['emscripten_stack_get_base'] != 'undefined', 'missing Wasm export: emscripten_stack_get_base');
  assert(typeof wasmExports['emscripten_stack_init'] != 'undefined', 'missing Wasm export: emscripten_stack_init');
  assert(typeof wasmExports['emscripten_stack_get_free'] != 'undefined', 'missing Wasm export: emscripten_stack_get_free');
  assert(typeof wasmExports['_emscripten_stack_restore'] != 'undefined', 'missing Wasm export: _emscripten_stack_restore');
  assert(typeof wasmExports['_emscripten_stack_alloc'] != 'undefined', 'missing Wasm export: _emscripten_stack_alloc');
  assert(typeof wasmExports['emscripten_stack_get_current'] != 'undefined', 'missing Wasm export: emscripten_stack_get_current');
  assert(typeof wasmExports['dynCall_iiii'] != 'undefined', 'missing Wasm export: dynCall_iiii');
  assert(typeof wasmExports['dynCall_viiiii'] != 'undefined', 'missing Wasm export: dynCall_viiiii');
  assert(typeof wasmExports['dynCall_viii'] != 'undefined', 'missing Wasm export: dynCall_viii');
  assert(typeof wasmExports['dynCall_vdii'] != 'undefined', 'missing Wasm export: dynCall_vdii');
  assert(typeof wasmExports['dynCall_v'] != 'undefined', 'missing Wasm export: dynCall_v');
  assert(typeof wasmExports['dynCall_iii'] != 'undefined', 'missing Wasm export: dynCall_iii');
  assert(typeof wasmExports['dynCall_vi'] != 'undefined', 'missing Wasm export: dynCall_vi');
  assert(typeof wasmExports['dynCall_ii'] != 'undefined', 'missing Wasm export: dynCall_ii');
  assert(typeof wasmExports['dynCall_iiiiiii'] != 'undefined', 'missing Wasm export: dynCall_iiiiiii');
  assert(typeof wasmExports['dynCall_iiiii'] != 'undefined', 'missing Wasm export: dynCall_iiiii');
  assert(typeof wasmExports['dynCall_iiiiii'] != 'undefined', 'missing Wasm export: dynCall_iiiiii');
  assert(typeof wasmExports['dynCall_iiiji'] != 'undefined', 'missing Wasm export: dynCall_iiiji');
  assert(typeof wasmExports['dynCall_iiij'] != 'undefined', 'missing Wasm export: dynCall_iiij');
  assert(typeof wasmExports['dynCall_vddii'] != 'undefined', 'missing Wasm export: dynCall_vddii');
  assert(typeof wasmExports['dynCall_i'] != 'undefined', 'missing Wasm export: dynCall_i');
  assert(typeof wasmExports['dynCall_jiji'] != 'undefined', 'missing Wasm export: dynCall_jiji');
  assert(typeof wasmExports['dynCall_iidiiii'] != 'undefined', 'missing Wasm export: dynCall_iidiiii');
  assert(typeof wasmExports['dynCall_vii'] != 'undefined', 'missing Wasm export: dynCall_vii');
  assert(typeof wasmExports['asyncify_start_unwind'] != 'undefined', 'missing Wasm export: asyncify_start_unwind');
  assert(typeof wasmExports['asyncify_stop_unwind'] != 'undefined', 'missing Wasm export: asyncify_stop_unwind');
  assert(typeof wasmExports['asyncify_start_rewind'] != 'undefined', 'missing Wasm export: asyncify_start_rewind');
  assert(typeof wasmExports['asyncify_stop_rewind'] != 'undefined', 'missing Wasm export: asyncify_stop_rewind');
  assert(typeof wasmExports['memory'] != 'undefined', 'missing Wasm export: memory');
  assert(typeof wasmExports['__indirect_function_table'] != 'undefined', 'missing Wasm export: __indirect_function_table');
  _quantum_state_init = Module['_quantum_state_init'] = createExportWrapper('quantum_state_init', 2);
  _free = Module['_free'] = createExportWrapper('free', 1);
  _quantum_state_free = Module['_quantum_state_free'] = createExportWrapper('quantum_state_free', 1);
  _quantum_state_from_amplitudes = Module['_quantum_state_from_amplitudes'] = createExportWrapper('quantum_state_from_amplitudes', 3);
  _quantum_state_normalize = Module['_quantum_state_normalize'] = createExportWrapper('quantum_state_normalize', 1);
  _quantum_state_clone = Module['_quantum_state_clone'] = createExportWrapper('quantum_state_clone', 2);
  _quantum_state_reset = Module['_quantum_state_reset'] = createExportWrapper('quantum_state_reset', 1);
  _quantum_state_entropy = Module['_quantum_state_entropy'] = createExportWrapper('quantum_state_entropy', 1);
  _quantum_state_purity = Module['_quantum_state_purity'] = createExportWrapper('quantum_state_purity', 1);
  _quantum_state_fidelity = Module['_quantum_state_fidelity'] = createExportWrapper('quantum_state_fidelity', 2);
  _quantum_state_get_probability = Module['_quantum_state_get_probability'] = createExportWrapper('quantum_state_get_probability', 2);
  _gate_pauli_x = Module['_gate_pauli_x'] = createExportWrapper('gate_pauli_x', 2);
  _gate_pauli_y = Module['_gate_pauli_y'] = createExportWrapper('gate_pauli_y', 2);
  _gate_pauli_z = Module['_gate_pauli_z'] = createExportWrapper('gate_pauli_z', 2);
  _gate_hadamard = Module['_gate_hadamard'] = createExportWrapper('gate_hadamard', 2);
  _gate_s = Module['_gate_s'] = createExportWrapper('gate_s', 2);
  _gate_s_dagger = Module['_gate_s_dagger'] = createExportWrapper('gate_s_dagger', 2);
  _gate_t = Module['_gate_t'] = createExportWrapper('gate_t', 2);
  _gate_t_dagger = Module['_gate_t_dagger'] = createExportWrapper('gate_t_dagger', 2);
  _gate_phase = Module['_gate_phase'] = createExportWrapper('gate_phase', 3);
  _gate_rx = Module['_gate_rx'] = createExportWrapper('gate_rx', 3);
  _gate_ry = Module['_gate_ry'] = createExportWrapper('gate_ry', 3);
  _gate_rz = Module['_gate_rz'] = createExportWrapper('gate_rz', 3);
  _gate_u3 = Module['_gate_u3'] = createExportWrapper('gate_u3', 5);
  _gate_cnot = Module['_gate_cnot'] = createExportWrapper('gate_cnot', 3);
  _gate_cz = Module['_gate_cz'] = createExportWrapper('gate_cz', 3);
  _gate_cy = Module['_gate_cy'] = createExportWrapper('gate_cy', 3);
  _gate_swap = Module['_gate_swap'] = createExportWrapper('gate_swap', 3);
  _gate_cphase = Module['_gate_cphase'] = createExportWrapper('gate_cphase', 4);
  _gate_crx = Module['_gate_crx'] = createExportWrapper('gate_crx', 4);
  _gate_cry = Module['_gate_cry'] = createExportWrapper('gate_cry', 4);
  _gate_crz = Module['_gate_crz'] = createExportWrapper('gate_crz', 4);
  _gate_toffoli = Module['_gate_toffoli'] = createExportWrapper('gate_toffoli', 4);
  _gate_fredkin = Module['_gate_fredkin'] = createExportWrapper('gate_fredkin', 4);
  _gate_qft = Module['_gate_qft'] = createExportWrapper('gate_qft', 3);
  _gate_iqft = Module['_gate_iqft'] = createExportWrapper('gate_iqft', 3);
  _measurement_probability_one = Module['_measurement_probability_one'] = createExportWrapper('measurement_probability_one', 2);
  _measurement_probability_zero = Module['_measurement_probability_zero'] = createExportWrapper('measurement_probability_zero', 2);
  _measurement_all_probabilities = Module['_measurement_all_probabilities'] = createExportWrapper('measurement_all_probabilities', 2);
  _measurement_probability_distribution = Module['_measurement_probability_distribution'] = createExportWrapper('measurement_probability_distribution', 2);
  _measurement_single_qubit = Module['_measurement_single_qubit'] = createExportWrapper('measurement_single_qubit', 3);
  _measurement_all_qubits = Module['_measurement_all_qubits'] = createExportWrapper('measurement_all_qubits', 2);
  _measurement_expectation_z = Module['_measurement_expectation_z'] = createExportWrapper('measurement_expectation_z', 2);
  _measurement_expectation_x = Module['_measurement_expectation_x'] = createExportWrapper('measurement_expectation_x', 2);
  _measurement_expectation_y = Module['_measurement_expectation_y'] = createExportWrapper('measurement_expectation_y', 2);
  _measurement_correlation_zz = Module['_measurement_correlation_zz'] = createExportWrapper('measurement_correlation_zz', 3);
  _malloc = Module['_malloc'] = createExportWrapper('malloc', 1);
  _entanglement_entropy_bipartition = Module['_entanglement_entropy_bipartition'] = createExportWrapper('entanglement_entropy_bipartition', 3);
  _entanglement_mutual_information = Module['_entanglement_mutual_information'] = createExportWrapper('entanglement_mutual_information', 5);
  _entanglement_concurrence_2qubit = Module['_entanglement_concurrence_2qubit'] = createExportWrapper('entanglement_concurrence_2qubit', 1);
  _entanglement_negativity_2qubit = Module['_entanglement_negativity_2qubit'] = createExportWrapper('entanglement_negativity_2qubit', 1);
  _noise_model_create = Module['_noise_model_create'] = createExportWrapper('noise_model_create', 0);
  _noise_model_destroy = Module['_noise_model_destroy'] = createExportWrapper('noise_model_destroy', 1);
  _noise_model_copy = Module['_noise_model_copy'] = createExportWrapper('noise_model_copy', 1);
  _noise_depolarizing_single = Module['_noise_depolarizing_single'] = createExportWrapper('noise_depolarizing_single', 4);
  _noise_depolarizing_two_qubit = Module['_noise_depolarizing_two_qubit'] = createExportWrapper('noise_depolarizing_two_qubit', 5);
  _noise_amplitude_damping = Module['_noise_amplitude_damping'] = createExportWrapper('noise_amplitude_damping', 4);
  _noise_phase_damping = Module['_noise_phase_damping'] = createExportWrapper('noise_phase_damping', 4);
  _noise_pure_dephasing = Module['_noise_pure_dephasing'] = createExportWrapper('noise_pure_dephasing', 4);
  _noise_bit_flip = Module['_noise_bit_flip'] = createExportWrapper('noise_bit_flip', 4);
  _noise_phase_flip = Module['_noise_phase_flip'] = createExportWrapper('noise_phase_flip', 4);
  _noise_bit_phase_flip = Module['_noise_bit_phase_flip'] = createExportWrapper('noise_bit_phase_flip', 4);
  _noise_thermal_relaxation = Module['_noise_thermal_relaxation'] = createExportWrapper('noise_thermal_relaxation', 6);
  _noise_readout_error = Module['_noise_readout_error'] = createExportWrapper('noise_readout_error', 4);
  _noise_apply_model = Module['_noise_apply_model'] = createExportWrapper('noise_apply_model', 4);
  _noise_apply_model_two_qubit = Module['_noise_apply_model_two_qubit'] = createExportWrapper('noise_apply_model_two_qubit', 5);
  _noise_model_set_depolarizing = Module['_noise_model_set_depolarizing'] = createExportWrapper('noise_model_set_depolarizing', 2);
  _noise_model_set_amplitude_damping = Module['_noise_model_set_amplitude_damping'] = createExportWrapper('noise_model_set_amplitude_damping', 2);
  _noise_model_set_phase_damping = Module['_noise_model_set_phase_damping'] = createExportWrapper('noise_model_set_phase_damping', 2);
  _noise_model_set_thermal = Module['_noise_model_set_thermal'] = createExportWrapper('noise_model_set_thermal', 3);
  _noise_model_set_gate_time = Module['_noise_model_set_gate_time'] = createExportWrapper('noise_model_set_gate_time', 2);
  _noise_model_set_readout_error = Module['_noise_model_set_readout_error'] = createExportWrapper('noise_model_set_readout_error', 3);
  _noise_model_set_enabled = Module['_noise_model_set_enabled'] = createExportWrapper('noise_model_set_enabled', 2);
  _noise_model_create_realistic = Module['_noise_model_create_realistic'] = createExportWrapper('noise_model_create_realistic', 4);
  _moonlab_mpdo_create = Module['_moonlab_mpdo_create'] = createExportWrapper('moonlab_mpdo_create', 2);
  _moonlab_mpdo_free = Module['_moonlab_mpdo_free'] = createExportWrapper('moonlab_mpdo_free', 1);
  _moonlab_mpdo_clone = Module['_moonlab_mpdo_clone'] = createExportWrapper('moonlab_mpdo_clone', 1);
  _moonlab_mpdo_num_qubits = Module['_moonlab_mpdo_num_qubits'] = createExportWrapper('moonlab_mpdo_num_qubits', 1);
  _moonlab_mpdo_max_bond_dim = Module['_moonlab_mpdo_max_bond_dim'] = createExportWrapper('moonlab_mpdo_max_bond_dim', 1);
  _moonlab_mpdo_current_bond_dim = Module['_moonlab_mpdo_current_bond_dim'] = createExportWrapper('moonlab_mpdo_current_bond_dim', 1);
  _moonlab_mpdo_trace = Module['_moonlab_mpdo_trace'] = createExportWrapper('moonlab_mpdo_trace', 1);
  _moonlab_mpdo_apply_kraus_1q = Module['_moonlab_mpdo_apply_kraus_1q'] = createExportWrapper('moonlab_mpdo_apply_kraus_1q', 4);
  _moonlab_mpdo_apply_depolarizing_1q = Module['_moonlab_mpdo_apply_depolarizing_1q'] = createExportWrapper('moonlab_mpdo_apply_depolarizing_1q', 3);
  _moonlab_mpdo_apply_amplitude_damping_1q = Module['_moonlab_mpdo_apply_amplitude_damping_1q'] = createExportWrapper('moonlab_mpdo_apply_amplitude_damping_1q', 3);
  _moonlab_mpdo_apply_phase_damping_1q = Module['_moonlab_mpdo_apply_phase_damping_1q'] = createExportWrapper('moonlab_mpdo_apply_phase_damping_1q', 3);
  _moonlab_mpdo_apply_bit_flip_1q = Module['_moonlab_mpdo_apply_bit_flip_1q'] = createExportWrapper('moonlab_mpdo_apply_bit_flip_1q', 3);
  _moonlab_mpdo_apply_phase_flip_1q = Module['_moonlab_mpdo_apply_phase_flip_1q'] = createExportWrapper('moonlab_mpdo_apply_phase_flip_1q', 3);
  _moonlab_mpdo_apply_bit_phase_flip_1q = Module['_moonlab_mpdo_apply_bit_phase_flip_1q'] = createExportWrapper('moonlab_mpdo_apply_bit_phase_flip_1q', 3);
  _moonlab_mpdo_expect_pauli_1q = Module['_moonlab_mpdo_expect_pauli_1q'] = createExportWrapper('moonlab_mpdo_expect_pauli_1q', 4);
  _grover_oracle = Module['_grover_oracle'] = createExportWrapper('grover_oracle', 2);
  _grover_diffusion = Module['_grover_diffusion'] = createExportWrapper('grover_diffusion', 1);
  _grover_iteration = Module['_grover_iteration'] = createExportWrapper('grover_iteration', 2);
  _grover_optimal_iterations = Module['_grover_optimal_iterations'] = createExportWrapper('grover_optimal_iterations', 1);
  _grover_search = Module['_grover_search'] = createExportWrapper('grover_search', 4);
  _pauli_hamiltonian_create = Module['_pauli_hamiltonian_create'] = createExportWrapper('pauli_hamiltonian_create', 2);
  _pauli_hamiltonian_free = Module['_pauli_hamiltonian_free'] = createExportWrapper('pauli_hamiltonian_free', 1);
  _vqe_exact_ground_state_energy = Module['_vqe_exact_ground_state_energy'] = createExportWrapper('vqe_exact_ground_state_energy', 1);
  _pauli_hamiltonian_add_term = Module['_pauli_hamiltonian_add_term'] = createExportWrapper('pauli_hamiltonian_add_term', 4);
  _vqe_create_h2_hamiltonian = Module['_vqe_create_h2_hamiltonian'] = createExportWrapper('vqe_create_h2_hamiltonian', 1);
  _vqe_create_lih_hamiltonian = Module['_vqe_create_lih_hamiltonian'] = createExportWrapper('vqe_create_lih_hamiltonian', 1);
  _vqe_create_h2o_hamiltonian = Module['_vqe_create_h2o_hamiltonian'] = createExportWrapper('vqe_create_h2o_hamiltonian', 0);
  _vqe_create_hardware_efficient_ansatz = Module['_vqe_create_hardware_efficient_ansatz'] = createExportWrapper('vqe_create_hardware_efficient_ansatz', 2);
  _vqe_create_uccsd_ansatz = Module['_vqe_create_uccsd_ansatz'] = createExportWrapper('vqe_create_uccsd_ansatz', 2);
  _vqe_ansatz_free = Module['_vqe_ansatz_free'] = createExportWrapper('vqe_ansatz_free', 1);
  _vqe_apply_ansatz = Module['_vqe_apply_ansatz'] = createExportWrapper('vqe_apply_ansatz', 2);
  _vqe_optimizer_create = Module['_vqe_optimizer_create'] = createExportWrapper('vqe_optimizer_create', 1);
  _vqe_optimizer_set_hyperparams = Module['_vqe_optimizer_set_hyperparams'] = createExportWrapper('vqe_optimizer_set_hyperparams', 6);
  _vqe_optimizer_free = Module['_vqe_optimizer_free'] = createExportWrapper('vqe_optimizer_free', 1);
  _vqe_solver_create = Module['_vqe_solver_create'] = createExportWrapper('vqe_solver_create', 4);
  _vqe_result_free = Module['_vqe_result_free'] = createExportWrapper('vqe_result_free', 1);
  _vqe_solver_free = Module['_vqe_solver_free'] = createExportWrapper('vqe_solver_free', 1);
  _vqe_compute_energy = Module['_vqe_compute_energy'] = createExportWrapper('vqe_compute_energy', 2);
  _vqe_solve = Module['_vqe_solve'] = createExportWrapper('vqe_solve', 2);
  _vqe_hartree_to_kcalmol = Module['_vqe_hartree_to_kcalmol'] = createExportWrapper('vqe_hartree_to_kcalmol', 1);
  _ising_model_create = Module['_ising_model_create'] = createExportWrapper('ising_model_create', 1);
  _ising_model_free = Module['_ising_model_free'] = createExportWrapper('ising_model_free', 1);
  _ising_model_set_coupling = Module['_ising_model_set_coupling'] = createExportWrapper('ising_model_set_coupling', 4);
  _ising_model_set_field = Module['_ising_model_set_field'] = createExportWrapper('ising_model_set_field', 3);
  _ising_model_evaluate = Module['_ising_model_evaluate'] = createExportWrapper('ising_model_evaluate', 2);
  _graph_create = Module['_graph_create'] = createExportWrapper('graph_create', 2);
  _graph_free = Module['_graph_free'] = createExportWrapper('graph_free', 1);
  _graph_add_edge = Module['_graph_add_edge'] = createExportWrapper('graph_add_edge', 5);
  _ising_encode_maxcut = Module['_ising_encode_maxcut'] = createExportWrapper('ising_encode_maxcut', 1);
  _qaoa_solver_create = Module['_qaoa_solver_create'] = createExportWrapper('qaoa_solver_create', 3);
  _qaoa_solver_free = Module['_qaoa_solver_free'] = createExportWrapper('qaoa_solver_free', 1);
  _qaoa_apply_circuit = Module['_qaoa_apply_circuit'] = createExportWrapper('qaoa_apply_circuit', 5);
  _qaoa_compute_expectation = Module['_qaoa_compute_expectation'] = createExportWrapper('qaoa_compute_expectation', 3);
  _qaoa_solve = Module['_qaoa_solve'] = createExportWrapper('qaoa_solve', 2);
  _create_bell_state_phi_plus = Module['_create_bell_state_phi_plus'] = createExportWrapper('create_bell_state_phi_plus', 3);
  _create_bell_state_phi_minus = Module['_create_bell_state_phi_minus'] = createExportWrapper('create_bell_state_phi_minus', 3);
  _create_bell_state_psi_plus = Module['_create_bell_state_psi_plus'] = createExportWrapper('create_bell_state_psi_plus', 3);
  _create_bell_state_psi_minus = Module['_create_bell_state_psi_minus'] = createExportWrapper('create_bell_state_psi_minus', 3);
  _create_bell_state = Module['_create_bell_state'] = createExportWrapper('create_bell_state', 4);
  _calculate_chsh_parameter = Module['_calculate_chsh_parameter'] = createExportWrapper('calculate_chsh_parameter', 1);
  _bell_test_chsh = Module['_bell_test_chsh'] = createExportWrapper('bell_test_chsh', 7);
  _bell_get_optimal_settings = Module['_bell_get_optimal_settings'] = createExportWrapper('bell_get_optimal_settings', 1);
  _bell_test_mermin_ghz = Module['_bell_test_mermin_ghz'] = createExportWrapper('bell_test_mermin_ghz', 7);
  _bell_test_mermin_klyshko = Module['_bell_test_mermin_klyshko'] = createExportWrapper('bell_test_mermin_klyshko', 4);
  _dmrg_result_free = Module['_dmrg_result_free'] = createExportWrapper('dmrg_result_free', 1);
  _dmrg_tfim_ground_state = Module['_dmrg_tfim_ground_state'] = createExportWrapper('dmrg_tfim_ground_state', 4);
  _tn_mps_free = Module['_tn_mps_free'] = createExportWrapper('tn_mps_free', 1);
  _dmrg_compute_energy = Module['_dmrg_compute_energy'] = createExportWrapper('dmrg_compute_energy', 2);
  _dmrg_energy_variance = Module['_dmrg_energy_variance'] = createExportWrapper('dmrg_energy_variance', 2);
  _tn_mps_copy = Module['_tn_mps_copy'] = createExportWrapper('tn_mps_copy', 1);
  _tn_mps_overlap = Module['_tn_mps_overlap'] = createExportWrapper('tn_mps_overlap', 3);
  _tn_mps_create_zero = Module['_tn_mps_create_zero'] = createExportWrapper('tn_mps_create_zero', 2);
  _tn_mps_right_canonicalize = Module['_tn_mps_right_canonicalize'] = createExportWrapper('tn_mps_right_canonicalize', 1);
  _tensor_gpu_available = Module['_tensor_gpu_available'] = createExportWrapper('tensor_gpu_available', 0);
  _tensor_gpu_get_context = Module['_tensor_gpu_get_context'] = createExportWrapper('tensor_gpu_get_context', 0);
  _tensor_gpu_backend_type = Module['_tensor_gpu_backend_type'] = createExportWrapper('tensor_gpu_backend_type', 1);
  _tensor_gpu_webgpu_available = Module['_tensor_gpu_webgpu_available'] = createExportWrapper('tensor_gpu_webgpu_available', 0);
  _tn_apply_x = Module['_tn_apply_x'] = createExportWrapper('tn_apply_x', 2);
  _tn_apply_y = Module['_tn_apply_y'] = createExportWrapper('tn_apply_y', 2);
  _tn_apply_z = Module['_tn_apply_z'] = createExportWrapper('tn_apply_z', 2);
  _tn_apply_h = Module['_tn_apply_h'] = createExportWrapper('tn_apply_h', 2);
  _tn_apply_s = Module['_tn_apply_s'] = createExportWrapper('tn_apply_s', 2);
  _tn_apply_t = Module['_tn_apply_t'] = createExportWrapper('tn_apply_t', 2);
  _tn_apply_rx = Module['_tn_apply_rx'] = createExportWrapper('tn_apply_rx', 3);
  _tn_apply_ry = Module['_tn_apply_ry'] = createExportWrapper('tn_apply_ry', 3);
  _tn_apply_rz = Module['_tn_apply_rz'] = createExportWrapper('tn_apply_rz', 3);
  _tn_mps_mixed_canonicalize = Module['_tn_mps_mixed_canonicalize'] = createExportWrapper('tn_mps_mixed_canonicalize', 2);
  _tn_apply_cnot = Module['_tn_apply_cnot'] = createExportWrapper('tn_apply_cnot', 3);
  _tn_apply_cz = Module['_tn_apply_cz'] = createExportWrapper('tn_apply_cz', 3);
  _tn_apply_swap = Module['_tn_apply_swap'] = createExportWrapper('tn_apply_swap', 3);
  _tn_apply_rzz = Module['_tn_apply_rzz'] = createExportWrapper('tn_apply_rzz', 4);
  _tn_apply_toffoli = Module['_tn_apply_toffoli'] = createExportWrapper('tn_apply_toffoli', 4);
  _tn_mps_truncate = Module['_tn_mps_truncate'] = createExportWrapper('tn_mps_truncate', 3);
  _tn_measure_probability = Module['_tn_measure_probability'] = createExportWrapper('tn_measure_probability', 4);
  _tn_measure_bitstring_probability = Module['_tn_measure_bitstring_probability'] = createExportWrapper('tn_measure_bitstring_probability', 2);
  _tn_mps_amplitude = Module['_tn_mps_amplitude'] = createExportWrapper('tn_mps_amplitude', 3);
  _tn_sample_auto = Module['_tn_sample_auto'] = createExportWrapper('tn_sample_auto', 5);
  _tn_mps_move_center = Module['_tn_mps_move_center'] = createExportWrapper('tn_mps_move_center', 2);
  _tn_mps_create_basis = Module['_tn_mps_create_basis'] = createExportWrapper('tn_mps_create_basis', 3);
  _tn_mps_normalize = Module['_tn_mps_normalize'] = createExportWrapper('tn_mps_normalize', 1);
  _tn_mps_num_qubits = Module['_tn_mps_num_qubits'] = createExportWrapper('tn_mps_num_qubits', 1);
  _tn_mps_amplitudes = Module['_tn_mps_amplitudes'] = createExportWrapper('tn_mps_amplitudes', 4);
  _tn_mps_to_statevector = Module['_tn_mps_to_statevector'] = createExportWrapper('tn_mps_to_statevector', 2);
  _tn_mps_left_canonicalize = Module['_tn_mps_left_canonicalize'] = createExportWrapper('tn_mps_left_canonicalize', 1);
  _tn_mps_truncate_bond = Module['_tn_mps_truncate_bond'] = createExportWrapper('tn_mps_truncate_bond', 4);
  _tn_mps_grow_bond = Module['_tn_mps_grow_bond'] = createExportWrapper('tn_mps_grow_bond', 3);
  _tn_mps_fidelity = Module['_tn_mps_fidelity'] = createExportWrapper('tn_mps_fidelity', 2);
  _moonlab_ca_mps_create = Module['_moonlab_ca_mps_create'] = createExportWrapper('moonlab_ca_mps_create', 2);
  _clifford_tableau_create = Module['_clifford_tableau_create'] = createExportWrapper('clifford_tableau_create', 1);
  _clifford_tableau_free = Module['_clifford_tableau_free'] = createExportWrapper('clifford_tableau_free', 1);
  _moonlab_ca_mps_free = Module['_moonlab_ca_mps_free'] = createExportWrapper('moonlab_ca_mps_free', 1);
  _moonlab_ca_mps_clone = Module['_moonlab_ca_mps_clone'] = createExportWrapper('moonlab_ca_mps_clone', 1);
  _moonlab_ca_mps_num_qubits = Module['_moonlab_ca_mps_num_qubits'] = createExportWrapper('moonlab_ca_mps_num_qubits', 1);
  _moonlab_ca_mps_max_bond_dim = Module['_moonlab_ca_mps_max_bond_dim'] = createExportWrapper('moonlab_ca_mps_max_bond_dim', 1);
  _moonlab_ca_mps_current_bond_dim = Module['_moonlab_ca_mps_current_bond_dim'] = createExportWrapper('moonlab_ca_mps_current_bond_dim', 1);
  _moonlab_ca_mps_h = Module['_moonlab_ca_mps_h'] = createExportWrapper('moonlab_ca_mps_h', 2);
  _clifford_h = Module['_clifford_h'] = createExportWrapper('clifford_h', 2);
  _moonlab_ca_mps_s = Module['_moonlab_ca_mps_s'] = createExportWrapper('moonlab_ca_mps_s', 2);
  _clifford_s = Module['_clifford_s'] = createExportWrapper('clifford_s', 2);
  _moonlab_ca_mps_sdag = Module['_moonlab_ca_mps_sdag'] = createExportWrapper('moonlab_ca_mps_sdag', 2);
  _clifford_s_dag = Module['_clifford_s_dag'] = createExportWrapper('clifford_s_dag', 2);
  _moonlab_ca_mps_x = Module['_moonlab_ca_mps_x'] = createExportWrapper('moonlab_ca_mps_x', 2);
  _clifford_x = Module['_clifford_x'] = createExportWrapper('clifford_x', 2);
  _moonlab_ca_mps_y = Module['_moonlab_ca_mps_y'] = createExportWrapper('moonlab_ca_mps_y', 2);
  _clifford_y = Module['_clifford_y'] = createExportWrapper('clifford_y', 2);
  _moonlab_ca_mps_z = Module['_moonlab_ca_mps_z'] = createExportWrapper('moonlab_ca_mps_z', 2);
  _clifford_z = Module['_clifford_z'] = createExportWrapper('clifford_z', 2);
  _moonlab_ca_mps_cnot = Module['_moonlab_ca_mps_cnot'] = createExportWrapper('moonlab_ca_mps_cnot', 3);
  _clifford_cnot = Module['_clifford_cnot'] = createExportWrapper('clifford_cnot', 3);
  _moonlab_ca_mps_cz = Module['_moonlab_ca_mps_cz'] = createExportWrapper('moonlab_ca_mps_cz', 3);
  _clifford_cz = Module['_clifford_cz'] = createExportWrapper('clifford_cz', 3);
  _moonlab_ca_mps_swap = Module['_moonlab_ca_mps_swap'] = createExportWrapper('moonlab_ca_mps_swap', 3);
  _clifford_swap = Module['_clifford_swap'] = createExportWrapper('clifford_swap', 3);
  _moonlab_ca_mps_rx = Module['_moonlab_ca_mps_rx'] = createExportWrapper('moonlab_ca_mps_rx', 3);
  _moonlab_ca_mps_ry = Module['_moonlab_ca_mps_ry'] = createExportWrapper('moonlab_ca_mps_ry', 3);
  _moonlab_ca_mps_rz = Module['_moonlab_ca_mps_rz'] = createExportWrapper('moonlab_ca_mps_rz', 3);
  _moonlab_ca_mps_t_gate = Module['_moonlab_ca_mps_t_gate'] = createExportWrapper('moonlab_ca_mps_t_gate', 2);
  _moonlab_ca_mps_t_dagger = Module['_moonlab_ca_mps_t_dagger'] = createExportWrapper('moonlab_ca_mps_t_dagger', 2);
  _moonlab_ca_mps_phase = Module['_moonlab_ca_mps_phase'] = createExportWrapper('moonlab_ca_mps_phase', 3);
  _moonlab_ca_mps_sample_z = Module['_moonlab_ca_mps_sample_z'] = createExportWrapper('moonlab_ca_mps_sample_z', 4);
  _moonlab_ca_mps_normalize = Module['_moonlab_ca_mps_normalize'] = createExportWrapper('moonlab_ca_mps_normalize', 1);
  _moonlab_ca_mps_norm = Module['_moonlab_ca_mps_norm'] = createExportWrapper('moonlab_ca_mps_norm', 1);
  _moonlab_ca_mps_conjugate_pauli = Module['_moonlab_ca_mps_conjugate_pauli'] = createExportWrapper('moonlab_ca_mps_conjugate_pauli', 4);
  _moonlab_ca_mps_optimize_var_d_clifford_only = Module['_moonlab_ca_mps_optimize_var_d_clifford_only'] = createExportWrapper('moonlab_ca_mps_optimize_var_d_clifford_only', 6);
  _moonlab_ca_mps_optimize_var_d_alternating = Module['_moonlab_ca_mps_optimize_var_d_alternating'] = createExportWrapper('moonlab_ca_mps_optimize_var_d_alternating', 6);
  _moonlab_ca_mps_apply_stab_subgroup_warmstart = Module['_moonlab_ca_mps_apply_stab_subgroup_warmstart'] = createExportWrapper('moonlab_ca_mps_apply_stab_subgroup_warmstart', 3);
  _moonlab_ca_peps_create = Module['_moonlab_ca_peps_create'] = createExportWrapper('moonlab_ca_peps_create', 3);
  _moonlab_ca_peps_free = Module['_moonlab_ca_peps_free'] = createExportWrapper('moonlab_ca_peps_free', 1);
  _moonlab_ca_peps_clone = Module['_moonlab_ca_peps_clone'] = createExportWrapper('moonlab_ca_peps_clone', 1);
  _moonlab_ca_peps_lx = Module['_moonlab_ca_peps_lx'] = createExportWrapper('moonlab_ca_peps_lx', 1);
  _moonlab_ca_peps_ly = Module['_moonlab_ca_peps_ly'] = createExportWrapper('moonlab_ca_peps_ly', 1);
  _moonlab_ca_peps_num_qubits = Module['_moonlab_ca_peps_num_qubits'] = createExportWrapper('moonlab_ca_peps_num_qubits', 1);
  _moonlab_ca_peps_max_bond_dim = Module['_moonlab_ca_peps_max_bond_dim'] = createExportWrapper('moonlab_ca_peps_max_bond_dim', 1);
  _moonlab_ca_peps_current_bond_dim = Module['_moonlab_ca_peps_current_bond_dim'] = createExportWrapper('moonlab_ca_peps_current_bond_dim', 1);
  _moonlab_ca_peps_max_half_cut_entropy = Module['_moonlab_ca_peps_max_half_cut_entropy'] = createExportWrapper('moonlab_ca_peps_max_half_cut_entropy', 1);
  _moonlab_ca_peps_h = Module['_moonlab_ca_peps_h'] = createExportWrapper('moonlab_ca_peps_h', 2);
  _moonlab_ca_peps_s = Module['_moonlab_ca_peps_s'] = createExportWrapper('moonlab_ca_peps_s', 2);
  _moonlab_ca_peps_sdag = Module['_moonlab_ca_peps_sdag'] = createExportWrapper('moonlab_ca_peps_sdag', 2);
  _moonlab_ca_peps_x = Module['_moonlab_ca_peps_x'] = createExportWrapper('moonlab_ca_peps_x', 2);
  _moonlab_ca_peps_y = Module['_moonlab_ca_peps_y'] = createExportWrapper('moonlab_ca_peps_y', 2);
  _moonlab_ca_peps_z = Module['_moonlab_ca_peps_z'] = createExportWrapper('moonlab_ca_peps_z', 2);
  _moonlab_ca_peps_cnot = Module['_moonlab_ca_peps_cnot'] = createExportWrapper('moonlab_ca_peps_cnot', 3);
  _moonlab_ca_peps_cz = Module['_moonlab_ca_peps_cz'] = createExportWrapper('moonlab_ca_peps_cz', 3);
  _moonlab_ca_peps_rx = Module['_moonlab_ca_peps_rx'] = createExportWrapper('moonlab_ca_peps_rx', 3);
  _moonlab_ca_peps_ry = Module['_moonlab_ca_peps_ry'] = createExportWrapper('moonlab_ca_peps_ry', 3);
  _moonlab_ca_peps_rz = Module['_moonlab_ca_peps_rz'] = createExportWrapper('moonlab_ca_peps_rz', 3);
  _moonlab_ca_peps_phase = Module['_moonlab_ca_peps_phase'] = createExportWrapper('moonlab_ca_peps_phase', 3);
  _moonlab_ca_peps_t_gate = Module['_moonlab_ca_peps_t_gate'] = createExportWrapper('moonlab_ca_peps_t_gate', 2);
  _moonlab_ca_peps_t_dagger = Module['_moonlab_ca_peps_t_dagger'] = createExportWrapper('moonlab_ca_peps_t_dagger', 2);
  _moonlab_ca_peps_normalize = Module['_moonlab_ca_peps_normalize'] = createExportWrapper('moonlab_ca_peps_normalize', 1);
  _moonlab_ca_peps_norm = Module['_moonlab_ca_peps_norm'] = createExportWrapper('moonlab_ca_peps_norm', 1);
  _moonlab_ca_peps_expect_pauli = Module['_moonlab_ca_peps_expect_pauli'] = createExportWrapper('moonlab_ca_peps_expect_pauli', 3);
  _moonlab_ca_peps_prob_z = Module['_moonlab_ca_peps_prob_z'] = createExportWrapper('moonlab_ca_peps_prob_z', 3);
  _clifford_num_qubits = Module['_clifford_num_qubits'] = createExportWrapper('clifford_num_qubits', 1);
  _clifford_measure = Module['_clifford_measure'] = createExportWrapper('clifford_measure', 5);
  _clifford_sample_all = Module['_clifford_sample_all'] = createExportWrapper('clifford_sample_all', 3);
  _pauli_frame_simd_backend = Module['_pauli_frame_simd_backend'] = createExportWrapper('pauli_frame_simd_backend', 0);
  _pauli_frame_simd_lanes = Module['_pauli_frame_simd_lanes'] = createExportWrapper('pauli_frame_simd_lanes', 0);
  _pauli_frame_circuit_num_measurements = Module['_pauli_frame_circuit_num_measurements'] = createExportWrapper('pauli_frame_circuit_num_measurements', 2);
  _pauli_frame_batch_sample_circuit = Module['_pauli_frame_batch_sample_circuit'] = createExportWrapper('pauli_frame_batch_sample_circuit', 7);
  _pauli_frame_batch_sample_detectors = Module['_pauli_frame_batch_sample_detectors'] = createExportWrapper('pauli_frame_batch_sample_detectors', 10);
  _moonlab_uf_decoder_new = Module['_moonlab_uf_decoder_new'] = createExportWrapper('moonlab_uf_decoder_new', 7);
  _moonlab_uf_decoder_free = Module['_moonlab_uf_decoder_free'] = createExportWrapper('moonlab_uf_decoder_free', 1);
  _moonlab_uf_decoder_new_correlated = Module['_moonlab_uf_decoder_new_correlated'] = createExportWrapper('moonlab_uf_decoder_new_correlated', 12);
  _moonlab_uf_decoder_num_edges = Module['_moonlab_uf_decoder_num_edges'] = createExportWrapper('moonlab_uf_decoder_num_edges', 1);
  _moonlab_uf_decode_batch = Module['_moonlab_uf_decode_batch'] = createExportWrapper('moonlab_uf_decode_batch', 5);
  _surface_code_clifford_create = Module['_surface_code_clifford_create'] = createExportWrapper('surface_code_clifford_create', 2);
  _surface_code_clifford_free = Module['_surface_code_clifford_free'] = createExportWrapper('surface_code_clifford_free', 1);
  _surface_code_clifford_data_index = Module['_surface_code_clifford_data_index'] = createExportWrapper('surface_code_clifford_data_index', 3);
  _surface_code_clifford_apply_error = Module['_surface_code_clifford_apply_error'] = createExportWrapper('surface_code_clifford_apply_error', 3);
  _surface_code_clifford_measure_z_syndromes = Module['_surface_code_clifford_measure_z_syndromes'] = createExportWrapper('surface_code_clifford_measure_z_syndromes', 1);
  _surface_code_clifford_measure_x_syndromes = Module['_surface_code_clifford_measure_x_syndromes'] = createExportWrapper('surface_code_clifford_measure_x_syndromes', 1);
  _surface_code_clifford_syndrome_weight = Module['_surface_code_clifford_syndrome_weight'] = createExportWrapper('surface_code_clifford_syndrome_weight', 1);
  _z2_lgt_1d_num_qubits = Module['_z2_lgt_1d_num_qubits'] = createExportWrapper('z2_lgt_1d_num_qubits', 1);
  _z2_lgt_1d_build_pauli_sum = Module['_z2_lgt_1d_build_pauli_sum'] = createExportWrapper('z2_lgt_1d_build_pauli_sum', 5);
  _z2_lgt_1d_gauss_law_pauli = Module['_z2_lgt_1d_gauss_law_pauli'] = createExportWrapper('z2_lgt_1d_gauss_law_pauli', 3);
  _moonlab_abi_version = Module['_moonlab_abi_version'] = createExportWrapper('moonlab_abi_version', 3);
  _moonlab_get_runtime_capabilities = Module['_moonlab_get_runtime_capabilities'] = createExportWrapper('moonlab_get_runtime_capabilities', 1);
  _moonlab_qwz_chern = Module['_moonlab_qwz_chern'] = createExportWrapper('moonlab_qwz_chern', 3);
  _moonlab_dmrg_tfim_energy = Module['_moonlab_dmrg_tfim_energy'] = createExportWrapper('moonlab_dmrg_tfim_energy', 4);
  _moonlab_dmrg_heisenberg_energy = Module['_moonlab_dmrg_heisenberg_energy'] = createExportWrapper('moonlab_dmrg_heisenberg_energy', 6);
  _moonlab_ssh_winding = Module['_moonlab_ssh_winding'] = createExportWrapper('moonlab_ssh_winding', 3);
  _moonlab_kitaev_chain_z2 = Module['_moonlab_kitaev_chain_z2'] = createExportWrapper('moonlab_kitaev_chain_z2', 3);
  _moonlab_chern_qwz_proj = Module['_moonlab_chern_qwz_proj'] = createExportWrapper('moonlab_chern_qwz_proj', 2);
  _moonlab_chern_qwz_pt = Module['_moonlab_chern_qwz_pt'] = createExportWrapper('moonlab_chern_qwz_pt', 2);
  _moonlab_kane_mele_z2 = Module['_moonlab_kane_mele_z2'] = createExportWrapper('moonlab_kane_mele_z2', 5);
  _moonlab_bhz_z2 = Module['_moonlab_bhz_z2'] = createExportWrapper('moonlab_bhz_z2', 4);
  _moonlab_hofstadter_chern = Module['_moonlab_hofstadter_chern'] = createExportWrapper('moonlab_hofstadter_chern', 5);
  _moonlab_status_to_string = Module['_moonlab_status_to_string'] = createExportWrapper('moonlab_status_to_string', 2);
  _moonlab_tdvp_create_heisenberg = Module['_moonlab_tdvp_create_heisenberg'] = createExportWrapper('moonlab_tdvp_create_heisenberg', 9);
  _moonlab_tdvp_create_tfim = Module['_moonlab_tdvp_create_tfim'] = createExportWrapper('moonlab_tdvp_create_tfim', 8);
  _moonlab_tdvp_step = Module['_moonlab_tdvp_step'] = createExportWrapper('moonlab_tdvp_step', 1);
  _moonlab_tdvp_evolve_to = Module['_moonlab_tdvp_evolve_to'] = createExportWrapper('moonlab_tdvp_evolve_to', 2);
  _moonlab_tdvp_current_time = Module['_moonlab_tdvp_current_time'] = createExportWrapper('moonlab_tdvp_current_time', 1);
  _moonlab_tdvp_current_energy = Module['_moonlab_tdvp_current_energy'] = createExportWrapper('moonlab_tdvp_current_energy', 1);
  _moonlab_tdvp_current_norm = Module['_moonlab_tdvp_current_norm'] = createExportWrapper('moonlab_tdvp_current_norm', 1);
  _moonlab_tdvp_current_max_bond_dim = Module['_moonlab_tdvp_current_max_bond_dim'] = createExportWrapper('moonlab_tdvp_current_max_bond_dim', 1);
  _moonlab_tdvp_num_bonds = Module['_moonlab_tdvp_num_bonds'] = createExportWrapper('moonlab_tdvp_num_bonds', 1);
  _moonlab_tdvp_bond_chi = Module['_moonlab_tdvp_bond_chi'] = createExportWrapper('moonlab_tdvp_bond_chi', 2);
  _moonlab_tdvp_history_num_steps = Module['_moonlab_tdvp_history_num_steps'] = createExportWrapper('moonlab_tdvp_history_num_steps', 1);
  _moonlab_tdvp_history_get_step = Module['_moonlab_tdvp_history_get_step'] = createExportWrapper('moonlab_tdvp_history_get_step', 5);
  _moonlab_tdvp_history_get_bond_chi = Module['_moonlab_tdvp_history_get_bond_chi'] = createExportWrapper('moonlab_tdvp_history_get_bond_chi', 4);
  _moonlab_tdvp_engine_free = Module['_moonlab_tdvp_engine_free'] = createExportWrapper('moonlab_tdvp_engine_free', 1);
  _moonlab_anneal_ising_v1 = Module['_moonlab_anneal_ising_v1'] = createExportWrapper('moonlab_anneal_ising_v1', 15);
  _moonlab_anneal_qubo_v1 = Module['_moonlab_anneal_qubo_v1'] = createExportWrapper('moonlab_anneal_qubo_v1', 14);
  _moonlab_libirrep_available = Module['_moonlab_libirrep_available'] = createExportWrapper('moonlab_libirrep_available', 0);
  _moonlab_libirrep_kagome12_e0 = Module['_moonlab_libirrep_kagome12_e0'] = createExportWrapper('moonlab_libirrep_kagome12_e0', 1);
  _moonlab_libirrep_heisenberg_sector_e0 = Module['_moonlab_libirrep_heisenberg_sector_e0'] = createExportWrapper('moonlab_libirrep_heisenberg_sector_e0', 9);
  _moonlab_libirrep_surface_code_new = Module['_moonlab_libirrep_surface_code_new'] = createExportWrapper('moonlab_libirrep_surface_code_new', 2);
  _moonlab_libirrep_toric_code_new = Module['_moonlab_libirrep_toric_code_new'] = createExportWrapper('moonlab_libirrep_toric_code_new', 3);
  _moonlab_libirrep_color_steane_new = Module['_moonlab_libirrep_color_steane_new'] = createExportWrapper('moonlab_libirrep_color_steane_new', 1);
  _moonlab_libirrep_color_hamming_15_7_3_new = Module['_moonlab_libirrep_color_hamming_15_7_3_new'] = createExportWrapper('moonlab_libirrep_color_hamming_15_7_3_new', 1);
  _moonlab_libirrep_bb_72_12_6_new = Module['_moonlab_libirrep_bb_72_12_6_new'] = createExportWrapper('moonlab_libirrep_bb_72_12_6_new', 1);
  _moonlab_libirrep_bb_144_12_12_new = Module['_moonlab_libirrep_bb_144_12_12_new'] = createExportWrapper('moonlab_libirrep_bb_144_12_12_new', 1);
  _moonlab_libirrep_bb_288_12_18_new = Module['_moonlab_libirrep_bb_288_12_18_new'] = createExportWrapper('moonlab_libirrep_bb_288_12_18_new', 1);
  _moonlab_libirrep_hgp_repetition_new = Module['_moonlab_libirrep_hgp_repetition_new'] = createExportWrapper('moonlab_libirrep_hgp_repetition_new', 2);
  _moonlab_libirrep_qec_free = Module['_moonlab_libirrep_qec_free'] = createExportWrapper('moonlab_libirrep_qec_free', 1);
  _moonlab_libirrep_qec_n_qubits = Module['_moonlab_libirrep_qec_n_qubits'] = createExportWrapper('moonlab_libirrep_qec_n_qubits', 1);
  _moonlab_libirrep_qec_n_x_stabs = Module['_moonlab_libirrep_qec_n_x_stabs'] = createExportWrapper('moonlab_libirrep_qec_n_x_stabs', 1);
  _moonlab_libirrep_qec_n_z_stabs = Module['_moonlab_libirrep_qec_n_z_stabs'] = createExportWrapper('moonlab_libirrep_qec_n_z_stabs', 1);
  _moonlab_libirrep_qec_logical_qubits = Module['_moonlab_libirrep_qec_logical_qubits'] = createExportWrapper('moonlab_libirrep_qec_logical_qubits', 1);
  _moonlab_libirrep_qec_distance = Module['_moonlab_libirrep_qec_distance'] = createExportWrapper('moonlab_libirrep_qec_distance', 1);
  _moonlab_libirrep_qec_get_x_check_row = Module['_moonlab_libirrep_qec_get_x_check_row'] = createExportWrapper('moonlab_libirrep_qec_get_x_check_row', 3);
  _moonlab_libirrep_qec_get_z_check_row = Module['_moonlab_libirrep_qec_get_z_check_row'] = createExportWrapper('moonlab_libirrep_qec_get_z_check_row', 3);
  _moonlab_qgtl_circuit_create = Module['_moonlab_qgtl_circuit_create'] = createExportWrapper('moonlab_qgtl_circuit_create', 1);
  _moonlab_qgtl_circuit_free = Module['_moonlab_qgtl_circuit_free'] = createExportWrapper('moonlab_qgtl_circuit_free', 1);
  _moonlab_qgtl_circuit_num_qubits = Module['_moonlab_qgtl_circuit_num_qubits'] = createExportWrapper('moonlab_qgtl_circuit_num_qubits', 1);
  _moonlab_qgtl_circuit_num_gates = Module['_moonlab_qgtl_circuit_num_gates'] = createExportWrapper('moonlab_qgtl_circuit_num_gates', 1);
  _moonlab_qgtl_add_gate = Module['_moonlab_qgtl_add_gate'] = createExportWrapper('moonlab_qgtl_add_gate', 5);
  _moonlab_qgtl_add_gate2 = Module['_moonlab_qgtl_add_gate2'] = createExportWrapper('moonlab_qgtl_add_gate2', 5);
  _moonlab_qgtl_execute = Module['_moonlab_qgtl_execute'] = createExportWrapper('moonlab_qgtl_execute', 3);
  _moonlab_qgtl_results_free = Module['_moonlab_qgtl_results_free'] = createExportWrapper('moonlab_qgtl_results_free', 1);
  _moonlab_qgtl_circuit_serialize = Module['_moonlab_qgtl_circuit_serialize'] = createExportWrapper('moonlab_qgtl_circuit_serialize', 4);
  _moonlab_qgtl_circuit_deserialize = Module['_moonlab_qgtl_circuit_deserialize'] = createExportWrapper('moonlab_qgtl_circuit_deserialize', 3);
  _moonlab_decoder_slot_name = Module['_moonlab_decoder_slot_name'] = createExportWrapper('moonlab_decoder_slot_name', 1);
  _moonlab_decoder_slot_available = Module['_moonlab_decoder_slot_available'] = createExportWrapper('moonlab_decoder_slot_available', 1);
  _moonlab_register_decoder = Module['_moonlab_register_decoder'] = createExportWrapper('moonlab_register_decoder', 4);
  _moonlab_unregister_decoder = Module['_moonlab_unregister_decoder'] = createExportWrapper('moonlab_unregister_decoder', 1);
  _moonlab_lookup_decoder = Module['_moonlab_lookup_decoder'] = createExportWrapper('moonlab_lookup_decoder', 1);
  _moonlab_num_decoders = Module['_moonlab_num_decoders'] = createExportWrapper('moonlab_num_decoders', 0);
  _moonlab_list_decoders = Module['_moonlab_list_decoders'] = createExportWrapper('moonlab_list_decoders', 2);
  _moonlab_decoder_decode_by_name = Module['_moonlab_decoder_decode_by_name'] = createExportWrapper('moonlab_decoder_decode_by_name', 2);
  _moonlab_decoder_decode = Module['_moonlab_decoder_decode'] = createExportWrapper('moonlab_decoder_decode', 2);
  _moonlab_register_vendor_noise_profile = Module['_moonlab_register_vendor_noise_profile'] = createExportWrapper('moonlab_register_vendor_noise_profile', 2);
  _moonlab_unregister_vendor_noise_profile = Module['_moonlab_unregister_vendor_noise_profile'] = createExportWrapper('moonlab_unregister_vendor_noise_profile', 1);
  _moonlab_lookup_vendor_noise_profile = Module['_moonlab_lookup_vendor_noise_profile'] = createExportWrapper('moonlab_lookup_vendor_noise_profile', 1);
  _moonlab_num_vendor_noise_profiles = Module['_moonlab_num_vendor_noise_profiles'] = createExportWrapper('moonlab_num_vendor_noise_profiles', 0);
  _moonlab_list_vendor_noise_profiles = Module['_moonlab_list_vendor_noise_profiles'] = createExportWrapper('moonlab_list_vendor_noise_profiles', 2);
  _moonlab_register_vendor_noise_backend_with_profile = Module['_moonlab_register_vendor_noise_backend_with_profile'] = createExportWrapper('moonlab_register_vendor_noise_backend_with_profile', 2);
  _moonlab_register_backend = Module['_moonlab_register_backend'] = createExportWrapper('moonlab_register_backend', 1);
  _moonlab_job_to_json = Module['_moonlab_job_to_json'] = createExportWrapper('moonlab_job_to_json', 3);
  _moonlab_find_backend = Module['_moonlab_find_backend'] = createExportWrapper('moonlab_find_backend', 1);
  _moonlab_register_vendor_noise_backends = Module['_moonlab_register_vendor_noise_backends'] = createExportWrapper('moonlab_register_vendor_noise_backends', 0);
  _moonlab_job_create = Module['_moonlab_job_create'] = createExportWrapper('moonlab_job_create', 1);
  _moonlab_job_free = Module['_moonlab_job_free'] = createExportWrapper('moonlab_job_free', 1);
  _moonlab_job_num_qubits = Module['_moonlab_job_num_qubits'] = createExportWrapper('moonlab_job_num_qubits', 1);
  _moonlab_job_num_gates = Module['_moonlab_job_num_gates'] = createExportWrapper('moonlab_job_num_gates', 1);
  _moonlab_job_num_shots = Module['_moonlab_job_num_shots'] = createExportWrapper('moonlab_job_num_shots', 1);
  _moonlab_job_num_workers = Module['_moonlab_job_num_workers'] = createExportWrapper('moonlab_job_num_workers', 1);
  _moonlab_job_add_gate = Module['_moonlab_job_add_gate'] = createExportWrapper('moonlab_job_add_gate', 5);
  _moonlab_job_set_num_shots = Module['_moonlab_job_set_num_shots'] = createExportWrapper('moonlab_job_set_num_shots', 2);
  _moonlab_job_set_num_workers = Module['_moonlab_job_set_num_workers'] = createExportWrapper('moonlab_job_set_num_workers', 2);
  _moonlab_job_set_rng_seed = Module['_moonlab_job_set_rng_seed'] = createExportWrapper('moonlab_job_set_rng_seed', 2);
  _moonlab_unregister_backend = Module['_moonlab_unregister_backend'] = createExportWrapper('moonlab_unregister_backend', 1);
  _moonlab_num_backends = Module['_moonlab_num_backends'] = createExportWrapper('moonlab_num_backends', 0);
  _moonlab_list_backends = Module['_moonlab_list_backends'] = createExportWrapper('moonlab_list_backends', 2);
  _moonlab_job_set_backend = Module['_moonlab_job_set_backend'] = createExportWrapper('moonlab_job_set_backend', 2);
  _moonlab_job_backend = Module['_moonlab_job_backend'] = createExportWrapper('moonlab_job_backend', 1);
  _moonlab_scheduler_set_completion_hook = Module['_moonlab_scheduler_set_completion_hook'] = createExportWrapper('moonlab_scheduler_set_completion_hook', 2);
  _moonlab_scheduler_run = Module['_moonlab_scheduler_run'] = createExportWrapper('moonlab_scheduler_run', 2);
  _moonlab_job_results_free = Module['_moonlab_job_results_free'] = createExportWrapper('moonlab_job_results_free', 1);
  _quantum_entropy_ctx_create_hw = Module['_quantum_entropy_ctx_create_hw'] = createExportWrapper('quantum_entropy_ctx_create_hw', 0);
  _quantum_entropy_ctx_destroy = Module['_quantum_entropy_ctx_destroy'] = createExportWrapper('quantum_entropy_ctx_destroy', 1);
  _fuse_circuit_create = Module['_fuse_circuit_create'] = createExportWrapper('fuse_circuit_create', 1);
  _fuse_circuit_free = Module['_fuse_circuit_free'] = createExportWrapper('fuse_circuit_free', 1);
  _fuse_circuit_len = Module['_fuse_circuit_len'] = createExportWrapper('fuse_circuit_len', 1);
  _fuse_circuit_num_qubits = Module['_fuse_circuit_num_qubits'] = createExportWrapper('fuse_circuit_num_qubits', 1);
  _fuse_append_h = Module['_fuse_append_h'] = createExportWrapper('fuse_append_h', 2);
  _fuse_append_x = Module['_fuse_append_x'] = createExportWrapper('fuse_append_x', 2);
  _fuse_append_y = Module['_fuse_append_y'] = createExportWrapper('fuse_append_y', 2);
  _fuse_append_z = Module['_fuse_append_z'] = createExportWrapper('fuse_append_z', 2);
  _fuse_append_s = Module['_fuse_append_s'] = createExportWrapper('fuse_append_s', 2);
  _fuse_append_sdg = Module['_fuse_append_sdg'] = createExportWrapper('fuse_append_sdg', 2);
  _fuse_append_t = Module['_fuse_append_t'] = createExportWrapper('fuse_append_t', 2);
  _fuse_append_tdg = Module['_fuse_append_tdg'] = createExportWrapper('fuse_append_tdg', 2);
  _fuse_append_phase = Module['_fuse_append_phase'] = createExportWrapper('fuse_append_phase', 3);
  _fuse_append_rx = Module['_fuse_append_rx'] = createExportWrapper('fuse_append_rx', 3);
  _fuse_append_ry = Module['_fuse_append_ry'] = createExportWrapper('fuse_append_ry', 3);
  _fuse_append_rz = Module['_fuse_append_rz'] = createExportWrapper('fuse_append_rz', 3);
  _fuse_append_u3 = Module['_fuse_append_u3'] = createExportWrapper('fuse_append_u3', 5);
  _fuse_append_cnot = Module['_fuse_append_cnot'] = createExportWrapper('fuse_append_cnot', 3);
  _fuse_append_cz = Module['_fuse_append_cz'] = createExportWrapper('fuse_append_cz', 3);
  _fuse_append_cy = Module['_fuse_append_cy'] = createExportWrapper('fuse_append_cy', 3);
  _fuse_append_swap = Module['_fuse_append_swap'] = createExportWrapper('fuse_append_swap', 3);
  _fuse_append_cphase = Module['_fuse_append_cphase'] = createExportWrapper('fuse_append_cphase', 4);
  _fuse_append_crx = Module['_fuse_append_crx'] = createExportWrapper('fuse_append_crx', 4);
  _fuse_append_cry = Module['_fuse_append_cry'] = createExportWrapper('fuse_append_cry', 4);
  _fuse_append_crz = Module['_fuse_append_crz'] = createExportWrapper('fuse_append_crz', 4);
  _fuse_compile = Module['_fuse_compile'] = createExportWrapper('fuse_compile', 2);
  _fuse_execute = Module['_fuse_execute'] = createExportWrapper('fuse_execute', 2);
  _gpu_compute_init = Module['_gpu_compute_init'] = createExportWrapper('gpu_compute_init', 1);
  _gpu_compute_free = Module['_gpu_compute_free'] = createExportWrapper('gpu_compute_free', 1);
  _gpu_is_available = Module['_gpu_is_available'] = createExportWrapper('gpu_is_available', 0);
  _gpu_get_backend_type = Module['_gpu_get_backend_type'] = createExportWrapper('gpu_get_backend_type', 1);
  _gpu_is_native_accelerated = Module['_gpu_is_native_accelerated'] = createExportWrapper('gpu_is_native_accelerated', 1);
  _gpu_buffer_create = Module['_gpu_buffer_create'] = createExportWrapper('gpu_buffer_create', 2);
  _gpu_buffer_create_from_data = Module['_gpu_buffer_create_from_data'] = createExportWrapper('gpu_buffer_create_from_data', 3);
  _gpu_buffer_write = Module['_gpu_buffer_write'] = createExportWrapper('gpu_buffer_write', 4);
  _gpu_buffer_read = Module['_gpu_buffer_read'] = createExportWrapper('gpu_buffer_read', 4);
  _gpu_buffer_free = Module['_gpu_buffer_free'] = createExportWrapper('gpu_buffer_free', 1);
  _gpu_hadamard = Module['_gpu_hadamard'] = createExportWrapper('gpu_hadamard', 4);
  _gpu_hadamard_all = Module['_gpu_hadamard_all'] = createExportWrapper('gpu_hadamard_all', 4);
  _gpu_pauli_x = Module['_gpu_pauli_x'] = createExportWrapper('gpu_pauli_x', 4);
  _gpu_pauli_z = Module['_gpu_pauli_z'] = createExportWrapper('gpu_pauli_z', 4);
  _gpu_phase = Module['_gpu_phase'] = createExportWrapper('gpu_phase', 5);
  _gpu_cnot = Module['_gpu_cnot'] = createExportWrapper('gpu_cnot', 5);
  _gpu_rz = Module['_gpu_rz'] = createExportWrapper('gpu_rz', 5);
  _gpu_cz = Module['_gpu_cz'] = createExportWrapper('gpu_cz', 5);
  _gpu_swap = Module['_gpu_swap'] = createExportWrapper('gpu_swap', 5);
  _gpu_compute_probabilities = Module['_gpu_compute_probabilities'] = createExportWrapper('gpu_compute_probabilities', 4);
  _gpu_normalize = Module['_gpu_normalize'] = createExportWrapper('gpu_normalize', 4);
  _gpu_sum_squared_magnitudes = Module['_gpu_sum_squared_magnitudes'] = createExportWrapper('gpu_sum_squared_magnitudes', 4);
  _gpu_hadamard_u32 = Module['_gpu_hadamard_u32'] = createExportWrapper('gpu_hadamard_u32', 4);
  _gpu_hadamard_all_u32 = Module['_gpu_hadamard_all_u32'] = createExportWrapper('gpu_hadamard_all_u32', 4);
  _gpu_pauli_x_u32 = Module['_gpu_pauli_x_u32'] = createExportWrapper('gpu_pauli_x_u32', 4);
  _gpu_pauli_z_u32 = Module['_gpu_pauli_z_u32'] = createExportWrapper('gpu_pauli_z_u32', 4);
  _gpu_phase_u32 = Module['_gpu_phase_u32'] = createExportWrapper('gpu_phase_u32', 5);
  _gpu_cnot_u32 = Module['_gpu_cnot_u32'] = createExportWrapper('gpu_cnot_u32', 5);
  _gpu_rz_u32 = Module['_gpu_rz_u32'] = createExportWrapper('gpu_rz_u32', 5);
  _gpu_cz_u32 = Module['_gpu_cz_u32'] = createExportWrapper('gpu_cz_u32', 5);
  _gpu_swap_u32 = Module['_gpu_swap_u32'] = createExportWrapper('gpu_swap_u32', 5);
  _gpu_compute_probabilities_u32 = Module['_gpu_compute_probabilities_u32'] = createExportWrapper('gpu_compute_probabilities_u32', 4);
  _gpu_normalize_u32 = Module['_gpu_normalize_u32'] = createExportWrapper('gpu_normalize_u32', 4);
  _gpu_sum_squared_magnitudes_u32 = Module['_gpu_sum_squared_magnitudes_u32'] = createExportWrapper('gpu_sum_squared_magnitudes_u32', 4);
  _moonlab_nd_config_default = Module['_moonlab_nd_config_default'] = createExportWrapper('moonlab_nd_config_default', 1);
  _moonlab_nd_state_create = Module['_moonlab_nd_state_create'] = createExportWrapper('moonlab_nd_state_create', 3);
  _moonlab_nd_state_create_sector = Module['_moonlab_nd_state_create_sector'] = createExportWrapper('moonlab_nd_state_create_sector', 6);
  _moonlab_nd_state_free = Module['_moonlab_nd_state_free'] = createExportWrapper('moonlab_nd_state_free', 1);
  _moonlab_nd_state_clone = Module['_moonlab_nd_state_clone'] = createExportWrapper('moonlab_nd_state_clone', 1);
  _moonlab_nd_set_basis = Module['_moonlab_nd_set_basis'] = createExportWrapper('moonlab_nd_set_basis', 2);
  _moonlab_nd_get_amplitude = Module['_moonlab_nd_get_amplitude'] = createExportWrapper('moonlab_nd_get_amplitude', 3);
  _moonlab_nd_apply_2q = Module['_moonlab_nd_apply_2q'] = createExportWrapper('moonlab_nd_apply_2q', 4);
  _moonlab_nd_apply_mcx = Module['_moonlab_nd_apply_mcx'] = createExportWrapper('moonlab_nd_apply_mcx', 4);
  _moonlab_nd_apply_x = Module['_moonlab_nd_apply_x'] = createExportWrapper('moonlab_nd_apply_x', 2);
  _moonlab_nd_apply_y = Module['_moonlab_nd_apply_y'] = createExportWrapper('moonlab_nd_apply_y', 2);
  _moonlab_nd_apply_z = Module['_moonlab_nd_apply_z'] = createExportWrapper('moonlab_nd_apply_z', 2);
  _moonlab_nd_apply_h = Module['_moonlab_nd_apply_h'] = createExportWrapper('moonlab_nd_apply_h', 2);
  _moonlab_nd_apply_s = Module['_moonlab_nd_apply_s'] = createExportWrapper('moonlab_nd_apply_s', 2);
  _moonlab_nd_apply_t = Module['_moonlab_nd_apply_t'] = createExportWrapper('moonlab_nd_apply_t', 2);
  _moonlab_nd_apply_rx = Module['_moonlab_nd_apply_rx'] = createExportWrapper('moonlab_nd_apply_rx', 3);
  _moonlab_nd_apply_ry = Module['_moonlab_nd_apply_ry'] = createExportWrapper('moonlab_nd_apply_ry', 3);
  _moonlab_nd_apply_rz = Module['_moonlab_nd_apply_rz'] = createExportWrapper('moonlab_nd_apply_rz', 3);
  _moonlab_nd_apply_cnot = Module['_moonlab_nd_apply_cnot'] = createExportWrapper('moonlab_nd_apply_cnot', 3);
  _moonlab_nd_apply_cz = Module['_moonlab_nd_apply_cz'] = createExportWrapper('moonlab_nd_apply_cz', 3);
  _moonlab_nd_apply_swap = Module['_moonlab_nd_apply_swap'] = createExportWrapper('moonlab_nd_apply_swap', 3);
  _moonlab_nd_apply_givens = Module['_moonlab_nd_apply_givens'] = createExportWrapper('moonlab_nd_apply_givens', 4);
  _moonlab_nd_flush = Module['_moonlab_nd_flush'] = createExportWrapper('moonlab_nd_flush', 1);
  _moonlab_nd_expectation_pauli = Module['_moonlab_nd_expectation_pauli'] = createExportWrapper('moonlab_nd_expectation_pauli', 5);
  _moonlab_nd_norm_sq = Module['_moonlab_nd_norm_sq'] = createExportWrapper('moonlab_nd_norm_sq', 2);
  _moonlab_nd_inner_product = Module['_moonlab_nd_inner_product'] = createExportWrapper('moonlab_nd_inner_product', 3);
  _moonlab_nd_sample = Module['_moonlab_nd_sample'] = createExportWrapper('moonlab_nd_sample', 4);
  _moonlab_nd_convert = Module['_moonlab_nd_convert'] = createExportWrapper('moonlab_nd_convert', 2);
  _moonlab_nd_telemetry = Module['_moonlab_nd_telemetry'] = createExportWrapper('moonlab_nd_telemetry', 2);
  _moonlab_pauli_identity = Module['_moonlab_pauli_identity'] = createExportWrapper('moonlab_pauli_identity', 1);
  _moonlab_pauli_set = Module['_moonlab_pauli_set'] = createExportWrapper('moonlab_pauli_set', 3);
  _moonlab_pauli_get = Module['_moonlab_pauli_get'] = createExportWrapper('moonlab_pauli_get', 2);
  _moonlab_pauli_weight = Module['_moonlab_pauli_weight'] = createExportWrapper('moonlab_pauli_weight', 1);
  _moonlab_pauli_is_diagonal = Module['_moonlab_pauli_is_diagonal'] = createExportWrapper('moonlab_pauli_is_diagonal', 1);
  _moonlab_pauli_commutes = Module['_moonlab_pauli_commutes'] = createExportWrapper('moonlab_pauli_commutes', 2);
  _moonlab_pauli_mul = Module['_moonlab_pauli_mul'] = createExportWrapper('moonlab_pauli_mul', 3);
  _moonlab_pauli_sum_create = Module['_moonlab_pauli_sum_create'] = createExportWrapper('moonlab_pauli_sum_create', 2);
  _moonlab_pauli_sum_free = Module['_moonlab_pauli_sum_free'] = createExportWrapper('moonlab_pauli_sum_free', 1);
  _moonlab_pauli_sum_clone = Module['_moonlab_pauli_sum_clone'] = createExportWrapper('moonlab_pauli_sum_clone', 1);
  _moonlab_pauli_sum_mul = Module['_moonlab_pauli_sum_mul'] = createExportWrapper('moonlab_pauli_sum_mul', 3);
  _moonlab_pauli_sum_l1_norm = Module['_moonlab_pauli_sum_l1_norm'] = createExportWrapper('moonlab_pauli_sum_l1_norm', 1);
  _moonlab_pauli_sum_export = Module['_moonlab_pauli_sum_export'] = createExportWrapper('moonlab_pauli_sum_export', 3);
  _moonlab_spd_config_default = Module['_moonlab_spd_config_default'] = createExportWrapper('moonlab_spd_config_default', 1);
  _moonlab_spd_apply_h = Module['_moonlab_spd_apply_h'] = createExportWrapper('moonlab_spd_apply_h', 2);
  _moonlab_spd_apply_s = Module['_moonlab_spd_apply_s'] = createExportWrapper('moonlab_spd_apply_s', 2);
  _moonlab_spd_apply_sdg = Module['_moonlab_spd_apply_sdg'] = createExportWrapper('moonlab_spd_apply_sdg', 2);
  _moonlab_spd_apply_cnot = Module['_moonlab_spd_apply_cnot'] = createExportWrapper('moonlab_spd_apply_cnot', 3);
  _moonlab_spd_apply_cz = Module['_moonlab_spd_apply_cz'] = createExportWrapper('moonlab_spd_apply_cz', 3);
  _moonlab_spd_apply_pauli_rot = Module['_moonlab_spd_apply_pauli_rot'] = createExportWrapper('moonlab_spd_apply_pauli_rot', 4);
  _moonlab_spd_apply_depolarizing = Module['_moonlab_spd_apply_depolarizing'] = createExportWrapper('moonlab_spd_apply_depolarizing', 3);
  _moonlab_spd_apply_dephasing = Module['_moonlab_spd_apply_dephasing'] = createExportWrapper('moonlab_spd_apply_dephasing', 3);
  _moonlab_spd_apply_amplitude_damping = Module['_moonlab_spd_apply_amplitude_damping'] = createExportWrapper('moonlab_spd_apply_amplitude_damping', 3);
  _moonlab_spd_expect_zero = Module['_moonlab_spd_expect_zero'] = createExportWrapper('moonlab_spd_expect_zero', 1);
  _moonlab_spd_tfim_2d_quench = Module['_moonlab_spd_tfim_2d_quench'] = createExportWrapper('moonlab_spd_tfim_2d_quench', 12);
  _moonlab_fermion_operator = Module['_moonlab_fermion_operator'] = createExportWrapper('moonlab_fermion_operator', 4);
  _moonlab_fermion_build_hamiltonian = Module['_moonlab_fermion_build_hamiltonian'] = createExportWrapper('moonlab_fermion_build_hamiltonian', 6);
  _moonlab_fermion_taper_z2 = Module['_moonlab_fermion_taper_z2'] = createExportWrapper('moonlab_fermion_taper_z2', 4);
  _moonlab_eri_double_factorize = Module['_moonlab_eri_double_factorize'] = createExportWrapper('moonlab_eri_double_factorize', 4);
  _moonlab_eri_df_free = Module['_moonlab_eri_df_free'] = createExportWrapper('moonlab_eri_df_free', 1);
  _moonlab_eri_thc_compress = Module['_moonlab_eri_thc_compress'] = createExportWrapper('moonlab_eri_thc_compress', 4);
  _moonlab_eri_thc_free = Module['_moonlab_eri_thc_free'] = createExportWrapper('moonlab_eri_thc_free', 1);
  _moonlab_pec_decompose_depolarizing_1q = Module['_moonlab_pec_decompose_depolarizing_1q'] = createExportWrapper('moonlab_pec_decompose_depolarizing_1q', 2);
  _moonlab_pec_decompose_depolarizing_2q = Module['_moonlab_pec_decompose_depolarizing_2q'] = createExportWrapper('moonlab_pec_decompose_depolarizing_2q', 3);
  _moonlab_pec_circuit_overhead = Module['_moonlab_pec_circuit_overhead'] = createExportWrapper('moonlab_pec_circuit_overhead', 2);
  _moonlab_zne_richardson = Module['_moonlab_zne_richardson'] = createExportWrapper('moonlab_zne_richardson', 5);
  _moonlab_zne_exponential = Module['_moonlab_zne_exponential'] = createExportWrapper('moonlab_zne_exponential', 4);
  _moonlab_pea_amplified_rate = Module['_moonlab_pea_amplified_rate'] = createExportWrapper('moonlab_pea_amplified_rate', 2);
  _moonlab_tem_invert_depolarizing_spd = Module['_moonlab_tem_invert_depolarizing_spd'] = createExportWrapper('moonlab_tem_invert_depolarizing_spd', 4);
  _zne_extrapolate = Module['_zne_extrapolate'] = createExportWrapper('zne_extrapolate', 5);
  _pec_one_norm_cost = Module['_pec_one_norm_cost'] = createExportWrapper('pec_one_norm_cost', 1);
  _pec_sample_index = Module['_pec_sample_index'] = createExportWrapper('pec_sample_index', 3);
  _pec_aggregate = Module['_pec_aggregate'] = createExportWrapper('pec_aggregate', 5);
  _zne_mitigate = Module['_zne_mitigate'] = createExportWrapper('zne_mitigate', 6);
  _moonlab_tn_plan_contraction = Module['_moonlab_tn_plan_contraction'] = createExportWrapper('moonlab_tn_plan_contraction', 4);
  _moonlab_tn_plan_free = Module['_moonlab_tn_plan_free'] = createExportWrapper('moonlab_tn_plan_free', 1);
  _moonlab_mpdo_truncate_positive = Module['_moonlab_mpdo_truncate_positive'] = createExportWrapper('moonlab_mpdo_truncate_positive', 6);
  _moonlab_ipeps_create = Module['_moonlab_ipeps_create'] = createExportWrapper('moonlab_ipeps_create', 2);
  _moonlab_ipeps_free = Module['_moonlab_ipeps_free'] = createExportWrapper('moonlab_ipeps_free', 1);
  _moonlab_ipeps_set_product = Module['_moonlab_ipeps_set_product'] = createExportWrapper('moonlab_ipeps_set_product', 2);
  _moonlab_ipeps_simple_update_tfim = Module['_moonlab_ipeps_simple_update_tfim'] = createExportWrapper('moonlab_ipeps_simple_update_tfim', 5);
  _moonlab_ipeps_ctmrg_expect = Module['_moonlab_ipeps_ctmrg_expect'] = createExportWrapper('moonlab_ipeps_ctmrg_expect', 7);
  _moonlab_qtci_build = Module['_moonlab_qtci_build'] = createExportWrapper('moonlab_qtci_build', 7);
  _moonlab_qtci_free = Module['_moonlab_qtci_free'] = createExportWrapper('moonlab_qtci_free', 1);
  _moonlab_qtci_eval_index = Module['_moonlab_qtci_eval_index'] = createExportWrapper('moonlab_qtci_eval_index', 2);
  _moonlab_qtci_integrate = Module['_moonlab_qtci_integrate'] = createExportWrapper('moonlab_qtci_integrate', 1);
  _moonlab_lindblad_evolve = Module['_moonlab_lindblad_evolve'] = createExportWrapper('moonlab_lindblad_evolve', 8);
  _moonlab_mcwf_evolve = Module['_moonlab_mcwf_evolve'] = createExportWrapper('moonlab_mcwf_evolve', 10);
  _moonlab_heom_evolve = Module['_moonlab_heom_evolve'] = createExportWrapper('moonlab_heom_evolve', 11);
  _moonlab_tempo_spin_boson = Module['_moonlab_tempo_spin_boson'] = createExportWrapper('moonlab_tempo_spin_boson', 10);
  _moonlab_grape_eval_grad = Module['_moonlab_grape_eval_grad'] = createExportWrapper('moonlab_grape_eval_grad', 10);
  _moonlab_grape_optimize = Module['_moonlab_grape_optimize'] = createExportWrapper('moonlab_grape_optimize', 12);
  _moonlab_krotov_optimize = Module['_moonlab_krotov_optimize'] = createExportWrapper('moonlab_krotov_optimize', 12);
  _moonlab_qfi_density_matrix = Module['_moonlab_qfi_density_matrix'] = createExportWrapper('moonlab_qfi_density_matrix', 5);
  _moonlab_spin_squeezing_wineland = Module['_moonlab_spin_squeezing_wineland'] = createExportWrapper('moonlab_spin_squeezing_wineland', 3);
  _moonlab_nv_magnetometry_ramsey = Module['_moonlab_nv_magnetometry_ramsey'] = createExportWrapper('moonlab_nv_magnetometry_ramsey', 7);
  _moonlab_parity_from_dense = Module['_moonlab_parity_from_dense'] = createExportWrapper('moonlab_parity_from_dense', 3);
  _moonlab_parity_free = Module['_moonlab_parity_free'] = createExportWrapper('moonlab_parity_free', 1);
  _moonlab_parity_steane_7_1_3 = Module['_moonlab_parity_steane_7_1_3'] = createExportWrapper('moonlab_parity_steane_7_1_3', 0);
  _moonlab_parity_bivariate_bicycle_72_12_6 = Module['_moonlab_parity_bivariate_bicycle_72_12_6'] = createExportWrapper('moonlab_parity_bivariate_bicycle_72_12_6', 0);
  _moonlab_parity_syndrome = Module['_moonlab_parity_syndrome'] = createExportWrapper('moonlab_parity_syndrome', 3);
  _moonlab_qldpc_config_default = Module['_moonlab_qldpc_config_default'] = createExportWrapper('moonlab_qldpc_config_default', 1);
  _moonlab_qldpc_decode = Module['_moonlab_qldpc_decode'] = createExportWrapper('moonlab_qldpc_decode', 7);
  _moonlab_qldpc_decode_erasure = Module['_moonlab_qldpc_decode_erasure'] = createExportWrapper('moonlab_qldpc_decode_erasure', 5);
  _moonlab_magic_state_cultivation_estimate = Module['_moonlab_magic_state_cultivation_estimate'] = createExportWrapper('moonlab_magic_state_cultivation_estimate', 5);
  _moonlab_mwpm_decoder_new = Module['_moonlab_mwpm_decoder_new'] = createExportWrapper('moonlab_mwpm_decoder_new', 7);
  _moonlab_mwpm_decoder_free = Module['_moonlab_mwpm_decoder_free'] = createExportWrapper('moonlab_mwpm_decoder_free', 1);
  _moonlab_mwpm_decoder_new_sparse = Module['_moonlab_mwpm_decoder_new_sparse'] = createExportWrapper('moonlab_mwpm_decoder_new_sparse', 7);
  _moonlab_mwpm_decoder_new_correlated = Module['_moonlab_mwpm_decoder_new_correlated'] = createExportWrapper('moonlab_mwpm_decoder_new_correlated', 12);
  _moonlab_mwpm_decoder_new_sparse_correlated = Module['_moonlab_mwpm_decoder_new_sparse_correlated'] = createExportWrapper('moonlab_mwpm_decoder_new_sparse_correlated', 12);
  _moonlab_mwpm_decoder_set_weight_mode = Module['_moonlab_mwpm_decoder_set_weight_mode'] = createExportWrapper('moonlab_mwpm_decoder_set_weight_mode', 2);
  _moonlab_mwpm_decoder_weight_mode = Module['_moonlab_mwpm_decoder_weight_mode'] = createExportWrapper('moonlab_mwpm_decoder_weight_mode', 1);
  _moonlab_mwpm_decoder_num_edges = Module['_moonlab_mwpm_decoder_num_edges'] = createExportWrapper('moonlab_mwpm_decoder_num_edges', 1);
  _moonlab_mwpm_decode_batch_weights = Module['_moonlab_mwpm_decode_batch_weights'] = createExportWrapper('moonlab_mwpm_decode_batch_weights', 6);
  _moonlab_mwpm_decode_batch = Module['_moonlab_mwpm_decode_batch'] = createExportWrapper('moonlab_mwpm_decode_batch', 5);
  _moonlab_stim_circuit_parse = Module['_moonlab_stim_circuit_parse'] = createExportWrapper('moonlab_stim_circuit_parse', 2);
  _moonlab_stim_circuit_free = Module['_moonlab_stim_circuit_free'] = createExportWrapper('moonlab_stim_circuit_free', 1);
  _moonlab_stim_circuit_parse_file = Module['_moonlab_stim_circuit_parse_file'] = createExportWrapper('moonlab_stim_circuit_parse_file', 2);
  _moonlab_stim_circuit_num_qubits = Module['_moonlab_stim_circuit_num_qubits'] = createExportWrapper('moonlab_stim_circuit_num_qubits', 1);
  _moonlab_stim_circuit_num_measurements = Module['_moonlab_stim_circuit_num_measurements'] = createExportWrapper('moonlab_stim_circuit_num_measurements', 1);
  _moonlab_stim_circuit_num_detectors = Module['_moonlab_stim_circuit_num_detectors'] = createExportWrapper('moonlab_stim_circuit_num_detectors', 1);
  _moonlab_stim_circuit_num_observables = Module['_moonlab_stim_circuit_num_observables'] = createExportWrapper('moonlab_stim_circuit_num_observables', 1);
  _moonlab_stim_circuit_num_ticks = Module['_moonlab_stim_circuit_num_ticks'] = createExportWrapper('moonlab_stim_circuit_num_ticks', 1);
  _moonlab_stim_circuit_qubit_coords = Module['_moonlab_stim_circuit_qubit_coords'] = createExportWrapper('moonlab_stim_circuit_qubit_coords', 4);
  _moonlab_stim_circuit_detector_coords = Module['_moonlab_stim_circuit_detector_coords'] = createExportWrapper('moonlab_stim_circuit_detector_coords', 4);
  _moonlab_stim_circuit_num_ops = Module['_moonlab_stim_circuit_num_ops'] = createExportWrapper('moonlab_stim_circuit_num_ops', 1);
  _moonlab_stim_circuit_num_channel_args = Module['_moonlab_stim_circuit_num_channel_args'] = createExportWrapper('moonlab_stim_circuit_num_channel_args', 1);
  _moonlab_stim_circuit_lower = Module['_moonlab_stim_circuit_lower'] = createExportWrapper('moonlab_stim_circuit_lower', 6);
  _moonlab_stim_circuit_detector_csr = Module['_moonlab_stim_circuit_detector_csr'] = createExportWrapper('moonlab_stim_circuit_detector_csr', 5);
  _moonlab_stim_circuit_observable_csr = Module['_moonlab_stim_circuit_observable_csr'] = createExportWrapper('moonlab_stim_circuit_observable_csr', 5);
  _moonlab_stim_circuit_measurement_inversions = Module['_moonlab_stim_circuit_measurement_inversions'] = createExportWrapper('moonlab_stim_circuit_measurement_inversions', 3);
  _moonlab_stim_circuit_to_text = Module['_moonlab_stim_circuit_to_text'] = createExportWrapper('moonlab_stim_circuit_to_text', 2);
  _moonlab_stim_text_free = Module['_moonlab_stim_text_free'] = createExportWrapper('moonlab_stim_text_free', 1);
  _moonlab_stim_circuit_sample_measurements = Module['_moonlab_stim_circuit_sample_measurements'] = createExportWrapper('moonlab_stim_circuit_sample_measurements', 5);
  _moonlab_stim_circuit_sample_detectors = Module['_moonlab_stim_circuit_sample_detectors'] = createExportWrapper('moonlab_stim_circuit_sample_detectors', 6);
  _moonlab_dem_free = Module['_moonlab_dem_free'] = createExportWrapper('moonlab_dem_free', 1);
  _moonlab_dem_parse = Module['_moonlab_dem_parse'] = createExportWrapper('moonlab_dem_parse', 2);
  _moonlab_dem_parse_file = Module['_moonlab_dem_parse_file'] = createExportWrapper('moonlab_dem_parse_file', 2);
  _moonlab_dem_num_detectors = Module['_moonlab_dem_num_detectors'] = createExportWrapper('moonlab_dem_num_detectors', 1);
  _moonlab_dem_num_observables = Module['_moonlab_dem_num_observables'] = createExportWrapper('moonlab_dem_num_observables', 1);
  _moonlab_dem_num_edges = Module['_moonlab_dem_num_edges'] = createExportWrapper('moonlab_dem_num_edges', 1);
  _moonlab_dem_num_correlations = Module['_moonlab_dem_num_correlations'] = createExportWrapper('moonlab_dem_num_correlations', 1);
  _moonlab_dem_num_hyperedges = Module['_moonlab_dem_num_hyperedges'] = createExportWrapper('moonlab_dem_num_hyperedges', 1);
  _moonlab_dem_num_detectorless = Module['_moonlab_dem_num_detectorless'] = createExportWrapper('moonlab_dem_num_detectorless', 1);
  _moonlab_dem_edges = Module['_moonlab_dem_edges'] = createExportWrapper('moonlab_dem_edges', 7);
  _moonlab_dem_correlations = Module['_moonlab_dem_correlations'] = createExportWrapper('moonlab_dem_correlations', 5);
  _moonlab_dem_detector_coords = Module['_moonlab_dem_detector_coords'] = createExportWrapper('moonlab_dem_detector_coords', 4);
  _moonlab_dem_make_uf_decoder = Module['_moonlab_dem_make_uf_decoder'] = createExportWrapper('moonlab_dem_make_uf_decoder', 2);
  _moonlab_dem_to_text = Module['_moonlab_dem_to_text'] = createExportWrapper('moonlab_dem_to_text', 1);
  _moonlab_dem_text_from_edges = Module['_moonlab_dem_text_from_edges'] = createExportWrapper('moonlab_dem_text_from_edges', 12);
  _moonlab_ir_create = Module['_moonlab_ir_create'] = createExportWrapper('moonlab_ir_create', 2);
  _moonlab_ir_free = Module['_moonlab_ir_free'] = createExportWrapper('moonlab_ir_free', 1);
  _moonlab_ir_clone = Module['_moonlab_ir_clone'] = createExportWrapper('moonlab_ir_clone', 1);
  _moonlab_ir_append = Module['_moonlab_ir_append'] = createExportWrapper('moonlab_ir_append', 2);
  _moonlab_ir_parse_qasm3 = Module['_moonlab_ir_parse_qasm3'] = createExportWrapper('moonlab_ir_parse_qasm3', 1);
  _moonlab_ir_emit_qasm3 = Module['_moonlab_ir_emit_qasm3'] = createExportWrapper('moonlab_ir_emit_qasm3', 1);
  _moonlab_ir_emit_qir = Module['_moonlab_ir_emit_qir'] = createExportWrapper('moonlab_ir_emit_qir', 2);
  _moonlab_ir_optimize_zx = Module['_moonlab_ir_optimize_zx'] = createExportWrapper('moonlab_ir_optimize_zx', 2);
  _moonlab_ir_synthesize_rz_clifford_t = Module['_moonlab_ir_synthesize_rz_clifford_t'] = createExportWrapper('moonlab_ir_synthesize_rz_clifford_t', 5);
  _moonlab_ir_route_sabre = Module['_moonlab_ir_route_sabre'] = createExportWrapper('moonlab_ir_route_sabre', 4);
  _moonlab_ir_check_equivalence = Module['_moonlab_ir_check_equivalence'] = createExportWrapper('moonlab_ir_check_equivalence', 6);
  _moonlab_ir_execute_k0 = Module['_moonlab_ir_execute_k0'] = createExportWrapper('moonlab_ir_execute_k0', 4);
  _moonlab_qre_estimate_circuit = Module['_moonlab_qre_estimate_circuit'] = createExportWrapper('moonlab_qre_estimate_circuit', 5);
  _moonlab_cryptanalysis_estimate = Module['_moonlab_cryptanalysis_estimate'] = createExportWrapper('moonlab_cryptanalysis_estimate', 4);
  _sha3_update = Module['_sha3_update'] = createExportWrapper('sha3_update', 3);
  _sha3_256_init = Module['_sha3_256_init'] = createExportWrapper('sha3_256_init', 1);
  _sha3_512_init = Module['_sha3_512_init'] = createExportWrapper('sha3_512_init', 1);
  _sha3_final = Module['_sha3_final'] = createExportWrapper('sha3_final', 2);
  _sha3_256 = Module['_sha3_256'] = createExportWrapper('sha3_256', 3);
  _sha3_512 = Module['_sha3_512'] = createExportWrapper('sha3_512', 3);
  _sha3_224 = Module['_sha3_224'] = createExportWrapper('sha3_224', 3);
  _sha3_384 = Module['_sha3_384'] = createExportWrapper('sha3_384', 3);
  _shake128_init = Module['_shake128_init'] = createExportWrapper('shake128_init', 1);
  _shake256_init = Module['_shake256_init'] = createExportWrapper('shake256_init', 1);
  _shake_squeeze = Module['_shake_squeeze'] = createExportWrapper('shake_squeeze', 3);
  _shake128 = Module['_shake128'] = createExportWrapper('shake128', 4);
  _shake256 = Module['_shake256'] = createExportWrapper('shake256', 4);
  _aes256_init = Module['_aes256_init'] = createExportWrapper('aes256_init', 2);
  _aes256_encrypt_block = Module['_aes256_encrypt_block'] = createExportWrapper('aes256_encrypt_block', 3);
  _ctr_drbg_init = Module['_ctr_drbg_init'] = createExportWrapper('ctr_drbg_init', 2);
  _ctr_drbg_generate = Module['_ctr_drbg_generate'] = createExportWrapper('ctr_drbg_generate', 3);
  _moonlab_mlkem512_keygen = Module['_moonlab_mlkem512_keygen'] = createExportWrapper('moonlab_mlkem512_keygen', 4);
  _moonlab_mlkem512_encaps = Module['_moonlab_mlkem512_encaps'] = createExportWrapper('moonlab_mlkem512_encaps', 4);
  _moonlab_mlkem512_decaps = Module['_moonlab_mlkem512_decaps'] = createExportWrapper('moonlab_mlkem512_decaps', 3);
  _moonlab_mlkem768_keygen = Module['_moonlab_mlkem768_keygen'] = createExportWrapper('moonlab_mlkem768_keygen', 4);
  _moonlab_mlkem768_encaps = Module['_moonlab_mlkem768_encaps'] = createExportWrapper('moonlab_mlkem768_encaps', 4);
  _moonlab_mlkem768_decaps = Module['_moonlab_mlkem768_decaps'] = createExportWrapper('moonlab_mlkem768_decaps', 3);
  _moonlab_mlkem1024_keygen = Module['_moonlab_mlkem1024_keygen'] = createExportWrapper('moonlab_mlkem1024_keygen', 4);
  _moonlab_mlkem1024_encaps = Module['_moonlab_mlkem1024_encaps'] = createExportWrapper('moonlab_mlkem1024_encaps', 4);
  _moonlab_mlkem1024_decaps = Module['_moonlab_mlkem1024_decaps'] = createExportWrapper('moonlab_mlkem1024_decaps', 3);
  _moonlab_mlkem512_check_ek = Module['_moonlab_mlkem512_check_ek'] = createExportWrapper('moonlab_mlkem512_check_ek', 1);
  _moonlab_mlkem512_check_dk = Module['_moonlab_mlkem512_check_dk'] = createExportWrapper('moonlab_mlkem512_check_dk', 1);
  _moonlab_mlkem768_check_ek = Module['_moonlab_mlkem768_check_ek'] = createExportWrapper('moonlab_mlkem768_check_ek', 1);
  _moonlab_mlkem768_check_dk = Module['_moonlab_mlkem768_check_dk'] = createExportWrapper('moonlab_mlkem768_check_dk', 1);
  _moonlab_mlkem1024_check_ek = Module['_moonlab_mlkem1024_check_ek'] = createExportWrapper('moonlab_mlkem1024_check_ek', 1);
  _moonlab_mlkem1024_check_dk = Module['_moonlab_mlkem1024_check_dk'] = createExportWrapper('moonlab_mlkem1024_check_dk', 1);
  _moonlab_mlkem512_keygen_qrng = Module['_moonlab_mlkem512_keygen_qrng'] = createExportWrapper('moonlab_mlkem512_keygen_qrng', 2);
  _moonlab_qrng_bytes = Module['_moonlab_qrng_bytes'] = createExportWrapper('moonlab_qrng_bytes', 2);
  _moonlab_mlkem512_encaps_qrng = Module['_moonlab_mlkem512_encaps_qrng'] = createExportWrapper('moonlab_mlkem512_encaps_qrng', 3);
  _moonlab_mlkem768_keygen_qrng = Module['_moonlab_mlkem768_keygen_qrng'] = createExportWrapper('moonlab_mlkem768_keygen_qrng', 2);
  _moonlab_mlkem768_encaps_qrng = Module['_moonlab_mlkem768_encaps_qrng'] = createExportWrapper('moonlab_mlkem768_encaps_qrng', 3);
  _moonlab_mlkem1024_keygen_qrng = Module['_moonlab_mlkem1024_keygen_qrng'] = createExportWrapper('moonlab_mlkem1024_keygen_qrng', 2);
  _moonlab_mlkem1024_encaps_qrng = Module['_moonlab_mlkem1024_encaps_qrng'] = createExportWrapper('moonlab_mlkem1024_encaps_qrng', 3);
  _moonlab_mldsa_keygen = Module['_moonlab_mldsa_keygen'] = createExportWrapper('moonlab_mldsa_keygen', 4);
  _moonlab_mldsa_sign = Module['_moonlab_mldsa_sign'] = createExportWrapper('moonlab_mldsa_sign', 4);
  _moonlab_mldsa_verify = Module['_moonlab_mldsa_verify'] = createExportWrapper('moonlab_mldsa_verify', 4);
  _moonlab_slhdsa_keygen = Module['_moonlab_slhdsa_keygen'] = createExportWrapper('moonlab_slhdsa_keygen', 4);
  _moonlab_slhdsa_sign = Module['_moonlab_slhdsa_sign'] = createExportWrapper('moonlab_slhdsa_sign', 4);
  _moonlab_slhdsa_verify = Module['_moonlab_slhdsa_verify'] = createExportWrapper('moonlab_slhdsa_verify', 4);
  _moonlab_fndsa_keygen = Module['_moonlab_fndsa_keygen'] = createExportWrapper('moonlab_fndsa_keygen', 4);
  _moonlab_fndsa_sign = Module['_moonlab_fndsa_sign'] = createExportWrapper('moonlab_fndsa_sign', 4);
  _moonlab_fndsa_verify = Module['_moonlab_fndsa_verify'] = createExportWrapper('moonlab_fndsa_verify', 4);
  _moonlab_hqc_keygen = Module['_moonlab_hqc_keygen'] = createExportWrapper('moonlab_hqc_keygen', 4);
  _moonlab_hqc_encaps = Module['_moonlab_hqc_encaps'] = createExportWrapper('moonlab_hqc_encaps', 4);
  _moonlab_hqc_decaps = Module['_moonlab_hqc_decaps'] = createExportWrapper('moonlab_hqc_decaps', 3);
  _moonlab_eat_diqrng_certify = Module['_moonlab_eat_diqrng_certify'] = createExportWrapper('moonlab_eat_diqrng_certify', 5);
  _qrng_di_min_entropy_from_chsh = Module['_qrng_di_min_entropy_from_chsh'] = createExportWrapper('qrng_di_min_entropy_from_chsh', 1);
  _qrng_di_toeplitz_extract = Module['_qrng_di_toeplitz_extract'] = createExportWrapper('qrng_di_toeplitz_extract', 6);
  _qrng_di_raw_bytes_for_output = Module['_qrng_di_raw_bytes_for_output'] = createExportWrapper('qrng_di_raw_bytes_for_output', 3);
  _moonlab_chem_adapt_select_operator = Module['_moonlab_chem_adapt_select_operator'] = createExportWrapper('moonlab_chem_adapt_select_operator', 6);
  _moonlab_tcad_transmon_solve = Module['_moonlab_tcad_transmon_solve'] = createExportWrapper('moonlab_tcad_transmon_solve', 5);
  _moonlab_tcad_fluxonium_solve = Module['_moonlab_tcad_fluxonium_solve'] = createExportWrapper('moonlab_tcad_fluxonium_solve', 6);
  _moonlab_tcad_pyepr_extract = Module['_moonlab_tcad_pyepr_extract'] = createExportWrapper('moonlab_tcad_pyepr_extract', 8);
  _moonlab_tcad_tls_t1_budget = Module['_moonlab_tcad_tls_t1_budget'] = createExportWrapper('moonlab_tcad_tls_t1_budget', 11);
  _moonlab_tcad_fab_yield_mc = Module['_moonlab_tcad_fab_yield_mc'] = createExportWrapper('moonlab_tcad_fab_yield_mc', 8);
  _moonlab_tcad_sige_valley_splitting = Module['_moonlab_tcad_sige_valley_splitting'] = createExportWrapper('moonlab_tcad_sige_valley_splitting', 6);
  _moonlab_hw_rydberg_blockade = Module['_moonlab_hw_rydberg_blockade'] = createExportWrapper('moonlab_hw_rydberg_blockade', 5);
  _moonlab_hw_trapped_ion_ms_gate = Module['_moonlab_hw_trapped_ion_ms_gate'] = createExportWrapper('moonlab_hw_trapped_ion_ms_gate', 5);
  _moonlab_photonic_gkp_logical_error = Module['_moonlab_photonic_gkp_logical_error'] = createExportWrapper('moonlab_photonic_gkp_logical_error', 2);
  _moonlab_dmft_hubbard_bethe = Module['_moonlab_dmft_hubbard_bethe'] = createExportWrapper('moonlab_dmft_hubbard_bethe', 6);
  _moonlab_wannier90_parse_hr_dat = Module['_moonlab_wannier90_parse_hr_dat'] = createExportWrapper('moonlab_wannier90_parse_hr_dat', 1);
  _moonlab_wannier90_free = Module['_moonlab_wannier90_free'] = createExportWrapper('moonlab_wannier90_free', 1);
  _moonlab_materials_flatband_superfluid = Module['_moonlab_materials_flatband_superfluid'] = createExportWrapper('moonlab_materials_flatband_superfluid', 4);
  _moonlab_lgt_schwinger_exact = Module['_moonlab_lgt_schwinger_exact'] = createExportWrapper('moonlab_lgt_schwinger_exact', 5);
  _moonlab_lgt_sun_plaquette = Module['_moonlab_lgt_sun_plaquette'] = createExportWrapper('moonlab_lgt_sun_plaquette', 4);
  _moonlab_fcidump_parse = Module['_moonlab_fcidump_parse'] = createExportWrapper('moonlab_fcidump_parse', 1);
  _moonlab_fcidump_free = Module['_moonlab_fcidump_free'] = createExportWrapper('moonlab_fcidump_free', 1);
  _moonlab_chem_sqd_solve = Module['_moonlab_chem_sqd_solve'] = createExportWrapper('moonlab_chem_sqd_solve', 5);
  _moonlab_chem_skqd_solve = Module['_moonlab_chem_skqd_solve'] = createExportWrapper('moonlab_chem_skqd_solve', 4);
  _moonlab_chem_aimd_nuclear_force = Module['_moonlab_chem_aimd_nuclear_force'] = createExportWrapper('moonlab_chem_aimd_nuclear_force', 4);
  _moonlab_chem_vibronic_holstein = Module['_moonlab_chem_vibronic_holstein'] = createExportWrapper('moonlab_chem_vibronic_holstein', 8);
  _moonlab_qsvt_apply_hermitian = Module['_moonlab_qsvt_apply_hermitian'] = createExportWrapper('moonlab_qsvt_apply_hermitian', 5);
  _moonlab_pde_carleman_burgers_ode = Module['_moonlab_pde_carleman_burgers_ode'] = createExportWrapper('moonlab_pde_carleman_burgers_ode', 6);
  _moonlab_pde_schrodingerisation_heat_1d = Module['_moonlab_pde_schrodingerisation_heat_1d'] = createExportWrapper('moonlab_pde_schrodingerisation_heat_1d', 5);
  _moonlab_iqae_estimate = Module['_moonlab_iqae_estimate'] = createExportWrapper('moonlab_iqae_estimate', 5);
  _moonlab_shadows_collect_pauli = Module['_moonlab_shadows_collect_pauli'] = createExportWrapper('moonlab_shadows_collect_pauli', 5);
  _moonlab_shadows_predict_pauli = Module['_moonlab_shadows_predict_pauli'] = createExportWrapper('moonlab_shadows_predict_pauli', 5);
  _moonlab_gst_reconstruct_1q = Module['_moonlab_gst_reconstruct_1q'] = createExportWrapper('moonlab_gst_reconstruct_1q', 4);
  _moonlab_net_repeater_chain = Module['_moonlab_net_repeater_chain'] = createExportWrapper('moonlab_net_repeater_chain', 7);
  _moonlab_net_qkd_rates = Module['_moonlab_net_qkd_rates'] = createExportWrapper('moonlab_net_qkd_rates', 5);
  _moonlab_hep_neutrino_oscillations = Module['_moonlab_hep_neutrino_oscillations'] = createExportWrapper('moonlab_hep_neutrino_oscillations', 6);
  _moonlab_hep_syk_otoc = Module['_moonlab_hep_syk_otoc'] = createExportWrapper('moonlab_hep_syk_otoc', 6);
  _moonlab_bio_fmo_7site_transfer = Module['_moonlab_bio_fmo_7site_transfer'] = createExportWrapper('moonlab_bio_fmo_7site_transfer', 5);
  _moonlab_bio_quantum_battery = Module['_moonlab_bio_quantum_battery'] = createExportWrapper('moonlab_bio_quantum_battery', 4);
  _moonlab_ml_qnn_forward_backward_batch = Module['_moonlab_ml_qnn_forward_backward_batch'] = createExportWrapper('moonlab_ml_qnn_forward_backward_batch', 9);
  _moonlab_ml_qnn_hvp = Module['_moonlab_ml_qnn_hvp'] = createExportWrapper('moonlab_ml_qnn_hvp', 6);
  _moonlab_ml_tt_lora_compress = Module['_moonlab_ml_tt_lora_compress'] = createExportWrapper('moonlab_ml_tt_lora_compress', 7);
  _moonlab_ml_tt_lora_forward_backward = Module['_moonlab_ml_tt_lora_forward_backward'] = createExportWrapper('moonlab_ml_tt_lora_forward_backward', 12);
  _moonlab_ml_born_create = Module['_moonlab_ml_born_create'] = createExportWrapper('moonlab_ml_born_create', 3);
  _moonlab_ml_born_free = Module['_moonlab_ml_born_free'] = createExportWrapper('moonlab_ml_born_free', 1);
  _moonlab_ml_born_prob = Module['_moonlab_ml_born_prob'] = createExportWrapper('moonlab_ml_born_prob', 2);
  _moonlab_ml_born_sample = Module['_moonlab_ml_born_sample'] = createExportWrapper('moonlab_ml_born_sample', 4);
  _moonlab_ml_diagnose_trainability = Module['_moonlab_ml_diagnose_trainability'] = createExportWrapper('moonlab_ml_diagnose_trainability', 5);
  _moonlab_ml_projected_quantum_kernel = Module['_moonlab_ml_projected_quantum_kernel'] = createExportWrapper('moonlab_ml_projected_quantum_kernel', 7);
  _moonlab_ml_eqnn_forward = Module['_moonlab_ml_eqnn_forward'] = createExportWrapper('moonlab_ml_eqnn_forward', 5);
  _moonlab_ml_qrc_features = Module['_moonlab_ml_qrc_features'] = createExportWrapper('moonlab_ml_qrc_features', 6);
  _moonlab_ml_qbm_free_energy = Module['_moonlab_ml_qbm_free_energy'] = createExportWrapper('moonlab_ml_qbm_free_energy', 7);
  _shor_ecdlp_estimate = Module['_shor_ecdlp_estimate'] = createExportWrapper('shor_ecdlp_estimate', 2);
  _shor_ecdlp_ftqc_estimate = Module['_shor_ecdlp_ftqc_estimate'] = createExportWrapper('shor_ecdlp_ftqc_estimate', 3);
  _shor_ecdlp_params_secp256k1 = Module['_shor_ecdlp_params_secp256k1'] = createExportWrapper('shor_ecdlp_params_secp256k1', 1);
  _shor_ecdlp_params_p256 = Module['_shor_ecdlp_params_p256'] = createExportWrapper('shor_ecdlp_params_p256', 1);
  _shor_ecdlp_params_curve25519 = Module['_shor_ecdlp_params_curve25519'] = createExportWrapper('shor_ecdlp_params_curve25519', 1);
  _unitary_operator_create = Module['_unitary_operator_create'] = createExportWrapper('unitary_operator_create', 1);
  _unitary_operator_free = Module['_unitary_operator_free'] = createExportWrapper('unitary_operator_free', 1);
  _eigenstate_create = Module['_eigenstate_create'] = createExportWrapper('eigenstate_create', 1);
  _eigenstate_free = Module['_eigenstate_free'] = createExportWrapper('eigenstate_free', 1);
  _qpe_apply_controlled_unitary_power = Module['_qpe_apply_controlled_unitary_power'] = createExportWrapper('qpe_apply_controlled_unitary_power', 5);
  _qpe_bitstring_to_phase = Module['_qpe_bitstring_to_phase'] = createExportWrapper('qpe_bitstring_to_phase', 2);
  _qpe_create_phase_gate = Module['_qpe_create_phase_gate'] = createExportWrapper('qpe_create_phase_gate', 1);
  _qpe_create_t_gate = Module['_qpe_create_t_gate'] = createExportWrapper('qpe_create_t_gate', 0);
  _qpe_create_rz_gate = Module['_qpe_create_rz_gate'] = createExportWrapper('qpe_create_rz_gate', 1);
  _jw_operator_free = Module['_jw_operator_free'] = createExportWrapper('jw_operator_free', 1);
  _pauli_string_free = Module['_pauli_string_free'] = createExportWrapper('pauli_string_free', 1);
  _molecular_hamiltonian_create = Module['_molecular_hamiltonian_create'] = createExportWrapper('molecular_hamiltonian_create', 3);
  _molecular_hamiltonian_add_h1 = Module['_molecular_hamiltonian_add_h1'] = createExportWrapper('molecular_hamiltonian_add_h1', 4);
  _molecular_hamiltonian_add_h2 = Module['_molecular_hamiltonian_add_h2'] = createExportWrapper('molecular_hamiltonian_add_h2', 6);
  _molecular_to_qubit_hamiltonian = Module['_molecular_to_qubit_hamiltonian'] = createExportWrapper('molecular_to_qubit_hamiltonian', 1);
  _molecular_hamiltonian_free = Module['_molecular_hamiltonian_free'] = createExportWrapper('molecular_hamiltonian_free', 1);
  _qubit_hamiltonian_free = Module['_qubit_hamiltonian_free'] = createExportWrapper('qubit_hamiltonian_free', 1);
  _qubit_hamiltonian_expectation = Module['_qubit_hamiltonian_expectation'] = createExportWrapper('qubit_hamiltonian_expectation', 2);
  _uccsd_config_create = Module['_uccsd_config_create'] = createExportWrapper('uccsd_config_create', 2);
  _uccsd_config_free = Module['_uccsd_config_free'] = createExportWrapper('uccsd_config_free', 1);
  _uccsd_apply_single = Module['_uccsd_apply_single'] = createExportWrapper('uccsd_apply_single', 5);
  _uccsd_apply_double = Module['_uccsd_apply_double'] = createExportWrapper('uccsd_apply_double', 7);
  _uccsd_apply = Module['_uccsd_apply'] = createExportWrapper('uccsd_apply', 2);
  _hartree_fock_state = Module['_hartree_fock_state'] = createExportWrapper('hartree_fock_state', 3);
  _molecule_create = Module['_molecule_create'] = createExportWrapper('molecule_create', 4);
  _molecule_free = Module['_molecule_free'] = createExportWrapper('molecule_free', 1);
  _molecule_nuclear_repulsion = Module['_molecule_nuclear_repulsion'] = createExportWrapper('molecule_nuclear_repulsion', 1);
  _molecule_h2 = Module['_molecule_h2'] = createExportWrapper('molecule_h2', 1);
  _molecule_lih = Module['_molecule_lih'] = createExportWrapper('molecule_lih', 1);
  _molecule_h2o = Module['_molecule_h2o'] = createExportWrapper('molecule_h2o', 2);
  _chern_qwz_create = Module['_chern_qwz_create'] = createExportWrapper('chern_qwz_create', 2);
  _chern_system_free = Module['_chern_system_free'] = createExportWrapper('chern_system_free', 1);
  _chern_build_projector = Module['_chern_build_projector'] = createExportWrapper('chern_build_projector', 1);
  _chern_local_marker = Module['_chern_local_marker'] = createExportWrapper('chern_local_marker', 3);
  _chern_bulk_sum = Module['_chern_bulk_sum'] = createExportWrapper('chern_bulk_sum', 3);
  _chern_kpm_create = Module['_chern_kpm_create'] = createExportWrapper('chern_kpm_create', 3);
  _chern_kpm_free = Module['_chern_kpm_free'] = createExportWrapper('chern_kpm_free', 1);
  _chern_kpm_set_modulation = Module['_chern_kpm_set_modulation'] = createExportWrapper('chern_kpm_set_modulation', 3);
  _chern_kpm_cn_modulation = Module['_chern_kpm_cn_modulation'] = createExportWrapper('chern_kpm_cn_modulation', 4);
  _chern_kpm_local_marker = Module['_chern_kpm_local_marker'] = createExportWrapper('chern_kpm_local_marker', 3);
  _chern_kpm_bulk_sum = Module['_chern_kpm_bulk_sum'] = createExportWrapper('chern_kpm_bulk_sum', 3);
  _chern_kpm_bulk_map = Module['_chern_kpm_bulk_map'] = createExportWrapper('chern_kpm_bulk_map', 4);
  _chern_fhs_two_band = Module['_chern_fhs_two_band'] = createExportWrapper('chern_fhs_two_band', 5);
  _chern_fhs_qwz = Module['_chern_fhs_qwz'] = createExportWrapper('chern_fhs_qwz', 4);
  _mpo_kpm_jackson_weights = Module['_mpo_kpm_jackson_weights'] = createExportWrapper('mpo_kpm_jackson_weights', 2);
  _mpo_kpm_sign_coefficients = Module['_mpo_kpm_sign_coefficients'] = createExportWrapper('mpo_kpm_sign_coefficients', 2);
  _mpo_kpm_mpo_to_tn_mpo = Module['_mpo_kpm_mpo_to_tn_mpo'] = createExportWrapper('mpo_kpm_mpo_to_tn_mpo', 1);
  _mpo_kpm_chebyshev_moments = Module['_mpo_kpm_chebyshev_moments'] = createExportWrapper('mpo_kpm_chebyshev_moments', 5);
  _mpo_kpm_apply_sign = Module['_mpo_kpm_apply_sign'] = createExportWrapper('mpo_kpm_apply_sign', 3);
  _mpo_kpm_apply_projector = Module['_mpo_kpm_apply_projector'] = createExportWrapper('mpo_kpm_apply_projector', 3);
  _mpo_kpm_diagonal_sum_mpo = Module['_mpo_kpm_diagonal_sum_mpo'] = createExportWrapper('mpo_kpm_diagonal_sum_mpo', 3);
  _mpo_kpm_apply_mpo = Module['_mpo_kpm_apply_mpo'] = createExportWrapper('mpo_kpm_apply_mpo', 3);
  _mpo_kpm_identity_mpo = Module['_mpo_kpm_identity_mpo'] = createExportWrapper('mpo_kpm_identity_mpo', 1);
  _mpo_kpm_mpo_multiply = Module['_mpo_kpm_mpo_multiply'] = createExportWrapper('mpo_kpm_mpo_multiply', 3);
  _mpo_kpm_sign_mpo = Module['_mpo_kpm_sign_mpo'] = createExportWrapper('mpo_kpm_sign_mpo', 2);
  _mpo_kpm_projector_mpo = Module['_mpo_kpm_projector_mpo'] = createExportWrapper('mpo_kpm_projector_mpo', 2);
  _mpo_kpm_mpo_from_dense = Module['_mpo_kpm_mpo_from_dense'] = createExportWrapper('mpo_kpm_mpo_from_dense', 3);
  _sp800_22_monobit = Module['_sp800_22_monobit'] = createExportWrapper('sp800_22_monobit', 2);
  _sp800_22_block_frequency = Module['_sp800_22_block_frequency'] = createExportWrapper('sp800_22_block_frequency', 3);
  _sp800_22_runs = Module['_sp800_22_runs'] = createExportWrapper('sp800_22_runs', 2);
  _sp800_22_longest_run = Module['_sp800_22_longest_run'] = createExportWrapper('sp800_22_longest_run', 2);
  _sp800_22_rank = Module['_sp800_22_rank'] = createExportWrapper('sp800_22_rank', 2);
  _sp800_22_dft = Module['_sp800_22_dft'] = createExportWrapper('sp800_22_dft', 2);
  _sp800_22_non_overlapping_template = Module['_sp800_22_non_overlapping_template'] = createExportWrapper('sp800_22_non_overlapping_template', 2);
  _sp800_22_overlapping_template = Module['_sp800_22_overlapping_template'] = createExportWrapper('sp800_22_overlapping_template', 2);
  _sp800_22_universal = Module['_sp800_22_universal'] = createExportWrapper('sp800_22_universal', 2);
  _sp800_22_linear_complexity = Module['_sp800_22_linear_complexity'] = createExportWrapper('sp800_22_linear_complexity', 3);
  _sp800_22_serial = Module['_sp800_22_serial'] = createExportWrapper('sp800_22_serial', 3);
  _sp800_22_approximate_entropy = Module['_sp800_22_approximate_entropy'] = createExportWrapper('sp800_22_approximate_entropy', 3);
  _sp800_22_cusum_forward = Module['_sp800_22_cusum_forward'] = createExportWrapper('sp800_22_cusum_forward', 2);
  _sp800_22_cusum_reverse = Module['_sp800_22_cusum_reverse'] = createExportWrapper('sp800_22_cusum_reverse', 2);
  _sp800_22_random_excursions = Module['_sp800_22_random_excursions'] = createExportWrapper('sp800_22_random_excursions', 2);
  _sp800_22_random_excursions_variant = Module['_sp800_22_random_excursions_variant'] = createExportWrapper('sp800_22_random_excursions_variant', 2);
  _sp800_22_run_all = Module['_sp800_22_run_all'] = createExportWrapper('sp800_22_run_all', 3);
  _quantum_volume_run = Module['_quantum_volume_run'] = createExportWrapper('quantum_volume_run', 4);
  _moonlab_wasm_qrng_probe_os_entropy = Module['_moonlab_wasm_qrng_probe_os_entropy'] = createExportWrapper('moonlab_wasm_qrng_probe_os_entropy', 3);
  _moonlab_wasm_aligned_alloc = Module['_moonlab_wasm_aligned_alloc'] = createExportWrapper('moonlab_wasm_aligned_alloc', 2);
  _moonlab_wasm_aligned_free = Module['_moonlab_wasm_aligned_free'] = createExportWrapper('moonlab_wasm_aligned_free', 2);
  _moonlab_wasm_is_aligned = Module['_moonlab_wasm_is_aligned'] = createExportWrapper('moonlab_wasm_is_aligned', 2);
  _moonlab_wasm_nd_apply_1q = Module['_moonlab_wasm_nd_apply_1q'] = createExportWrapper('moonlab_wasm_nd_apply_1q', 10);
  _moonlab_wasm_pauli_sum_add = Module['_moonlab_wasm_pauli_sum_add'] = createExportWrapper('moonlab_wasm_pauli_sum_add', 4);
  _moonlab_wasm_pauli_sum_get = Module['_moonlab_wasm_pauli_sum_get'] = createExportWrapper('moonlab_wasm_pauli_sum_get', 4);
  _moonlab_wasm_pauli_sum_scale = Module['_moonlab_wasm_pauli_sum_scale'] = createExportWrapper('moonlab_wasm_pauli_sum_scale', 3);
  _moonlab_wasm_photonic_permanent_ryser = Module['_moonlab_wasm_photonic_permanent_ryser'] = createExportWrapper('moonlab_wasm_photonic_permanent_ryser', 4);
  _moonlab_wasm_qsp_eval_wx = Module['_moonlab_wasm_qsp_eval_wx'] = createExportWrapper('moonlab_wasm_qsp_eval_wx', 5);
  _moonlab_wasm_quantum_state_get_amplitude = Module['_moonlab_wasm_quantum_state_get_amplitude'] = createExportWrapper('moonlab_wasm_quantum_state_get_amplitude', 4);
  _moonlab_wasm_mpo_kpm_mps_combine = Module['_moonlab_wasm_mpo_kpm_mps_combine'] = createExportWrapper('moonlab_wasm_mpo_kpm_mps_combine', 6);
  _moonlab_wasm_mpo_kpm_sign_matrix_element = Module['_moonlab_wasm_mpo_kpm_sign_matrix_element'] = createExportWrapper('moonlab_wasm_mpo_kpm_sign_matrix_element', 6);
  _moonlab_wasm_mpo_kpm_projector_matrix_element = Module['_moonlab_wasm_mpo_kpm_projector_matrix_element'] = createExportWrapper('moonlab_wasm_mpo_kpm_projector_matrix_element', 6);
  _moonlab_wasm_mpo_kpm_mpo_combine = Module['_moonlab_wasm_mpo_kpm_mpo_combine'] = createExportWrapper('moonlab_wasm_mpo_kpm_mpo_combine', 7);
  _moonlab_wasm_mpo_kpm_params_default = Module['_moonlab_wasm_mpo_kpm_params_default'] = createExportWrapper('moonlab_wasm_mpo_kpm_params_default', 1);
  _moonlab_wasm_qpe_estimate_phase = Module['_moonlab_wasm_qpe_estimate_phase'] = createExportWrapper('moonlab_wasm_qpe_estimate_phase', 10);
  _moonlab_wasm_jw_transform_single = Module['_moonlab_wasm_jw_transform_single'] = createExportWrapper('moonlab_wasm_jw_transform_single', 3);
  _moonlab_wasm_jw_transform_product = Module['_moonlab_wasm_jw_transform_product'] = createExportWrapper('moonlab_wasm_jw_transform_product', 4);
  _moonlab_wasm_jw_operator_free = Module['_moonlab_wasm_jw_operator_free'] = createExportWrapper('moonlab_wasm_jw_operator_free', 1);
  _moonlab_wasm_sizeof_runtime_capabilities_v1 = Module['_moonlab_wasm_sizeof_runtime_capabilities_v1'] = createExportWrapper('moonlab_wasm_sizeof_runtime_capabilities_v1', 0);
  _moonlab_wasm_sizeof_bitvec = Module['_moonlab_wasm_sizeof_bitvec'] = createExportWrapper('moonlab_wasm_sizeof_bitvec', 0);
  _moonlab_wasm_sizeof_nd_config = Module['_moonlab_wasm_sizeof_nd_config'] = createExportWrapper('moonlab_wasm_sizeof_nd_config', 0);
  _moonlab_wasm_sizeof_nd_telemetry = Module['_moonlab_wasm_sizeof_nd_telemetry'] = createExportWrapper('moonlab_wasm_sizeof_nd_telemetry', 0);
  _moonlab_wasm_sizeof_pauli_str = Module['_moonlab_wasm_sizeof_pauli_str'] = createExportWrapper('moonlab_wasm_sizeof_pauli_str', 0);
  _moonlab_wasm_sizeof_pauli_term = Module['_moonlab_wasm_sizeof_pauli_term'] = createExportWrapper('moonlab_wasm_sizeof_pauli_term', 0);
  _moonlab_wasm_sizeof_spd_config = Module['_moonlab_wasm_sizeof_spd_config'] = createExportWrapper('moonlab_wasm_sizeof_spd_config', 0);
  _moonlab_wasm_sizeof_eri_df = Module['_moonlab_wasm_sizeof_eri_df'] = createExportWrapper('moonlab_wasm_sizeof_eri_df', 0);
  _moonlab_wasm_sizeof_eri_thc = Module['_moonlab_wasm_sizeof_eri_thc'] = createExportWrapper('moonlab_wasm_sizeof_eri_thc', 0);
  _moonlab_wasm_sizeof_pec_1q_qpd = Module['_moonlab_wasm_sizeof_pec_1q_qpd'] = createExportWrapper('moonlab_wasm_sizeof_pec_1q_qpd', 0);
  _moonlab_wasm_sizeof_tn_hypergraph = Module['_moonlab_wasm_sizeof_tn_hypergraph'] = createExportWrapper('moonlab_wasm_sizeof_tn_hypergraph', 0);
  _moonlab_wasm_sizeof_tn_pair = Module['_moonlab_wasm_sizeof_tn_pair'] = createExportWrapper('moonlab_wasm_sizeof_tn_pair', 0);
  _moonlab_wasm_sizeof_tn_plan = Module['_moonlab_wasm_sizeof_tn_plan'] = createExportWrapper('moonlab_wasm_sizeof_tn_plan', 0);
  _moonlab_wasm_sizeof_mpdo_trunc_result = Module['_moonlab_wasm_sizeof_mpdo_trunc_result'] = createExportWrapper('moonlab_wasm_sizeof_mpdo_trunc_result', 0);
  _moonlab_wasm_sizeof_grape_result = Module['_moonlab_wasm_sizeof_grape_result'] = createExportWrapper('moonlab_wasm_sizeof_grape_result', 0);
  _moonlab_wasm_sizeof_nv_sensitivity = Module['_moonlab_wasm_sizeof_nv_sensitivity'] = createExportWrapper('moonlab_wasm_sizeof_nv_sensitivity', 0);
  _moonlab_wasm_sizeof_qldpc_decode_config = Module['_moonlab_wasm_sizeof_qldpc_decode_config'] = createExportWrapper('moonlab_wasm_sizeof_qldpc_decode_config', 0);
  _moonlab_wasm_sizeof_qldpc_decode_result = Module['_moonlab_wasm_sizeof_qldpc_decode_result'] = createExportWrapper('moonlab_wasm_sizeof_qldpc_decode_result', 0);
  _moonlab_wasm_sizeof_cultivation_result = Module['_moonlab_wasm_sizeof_cultivation_result'] = createExportWrapper('moonlab_wasm_sizeof_cultivation_result', 0);
  _moonlab_wasm_sizeof_stim_error = Module['_moonlab_wasm_sizeof_stim_error'] = createExportWrapper('moonlab_wasm_sizeof_stim_error', 0);
  _moonlab_wasm_sizeof_ir_op = Module['_moonlab_wasm_sizeof_ir_op'] = createExportWrapper('moonlab_wasm_sizeof_ir_op', 0);
  _moonlab_wasm_sizeof_opt_stats = Module['_moonlab_wasm_sizeof_opt_stats'] = createExportWrapper('moonlab_wasm_sizeof_opt_stats', 0);
  _moonlab_wasm_sizeof_rz_synth_result = Module['_moonlab_wasm_sizeof_rz_synth_result'] = createExportWrapper('moonlab_wasm_sizeof_rz_synth_result', 0);
  _moonlab_wasm_sizeof_coupling_map = Module['_moonlab_wasm_sizeof_coupling_map'] = createExportWrapper('moonlab_wasm_sizeof_coupling_map', 0);
  _moonlab_wasm_sizeof_sabre_result = Module['_moonlab_wasm_sizeof_sabre_result'] = createExportWrapper('moonlab_wasm_sizeof_sabre_result', 0);
  _moonlab_wasm_sizeof_ftqc_resource_est = Module['_moonlab_wasm_sizeof_ftqc_resource_est'] = createExportWrapper('moonlab_wasm_sizeof_ftqc_resource_est', 0);
  _moonlab_wasm_sizeof_cryptanalysis_report = Module['_moonlab_wasm_sizeof_cryptanalysis_report'] = createExportWrapper('moonlab_wasm_sizeof_cryptanalysis_report', 0);
  _moonlab_wasm_sizeof_mldsa_pk = Module['_moonlab_wasm_sizeof_mldsa_pk'] = createExportWrapper('moonlab_wasm_sizeof_mldsa_pk', 0);
  _moonlab_wasm_sizeof_mldsa_sk = Module['_moonlab_wasm_sizeof_mldsa_sk'] = createExportWrapper('moonlab_wasm_sizeof_mldsa_sk', 0);
  _moonlab_wasm_sizeof_mldsa_sig = Module['_moonlab_wasm_sizeof_mldsa_sig'] = createExportWrapper('moonlab_wasm_sizeof_mldsa_sig', 0);
  _moonlab_wasm_sizeof_slhdsa_pk = Module['_moonlab_wasm_sizeof_slhdsa_pk'] = createExportWrapper('moonlab_wasm_sizeof_slhdsa_pk', 0);
  _moonlab_wasm_sizeof_slhdsa_sk = Module['_moonlab_wasm_sizeof_slhdsa_sk'] = createExportWrapper('moonlab_wasm_sizeof_slhdsa_sk', 0);
  _moonlab_wasm_sizeof_slhdsa_sig = Module['_moonlab_wasm_sizeof_slhdsa_sig'] = createExportWrapper('moonlab_wasm_sizeof_slhdsa_sig', 0);
  _moonlab_wasm_sizeof_fndsa_pk = Module['_moonlab_wasm_sizeof_fndsa_pk'] = createExportWrapper('moonlab_wasm_sizeof_fndsa_pk', 0);
  _moonlab_wasm_sizeof_fndsa_sk = Module['_moonlab_wasm_sizeof_fndsa_sk'] = createExportWrapper('moonlab_wasm_sizeof_fndsa_sk', 0);
  _moonlab_wasm_sizeof_fndsa_sig = Module['_moonlab_wasm_sizeof_fndsa_sig'] = createExportWrapper('moonlab_wasm_sizeof_fndsa_sig', 0);
  _moonlab_wasm_sizeof_hqc_pk = Module['_moonlab_wasm_sizeof_hqc_pk'] = createExportWrapper('moonlab_wasm_sizeof_hqc_pk', 0);
  _moonlab_wasm_sizeof_hqc_sk = Module['_moonlab_wasm_sizeof_hqc_sk'] = createExportWrapper('moonlab_wasm_sizeof_hqc_sk', 0);
  _moonlab_wasm_sizeof_hqc_ct = Module['_moonlab_wasm_sizeof_hqc_ct'] = createExportWrapper('moonlab_wasm_sizeof_hqc_ct', 0);
  _moonlab_wasm_sizeof_eat_diqrng_report = Module['_moonlab_wasm_sizeof_eat_diqrng_report'] = createExportWrapper('moonlab_wasm_sizeof_eat_diqrng_report', 0);
  _moonlab_wasm_sizeof_transmon_spectrum = Module['_moonlab_wasm_sizeof_transmon_spectrum'] = createExportWrapper('moonlab_wasm_sizeof_transmon_spectrum', 0);
  _moonlab_wasm_sizeof_fluxonium_spectrum = Module['_moonlab_wasm_sizeof_fluxonium_spectrum'] = createExportWrapper('moonlab_wasm_sizeof_fluxonium_spectrum', 0);
  _moonlab_wasm_sizeof_epr_result = Module['_moonlab_wasm_sizeof_epr_result'] = createExportWrapper('moonlab_wasm_sizeof_epr_result', 0);
  _moonlab_wasm_sizeof_tls_t1_budget = Module['_moonlab_wasm_sizeof_tls_t1_budget'] = createExportWrapper('moonlab_wasm_sizeof_tls_t1_budget', 0);
  _moonlab_wasm_sizeof_fab_yield_result = Module['_moonlab_wasm_sizeof_fab_yield_result'] = createExportWrapper('moonlab_wasm_sizeof_fab_yield_result', 0);
  _moonlab_wasm_sizeof_sige_valley_result = Module['_moonlab_wasm_sizeof_sige_valley_result'] = createExportWrapper('moonlab_wasm_sizeof_sige_valley_result', 0);
  _moonlab_wasm_sizeof_rydberg_result = Module['_moonlab_wasm_sizeof_rydberg_result'] = createExportWrapper('moonlab_wasm_sizeof_rydberg_result', 0);
  _moonlab_wasm_sizeof_trapped_ion_result = Module['_moonlab_wasm_sizeof_trapped_ion_result'] = createExportWrapper('moonlab_wasm_sizeof_trapped_ion_result', 0);
  _moonlab_wasm_sizeof_dmft_result = Module['_moonlab_wasm_sizeof_dmft_result'] = createExportWrapper('moonlab_wasm_sizeof_dmft_result', 0);
  _moonlab_wasm_sizeof_flatband_geom_result = Module['_moonlab_wasm_sizeof_flatband_geom_result'] = createExportWrapper('moonlab_wasm_sizeof_flatband_geom_result', 0);
  _moonlab_wasm_sizeof_schwinger_result = Module['_moonlab_wasm_sizeof_schwinger_result'] = createExportWrapper('moonlab_wasm_sizeof_schwinger_result', 0);
  _moonlab_wasm_sizeof_fcidump = Module['_moonlab_wasm_sizeof_fcidump'] = createExportWrapper('moonlab_wasm_sizeof_fcidump', 0);
  _moonlab_wasm_sizeof_sqd_result = Module['_moonlab_wasm_sizeof_sqd_result'] = createExportWrapper('moonlab_wasm_sizeof_sqd_result', 0);
  _moonlab_wasm_sizeof_adapt_select = Module['_moonlab_wasm_sizeof_adapt_select'] = createExportWrapper('moonlab_wasm_sizeof_adapt_select', 0);
  _moonlab_wasm_sizeof_vibronic_result = Module['_moonlab_wasm_sizeof_vibronic_result'] = createExportWrapper('moonlab_wasm_sizeof_vibronic_result', 0);
  _moonlab_wasm_sizeof_carleman_result = Module['_moonlab_wasm_sizeof_carleman_result'] = createExportWrapper('moonlab_wasm_sizeof_carleman_result', 0);
  _moonlab_wasm_sizeof_iqae_result = Module['_moonlab_wasm_sizeof_iqae_result'] = createExportWrapper('moonlab_wasm_sizeof_iqae_result', 0);
  _moonlab_wasm_sizeof_pauli_shadow_sample = Module['_moonlab_wasm_sizeof_pauli_shadow_sample'] = createExportWrapper('moonlab_wasm_sizeof_pauli_shadow_sample', 0);
  _moonlab_wasm_sizeof_gst_result = Module['_moonlab_wasm_sizeof_gst_result'] = createExportWrapper('moonlab_wasm_sizeof_gst_result', 0);
  _moonlab_wasm_sizeof_repeater_result = Module['_moonlab_wasm_sizeof_repeater_result'] = createExportWrapper('moonlab_wasm_sizeof_repeater_result', 0);
  _moonlab_wasm_sizeof_qkd_rates = Module['_moonlab_wasm_sizeof_qkd_rates'] = createExportWrapper('moonlab_wasm_sizeof_qkd_rates', 0);
  _moonlab_wasm_sizeof_neutrino_result = Module['_moonlab_wasm_sizeof_neutrino_result'] = createExportWrapper('moonlab_wasm_sizeof_neutrino_result', 0);
  _moonlab_wasm_sizeof_otoc_result = Module['_moonlab_wasm_sizeof_otoc_result'] = createExportWrapper('moonlab_wasm_sizeof_otoc_result', 0);
  _moonlab_wasm_sizeof_fmo_result = Module['_moonlab_wasm_sizeof_fmo_result'] = createExportWrapper('moonlab_wasm_sizeof_fmo_result', 0);
  _moonlab_wasm_sizeof_battery_result = Module['_moonlab_wasm_sizeof_battery_result'] = createExportWrapper('moonlab_wasm_sizeof_battery_result', 0);
  _moonlab_wasm_sizeof_trainability_report = Module['_moonlab_wasm_sizeof_trainability_report'] = createExportWrapper('moonlab_wasm_sizeof_trainability_report', 0);
  _moonlab_wasm_sizeof_shor_ecdlp_params = Module['_moonlab_wasm_sizeof_shor_ecdlp_params'] = createExportWrapper('moonlab_wasm_sizeof_shor_ecdlp_params', 0);
  _moonlab_wasm_sizeof_shor_ecdlp_resources = Module['_moonlab_wasm_sizeof_shor_ecdlp_resources'] = createExportWrapper('moonlab_wasm_sizeof_shor_ecdlp_resources', 0);
  _moonlab_wasm_sizeof_shor_ecdlp_ftqc_params = Module['_moonlab_wasm_sizeof_shor_ecdlp_ftqc_params'] = createExportWrapper('moonlab_wasm_sizeof_shor_ecdlp_ftqc_params', 0);
  _moonlab_wasm_sizeof_shor_ecdlp_ftqc_resources = Module['_moonlab_wasm_sizeof_shor_ecdlp_ftqc_resources'] = createExportWrapper('moonlab_wasm_sizeof_shor_ecdlp_ftqc_resources', 0);
  _moonlab_wasm_sizeof_mpo_kpm_params = Module['_moonlab_wasm_sizeof_mpo_kpm_params'] = createExportWrapper('moonlab_wasm_sizeof_mpo_kpm_params', 0);
  _moonlab_wasm_sizeof_qv_result = Module['_moonlab_wasm_sizeof_qv_result'] = createExportWrapper('moonlab_wasm_sizeof_qv_result', 0);
  _moonlab_wasm_nd_config_init = Module['_moonlab_wasm_nd_config_init'] = createExportWrapper('moonlab_wasm_nd_config_init', 9);
  _moonlab_wasm_nd_telemetry_read = Module['_moonlab_wasm_nd_telemetry_read'] = createExportWrapper('moonlab_wasm_nd_telemetry_read', 9);
  _moonlab_wasm_pauli_sum_info = Module['_moonlab_wasm_pauli_sum_info'] = createExportWrapper('moonlab_wasm_pauli_sum_info', 4);
  _moonlab_wasm_eri_df_read = Module['_moonlab_wasm_eri_df_read'] = createExportWrapper('moonlab_wasm_eri_df_read', 7);
  _moonlab_wasm_eri_thc_read = Module['_moonlab_wasm_eri_thc_read'] = createExportWrapper('moonlab_wasm_eri_thc_read', 6);
  _moonlab_wasm_tn_hypergraph_init = Module['_moonlab_wasm_tn_hypergraph_init'] = createExportWrapper('moonlab_wasm_tn_hypergraph_init', 6);
  _moonlab_wasm_tn_hypergraph_set_tensor = Module['_moonlab_wasm_tn_hypergraph_set_tensor'] = createExportWrapper('moonlab_wasm_tn_hypergraph_set_tensor', 4);
  _moonlab_wasm_tn_plan_read = Module['_moonlab_wasm_tn_plan_read'] = createExportWrapper('moonlab_wasm_tn_plan_read', 8);
  _moonlab_wasm_qtci_read = Module['_moonlab_wasm_qtci_read'] = createExportWrapper('moonlab_wasm_qtci_read', 7);
  _moonlab_wasm_ipeps_read = Module['_moonlab_wasm_ipeps_read'] = createExportWrapper('moonlab_wasm_ipeps_read', 3);
  _moonlab_wasm_qldpc_decode_simple = Module['_moonlab_wasm_qldpc_decode_simple'] = createExportWrapper('moonlab_wasm_qldpc_decode_simple', 16);
  _moonlab_wasm_qldpc_decode_erasure_simple = Module['_moonlab_wasm_qldpc_decode_erasure_simple'] = createExportWrapper('moonlab_wasm_qldpc_decode_erasure_simple', 8);
  _moonlab_wasm_parity_info = Module['_moonlab_wasm_parity_info'] = createExportWrapper('moonlab_wasm_parity_info', 4);
  _moonlab_wasm_ir_circuit_info = Module['_moonlab_wasm_ir_circuit_info'] = createExportWrapper('moonlab_wasm_ir_circuit_info', 4);
  _moonlab_wasm_ir_append_op = Module['_moonlab_wasm_ir_append_op'] = createExportWrapper('moonlab_wasm_ir_append_op', 10);
  _moonlab_wasm_ir_op_read = Module['_moonlab_wasm_ir_op_read'] = createExportWrapper('moonlab_wasm_ir_op_read', 11);
  _moonlab_wasm_ir_route_sabre_simple = Module['_moonlab_wasm_ir_route_sabre_simple'] = createExportWrapper('moonlab_wasm_ir_route_sabre_simple', 10);
  _moonlab_wasm_runtime_capabilities_read = Module['_moonlab_wasm_runtime_capabilities_read'] = createExportWrapper('moonlab_wasm_runtime_capabilities_read', 6);
  _moonlab_wasm_wannier90_info = Module['_moonlab_wasm_wannier90_info'] = createExportWrapper('moonlab_wasm_wannier90_info', 3);
  _moonlab_wasm_wannier90_term = Module['_moonlab_wasm_wannier90_term'] = createExportWrapper('moonlab_wasm_wannier90_term', 9);
  _moonlab_wasm_fcidump_read = Module['_moonlab_wasm_fcidump_read'] = createExportWrapper('moonlab_wasm_fcidump_read', 7);
  _moonlab_wasm_born_info = Module['_moonlab_wasm_born_info'] = createExportWrapper('moonlab_wasm_born_info', 4);
  _moonlab_wasm_jw_operator_info = Module['_moonlab_wasm_jw_operator_info'] = createExportWrapper('moonlab_wasm_jw_operator_info', 2);
  _moonlab_wasm_jw_operator_term = Module['_moonlab_wasm_jw_operator_term'] = createExportWrapper('moonlab_wasm_jw_operator_term', 7);
  _fflush = createExportWrapper('fflush', 1);
  _emscripten_stack_get_end = wasmExports['emscripten_stack_get_end'];
  _emscripten_stack_get_base = wasmExports['emscripten_stack_get_base'];
  _emscripten_stack_init = wasmExports['emscripten_stack_init'];
  _emscripten_stack_get_free = wasmExports['emscripten_stack_get_free'];
  __emscripten_stack_restore = wasmExports['_emscripten_stack_restore'];
  __emscripten_stack_alloc = wasmExports['_emscripten_stack_alloc'];
  _emscripten_stack_get_current = wasmExports['emscripten_stack_get_current'];
  dynCall_iiii = dynCalls['iiii'] = createExportWrapper('dynCall_iiii', 4);
  dynCall_viiiii = dynCalls['viiiii'] = createExportWrapper('dynCall_viiiii', 6);
  dynCall_viii = dynCalls['viii'] = createExportWrapper('dynCall_viii', 4);
  dynCall_vdii = dynCalls['vdii'] = createExportWrapper('dynCall_vdii', 4);
  dynCall_v = dynCalls['v'] = createExportWrapper('dynCall_v', 1);
  dynCall_iii = dynCalls['iii'] = createExportWrapper('dynCall_iii', 3);
  dynCall_vi = dynCalls['vi'] = createExportWrapper('dynCall_vi', 2);
  dynCall_ii = dynCalls['ii'] = createExportWrapper('dynCall_ii', 2);
  dynCall_iiiiiii = dynCalls['iiiiiii'] = createExportWrapper('dynCall_iiiiiii', 7);
  dynCall_iiiii = dynCalls['iiiii'] = createExportWrapper('dynCall_iiiii', 5);
  dynCall_iiiiii = dynCalls['iiiiii'] = createExportWrapper('dynCall_iiiiii', 6);
  dynCall_iiiji = dynCalls['iiiji'] = createExportWrapper('dynCall_iiiji', 5);
  dynCall_iiij = dynCalls['iiij'] = createExportWrapper('dynCall_iiij', 4);
  dynCall_vddii = dynCalls['vddii'] = createExportWrapper('dynCall_vddii', 5);
  dynCall_i = dynCalls['i'] = createExportWrapper('dynCall_i', 1);
  dynCall_jiji = dynCalls['jiji'] = createExportWrapper('dynCall_jiji', 4);
  dynCall_iidiiii = dynCalls['iidiiii'] = createExportWrapper('dynCall_iidiiii', 7);
  dynCall_vii = dynCalls['vii'] = createExportWrapper('dynCall_vii', 3);
  _asyncify_start_unwind = createExportWrapper('asyncify_start_unwind', 1);
  _asyncify_stop_unwind = createExportWrapper('asyncify_stop_unwind', 0);
  _asyncify_start_rewind = createExportWrapper('asyncify_start_rewind', 1);
  _asyncify_stop_rewind = createExportWrapper('asyncify_stop_rewind', 0);
  memory = wasmMemory = wasmExports['memory'];
  __indirect_function_table = wasmTable = wasmExports['__indirect_function_table'];
}

var wasmImports = {
  /** @export */
  __asyncjs__moonlab_webgpu_cnot_dispatch_async,
  /** @export */
  __asyncjs__moonlab_webgpu_cz_dispatch_async,
  /** @export */
  __asyncjs__moonlab_webgpu_hadamard_dispatch_async,
  /** @export */
  __asyncjs__moonlab_webgpu_mps_apply_gate_theta_dispatch_async,
  /** @export */
  __asyncjs__moonlab_webgpu_pauli_x_dispatch_async,
  /** @export */
  __asyncjs__moonlab_webgpu_pauli_z_dispatch_async,
  /** @export */
  __asyncjs__moonlab_webgpu_probabilities_dispatch_async,
  /** @export */
  __asyncjs__moonlab_webgpu_rz_dispatch_async,
  /** @export */
  __asyncjs__moonlab_webgpu_swap_dispatch_async,
  /** @export */
  __syscall_dup3: ___syscall_dup3,
  /** @export */
  __syscall_faccessat: ___syscall_faccessat,
  /** @export */
  __syscall_fcntl64: ___syscall_fcntl64,
  /** @export */
  __syscall_fstat64: ___syscall_fstat64,
  /** @export */
  __syscall_ftruncate64: ___syscall_ftruncate64,
  /** @export */
  __syscall_ioctl: ___syscall_ioctl,
  /** @export */
  __syscall_lstat64: ___syscall_lstat64,
  /** @export */
  __syscall_newfstatat: ___syscall_newfstatat,
  /** @export */
  __syscall_openat: ___syscall_openat,
  /** @export */
  __syscall_stat64: ___syscall_stat64,
  /** @export */
  __syscall_unlinkat: ___syscall_unlinkat,
  /** @export */
  _abort_js: __abort_js,
  /** @export */
  clock_time_get: _clock_time_get,
  /** @export */
  emscripten_date_now: _emscripten_date_now,
  /** @export */
  emscripten_get_now: _emscripten_get_now,
  /** @export */
  emscripten_resize_heap: _emscripten_resize_heap,
  /** @export */
  environ_get: _environ_get,
  /** @export */
  environ_sizes_get: _environ_sizes_get,
  /** @export */
  exit: _exit,
  /** @export */
  fd_close: _fd_close,
  /** @export */
  fd_fdstat_get: _fd_fdstat_get,
  /** @export */
  fd_read: _fd_read,
  /** @export */
  fd_seek: _fd_seek,
  /** @export */
  fd_write: _fd_write,
  /** @export */
  moonlab_webgpu_native_dispatch_supported,
  /** @export */
  moonlab_webgpu_runtime_available,
  /** @export */
  moonlab_webgpu_tn_native_dispatch_supported,
  /** @export */
  random_get: _random_get
};


// include: postamble.js
// === Auto-generated postamble setup entry stuff ===

var calledRun;

function stackCheckInit() {
  // This is normally called automatically during __wasm_call_ctors but need to
  // get these values before even running any of the ctors so we call it redundantly
  // here.
  _emscripten_stack_init();
  // TODO(sbc): Move writeStackCookie to native to to avoid this.
  writeStackCookie();
}

function run() {

  stackCheckInit();

  preRun();

  function doRun() {
    // run may have just been called through dependencies being fulfilled just in this very frame,
    // or while the async setStatus time below was happening
    assert(!calledRun);
    calledRun = true;
    Module['calledRun'] = true;

    if (ABORT) return;

    initRuntime();

    readyPromiseResolve?.(Module);
    Module['onRuntimeInitialized']?.();
    consumedModuleProp('onRuntimeInitialized');

    assert(!Module['_main'], 'compiled without a main, but one is present. if you added it from JS, use Module["onRuntimeInitialized"]');

    postRun();
  }

  if (Module['setStatus']) {
    Module['setStatus']('Running...');
    setTimeout(() => {
      setTimeout(() => Module['setStatus'](''), 1);
      doRun();
    }, 1);
  } else
  {
    doRun();
  }
  checkStackCookie();
}

function checkUnflushedContent() {
  // Compiler settings do not allow exiting the runtime, so flushing
  // the streams is not possible. but in ASSERTIONS mode we check
  // if there was something to flush, and if so tell the user they
  // should request that the runtime be exitable.
  // Normally we would not even include flush() at all, but in ASSERTIONS
  // builds we do so just for this check, and here we see if there is any
  // content to flush, that is, we check if there would have been
  // something a non-ASSERTIONS build would have not seen.
  // How we flush the streams depends on whether we are in SYSCALLS_REQUIRE_FILESYSTEM=0
  // mode (which has its own special function for this; otherwise, all
  // the code is inside libc)
  var oldOut = out;
  var oldErr = err;
  var has = false;
  out = err = (x) => {
    has = true;
  }
  try { // it doesn't matter if it fails
    flush_NO_FILESYSTEM();
  } catch(e) {}
  out = oldOut;
  err = oldErr;
  if (has) {
    warnOnce('stdio streams had content in them that was not flushed. you should set EXIT_RUNTIME to 1 (see the Emscripten FAQ), or make sure to emit a newline when you printf etc.');
    warnOnce('(this may also be due to not including full filesystem support - try building with -sFORCE_FILESYSTEM)');
  }
}

var wasmExports;

// In modularize mode the generated code is within a factory function so we
// can use await here (since it's not top-level-await).
wasmExports = await (createWasm());

run();

// end include: postamble.js

// include: post.js
/**
 * Moonlab WASM Post-initialization Script
 *
 * This runs after the WASM module is loaded.
 * NOTE: onRuntimeInitialized is set up in pre.js, NOT here.
 * Emscripten marks it as "consumed" once called, so any assignment
 * here would fail with "Attempt to set Module.onRuntimeInitialized
 * after it has already been processed."
 */

/**
 * Generate cryptographically secure random number [0, 1)
 * Falls back to Math.random if crypto API unavailable
 */
Module['getSecureRandom'] = function() {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    var arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] / 0xFFFFFFFF;
  } else {
    return Math.random();
  }
};

/**
 * Generate secure random bytes
 * @param {number} count - Number of bytes to generate
 * @returns {Uint8Array} Random bytes
 */
Module['getSecureRandomBytes'] = function(count) {
  var bytes = new Uint8Array(count);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (var i = 0; i < count; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytes;
};

/**
 * Read complex array from WASM memory
 * @param {number} ptr - Pointer to complex array in WASM memory
 * @param {number} length - Number of complex numbers
 * @returns {Array<{real: number, imag: number}>} Array of complex numbers
 */
Module['readComplexArray'] = function(ptr, length) {
  var result = [];
  var offset = ptr / 8; // Float64 is 8 bytes
  var heap = Module['HEAPF64'];

  for (var i = 0; i < length; i++) {
    result.push({
      real: heap[offset + i * 2],
      imag: heap[offset + i * 2 + 1]
    });
  }
  return result;
};

/**
 * Write complex array to WASM memory
 * @param {number} ptr - Pointer to complex array in WASM memory
 * @param {Array<{real: number, imag: number}>} data - Complex numbers to write
 */
Module['writeComplexArray'] = function(ptr, data) {
  var offset = ptr / 8;
  var heap = Module['HEAPF64'];

  for (var i = 0; i < data.length; i++) {
    heap[offset + i * 2] = data[i].real;
    heap[offset + i * 2 + 1] = data[i].imag;
  }
};

/**
 * Read Float64 array from WASM memory
 * @param {number} ptr - Pointer in WASM memory
 * @param {number} length - Number of doubles
 * @returns {Float64Array} Copy of the data
 */
Module['readFloat64Array'] = function(ptr, length) {
  var offset = ptr / 8;
  return new Float64Array(Module['HEAPF64'].buffer, offset * 8, length).slice();
};

/**
 * Allocate memory for complex array
 * @param {number} length - Number of complex numbers
 * @returns {number} Pointer to allocated memory
 */
Module['allocComplexArray'] = function(length) {
  return Module['_malloc'](length * 16); // 2 doubles per complex
};

/**
 * Allocate memory for float64 array
 * @param {number} length - Number of doubles
 * @returns {number} Pointer to allocated memory
 */
Module['allocFloat64Array'] = function(length) {
  return Module['_malloc'](length * 8);
};

/**
 * Version info
 */
Module['version'] = {
  core: '1.4.0',
  wasm: true
};
// end include: post.js

// include: postamble_modularize.js
// In MODULARIZE mode we wrap the generated code in a factory function
// and return either the Module itself, or a promise of the module.
//
// We assign to the `moduleRtn` global here and configure closure to see
// this as and extern so it won't get minified.

if (runtimeInitialized)  {
  moduleRtn = Module;
} else {
  // Set up the promise that indicates the Module is initialized
  moduleRtn = new Promise((resolve, reject) => {
    readyPromiseResolve = resolve;
    readyPromiseReject = reject;
  });
}

// Assertion for attempting to access module properties on the incoming
// moduleArg.  In the past we used this object as the prototype of the module
// and assigned properties to it, but now we return a distinct object.  This
// keeps the instance private until it is ready (i.e the promise has been
// resolved).
for (const prop of Object.keys(Module)) {
  if (!(prop in moduleArg)) {
    Object.defineProperty(moduleArg, prop, {
      configurable: true,
      get() {
        abort(`Access to module property ('${prop}') is no longer possible via the module constructor argument; Instead, use the result of the module constructor.`)
      }
    });
  }
}
// end include: postamble_modularize.js



    return moduleRtn;
  };
})();

// Export using a UMD style export, or ES6 exports if selected
if (typeof exports === 'object' && typeof module === 'object') {
  module.exports = MoonlabModule;
  // This default export looks redundant, but it allows TS to import this
  // commonjs style module.
  module.exports.default = MoonlabModule;
} else if (typeof define === 'function' && define['amd'])
  define([], () => MoonlabModule);

