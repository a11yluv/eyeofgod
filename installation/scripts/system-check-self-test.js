'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const { performance } = require('node:perf_hooks');

const source = fs.readFileSync(require.resolve('../../assets/js/shared/system-check.js'), 'utf8');
const standaloneSource = fs.readFileSync(require.resolve('../standalone/runtime/assets/js/shared/system-check.js'), 'utf8');
const workerSource = fs.readFileSync(require.resolve('../../assets/js/gate/pow-worker.js'), 'utf8');
const standaloneWorkerSource = fs.readFileSync(require.resolve('../standalone/runtime/assets/js/gate/pow-worker.js'), 'utf8');
const wasm = fs.readFileSync(require.resolve('../../assets/wasm/epow-kernel.wasm'));
const wasmBuffer = wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength);
const hostedGate = fs.readFileSync(require.resolve('../../index.html'), 'utf8');
const standaloneGate = fs.readFileSync(require.resolve('../standalone/runtime/gate.html'), 'utf8');
const liveDiagnostics = fs.readFileSync(require.resolve('../../tests/live-diagnostics.js'), 'utf8');
const sitePage = fs.readFileSync(require.resolve('../../site.html'), 'utf8');

assert.equal(standaloneSource, source, 'Standalone HTE checks must match hosted HTE checks.');
assert.equal(standaloneWorkerSource, workerSource, 'Standalone EPoW worker must match hosted EPoW worker.');
assert.match(source, /checkMainPbkdf2/);
assert.ok(source.includes("worker.postMessage({mode:'self-test', wasmUrl:wasmUrl})"));
assert.match(workerSource, /pbkdf2KnownAnswer/);
assert.ok(workerSource.includes('loadEpowKernel(wasmUrl)'));
assert.match(hostedGate, /script-src 'self' 'wasm-unsafe-eval'/, 'Hosted gate CSP must allow WebAssembly compilation.');
assert.match(standaloneGate, /script-src 'self' 'wasm-unsafe-eval'/, 'Standalone gate CSP must allow WebAssembly compilation.');

