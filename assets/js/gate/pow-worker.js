'use strict';

const encoder = new TextEncoder();
const hex = value => Array.from(new Uint8Array(value))
  .map(byte => byte.toString(16).padStart(2, '0')).join('');

async function digest(value) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', value));
}

async function chainedHash(salt, nonce, counter, rounds) {
  let value = await digest(encoder.encode(salt + '|' + nonce + '|' + String(counter)));
  for (let round = 1; round < rounds; round++) {
    const input = new Uint8Array(36);
    input.set(value, 0);
    new DataView(input.buffer).setUint32(32, round, false);
    value = await digest(input);
  }
  return value;
}

function hasLeadingZeroBits(bytes, bits) {
  const fullBytes = Math.floor(bits / 8);
  const remainingBits = bits % 8;
  for (let index = 0; index < fullBytes; index++) {
    if (bytes[index] !== 0) return false;
  }
  if (remainingBits > 0) {
    const mask = (0xff << (8 - remainingBits)) & 0xff;
    if ((bytes[fullBytes] & mask) !== 0) return false;
  }
  return true;
}

function meetsChallengeTarget(bytes, profile) {
  if (profile === 'shadowrealm') {
    const shadowTail = (bytes[3] << 8) | bytes[4];
    return hasLeadingZeroBits(bytes, 19) && shadowTail < 2184;
  }
  if (profile === 'phone') {
    const phoneTail = (bytes[2] << 8) | bytes[3];
    return hasLeadingZeroBits(bytes, 12) && phoneTail < 60000;
  }
  if (profile === 'cli') return hasLeadingZeroBits(bytes, 19);
  const partialTarget = (bytes[2] << 8) | bytes[3];
  return hasLeadingZeroBits(bytes, 16) && partialTarget < 60000;
}

async function runProofOfWork(data) {
  const profile = ['phone', 'cli', 'shadowrealm'].includes(data.profile) ? data.profile : 'standard';
  const requestedRounds = Number(data.chainRounds);
  const rounds = Number.isSafeInteger(requestedRounds) && requestedRounds > 0
    ? Math.min(128, requestedRounds)
    : profile === 'phone' ? 20 : profile === 'standard' ? 40 : 72;
  const workers = Math.max(1, Math.floor(data.workers));
  let counter = Math.max(0, Math.floor(data.worker));
  let count = 0;

  while (true) {
    const result = await chainedHash(data.salt, data.nonce, counter, rounds);
    count++;
    if (meetsChallengeTarget(result, profile)) {
      self.postMessage({
        type: 'found',
        hash: hex(result),
        counter: counter,
        count: count
      });
      return;
    }
    counter += workers;
    if ((count & 63) === 0) {
      self.postMessage({ type: 'hashes', count: count });
      count = 0;
    }
  }
}

async function loadEpowKernel(url) {
  if (!url || typeof WebAssembly !== 'object') throw new Error('EPoW WebAssembly is unavailable.');
  const response = await fetch(url, { cache: 'force-cache', credentials: 'same-origin' });
  if (!response.ok) throw new Error('Could not load EPoW kernel (' + response.status + ').');
  const bytes = await response.arrayBuffer();
  const result = await WebAssembly.instantiate(bytes, {});
  const kernel = result.instance.exports;
  if (!kernel.memory || typeof kernel.eog_alloc !== 'function' ||
      typeof kernel.eog_mix_memory !== 'function' || typeof kernel.eog_submath !== 'function') {
    throw new Error('EPoW kernel exports are incomplete.');
  }
  return kernel;
}

function ensureEpowMemory(kernel, byteLength) {
  const requiredBytes = byteLength + 8192;
  const currentBytes = kernel.memory.buffer.byteLength;
  if (currentBytes < requiredBytes) {
    const pages = Math.ceil((requiredBytes - currentBytes) / 65536);
    kernel.memory.grow(pages);
  }
  const pointer = kernel.eog_alloc(byteLength) >>> 0;
  if (!pointer || pointer + byteLength > kernel.memory.buffer.byteLength) {
    throw new Error('EPoW could not allocate its bounded working memory.');
  }
  return pointer;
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
  return { memory, seed };
}

