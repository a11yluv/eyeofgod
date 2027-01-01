'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../../assets/js/shared/system-check.js'), 'utf8');
const standaloneSource = fs.readFileSync(require.resolve('../standalone/runtime/assets/js/shared/system-check.js'), 'utf8');
const workerSource = fs.readFileSync(require.resolve('../../assets/js/gate/pow-worker.js'), 'utf8');
const standaloneWorkerSource = fs.readFileSync(require.resolve('../standalone/runtime/assets/js/gate/pow-worker.js'), 'utf8');
assert.equal(standaloneSource, source, 'Standalone HTE checks must match hosted HTE checks.');
assert.equal(standaloneWorkerSource, workerSource, 'Standalone EPoW worker must match hosted EPoW worker.');
assert.match(source, /checkMainPbkdf2/);
assert.match(source, /worker\.postMessage\(\{mode:'self-test', wasmUrl:wasmUrl\}\)/);
assert.match(workerSource, /pbkdf2KnownAnswer/);
assert.match(workerSource, /loadEpowKernel\(wasmUrl\)/);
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
process.stdout.write('EOG system-check workload governor tests passed.\n');
