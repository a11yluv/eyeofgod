(async () => {
  'use strict';
  const base = new URL('../', document.baseURI);
  const body = document.getElementById('results');
  const summary = document.getElementById('summary');
  const updated = document.getElementById('updated');
  const runButton = document.getElementById('run');
  const url = path => new URL(path, base).href;
  const tests = [];
  let config = null;

  async function request(path, method = 'GET') {
    const response = await fetch(url(path), { method, cache: 'no-store', credentials: 'same-origin' });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response;
  }
  function add(name, detail, fn) { tests.push({ name, detail, fn }); }
  function workerHandshake(path) {
    return new Promise((resolve, reject) => {
      let worker;
      const timeout = setTimeout(() => { worker?.terminate(); reject(new Error('No handshake response within 3 seconds')); }, 3000);
      try {
        worker = new Worker(url(path));
        worker.onmessage = event => {
          if (event.data?.type !== 'self-test' || event.data.ok !== true) {
            clearTimeout(timeout); worker.terminate(); reject(new Error('Worker returned an invalid self-test response')); return;
          }
          clearTimeout(timeout); worker.terminate(); resolve('Worker started and returned its lightweight self-test response.');
        };
        worker.onerror = event => { clearTimeout(timeout); worker.terminate(); reject(new Error(event.message || 'Worker failed to start')); };
        worker.postMessage({ mode: 'self-test' });
      } catch (error) { clearTimeout(timeout); worker?.terminate(); reject(error); }
    });
  }
  function imageLoads(path) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      const timeout = setTimeout(() => reject(new Error('Image load timed out')), 4000);
      image.onload = () => { clearTimeout(timeout); resolve(image.naturalWidth + ' × ' + image.naturalHeight); };
      image.onerror = () => { clearTimeout(timeout); reject(new Error('Image could not be loaded')); };
      image.src = url(path);
    });
  }

  add('Configuration file', 'Load and parse runtime config.json.', async () => {
    const response = await request('config.json');
    config = await response.json();
    if (config.schemaVersion !== 1 || !config.gate || !config.honeypots || !config.decoyWorkload) throw new Error('Unsupported or incomplete config schema');
    return 'config.json loaded; schema version ' + config.schemaVersion + '.';
  });
  add('Gate entry page', 'Check the installed verification page is reachable.', async () => 'HTTP ' + (await request('index.html')).status);
  add('Session-check page', 'Check the clearance validation page is reachable.', async () => 'HTTP ' + (await request('verified.html')).status);
  add('Gate runtime script', 'Check the browser assessment and proof orchestration script.', async () => 'HTTP ' + (await request('assets/js/gate/index.js')).status);
  add('Proof worker runtime', 'Start the actual proof worker using a no-work self-test message.', async () => workerHandshake(config?.gate?.worker || 'assets/js/gate/pow-worker.js'));
  add('Eye base image', 'Load the primary eye asset.', async () => await imageLoads('assets/images/eye-base.png'));
  add('Eye pupil image', 'Load the layered pupil asset.', async () => await imageLoads('assets/images/eye-pupil.png'));
  add('Northstar honeypot', 'Check the first decoy route is installed.', async () => 'HTTP ' + (await request(config?.honeypots?.rootAdmin?.path || 'admin.html')).status);
  add('THE BODIES honeypot', 'Check the second decoy route is installed.', async () => 'HTTP ' + (await request(config?.honeypots?.bodies?.path || 'v2/admin.html')).status);
  add('Decoy workload controller', 'Check the shared workload controller script.', async () => 'HTTP ' + (await request('assets/js/decoys/decoy-workload.js')).status);
  add('Decoy worker runtime', 'Start the actual decoy worker using a no-work self-test message.', async () => workerHandshake(config?.honeypots?.rootAdmin?.worker || 'assets/js/workers/decoy-worker.js'));
  add('Web Crypto SHA-256', 'Run a known SHA-256 vector in this browser.', async () => {
    if (!crypto?.subtle) throw new Error('Web Crypto is unavailable (serve over HTTPS or localhost)');
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('abc')));
    const hex = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
    if (hex !== 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad') throw new Error('SHA-256 vector mismatch');
    return 'SHA-256 known-answer test passed.';
  });
  add('Session storage', 'Confirm tab-scoped clearance storage can be read and written.', async () => {
    const key = 'eog.creator.diagnostics.selftest';
    sessionStorage.setItem(key, 'ok');
    const value = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    if (value !== 'ok') throw new Error('sessionStorage round-trip failed');
    return 'sessionStorage read/write/remove passed.';
  });
  add('Worker support', 'Confirm the browser supports Web Workers.', async () => {
    if (typeof Worker !== 'function') throw new Error('Web Workers are unavailable');
    return 'Web Worker API is available.';
  });
  add('Bounded decoy workload', 'Check configured work stays inside worker-enforced caps.', async () => {
    const work = config?.decoyWorkload;
    if (!work) throw new Error('decoyWorkload configuration is missing');
    if (Number(work.maximumDurationMs) > 30000 || Number(work.maximumMemoryMiB) > 16 || Number(work.workersPerPage) > 1) throw new Error('Configured workload exceeds a hard worker cap');
    return 'Maximum ' + work.maximumDurationMs + ' ms, ' + work.maximumMemoryMiB + ' MiB, ' + work.workersPerPage + ' worker/page.';
  });
  add('Creator route served', 'Confirm the owner diagnostics route is active.', async () => {
    if (!location.pathname.endsWith('/creator/diagnostics.html')) throw new Error('Unexpected diagnostics route');
    return 'Creator diagnostics route is active.';
  });
  add('Gate content security policy', 'Check the gate declares a restrictive same-origin worker policy.', async () => {
    const html = await (await request('index.html')).text();
    if (!/Content-Security-Policy/i.test(html) || !/worker-src\s+'self'/i.test(html)) throw new Error('Expected gate Content-Security-Policy was not found');
    return 'Gate CSP meta policy is present.';
  });
  add('Creator tools are not linked publicly', 'Check the gate does not advertise the creator-only diagnostics path.', async () => {
    const html = await (await request('index.html')).text();
    if (/creator\/diagnostics/i.test(html)) throw new Error('Creator dashboard appears in public gate source');
    return 'Public gate does not link to creator diagnostics.';
  });

  async function runAll() {
    runButton.disabled = true;
    body.replaceChildren();
    summary.textContent = 'RUNNING ' + tests.length + ' TESTS';
    updated.textContent = 'Running checks against ' + location.origin + '…';
    let passed = 0;
    let failed = 0;
    for (let index = 0; index < tests.length; index++) {
      const test = tests[index];
      const row = document.createElement('tr');
      const number = document.createElement('td');
      const name = document.createElement('td');
      const detail = document.createElement('td');
      const result = document.createElement('td');
      number.textContent = String(index + 1).padStart(2, '0');
      name.textContent = test.name;
      detail.textContent = test.detail;
      result.textContent = 'RUNNING';
      result.className = 'running';
      row.append(number, name, detail, result);
      body.append(row);
      try {
        detail.textContent = await test.fn();
        result.textContent = 'PASS';
        result.className = 'pass';
        passed++;
      } catch (error) {
        result.textContent = 'FAIL';
        result.className = 'fail';
        detail.textContent = (error && error.message) ? error.message : String(error);
        failed++;
      }
      summary.textContent = 'PASSED ' + passed + ' / ' + tests.length + ' · FAILED ' + failed;
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    updated.textContent = 'Last run: ' + new Date().toLocaleString() + ' · checks run locally in this authenticated browser.';
    runButton.disabled = false;
  }
  runButton.addEventListener('click', runAll);
  await runAll();
})().catch(error => {
  const summary = document.getElementById('summary');
  const updated = document.getElementById('updated');
  if (summary) summary.textContent = 'DIAGNOSTICS ERROR';
  if (updated) updated.textContent = String(error && error.message ? error.message : error);
});