async function runSystemSelfTest(wasmUrl) {
  const started = performance.now();
  const known = hex(await digest(encoder.encode('abc')));
  const random = new Uint8Array(32);
  crypto.getRandomValues(random);
  const randomOk = random.some(value => value !== 0);
  const memory = new Uint32Array(64 * 1024);
  memory[0] = 0x13579bdf;
  memory[memory.length - 1] = 0x2468ace0;
  const memoryOk = memory.byteLength === 262144 &&
    memory[0] === 0x13579bdf && memory[memory.length - 1] === 0x2468ace0;
  const bigIntOk = typeof BigInt === 'function' &&
    ((BigInt(2) ** BigInt(64)) - BigInt(1)) === BigInt('18446744073709551615');
  const kernel = await loadEpowKernel(wasmUrl);
  const ptr = ensureEpowMemory(kernel, 64 * 4);
  const wasmSeed = kernel.eog_mix_memory(ptr, 64, 4, 8, 0x12345678) >>> 0;
  const wasmMemory = new Uint32Array(kernel.memory.buffer, ptr, 64);
  const reference = referenceMixMemory(64, 4, 8, 0x12345678);
  const memoryMatches = wasmSeed === reference.seed &&
    wasmMemory.every((value, index) => value === reference.memory[index]);
  const wasmSubmath = kernel.eog_submath(0x12345678, 10) >>> 0;
  let expectedSubmath = BigInt(0x12345678);
  const modulus = BigInt('4294967291');
  for (let step = 0; step < 10; step++) expectedSubmath = (expectedSubmath * expectedSubmath) % modulus;
  const submathMatches = wasmSubmath === Number(expectedSubmath);
  let sample = new Uint8Array(32);
  for (let index = 0; index < 48; index++) sample = await digest(sample);
  const hashBatchMs = Math.max(0.1, performance.now() - started);
  const sha256KnownAnswer = known === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
  const hteWasm = memoryMatches && submathMatches;
  const ok = sha256KnownAnswer && randomOk && memoryOk && bigIntOk && hteWasm;
  self.postMessage({
    type: 'self-test', ok: ok, sha256KnownAnswer: sha256KnownAnswer,
    bigInt: bigIntOk, memory: memoryOk, random: randomOk,
    hteWasm: hteWasm, hashBatchMs: hashBatchMs
  });
}


async function loadEpowKernel(url) {
  if (!url || typeof WebAssembly !== 'object') throw new Error('EPoW WebAssembly is unavailable.');
  const response = await fetch(url, { cache: 'force-cache', credentials: 'same-origin' });
  if (!response.ok) throw new Error('Could not load EPoW kernel (' + response.status + ').');
  const result = await WebAssembly.instantiate(await response.arrayBuffer(), {});
  const kernel = result.instance.exports;
  if (!kernel.memory || typeof kernel.eog_alloc !== 'function' ||
      typeof kernel.eog_mix_memory !== 'function' ||
      typeof kernel.eog_submath !== 'function' ||
      typeof kernel.eog_modular_work !== 'function') {
    throw new Error('EPoW kernel exports are incomplete.');
  }
  return kernel;
}

