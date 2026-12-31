'use strict';
const encoder = new TextEncoder();
const CHAIN_ROUNDS = 36;
const hex = bytes => [...bytes].map(v => v.toString(16).padStart(2, '0')).join('');
const digest = async value => new Uint8Array(await crypto.subtle.digest('SHA-256', value));
const sha256Hex = async value => hex(await digest(encoder.encode(value)));

async function chainedHash(salt, nonce, counter) {
  let value = await digest(encoder.encode(salt + '|' + nonce + '|' + String(counter)));
  for (let round = 1; round < CHAIN_ROUNDS; round++) {
    const input = new Uint8Array(36);
    input.set(value, 0);
    new DataView(input.buffer).setUint32(32, round, false);
    value = await digest(input);
  }
  return value;
}

self.onmessage = async ({ data }) => {
  try {
    if (data.mode === 'pow') {
      const { salt, nonce, worker, workers } = data;
      let counter = worker;
      let count = 0;
      while (true) {
        const result = await chainedHash(salt, nonce, counter);
        count++;
        if (result[0] === 0 && result[1] === 0) {
          self.postMessage({ type: 'found', hash: hex(result), counter: counter, count: count });
          return;
        }
        counter += workers;
        if ((count & 63) === 0) {
          self.postMessage({ type: 'hashes', count: count });
          count = 0;
        }
      }
    }
    if (data.mode === 'remaining') {
      const { salt, nonce, stageOneHash, stageOneNonce } = data;
      const size = 16 * 1024 * 1024;
      const memory = new Uint32Array(size);
      let seed = parseInt(stageOneHash.slice(0, 8), 16) >>> 0;
      for (let i = 0; i < size; i++) {
        seed = (Math.imul(seed ^ i, 1664525) + 1013904223) >>> 0;
        memory[i] = seed;
      }
      const rounds = 2048;
      const accessesPerRound = 1024;
      for (let r = 0; r < rounds; r++) {
        for (let j = 0; j < accessesPerRound; j++) {
          seed = (Math.imul(seed ^ (r + j), 1664525) + 1013904223) >>> 0;
          const index = seed & (size - 1);
          const next = (index + 104729) & (size - 1);
          memory[index] = (memory[index] ^ memory[next] ^ seed) >>> 0;
        }
        if ((r & 31) === 0) self.postMessage({ type: 'progress', progress: (r / rounds) * .44 });
      }
      const memoryHash = await crypto.subtle.digest('SHA-256', memory);
      const key = await crypto.subtle.importKey('raw', memoryHash, 'PBKDF2', false, ['deriveBits']);
      const derived = await crypto.subtle.deriveBits({
        name: 'PBKDF2', salt: encoder.encode(salt), iterations: 120000, hash: 'SHA-512'
      }, key, 512);
      const stageTwoHash = hex(new Uint8Array(derived));
      self.postMessage({ type: 'progress', progress: .46 });
      const modulus = (1n << 521n) - 1n;
      let x = BigInt('0x' + stageTwoHash.slice(0, 64)) % modulus;
      if (x < 2n) x = 5n;
      const steps = 150000;
      for (let i = 0; i < steps; i++) {
        x = (x * x) % modulus;
        if (i % 3000 === 0) self.postMessage({ type: 'progress', progress: .46 + .54 * (i / steps) });
      }
      const proof = await sha256Hex(salt + nonce + stageOneHash + stageTwoHash + x.toString(16));
      self.postMessage({ type: 'progress', progress: 1 });
      self.postMessage({
        type: 'done',
        proof: proof,
        challenge: nonce,
        stageOneNonce: stageOneNonce,
        stageOneHash: stageOneHash
      });
    }
  } catch (error) {
    self.postMessage({ type: 'error', message: String(error) });
  }
};
