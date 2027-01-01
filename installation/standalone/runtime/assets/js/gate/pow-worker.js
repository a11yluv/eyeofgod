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

async function runRemaining(data) {
  const profile = ['phone', 'cli', 'shadowrealm'].includes(data.profile) ? data.profile : 'standard';
  const stageOneHash = String(data.stageOneHash || '');
  if (!/^[a-f0-9]{64}$/i.test(stageOneHash)) {
    throw new Error('Invalid stage-one digest.');
  }

  const settings = profile === 'shadowrealm' ? {
    memoryMiB: 128,
    memoryMixRounds: 122880,
    accessesPerRound: 1024,
    pbkdf2Iterations: 7200000,
    modularSteps: 9000000
  } : profile === 'cli' ? {
    memoryMiB: 128,
    memoryMixRounds: 4096,
    accessesPerRound: 1024,
    pbkdf2Iterations: 240000,
    modularSteps: 300000
  } : profile === 'phone' ? {
    memoryMiB: 12,
    memoryMixRounds: 600,
    accessesPerRound: 256,
    pbkdf2Iterations: 30000,
    modularSteps: 30000
  } : {
    memoryMiB: 80,
    memoryMixRounds: 2500,
    accessesPerRound: 1024,
    pbkdf2Iterations: 150000,
    modularSteps: 180000
  };

  let memoryMiB = settings.memoryMiB;
  let memory;
  try {
    memory = new Uint32Array((memoryMiB * 1024 * 1024) / 4);
  } catch (_) {
    memory = new Uint32Array((64 * 1024 * 1024) / 4);
    memoryMiB = 64;
  }

  let seed = parseInt(stageOneHash.slice(0, 8), 16) >>> 0;
  for (let index = 0; index < memory.length; index++) {
    seed = (Math.imul(seed ^ index, 1664525) + 1013904223) >>> 0;
    memory[index] = seed;
    if ((index & 0x3fffff) === 0) {
      self.postMessage({
        type: 'progress',
        progress: (index / memory.length) * .12
      });
    }
  }

  for (let round = 0; round < settings.memoryMixRounds; round++) {
    for (let access = 0; access < settings.accessesPerRound; access++) {
      seed = (Math.imul(seed ^ (round + access), 1664525) + 1013904223) >>> 0;
      const index = seed % memory.length;
      const next = (index + 104729) % memory.length;
      memory[index] = (memory[index] ^ memory[next] ^ seed) >>> 0;
    }
    if ((round & 63) === 0) {
      self.postMessage({
        type: 'progress',
        progress: .12 + (round / settings.memoryMixRounds) * .32
      });
    }
  }

  const memoryHash = await crypto.subtle.digest('SHA-256', memory);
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
  let value = BigInt('0x' + stageTwoHash.slice(0, 64)) % modulus;
  if (value < 2n) value = 5n;

  for (let step = 0; step < settings.modularSteps; step++) {
    value = (value * value) % modulus;
    if (step % 3000 === 0) {
      self.postMessage({
        type: 'progress',
        progress: .48 + .52 * (step / settings.modularSteps)
      });
    }
  }

  const finalValueHex = value.toString(16);
  const finalProof = await crypto.subtle.digest(
    'SHA-256',
    encoder.encode(
      data.salt + '|' + data.nonce + '|' + stageOneHash + '|' +
      stageTwoHash + '|' + finalValueHex
    )
  );

  self.postMessage({ type: 'progress', progress: 1 });
  self.postMessage({
    type: 'done',
    proof: hex(finalProof),
    stageOneCounter: data.stageOneCounter,
    stageOneHash: stageOneHash,
    stageTwoHash: stageTwoHash,
    finalValueHex: finalValueHex,
    memoryMiB: memoryMiB
  });
}

async function runSystemSelfTest() {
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
  let sample = new Uint8Array(32);
  for (let index = 0; index < 48; index++) sample = await digest(sample);
  const hashBatchMs = Math.max(0.1, performance.now() - started);
  const sha256KnownAnswer = known === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
  const ok = sha256KnownAnswer && randomOk && memoryOk && bigIntOk;
  self.postMessage({
    type:'self-test', ok, sha256KnownAnswer, bigInt:bigIntOk,
    memory:memoryOk, random:randomOk, hashBatchMs
  });
}

self.onmessage = async event => {
  try {
    const data = event.data || {};
    if (data.mode === 'self-test') {
      await runSystemSelfTest();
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
