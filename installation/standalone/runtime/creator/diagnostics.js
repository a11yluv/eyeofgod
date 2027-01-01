(async () => {
  'use strict';

  const base = new URL('../', document.baseURI);
  const body = document.getElementById('results');
  const summary = document.getElementById('summary');
  const updated = document.getElementById('updated');
  const runButton = document.getElementById('run');
  const runSelect = document.getElementById('run-select');
  const filterSelect = document.getElementById('filter-select');
  const exportButton = document.getElementById('export');
  const consoleOutput = document.getElementById('console-output');
  const consoleCount = document.getElementById('console-count');
  const copyConsoleButton = document.getElementById('copy-console');
  const url = path => new URL(path, base).href;
  const tests = [];
  const cache = new Map();
  const pages = new Map();
  const consoleLines = [];
  let config = null;
  let scanning = false;

  function add(area, name, detail, fn) {
    tests.push({ area, name, detail, fn });
  }

  function assert(condition, message) {
    if (!condition) throw new Error(message || 'Expected condition was not met.');
    return true;
  }

  async function fetchResponse(path, method = 'GET', absolute = false) {
    const target = absolute ? path : url(path);
    const key = method + ' ' + target;
    if (cache.has(key)) return cache.get(key);
    const promise = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        let response = await fetch(target, {
          method, cache: 'no-store', credentials: 'same-origin',
          redirect: 'error', signal: controller.signal
        });
        if (method === 'HEAD' && [405, 501].includes(response.status)) {
          response = await fetch(target, {
            method: 'GET', cache: 'no-store', credentials: 'same-origin',
            redirect: 'error', signal: controller.signal
          });
        }
        if (!response.ok) throw new Error('HTTP ' + response.status + ' for ' + target);
        return response;
      } finally {
        clearTimeout(timer);
      }
    })();
    cache.set(key, promise);
    try { return await promise; }
    catch (error) { cache.delete(key); throw error; }
  }

  async function fetchText(path, absolute = false) {
    const target = absolute ? path : url(path);
    const key = 'TEXT ' + target;
    if (cache.has(key)) return cache.get(key);
    const promise = (async () => await (await fetchResponse(path, 'GET', absolute)).text())();
    cache.set(key, promise);
    try { return await promise; } catch (error) { cache.delete(key); throw error; }
  }

  async function fetchPage(path) {
    if (pages.has(path)) return pages.get(path);
    const promise = fetchText(path).then(markup => {
      if (typeof DOMParser !== 'function') throw new Error('DOMParser is unavailable.');
      return new DOMParser().parseFromString(markup, 'text/html');
    });
    pages.set(path, promise);
    try { return await promise; } catch (error) { pages.delete(path); throw error; }
  }

  async function loadConfig() {
    if (config) return config;
    config = await (await fetchResponse('config.json')).json();
    return config;
  }

  function workerHandshake(path) {
    return new Promise((resolve, reject) => {
      let worker;
      const timeout = setTimeout(() => {
        worker?.terminate();
        reject(new Error('No self-test response within 3 seconds.'));
      }, 3000);
      try {
        worker = new Worker(url(path));
        worker.onmessage = event => {
          clearTimeout(timeout);
          worker.terminate();
          if (event.data?.type === 'self-test' && event.data.ok === true) resolve(true);
          else reject(new Error('Worker returned an invalid self-test response.'));
        };
        worker.onerror = event => {
          clearTimeout(timeout);
          worker.terminate();
          reject(new Error(event.message || 'Worker failed to start.'));
        };
        worker.postMessage({ mode: 'self-test' });
      } catch (error) {
        clearTimeout(timeout);
        worker?.terminate();
        reject(error);
      }
    });
  }

  function imageLoads(path) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      const timeout = setTimeout(() => reject(new Error('Image load timed out.')), 5000);
      image.onload = () => { clearTimeout(timeout); resolve(true); };
      image.onerror = () => { clearTimeout(timeout); reject(new Error('Image could not be loaded.')); };
      image.src = url(path);
    });
  }

  const assetPaths = [
    'config.json', 'gate.html', 'verified.html', 'protect.js', 'protect.css',
    'admin.html', 'v2/admin.html',
    'assets/css/admin.css', 'assets/css/index.css', 'assets/css/verified.css',
    'assets/images/eye-base.png', 'assets/images/eye-pupil.png',
    'assets/js/decoys/admin.js', 'assets/js/decoys/bodies.js',
    'assets/js/decoys/decoy-workload.js', 'assets/js/decoys/viewer-confidence.js',
    'assets/js/gate/index.js', 'assets/js/gate/pow-worker.js',
    'assets/js/shared/config.js', 'assets/js/shared/device-profile.js',
    'assets/js/shared/system-check.js', 'assets/js/site/verified.js',
    'assets/js/workers/decoy-worker.js', 'assets/wasm/epow-kernel.wasm',
    'creator/diagnostics.html', 'creator/diagnostics.js', 'creator/diagnostics.css',
    'creator/.htaccess.example', 'creator/nginx-location.conf.example', 'creator/README.md'
  ];

  for (const path of assetPaths) {
    add('INSTALLED FILES', 'Asset exists: ' + path, 'HEAD request verifies the installed package file is reachable.', async () => {
      await fetchResponse(path, 'HEAD');
      return true;
    });
  }

  add('CONFIGURATION', 'Configuration loads and parses', 'Fetch and parse the installed runtime config.json.', async () => {
    const value = await loadConfig();
    assert(value && typeof value === 'object', 'Config is not a JSON object.');
    return true;
  });

  const configTests = [
    ['Schema version is supported', c => c.schemaVersion === 1],
    ['Clearance protocol version is positive', c => Number.isInteger(c.protocol?.clearanceVersion) && c.protocol.clearanceVersion > 0],
    ['Assessment protocol version is positive', c => Number.isInteger(c.protocol?.assessmentVersion) && c.protocol.assessmentVersion > 0],
    ['Session token alphabet has 32 symbols', c => typeof c.protocol?.tokenAlphabet === 'string' && c.protocol.tokenAlphabet.length === 32],
    ['Session token length is eight', c => c.protocol?.tokenLength === 8],
    ['Proof algorithm is SHA-256', c => c.protocol?.proofAlgorithm === 'SHA-256'],
    ['Gate profile is valid', c => ['phone', 'standard', 'cli', 'shadowrealm'].includes(c.gate?.profile)],
    ['Gate profile mode is valid', c => ['adaptive', 'fixed'].includes(c.gate?.profileMode)],
    ['Successful gate page is verified.html', c => c.gate?.successPage === 'verified.html'],
    ['Gate worker path is configured', c => c.gate?.worker === 'assets/js/gate/pow-worker.js'],
    ['Phone profile uses 20 chain rounds', c => c.gate?.profiles?.phone?.chainRounds === 20],
    ['Phone profile difficulty is 12 bits', c => c.gate?.profiles?.phone?.difficultyBits === 12],
    ['Phone profile memory stays at or below 16 MiB', c => c.gate?.profiles?.phone?.memoryMiB <= 16],
    ['Standard profile has positive memory', c => Number(c.gate?.profiles?.standard?.memoryMiB) > 0],
    ['CLI profile has positive chain rounds', c => Number(c.gate?.profiles?.cli?.chainRounds) > 0],
    ['Shadowrealm profile has positive chain rounds', c => Number(c.gate?.profiles?.shadowrealm?.chainRounds) > 0],
    ['Decoy work duration is at most 30 seconds', c => c.decoyWorkload?.maximumDurationMs <= 30000],
    ['Decoy working memory is at most 16 MiB', c => c.decoyWorkload?.maximumMemoryMiB <= 16],
    ['Only one decoy worker is allowed per page', c => c.decoyWorkload?.workersPerPage === 1],
    ['Decoy workloads yield to the event loop', c => c.decoyWorkload?.yielding === true],
    ['Decoy workloads are cancellable', c => c.decoyWorkload?.cancellable === true],
    ['Credential collection is disabled', c => c.restrictions?.collectCredentials === false],
    ['Request IP collection is disabled', c => c.restrictions?.collectRequestIp === false],
    ['Viewer profiles are not transmitted', c => c.restrictions?.transmitViewerProfile === false],
    ['Viewer profiles are not persisted', c => c.restrictions?.persistViewerProfile === false],
    ['Honeypots cannot issue clearance', c => c.restrictions?.issueClearanceFromHoneypot === false],
    ['Infinite workloads are disabled', c => c.restrictions?.infiniteWorkload === false],
    ['Visitor browser freeze is disabled', c => c.restrictions?.freezeVisitorBrowser === false],
    ['navigator.webdriver is not used for Viewer Confidence', c => c.restrictions?.useNavigatorWebdriverInViewerConfidence === false],
    ['Robots.txt is not treated as access control', c => c.restrictions?.robotsTxtIsAccessControl === false]
  ];
  for (const [name, predicate] of configTests) {
    add('CONFIGURATION', name, 'Validate a specific installation configuration invariant.', async () => {
      const value = await loadConfig();
      return assert(predicate(value), 'Configuration invariant failed: ' + name);
    });
  }

  const browserTests = [
    ['Secure browser context', () => window.isSecureContext === true],
    ['Web Crypto API exists', () => Boolean(window.crypto?.subtle)],
    ['SHA-256 known-answer check', async () => {
      const bytes = new TextEncoder().encode('abc');
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
      const hex = [...digest].map(value => value.toString(16).padStart(2, '0')).join('');
      return hex === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
    }],
    ['TextEncoder exists', () => typeof TextEncoder === 'function'],
    ['TextDecoder exists', () => typeof TextDecoder === 'function'],
    ['BigInt arithmetic works', () => BigInt(7) * BigInt(7) === BigInt(49)],
    ['Web Workers are supported', () => typeof Worker === 'function'],
    ['Fetch API is supported', () => typeof fetch === 'function'],
    ['AbortController is supported', () => typeof AbortController === 'function'],
    ['Promise API is supported', () => typeof Promise === 'function'],
    ['URL API is supported', () => new URL('https://example.invalid').hostname === 'example.invalid'],
    ['Blob API is supported', () => new Blob(['EOG']).size === 3],
    ['Performance API is supported', () => Boolean(performance && typeof performance.now === 'function')],
    ['Session storage round-trip works', () => {
      const key = 'eog-diagnostics-' + Math.random().toString(36).slice(2);
      try {
        sessionStorage.setItem(key, 'ok');
        const valid = sessionStorage.getItem(key) === 'ok';
        sessionStorage.removeItem(key);
        return valid;
      } catch (_) { return false; }
    }],
    ['Document has a usable origin', () => location.origin !== 'null']
  ];
  for (const [name, fn] of browserTests) {
    add('BROWSER', name, 'Check a browser capability used by the installed gate.', async () => {
      return assert(await fn(), 'Browser capability check failed: ' + name);
    });
  }

  const htmlPages = [
    'gate.html', 'verified.html', 'admin.html', 'v2/admin.html', 'creator/diagnostics.html'
  ];
  for (const page of htmlPages) {
    const title = page;
    add('HTML ROUTES', title + ' responds', 'Confirm the installed HTML route can be fetched.', async () => {
      await fetchResponse(page);
      return true;
    });
    add('HTML ROUTES', title + ' declares English language', 'Parse the HTML route and check the document language.', async () => {
      const doc = await fetchPage(page);
      return assert(/^en(?:-|$)/i.test(doc.documentElement.lang), 'Missing lang=en.');
    });
    add('HTML ROUTES', title + ' has a title', 'Check the route has a non-empty document title.', async () => {
      const doc = await fetchPage(page);
      return assert(Boolean(doc.title.trim()), 'Document title is empty.');
    });
    add('HTML ROUTES', title + ' declares viewport', 'Check the route includes responsive viewport metadata.', async () => {
      const doc = await fetchPage(page);
      return assert(Boolean(doc.querySelector('meta[name="viewport"]')), 'Viewport meta is missing.');
    });
    add('HTML ROUTES', title + ' declares CSP', 'Check the route has a Content Security Policy.', async () => {
      const doc = await fetchPage(page);
      return assert(Boolean(doc.querySelector('meta[http-equiv="Content-Security-Policy" i]')), 'CSP meta is missing.');
    });
  }

  const securityTests = [
    ['Gate CSP sets default-src self', async () => /default-src\s+'self'/i.test(await fetchText('gate.html'))],
    ['Gate CSP disables base URI changes', async () => /base-uri\s+'none'/i.test(await fetchText('gate.html'))],
    ['Gate CSP disables object embedding', async () => /object-src\s+'none'/i.test(await fetchText('gate.html'))],
    ['Gate CSP restricts workers to self', async () => /worker-src\s+'self'/i.test(await fetchText('gate.html'))],
    ['Gate CSP permits WASM without unsafe-eval', async () => {
      const source = await fetchText('gate.html');
      return /wasm-unsafe-eval/i.test(source) && !/script-src[^;]*['"]unsafe-eval['"]/i.test(source);
    }],
    ['Gate CSP disables external frames', async () => /frame-src\s+'none'/i.test(await fetchText('gate.html'))],
    ['Gate CSP restricts form submission', async () => /form-action\s+'self'/i.test(await fetchText('gate.html'))],
    ['Gate source does not contain inline JavaScript', async () => {
      const source = await fetchText('gate.html');
      return !/<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?\S[\s\S]*?<\/script>/i.test(source);
    }],
    ['Gate source has no inline event handlers', async () => !/\son[a-z]+\s*=/i.test(await fetchText('gate.html'))],
    ['Honeypot pages include noindex metadata', async () => {
      const [a,b] = await Promise.all([fetchPage('admin.html'),fetchPage('v2/admin.html')]);
      return [a,b].every(doc => /noindex/i.test(doc.querySelector('meta[name="robots"]')?.content || ''));
    }],
    ['Creator diagnostics includes noindex metadata', async () => {
      const doc = await fetchPage('creator/diagnostics.html');
      return /noindex/i.test(doc.querySelector('meta[name="robots"]')?.content || '');
    }],
    ['Creator diagnostics uses same-origin scripts', async () => {
      const doc = await fetchPage('creator/diagnostics.html');
      return Array.from(doc.scripts).every(script => !script.src || new URL(script.src, doc.baseURI).origin === location.origin);
    }],
    ['Creator diagnostics has no password input or credential form', async () => {
      const doc = await fetchPage('creator/diagnostics.html');
      return doc.querySelectorAll('input[type="password"],form').length === 0;
    }],
    ['No HTML page embeds an iframe', async () => {
      const docs = await Promise.all(htmlPages.map(fetchPage));
      return docs.every(doc => doc.querySelectorAll('iframe,object,embed').length === 0);
    }],
    ['Public pages do not embed private-key markers', async () => {
      const source = await fetchText('gate.html') + await fetchText('verified.html');
      return !/BEGIN [A-Z0-9 ]*PRIVATE KEY/i.test(source);
    }]
  ];
  for (const [name, fn] of securityTests) {
    add('SECURITY', name, 'Check restrictive same-origin policies and public-page boundaries.', async () => {
      return assert(await fn(), 'Security check failed: ' + name);
    });
  }

  add('WORKERS', 'Proof worker starts and responds', 'Run the lightweight self-test handshake without doing proof-of-work.', async () => {
    await workerHandshake(config?.gate?.worker || 'assets/js/gate/pow-worker.js');
    return true;
  });
  add('WORKERS', 'Decoy worker starts and responds', 'Run the lightweight worker self-test handshake without decoy workload.', async () => {
    await workerHandshake(config?.honeypots?.rootAdmin?.worker || 'assets/js/workers/decoy-worker.js');
    return true;
  });
  add('WASM', 'WebAssembly proof kernel validates', 'Fetch the shipped WASM module and validate its binary format.', async () => {
    const response = await fetchResponse('assets/wasm/epow-kernel.wasm');
    const bytes = await response.arrayBuffer();
    return assert(typeof WebAssembly === 'object' && WebAssembly.validate(bytes), 'WASM validation failed.');
  });
  add('IMAGES', 'Eye base image loads', 'Load the installed base eye artwork.', async () => imageLoads('assets/images/eye-base.png'));
  add('IMAGES', 'Eye pupil image loads', 'Load the installed pupil artwork.', async () => imageLoads('assets/images/eye-pupil.png'));

  const robotsUrl = new URL('../../robots.txt', document.baseURI).href;
  add('ROBOTS', 'robots.txt responds', 'Check the crawler rules installed alongside the runtime.', async () => {
    await fetchResponse(robotsUrl, 'GET', true);
    return true;
  });
  add('ROBOTS', 'robots.txt excludes the Northstar decoy', 'Decoy pages should not appear in crawler results.', async () => /Disallow:\s*[^\\n]*eyeofgod\/admin\.html/i.test(await fetchText(robotsUrl, true)));
  add('ROBOTS', 'robots.txt excludes THE BODIES decoy', 'The second decoy route should not appear in crawler results.', async () => /Disallow:\s*[^\\n]*eyeofgod\/v2\/admin\.html/i.test(await fetchText(robotsUrl, true)));
  add('ROBOTS', 'robots.txt excludes creator diagnostics', 'The private creator diagnostics route should not be crawled.', async () => /Disallow:\s*[^\\n]*eyeofgod\/creator\//i.test(await fetchText(robotsUrl, true)));
  add('ROBOTS', 'robots.txt excludes clearance token URLs', 'Tokenised query-string URL variants should not be crawled.', async () => /Disallow:\s*\/\*\?eg=/i.test(await fetchText(robotsUrl, true)));
  add('ROBOTS', 'robots.txt does not block proof worker scripts', 'Robots policy must not block browser resources needed by the gate.', async () => !/Disallow:\s*[^\\n]*(?:pow-worker|decoy-worker)\.js/i.test(await fetchText(robotsUrl, true)));
  add('ROBOTS', 'robots.txt explicitly allows runtime assets', 'Styles, scripts, images and Web Workers remain fetchable to crawlers.', async () => /Allow:\s*[^\\n]*eyeofgod\/assets\//i.test(await fetchText(robotsUrl, true)));

  add('DIAGNOSTICS UI', 'Diagnostic catalogue contains at least 100 checks', 'The standalone diagnostics catalogue must exceed 100 individual checks.', async () => tests.length >= 100);
  add('DIAGNOSTICS UI', 'Diagnostic names are unique', 'Unique labels keep the spreadsheet and CSV export unambiguous.', async () => new Set(tests.map(test => test.name)).size === tests.length);
  add('DIAGNOSTICS UI', 'Run selector is present', 'The diagnostics selection dropdown must exist.', async () => Boolean(runSelect));
  add('DIAGNOSTICS UI', 'Result filter is present', 'The PASS/FAIL/NOT RUN dropdown must exist.', async () => Boolean(filterSelect));
  add('DIAGNOSTICS UI', 'Console panel is present', 'The expandable diagnostics console must exist.', async () => Boolean(consoleOutput));
  add('DIAGNOSTICS UI', 'CSV export control is present', 'The result grid should be exportable for spreadsheet review.', async () => Boolean(exportButton));
  add('DIAGNOSTICS UI', 'Result table exists', 'The diagnostics spreadsheet table body must exist.', async () => Boolean(body));
  add('DIAGNOSTICS UI', 'Every test has a result row', 'The generated table must contain one row for each registered test.', async () => body.rows.length === tests.length);
  add('DIAGNOSTICS UI', 'Every test belongs to a named area', 'Every test must have a category for filtering.', async () => tests.every(test => typeof test.area === 'string' && test.area.length > 0));
  add('DIAGNOSTICS UI', 'Every test has a human-readable description', 'Every row must explain what it checks.', async () => tests.every(test => typeof test.detail === 'string' && test.detail.length > 0));
  add('DIAGNOSTICS UI', 'Summary uses an accessible live region', 'Screen readers should receive scan progress and outcomes.', async () => summary.getAttribute('aria-live') === 'polite' || summary.parentElement?.getAttribute('aria-live') === 'polite');
  add('DIAGNOSTICS UI', 'Console uses a preformatted output surface', 'Console output should preserve timestamps and one-result-per-line formatting.', async () => consoleOutput.tagName === 'PRE');

  if (tests.length < 100) throw new Error('Diagnostics test catalogue unexpectedly contains fewer than 100 checks: ' + tests.length);

  function appendConsole(level, name, message) {
    const entry = '[' + new Date().toISOString() + '] ' + level.toUpperCase() + ' ' + name + ' — ' + message;
    consoleLines.push(entry);
    if (consoleLines.length > 350) consoleLines.splice(0, consoleLines.length - 350);
    consoleOutput.textContent = consoleLines.join('\n');
    consoleCount.textContent = consoleLines.length + ' entries';
    if (level === 'FAIL') console.warn('[EOG diagnostics]', name, message);
    else console.info('[EOG diagnostics]', name, message);
  }

  function buildRowsAndOptions() {
    const areas = [...new Set(tests.map(test => test.area))];
    for (const area of areas) {
      const group = document.createElement('optgroup');
      group.label = area;
      const groupOption = document.createElement('option');
      groupOption.value = 'area:' + area;
      groupOption.textContent = 'Run all ' + area + ' checks';
      group.append(groupOption);
      tests.forEach((test, index) => {
        if (test.area !== area) return;
        const option = document.createElement('option');
        option.value = 'test:' + index;
        option.textContent = test.name;
        group.append(option);
      });
      runSelect.append(group);
    }
    body.replaceChildren();
    tests.forEach((test, index) => {
      const row = document.createElement('tr');
      row.dataset.index = String(index);
      const number = document.createElement('td');
      number.textContent = String(index + 1).padStart(3, '0');
      const area = document.createElement('td');
      area.textContent = test.area;
      const name = document.createElement('td');
      name.textContent = test.name;
      const detail = document.createElement('td');
      detail.textContent = test.detail;
      const result = document.createElement('td');
      result.className = 'running';
      result.textContent = 'NOT RUN';
      result.dataset.result = 'wait';
      row.append(number, area, name, detail, result);
      body.append(row);
    });
  }

  function applyFilter() {
    const value = filterSelect.value;
    for (const row of body.rows) {
      row.hidden = value !== 'all' && row.querySelector('td:last-child')?.dataset.result !== value;
    }
  }

  function selectedTests() {
    const value = runSelect.value;
    if (value === 'all') return tests.slice();
    if (value.startsWith('area:')) return tests.filter(test => test.area === value.slice(5));
    if (value.startsWith('test:')) {
      const index = Number(value.slice(5));
      return Number.isInteger(index) && tests[index] ? [tests[index]] : [];
    }
    return [];
  }

  async function runTests(selected) {
    if (scanning || !selected.length) return;
    scanning = true;
    runButton.disabled = true;
    runButton.textContent = 'RUNNING…';
    let cursor = 0;
    let passed = 0;
    let failed = 0;
    appendConsole('INFO', 'RUN', selected.length + ' selected checks started.');
    summary.textContent = 'RUNNING ' + selected.length + ' CHECKS · ' + tests.length + ' REGISTERED';

    async function runner() {
      while (cursor < selected.length) {
        const test = selected[cursor++];
        const index = tests.indexOf(test);
        const row = body.querySelector('tr[data-index="' + index + '"]');
        const resultCell = row?.querySelector('td:last-child');
        if (resultCell) {
          resultCell.textContent = 'RUNNING';
          resultCell.dataset.result = 'wait';
          resultCell.className = 'running';
        }
        applyFilter();
        const started = performance.now();
        try {
          const value = await test.fn();
          if (value === false) throw new Error('Expected condition returned false.');
          const detail = typeof value === 'string' ? value : test.detail;
          if (row) row.querySelector('td:nth-child(4)').textContent = detail;
          if (resultCell) {
            resultCell.textContent = 'PASS';
            resultCell.dataset.result = 'pass';
            resultCell.className = 'pass';
          }
          passed++;
          appendConsole('PASS', test.name, detail + ' (' + (performance.now() - started).toFixed(1) + ' ms)');
        } catch (error) {
          const message = error?.message || String(error);
          if (row) row.querySelector('td:nth-child(4)').textContent = message;
          if (resultCell) {
            resultCell.textContent = 'FAIL';
            resultCell.dataset.result = 'fail';
            resultCell.className = 'fail';
          }
          failed++;
          appendConsole('FAIL', test.name, message);
        }
        applyFilter();
        summary.textContent = 'PASSED ' + passed + ' · FAILED ' + failed + ' · RUNNING ' + (selected.length - passed - failed);
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }

    try {
      await Promise.all(Array.from({ length: Math.min(6, selected.length) }, () => runner()));
    } finally {
      scanning = false;
      runButton.disabled = false;
      runButton.textContent = 'RUN SELECTED';
      summary.textContent = 'PASSED ' + passed + ' / ' + selected.length + ' · FAILED ' + failed + ' · REGISTERED ' + tests.length;
      updated.textContent = 'Last run: ' + new Date().toLocaleString() + ' · elapsed checks are local to this authenticated browser.';
      appendConsole('INFO', 'SUMMARY', passed + ' passed, ' + failed + ' failed, ' + selected.length + ' total.');
      applyFilter();
    }
  }

  function exportCsv() {
    const headers = ['#', 'AREA', 'CHECK', 'DETAIL / OUTPUT', 'RESULT'];
    const rows = [headers];
    for (const row of body.rows) {
      rows.push(Array.from(row.cells).map(cell => cell.textContent.trim()));
    }
    const csv = rows.map(row => row.map(value => '"' + String(value).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const href = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = href;
    link.download = 'eog-diagnostics-' + new Date().toISOString().replace(/[:.]/g, '-') + '.csv';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
    appendConsole('INFO', 'EXPORT', 'CSV result spreadsheet downloaded.');
  }

  runButton.addEventListener('click', () => runTests(selectedTests()));
  filterSelect.addEventListener('change', applyFilter);
  exportButton.addEventListener('click', exportCsv);
  copyConsoleButton.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(consoleOutput.textContent);
      appendConsole('PASS', 'COPY CONSOLE', 'Console output copied to the clipboard.');
    } catch (_) {
      appendConsole('FAIL', 'COPY CONSOLE', 'Clipboard access was denied. Select the console text and copy it manually.');
    }
  });
  buildRowsAndOptions();
  runSelect.value = 'all';
  filterSelect.value = 'all';
  await loadConfig().catch(error => appendConsole('FAIL', 'CONFIGURATION PREFLIGHT', error.message));
  appendConsole('INFO', 'CATALOGUE', tests.length + ' diagnostics checks registered.');
  await runTests(tests);
})().catch(error => {
  const summary = document.getElementById('summary');
  const updated = document.getElementById('updated');
  const consoleOutput = document.getElementById('console-output');
  if (summary) summary.textContent = 'DIAGNOSTICS ERROR';
  if (updated) updated.textContent = String(error?.message || error);
  if (consoleOutput) consoleOutput.textContent += '\n[BOOT ERROR] ' + String(error?.stack || error);
  console.error('[EOG diagnostics bootstrap]', error);
})();
