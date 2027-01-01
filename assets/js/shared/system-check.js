(() => {
  'use strict';
  const SHA256_ABC = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
  const WASM_PROBE = new Uint8Array([
    0,97,115,109,1,0,0,0,1,5,1,96,0,1,127,3,2,1,0,
    7,10,1,6,97,110,115,119,101,114,0,0,10,6,1,4,0,65,42,11
  ]);
  function toHex(bytes) {
    return Array.from(new Uint8Array(bytes)).map(v => v.toString(16).padStart(2, '0')).join('');
  }
  async function checkMainCrypto() {
    try {
      if (!window.crypto || !window.crypto.subtle || typeof window.crypto.subtle.digest !== 'function') return false;
      return toHex(await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode('abc'))) === SHA256_ABC;
    } catch (_) { return false; }
  }
  async function checkMainPbkdf2() {
    try {
      if (!window.crypto || !window.crypto.subtle) return false;
      const key = await window.crypto.subtle.importKey(
        'raw', new TextEncoder().encode('password'), 'PBKDF2', false, ['deriveBits']
      );
      const result = await window.crypto.subtle.deriveBits({
        name:'PBKDF2', salt:new TextEncoder().encode('salt'), iterations:1, hash:'SHA-512'
      }, key, 512);
      return toHex(result) === '867f70cf1ade02cff3752599a3a53dc4af34c7a669815ae5d513554e1c8cf252c02d470a285a0501bad999bfe943c08f050235d7d68b1da55e63f73b60a57fce';
    } catch (_) { return false; }
  }
  function checkSecureRandom() {
    try {
      if (!window.crypto || typeof window.crypto.getRandomValues !== 'function') return false;
      return window.crypto.getRandomValues(new Uint8Array(32)).some(v => v !== 0);
    } catch (_) { return false; }
  }
  function checkWasm() {
    try {
      if (typeof WebAssembly !== 'object' || typeof WebAssembly.Module !== 'function') return false;
      const instance = new WebAssembly.Instance(new WebAssembly.Module(WASM_PROBE));
      return typeof instance.exports.answer === 'function' && instance.exports.answer() === 42;
    } catch (_) { return false; }
  }
  function checkBigInt() {
    try {
      return typeof BigInt === 'function' &&
        ((BigInt(2) ** BigInt(64)) - BigInt(1)) === BigInt('18446744073709551615');
    } catch (_) { return false; }
  }
  function checkMemory() {
    try {
      const memory = new Uint32Array(64 * 1024);
      memory[0] = 0x13579bdf;
      memory[memory.length - 1] = 0x2468ace0;
      return memory.byteLength === 262144 && memory[0] === 0x13579bdf && memory[memory.length - 1] === 0x2468ace0;
    } catch (_) { return false; }
  }
  function checkSessionStorage() {
    const key = 'eyeofgod.system-check.' + Date.now();
    try {
      window.sessionStorage.setItem(key, 'ok');
      const passed = window.sessionStorage.getItem(key) === 'ok';
      window.sessionStorage.removeItem(key);
      return passed;
    } catch (_) {
      try { window.sessionStorage.removeItem(key); } catch (_) {}
      return false;
    }
  }
  function planWorkload(hints, isPhone) {
    const input = hints || {};
    const rawCores = Number(input.hardwareConcurrency);
    const cores = Number.isFinite(rawCores) && rawCores > 0 ? Math.min(64, Math.floor(rawCores)) : 2;
    const rawMemory = Number(input.deviceMemory);
    const memoryGiB = Number.isFinite(rawMemory) && rawMemory > 0 ? Math.min(64, rawMemory) : null;
    const rawBatchMs = Number(input.workerHashBatchMs);
    const hashBatchMs = Number.isFinite(rawBatchMs) && rawBatchMs >= 0 ? rawBatchMs : 0;
    const saveData = input.saveData === true;
    let workers = Math.min(4, Math.max(1, cores - 1));
    if (isPhone || saveData || (memoryGiB !== null && memoryGiB <= 2) || hashBatchMs > 250) workers = 1;
    else if ((memoryGiB !== null && memoryGiB <= 4) || hashBatchMs > 100) workers = Math.min(workers, 2);
    let capacityTier = 'high';
    if (isPhone || saveData || cores <= 2 || (memoryGiB !== null && memoryGiB <= 2) || hashBatchMs > 250) capacityTier = 'constrained';
    else if (cores <= 4 || (memoryGiB !== null && memoryGiB <= 4) || hashBatchMs > 100) capacityTier = 'balanced';
    return {capacityTier, recommendedWorkers: Math.max(1, Math.min(4, workers))};
  }
  function referenceMixMemory(words, rounds, accesses, initialSeed) {
    const memory = new Uint32Array(words);
    let seed = initialSeed >>> 0;
    for (let index = 0; index < words; index++) {
      seed = (Math.imul(seed ^ index, 1664525) + 1013904223) >>> 0;
      memory[index] = seed;
    }
    for (let round = 0; round < rounds; round++) {
      for (let access = 0; access < accesses; access++) {
        seed = (Math.imul(seed ^ (round + access), 1664525) + 1013904223) >>> 0;
        const index = seed % words;
        const next = (index + 104729) % words;
        memory[index] = (memory[index] ^ memory[next] ^ seed) >>> 0;
      }
    }
    return { memory: memory, seed: seed };
  }

  function bigintToLimbs(value, target) {
    let remaining = value;
    for (let index = 0; index < 17; index++) {
      target[index] = Number(remaining & 0xffffffffn);
      remaining >>= 32n;
    }
  }

  function limbsToBigint(source) {
    let value = 0n;
    for (let index = 16; index >= 0; index--) value = (value << 32n) + BigInt(source[index]);
    return value;
  }

  async function verifyWasmKernel(wasmUrl) {
    const fail = error => ({ok:false, error:String(error || 'wasm-check-failed')});
    try {
      if (!wasmUrl || typeof WebAssembly !== 'object') return fail('wasm-api-unavailable');
      const response = await fetch(wasmUrl, { cache: 'force-cache', credentials: 'same-origin' });
      if (!response.ok) return fail('wasm-fetch-http-' + response.status);
      const result = await WebAssembly.instantiate(await response.arrayBuffer(), {});
      const kernel = result.instance.exports;
      if (!kernel.memory || typeof kernel.eog_alloc !== 'function' ||
          typeof kernel.eog_mix_memory !== 'function' ||
          typeof kernel.eog_submath !== 'function' ||
          typeof kernel.eog_modular_work !== 'function') return fail('wasm-kernel-exports-missing');

      const reserveBytes = 131072 + 8192;
      if (kernel.memory.buffer.byteLength < reserveBytes) {
        kernel.memory.grow(Math.ceil((reserveBytes - kernel.memory.buffer.byteLength) / 65536));
      }
      const memoryPointer = kernel.eog_alloc(64 * 4) >>> 0;
      if (memoryPointer < 131072 || memoryPointer + 64 * 4 > kernel.memory.buffer.byteLength) {
        return fail('wasm-memory-allocation-failed');
      }
      const wasmSeed = kernel.eog_mix_memory(memoryPointer, 64, 4, 8, 0x12345678) >>> 0;
      const wasmMemory = new Uint32Array(kernel.memory.buffer, memoryPointer, 64);
      const reference = referenceMixMemory(64, 4, 8, 0x12345678);
      const memoryMatches = wasmSeed === reference.seed &&
        wasmMemory.every((value, index) => value === reference.memory[index]);

      const wasmSubmath = kernel.eog_submath(0x12345678, 10) >>> 0;
      let expectedSubmath = BigInt(0x12345678);
      const submathModulus = BigInt('4294967291');
      for (let step = 0; step < 10; step++) expectedSubmath = (expectedSubmath * expectedSubmath) % submathModulus;
      const submathMatches = wasmSubmath === Number(expectedSubmath);

      const modularPointer = kernel.eog_alloc(17 * 4) >>> 0;
      if (!modularPointer || modularPointer + 17 * 4 > kernel.memory.buffer.byteLength) {
        return fail('wasm-modular-allocation-failed');
      }
      const modularLimbs = new Uint32Array(kernel.memory.buffer, modularPointer, 17);
      const mersenneModulus = (1n << 521n) - 1n;
      const initialValue = BigInt('0x123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef') % mersenneModulus;
      bigintToLimbs(initialValue, modularLimbs);
      kernel.eog_modular_work(modularPointer, 48);
      let expectedModular = initialValue;
      for (let step = 0; step < 48; step++) expectedModular = (expectedModular * expectedModular) % mersenneModulus;
      const modularMatches = limbsToBigint(modularLimbs) === expectedModular;
      if (!memoryMatches) return fail('wasm-memory-mix-known-answer-mismatch');
      if (!submathMatches) return fail('wasm-submath-known-answer-mismatch');
      if (!modularMatches) return fail('wasm-mersenne521-known-answer-mismatch');
      return {ok:true, error:null};
    } catch (error) {
      const name = error && error.name ? error.name : 'Error';
      const message = error && error.message ? error.message : String(error);
      return fail(name + ': ' + message);
    }
  }

  window.EOGHighTrustEngine = Object.freeze({
    version: 1,
    verifyWasmKernel: verifyWasmKernel
  });

  async function checkWorker(workerUrl, wasmUrl) {
    const unavailable = {
      ok:false, roundTrip:false, crypto:false, pbkdf2:false, random:false,
      bigInt:false, memory:false, hteWasm:false, hashBatchMs:null,
      error:'worker-unavailable'
    };
    if (typeof Worker !== 'function' || !workerUrl) {
      return {...unavailable, error:'worker-api-unavailable'};
    }
    return new Promise(resolve => {
      let worker;
      let settled = false;
      const timer = window.setTimeout(
        () => finish({...unavailable, error:'worker-self-test-timeout'}),
        10000
      );
      function finish(result) {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        if (worker) worker.terminate();
        resolve(result);
      }
      try {
        worker = new Worker(workerUrl);
        worker.onmessage = event => {
          const message = event.data || {};
          if (message.type === 'error') {
            return finish({...unavailable, error:String(message.message || 'worker-self-test-error')});
          }
          if (message.type !== 'self-test') return;
          finish({
            ok:message.ok === true, roundTrip:true,
            crypto:message.sha256KnownAnswer === true,
            pbkdf2:message.pbkdf2 === true,
            random:message.random === true,
            bigInt:message.bigInt === true,
            memory:message.memory === true,
            hteWasm:message.hteWasm === true,
            hashBatchMs:Number.isFinite(message.hashBatchMs) ? message.hashBatchMs : null,
            error:null
          });
        };
        worker.onerror = event => finish({
          ...unavailable,
          error:String(event && event.message ? event.message : 'worker-runtime-error')
        });
        worker.postMessage({mode:'self-test', wasmUrl:wasmUrl});
      } catch (error) {
        finish({...unavailable, error:String(error && error.message ? error.message : error)});
      }
    });
  }
  async function run(options) {
    const settings = options || {};
    const mainSha256 = await checkMainCrypto();
    const mainPbkdf2 = await checkMainPbkdf2();
    const secureRandom = checkSecureRandom();
    const webAssembly = checkWasm();
    const bigInt = checkBigInt();
    const memory = checkMemory();
    const sessionStorage = checkSessionStorage();
    const htePromise = window.EOGHighTrustEngine &&
      typeof window.EOGHighTrustEngine.verifyWasmKernel === 'function'
      ? window.EOGHighTrustEngine.verifyWasmKernel(settings.wasmUrl)
      : Promise.resolve({ok:false, error:'hte-module-not-loaded'});
    const [worker, hteResult] = await Promise.all([
      checkWorker(settings.workerUrl, settings.wasmUrl),
      htePromise
    ]);
    const hteWasm = hteResult.ok === true;
    const plan = planWorkload({
      hardwareConcurrency:navigator.hardwareConcurrency,
      deviceMemory:navigator.deviceMemory,
      saveData:!!(navigator.connection && navigator.connection.saveData === true),
      workerHashBatchMs:worker.hashBatchMs
    }, settings.isPhone === true);
    const checks = {
      mainSha256, mainPbkdf2, secureRandom, workerRoundTrip:worker.roundTrip,
      workerSelfTest:worker.ok, workerSha256:worker.crypto, workerPbkdf2:worker.pbkdf2,
      workerRandom:worker.random, workerBigInt:worker.bigInt, workerMemory:worker.memory,
      workerHteWasm:worker.hteWasm, hteWasm:hteWasm, bigInt, memory,
      sessionStorage, webAssembly
    };
    const required = [
      'mainSha256','mainPbkdf2','secureRandom','workerRoundTrip','workerSelfTest',
      'workerSha256','workerPbkdf2','workerRandom','workerBigInt','workerMemory',
      'workerHteWasm','hteWasm','bigInt','memory','sessionStorage'
    ];
    return {
      version:1, highTrustEngineVersion:1, proofEngine:'EPoW',
      ready:required.every(name => checks[name] === true), checks,
      workerError:worker.error || null,
      hteError:hteResult.error || null,
      failedChecks:required.filter(name => checks[name] !== true),
      capacityTier:plan.capacityTier, recommendedWorkers:plan.recommendedWorkers,
      workerHashBatchMs:worker.hashBatchMs
    };
  }
  window.EOGSystemCheck = Object.freeze({version:1, run, planWorkload});
})();