function ensureEpowMemory(kernel, byteLength) {
  const requiredBytes = 131072 + byteLength + 4096;
  const currentBytes = kernel.memory.buffer.byteLength;
  if (currentBytes < requiredBytes) kernel.memory.grow(Math.ceil((requiredBytes - currentBytes) / 65536));
  const pointer = kernel.eog_alloc(byteLength) >>> 0;
  if (pointer < 131072 || pointer + byteLength > kernel.memory.buffer.byteLength) {
    throw new Error('EPoW could not allocate its bounded working memory.');
  }
  return pointer;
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
  return { memory, seed };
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

async function runRemaining(data) {
  const profile = ['phone', 'cli', 'shadowrealm'].includes(data.profile) ? data.profile : 'standard';
  const stageOneHash = String(data.stageOneHash || '');
  if (!/^[a-f0-9]{64}$/i.test(stageOneHash)) throw new Error('Invalid stage-one digest.');

  const settings = profile === 'shadowrealm' ? {
    memoryMiB: 128, memoryMixRounds: 122880, accessesPerRound: 1024,
    pbkdf2Iterations: 7200000, modularSteps: 9000000
  } : profile === 'cli' ? {
    memoryMiB: 128, memoryMixRounds: 4096, accessesPerRound: 1024,
    pbkdf2Iterations: 240000, modularSteps: 300000
  } : profile === 'phone' ? {
    memoryMiB: 12, memoryMixRounds: 600, accessesPerRound: 256,
    pbkdf2Iterations: 30000, modularSteps: 30000
  } : {
    memoryMiB: 80, memoryMixRounds: 2500, accessesPerRound: 1024,
    pbkdf2Iterations: 150000, modularSteps: 180000
  };

  const kernel = await loadEpowKernel(data.wasmUrl);
  const memoryMiB = settings.memoryMiB;
  const memoryBytes = memoryMiB * 1024 * 1024;
  const words = memoryBytes / 4;
  const memoryPointer = ensureEpowMemory(kernel, memoryBytes + 17 * 4);
  const seed = parseInt(stageOneHash.slice(0, 8), 16) >>> 0;

  self.postMessage({ type: 'progress', progress: .12 });
  kernel.eog_mix_memory(memoryPointer, words, settings.memoryMixRounds, settings.accessesPerRound, seed);
  const memoryView = new Uint8Array(kernel.memory.buffer, memoryPointer, memoryBytes);
  self.postMessage({ type: 'progress', progress: .44 });
  const memoryHash = await crypto.subtle.digest('SHA-256', memoryView);
  const key = await crypto.subtle.importKey('raw', memoryHash, 'PBKDF2', false, ['deriveBits']);
  const derived = await crypto.subtle.deriveBits({
    name: 'PBKDF2',
    salt: encoder.encode(data.salt + '|' + data.nonce),
    iterations: settings.pbkdf2Iterations,
    hash: 'SHA-512'
  }, key, 512);
  const stageTwoHash = hex(derived);

  self.postMessage({ type: 'progress', progress: .48 });
  const modulus = (1n << 521n) - 1n;
  let initialValue = BigInt('0x' + stageTwoHash.slice(0, 64)) % modulus;
  if (initialValue < 2n) initialValue = 5n;
  const modularPointer = kernel.eog_alloc(17 * 4) >>> 0;
  if (!modularPointer || modularPointer + 17 * 4 > kernel.memory.buffer.byteLength) {
    throw new Error('EPoW could not allocate modular work state.');
  }
  const modularLimbs = new Uint32Array(kernel.memory.buffer, modularPointer, 17);
  bigintToLimbs(initialValue, modularLimbs);
  kernel.eog_modular_work(modularPointer, settings.modularSteps);
  const finalValueHex = limbsToBigint(modularLimbs).toString(16);

  self.postMessage({ type: 'progress', progress: 1 });
  const finalProof = await crypto.subtle.digest(
    'SHA-256',
    encoder.encode(
      data.salt + '|' + data.nonce + '|' + stageOneHash + '|' +
      stageTwoHash + '|' + finalValueHex
    )
  );

  self.postMessage({
    type: 'done',
    proof: hex(finalProof),
    stageOneCounter: data.stageOneCounter,
    stageOneHash: stageOneHash,
    stageTwoHash: stageTwoHash,
    finalValueHex: finalValueHex,
    memoryMiB: memoryMiB,
    proofEngine: 'EPoW',
    highTrustEngineVersion: 1
  });
}


async function runSystemSelfTest(wasmUrl) {
  const started = performance.now();
  const known = hex(await digest(encoder.encode('abc')));
  const random = new Uint8Array(32);
  crypto.getRandomValues(random);
  const randomOk = random.some(value => value !== 0);
  const memory = new Uint32Array(64 * 1024);
  memory[0] = 0x13579bdf;
  memory[memory.length - 1] = 0x2468ace0;
  const memoryOk = memory.byteLength === 262144 &&
    memory[0] === 0x13579bdf && memory[memory.length - 1] === 0x2468ace0;
  const bigIntOk = typeof BigInt === 'function' &&
    ((BigInt(2) ** BigInt(64)) - BigInt(1)) === BigInt('18446744073709551615');

  const kernel = await loadEpowKernel(wasmUrl);
  const testPointer = ensureEpowMemory(kernel, 64 * 4);
  const wasmSeed = kernel.eog_mix_memory(testPointer, 64, 4, 8, 0x12345678) >>> 0;
  const wasmMemory = new Uint32Array(kernel.memory.buffer, testPointer, 64);
  const reference = referenceMixMemory(64, 4, 8, 0x12345678);
  const memoryMatches = wasmSeed === reference.seed &&
    wasmMemory.every((value, index) => value === reference.memory[index]);

  const wasmSubmath = kernel.eog_submath(0x12345678, 10) >>> 0;
  let expectedSubmath = BigInt(0x12345678);
  const submathModulus = BigInt('4294967291');
  for (let step = 0; step < 10; step++) expectedSubmath = (expectedSubmath * expectedSubmath) % submathModulus;
  const submathMatches = wasmSubmath === Number(expectedSubmath);

  const modularPointer = kernel.eog_alloc(17 * 4) >>> 0;
  const wasmLimbs = new Uint32Array(kernel.memory.buffer, modularPointer, 17);
  const initialValue = BigInt('0x123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef') % ((1n << 521n) - 1n);
  bigintToLimbs(initialValue, wasmLimbs);
  kernel.eog_modular_work(modularPointer, 48);
  let expectedModular = initialValue;
  const mersenneModulus = (1n << 521n) - 1n;
  for (let step = 0; step < 48; step++) expectedModular = (expectedModular * expectedModular) % mersenneModulus;
  const modularMatches = limbsToBigint(wasmLimbs) === expectedModular;

  let sample = new Uint8Array(32);
  for (let index = 0; index < 48; index++) sample = await digest(sample);
  const hashBatchMs = Math.max(0.1, performance.now() - started);
  const sha256KnownAnswer = known === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
  const hteWasm = memoryMatches && submathMatches && modularMatches;
  const ok = sha256KnownAnswer && randomOk && memoryOk && bigIntOk && hteWasm;
  self.postMessage({
    type: 'self-test', ok: ok, sha256KnownAnswer: sha256KnownAnswer,
    bigInt: bigIntOk, memory: memoryOk, random: randomOk,
    hteWasm: hteWasm, hashBatchMs: hashBatchMs
  });
}


self.onmessage = async event => {
  try {
    const data = event.data || {};
    if (data.mode === 'self-test') {
      await runSystemSelfTest(data.wasmUrl);
    } else if (data.mode === 'pow') {
      await runProofOfWork(data);
    } else if (data.mode === 'remaining') {
      await runRemaining(data);
    }
  } catch (error) {
    self.postMessage({
      type: 'error',
      message: String(error && error.message ? error.message : error)
    });
  }
};