const baseDiagnosticsCount = (liveDiagnostics.match(/^\s*name:\s*'/gm) || []).length;
const extraStart = liveDiagnostics.indexOf('const additionalDiagnostics');
const extraEnd = liveDiagnostics.indexOf('for (const [area, name, run]', extraStart);
const extraDiagnosticsCount = (liveDiagnostics.slice(extraStart, extraEnd).match(/^\s*\['/gm) || []).length;
const diagnosticsCount = baseDiagnosticsCount + extraDiagnosticsCount;
assert.ok(diagnosticsCount >= 120, 'The live diagnostics page must register at least 120 tests; found ' + diagnosticsCount + '.');
assert.ok(sitePage.includes('CHECKING 100+ TESTS'), 'Initial diagnostics status should advertise the expanded test suite.');
assert.ok(sitePage.includes('All diagnostics — 100+ tests'), 'The all-tests option should advertise the expanded test suite.');
const stylesheetTestStart = liveDiagnostics.indexOf("name: 'Diagnostics stylesheet is loaded'");
const stylesheetTestEnd = liveDiagnostics.indexOf('    },', stylesheetTestStart);
const stylesheetTest = liveDiagnostics.slice(stylesheetTestStart, stylesheetTestEnd);
const stylesheetRef = stylesheetTest.match(/querySelector\('link\[href\*="([^"]+)"\]'\)/);
assert.ok(stylesheetRef, 'Diagnostics stylesheet test must declare the stylesheet it checks.');
const pageStylesheets = Array.from(sitePage.matchAll(/<link\b[^>]*href="([^"]+)"/g), match => match[1]);
assert.ok(pageStylesheets.some(href => href.includes(stylesheetRef[1])), 'The diagnostics stylesheet test must point to a stylesheet loaded by site.html.');

const sandbox = {window:{}};
vm.runInNewContext(source, sandbox, {filename:'system-check.js'});
const plan = sandbox.window.EOGSystemCheck.planWorkload;
function expect(input, isPhone, expected) {
  assert.deepEqual(JSON.parse(JSON.stringify(plan(input, isPhone))), expected);
}
expect({hardwareConcurrency:16,deviceMemory:8,saveData:false,workerHashBatchMs:20},false,{capacityTier:'high',recommendedWorkers:4});
expect({hardwareConcurrency:4,deviceMemory:4,saveData:false,workerHashBatchMs:20},false,{capacityTier:'balanced',recommendedWorkers:2});
expect({hardwareConcurrency:8,deviceMemory:2,saveData:false,workerHashBatchMs:20},false,{capacityTier:'constrained',recommendedWorkers:1});
expect({hardwareConcurrency:8,deviceMemory:8,saveData:true,workerHashBatchMs:20},false,{capacityTier:'constrained',recommendedWorkers:1});
expect({hardwareConcurrency:8,deviceMemory:8,saveData:false,workerHashBatchMs:300},false,{capacityTier:'constrained',recommendedWorkers:1});
expect({hardwareConcurrency:16,deviceMemory:8,saveData:false,workerHashBatchMs:20},true,{capacityTier:'constrained',recommendedWorkers:1});

function makeFetch(ok = true) {
  return async () => ({
    ok,
    status: ok ? 200 : 403,
    arrayBuffer: async () => wasmBuffer.slice(0)
  });
}
function makeWorkerClass() {
  return class MockWorker {
    constructor() {
      this.onmessage = null;
      this.onerror = null;
      this.stopped = false;
    }
    postMessage(data) {
      Promise.resolve().then(async () => {
        let response = null;
        const workerSandbox = {
          self: {postMessage: message => { response = message; }},
          crypto: webcrypto,
          WebAssembly,
          BigInt,
          TextEncoder,
          Uint8Array,
          Uint32Array,
          DataView,
          performance,
          fetch: makeFetch(true)
        };
        vm.runInNewContext(workerSource, workerSandbox, {filename:'pow-worker.js'});
        await workerSandbox.self.onmessage({data});
        if (!this.stopped && response && this.onmessage) this.onmessage({data:response});
        if (!this.stopped && !response && this.onerror) this.onerror({message:'worker-produced-no-result'});
      }).catch(error => {
        if (!this.stopped && this.onerror) this.onerror({message:String(error && error.message || error)});
      });
    }
    terminate() { this.stopped = true; }
  };
}

async function testFullSystemCheck() {
  const storage = new Map();
  const window = {
    crypto:webcrypto,
    sessionStorage:{
      setItem:(key,value)=>storage.set(key,String(value)),
      getItem:key=>storage.has(key)?storage.get(key):null,
      removeItem:key=>storage.delete(key)
    },
    setTimeout,
    clearTimeout
  };
  const runtime = {
    window,
    navigator:{hardwareConcurrency:8,deviceMemory:8,connection:{saveData:false}},
    crypto:webcrypto,
    WebAssembly,
    Worker:makeWorkerClass(),
    TextEncoder,
    Uint8Array,
    Uint32Array,
    BigInt,
    fetch:makeFetch(true)
  };
  vm.runInNewContext(source, runtime, {filename:'system-check.js'});
  const result = await runtime.window.EOGSystemCheck.run({
    workerUrl:'/assets/js/gate/pow-worker.js',
    wasmUrl:'/assets/wasm/epow-kernel.wasm',
    isPhone:false
  });
  assert.equal(result.ready, true, 'Full HTE page + worker system check should pass: ' + JSON.stringify(result));
  assert.equal(result.checks.hteWasm, true);
  assert.equal(result.checks.workerHteWasm, true);
  assert.equal(result.checks.mainPbkdf2, true);
  assert.equal(result.checks.workerPbkdf2, true);
}

async function testWasmFailureReason() {
  const sandbox = {window:{}, WebAssembly, BigInt, Uint8Array, Uint32Array, fetch:makeFetch(false)};
  vm.runInNewContext(source, sandbox, {filename:'system-check-failure.js'});
  const result = await sandbox.window.EOGHighTrustEngine.verifyWasmKernel('/epow-kernel.wasm');
  assert.equal(result.ok, false);
  assert.equal(result.error, 'wasm-fetch-http-403');
}

(async () => {
  await testFullSystemCheck();
  await testWasmFailureReason();
  process.stdout.write('EOG full HTE browser/worker checks, CSP policy, and workload governor tests passed.\\n');
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
