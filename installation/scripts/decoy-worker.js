'use strict';

const encoder = new TextEncoder();
let cancelled = false;

async function hash(value) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', value));
}
async function chain(seed, counter, rounds) {
  let digest = await hash(encoder.encode(seed + '|' + counter));
  for (let round = 1; round < rounds; round++) {
    const block = new Uint8Array(36);
    block.set(digest);
    new DataView(block.buffer).setUint32(32, round, false);
    digest = await hash(block);
  }
  return digest;
}
async function execute(config) {
  cancelled = false;
  const durationMs = Math.max(1000, Math.min(30000, Number(config.durationMs) || 10000));
  const memoryMiB = Math.max(1, Math.min(16, Number(config.memoryMiB) || 8));
  const rounds = Math.max(8, Math.min(96, Number(config.chainRounds) || 72));
  const touches = Math.max(64, Math.min(8192, Number(config.memoryTouches) || 2048));
  const steps = Math.max(1, Math.min(256, Number(config.modularSteps) || 64));
  const start = performance.now();
  const deadline = start + durationMs;
  const memory = new Uint32Array(memoryMiB * 262144);
  let state = 0x6d2b79f5;
  for (let i = 0; i < memory.length; i++) {
    state = (Math.imul(state ^ i, 1664525) + 1013904223) >>> 0;
    memory[i] = state;
  }
  const modulus = (1n << 521n) - 1n;
  let integer = 5n;
  let batches = 0;
  while (!cancelled && performance.now() < deadline) {
    const digest = await chain(String(config.seed || 'eyeofgod'), batches, rounds);
    state = new DataView(digest.buffer).getUint32(0);
    for (let i = 0; i < touches; i++) {
      state = (Math.imul(state ^ i, 1664525) + 1013904223) >>> 0;
      const a = state % memory.length;
      const b = (a + 65521) % memory.length;
      memory[a] = (memory[a] ^ memory[b] ^ state) >>> 0;
    }
    for (let i = 0; i < steps; i++) integer = (integer * integer) % modulus;
    batches++;
    const elapsed = performance.now() - start;
    self.postMessage({ type: 'progress', progress: Math.min(1, elapsed / durationMs), batches });
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  self.postMessage({
    type: cancelled ? 'cancelled' : 'complete',
    progress: cancelled ? Math.min(1, (performance.now() - start) / durationMs) : 1,
    batches,
    elapsedMs: Math.round(performance.now() - start)
  });
}
self.onmessage = event => {
  const message = event.data || {};
  if (message.type === 'cancel') { cancelled = true; return; }
  if (message.type === 'start') execute(message).catch(error => self.postMessage({ type: 'error', message: String(error) }));
};