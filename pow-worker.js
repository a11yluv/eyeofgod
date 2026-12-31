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

async function runProofOfWork(data) {
  const rounds = 72;
  const difficultyBits = data.difficultyBits === 19 ? 19 : 17;
  const workers = Math.max(1, Math.floor(data.workers));
  let counter = Math.max(0, Math.floor(data.worker));
  let count = 0;

  while (true) {
    const result = await chainedHash(data.salt, data.nonce, counter, rounds);
    count++;
    if (hasLeadingZeroBits(result, difficultyBits)) {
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
  const stageOneHash = String(data.stageOneHash || '');
  if (!/^[a-f0-9]{64}$/i.test(stageOneHash)) {
    throw new Error('Invalid stage-one digest.');
  }

  let memory;
  let memoryMiB = 128;
  try {
    memory = new Uint32Array(32 * 1024 * 1024);
  } catch (_) {
    memory = new Uint32Array(16 * 1024 * 1024);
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

  const rounds = 4096;
  const accessesPerRound = 1024;
  for (let round = 0; round < rounds; round++) {
    for (let access = 0; access < accessesPerRound; access++) {
      seed = (Math.imul(seed ^ (round + access), 1664525) + 1013904223) >>> 0;
      const index = seed & (memory.length - 1);
      const next = (index + 104729) & (memory.length - 1);
      memory[index] = (memory[index] ^ memory[next] ^ seed) >>> 0;
    }
    if ((round & 63) === 0) {
      self.postMessage({
        type: 'progress',
        progress: .12 + (round / rounds) * .32
      });
    }
  }

  const memoryHash = await crypto.subtle.digest('SHA-256', memory);
  const key = await crypto.subtle.importKey('raw', memoryHash, 'PBKDF2', false, ['deriveBits']);
  const derived = await crypto.subtle.deriveBits({
    name: 'PBKDF2',
    salt: encoder.encode(data.salt + '|' + data.nonce),
    iterations: 240000,
    hash: 'SHA-512'
  }, key, 512);
  const stageTwoHash = hex(derived);

  self.postMessage({ type: 'progress', progress: .48 });
  const modulus = (1n << 521n) - 1n;
  let value = BigInt('0x' + stageTwoHash.slice(0, 64)) % modulus;
  if (value < 2n) value = 5n;

  const steps = 300000;
  for (let step = 0; step < steps; step++) {
    value = (value * value) % modulus;
    if (step % 3000 === 0) {
      self.postMessage({
        type: 'progress',
        progress: .48 + .52 * (step / steps)
      });
    }
  }

  const finalProof = await crypto.subtle.digest(
    'SHA-256',
    encoder.encode(
      data.salt + '|' + data.nonce + '|' + stageOneHash + '|' +
      stageTwoHash + '|' + value.toString(16)
    )
  );
  self.postMessage({ type: 'progress', progress: 1 });
  self.postMessage({
    type: 'done',
    proof: hex(finalProof),
    stageOneCounter: data.stageOneCounter,
    stageOneHash: stageOneHash,
    stageTwoHash: stageTwoHash,
    finalValueHex: value.toString(16),
    memoryMiB: memoryMiB
  });
}

self.onmessage = async event => {
  try {
    const data = event.data || {};
    if (data.mode === 'pow') {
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
