'use strict';
const encoder = new TextEncoder();
const MAX_DURATION_MS = 30000;
const MAX_MEMORY_MIB = 16;
let cancelRequested = false;

function clamp(value, fallback, min, max) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, Math.floor(number))) : fallback;
}
function toHex(bytes) {
  return Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
}
async function sha256(value) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', value));
}
async function chainedHash(seed, counter, rounds) {
  let digest = await sha256(encoder.encode(seed + '|' + counter));
  for (let round = 1; round < rounds; round++) {
    const block = new Uint8Array(36);
    block.set(digest, 0);
    new DataView(block.buffer).setUint32(32, round, false);
    digest = await sha256(block);
  }
  return digest;
}

async function runWorkload(settings) {
  cancelRequested = false;
  const durationMs = clamp(settings.durationMs, 10000, 1000, MAX_DURATION_MS);
  const memoryMiB = clamp(settings.memoryMiB, 8, 1, MAX_MEMORY_MIB);
  const chainRounds = clamp(settings.chainRounds, 72, 8, 96);
  const memoryTouches = clamp(settings.memoryTouches, 2048, 64, 8192);
  const modularSteps = clamp(settings.modularSteps, 64, 1, 256);
  const startedAt = performance.now();
  const deadline = startedAt + durationMs;
  const memory = new Uint32Array((memoryMiB * 1024 * 1024) / 4);
  let state = 0x6d2b79f5;
  for (let index = 0; index < memory.length; index++) {
    state = (Math.imul(state ^ index, 1664525) + 1013904223) >>> 0;
    memory[index] = state;
  }

  const modulus = (1n << 521n) - 1n;
  let number = 7n;
  let units = 0;
  let lastReport = startedAt;
  const seed = String(settings.seed || 'eyeofgod-decoy');

  while (!cancelRequested && performance.now() < deadline) {
    const digest = await chainedHash(seed, units, chainRounds);
    state = new DataView(digest.buffer).getUint32(0, false);
    for (let index = 0; index < memoryTouches; index++) {
      state = (Math.imul(state ^ index, 1664525) + 1013904223) >>> 0;
      const slot = state % memory.length;
      const other = (slot + 104729) % memory.length;
      memory[slot] = (memory[slot] ^ memory[other] ^ state) >>> 0;
    }
    for (let step = 0; step < modularSteps; step++) number = (number * number) % modulus;
    units++;

    const now = performance.now();
    if (now - lastReport >= 120) {
      self.postMessage({
        type: 'progress', progress: Math.min(1, Math.max(0, (now - startedAt) / durationMs)),
        units, digest: toHex(digest)
      });
      lastReport = now;
    }
    await new Promise(resolve => setTimeout(resolve, 0));
  }

  const elapsedMs = Math.round(performance.now() - startedAt);
  self.postMessage({
    type: cancelRequested ? 'cancelled' : 'complete',
    progress: cancelRequested ? Math.min(1, elapsedMs / durationMs) : 1,
    units, elapsedMs, memoryMiB
  });
}
self.onmessage = event => {
  const message = event.data || {};
  if (message.type === 'self-test') {
    self.postMessage({ type: 'self-test', ok: typeof crypto !== 'undefined' && !!crypto.subtle });
    return;
  }
  if (message.type === 'cancel') { cancelRequested = true; return; }
  if (message.type === 'start') {
    runWorkload(message).catch(error => {
      self.postMessage({ type: 'error', message: String(error && error.message ? error.message : error) });
    });
  }
};