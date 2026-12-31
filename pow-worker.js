'use strict';
const encoder = new TextEncoder();
const hex = bytes => [...new Uint8Array(bytes)].map(v => v.toString(16).padStart(2, '0')).join('');
const sha256 = async value => hex(await crypto.subtle.digest('SHA-256', value));

self.onmessage = async ({ data }) => {
  try {
    if (data.mode === 'pow') {
      const { salt, nonce, worker, workers } = data;
      let counter = worker, count = 0;
      while (true) {
        const hash = await sha256(encoder.encode(salt + nonce + counter));
        count++;
        counter += workers;
        if (hash.startsWith('0000')) {
          self.postMessage({ type: 'found', hash });
          return;
        }
        if ((count & 511) === 0) {
          self.postMessage({ type: 'hashes', count });
          count = 0;
        }
      }
    }
    if (data.mode === 'remaining') {
      const { salt, nonce, stageOneHash } = data;
      const size = 16 * 1024 * 1024;
      const memory = new Uint32Array(size);
      let seed = parseInt(stageOneHash.slice(0, 8), 16) >>> 0;
      for (let i = 0; i < size; i++) {
        seed = (Math.imul(seed ^ i, 1664525) + 1013904223) >>> 0;
        memory[i] = seed;
      }
      const rounds = 2048, accessesPerRound = 1024;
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
      const stageTwoHash = hex(derived);
      self.postMessage({ type: 'progress', progress: .46 });
      const modulus = (1n << 521n) - 1n;
      let x = BigInt('0x' + stageTwoHash.slice(0, 64)) % modulus;
      if (x < 2n) x = 5n;
      const steps = 150000;
      for (let i = 0; i < steps; i++) {
        x = (x * x) % modulus;
        if (i % 3000 === 0) self.postMessage({ type: 'progress', progress: .46 + .54 * (i / steps) });
      }
      const proof = await sha256(encoder.encode(salt + nonce + stageOneHash + stageTwoHash + x.toString(16)));
      self.postMessage({ type: 'progress', progress: 1 });
      self.postMessage({ type: 'done', proof });
    }
  } catch (error) {
    self.postMessage({ type: 'error', message: String(error) });
  }
};
