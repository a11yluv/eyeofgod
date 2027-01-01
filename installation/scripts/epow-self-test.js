'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const paths = ['assets/wasm/epow-kernel.wasm', 'installation/standalone/runtime/assets/wasm/epow-kernel.wasm'];

function bigintToLimbs(value, target) {
  let remaining = value;
  for (let index = 0; index < 17; index++) { target[index] = Number(remaining & 0xffffffffn); remaining >>= 32n; }
}
function limbsToBigint(source) {
  let value = 0n;
  for (let index = 16; index >= 0; index--) value = (value << 32n) + BigInt(source[index]);
  return value;
}
function referenceMix(words, rounds, accesses, initialSeed) {
  const memory = new Uint32Array(words);
  let seed = initialSeed >>> 0;
  for (let index = 0; index < words; index++) { seed = (Math.imul(seed ^ index, 1664525) + 1013904223) >>> 0; memory[index] = seed; }
  for (let round = 0; round < rounds; round++) {
    for (let access = 0; access < accesses; access++) {
      seed = (Math.imul(seed ^ (round + access), 1664525) + 1013904223) >>> 0;
      const index = seed % words, next = (index + 104729) % words;
      memory[index] = (memory[index] ^ memory[next] ^ seed) >>> 0;
    }
  }
  return { memory, seed };
}

async function verifyBinary(path) {
  const bytes = fs.readFileSync(path);
  assert.deepEqual(Array.from(bytes.subarray(0, 8)), [0,97,115,109,1,0,0,0], path + ' must be a WebAssembly v1 module');
  const { instance } = await WebAssembly.instantiate(bytes, {}), kernel = instance.exports;
  for (const name of ['memory','eog_alloc','eog_mix_memory','eog_submath','eog_modular_work']) assert.ok(kernel[name], path + ' missing export ' + name);
  const needed = 131072 + 1024 * 1024;
  if (kernel.memory.buffer.byteLength < needed) kernel.memory.grow(Math.ceil((needed - kernel.memory.buffer.byteLength) / 65536));
  for (const fixture of [{words:64,rounds:4,accesses:8,seed:0x12345678},{words:1024,rounds:9,accesses:31,seed:0xfedcba98},{words:4096,rounds:11,accesses:47,seed:0x0badc0de}]) {
    const pointer = kernel.eog_alloc(fixture.words * 4) >>> 0;
    const wasmSeed = kernel.eog_mix_memory(pointer, fixture.words, fixture.rounds, fixture.accesses, fixture.seed) >>> 0;
    const actual = new Uint32Array(kernel.memory.buffer, pointer, fixture.words);
    const expected = referenceMix(fixture.words, fixture.rounds, fixture.accesses, fixture.seed);
    assert.equal(wasmSeed, expected.seed, path + ' memory mix seed mismatch');
    assert.deepEqual(Array.from(actual), Array.from(expected.memory), path + ' memory mix output mismatch');
  }
  let expectedSubmath = BigInt(0x12345678);
  for (let step = 0; step < 10; step++) expectedSubmath = expectedSubmath * expectedSubmath % 4294967291n;
  assert.equal(kernel.eog_submath(0x12345678, 10) >>> 0, Number(expectedSubmath));
  const mersenne = (1n << 521n) - 1n;
  const vectors = [5n,2n,mersenne-1n,mersenne-2n,BigInt('0x123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef')];
  for (let index = 0; index < 32; index++) vectors.push(BigInt('0x' + crypto.createHash('sha256').update('eog-hte-' + index).digest('hex')) % mersenne);
  for (let index = 0; index < vectors.length; index++) {
    const pointer = kernel.eog_alloc(17 * 4) >>> 0, limbs = new Uint32Array(kernel.memory.buffer, pointer, 17);
    const initial = vectors[index] < 2n ? 5n : vectors[index];
    bigintToLimbs(initial, limbs);
    const steps = 1 + (index % 19);
    kernel.eog_modular_work(pointer, steps);
    let expected = initial;
    for (let step = 0; step < steps; step++) expected = expected * expected % mersenne;
    assert.equal(limbsToBigint(limbs), expected, path + ' Mersenne-521 mismatch');
  }
  console.log(path + ': HTE known answers and EPoW kernels passed.');
}

(async () => {
  const root = fs.readFileSync(paths[0]), standalone = fs.readFileSync(paths[1]);
  assert.deepEqual(standalone, root, 'Standalone installer WASM must match hosted WASM.');
  for (const path of paths) await verifyBinary(path);
  console.log('EOG HTE and EPoW WASM verification passed.');
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
