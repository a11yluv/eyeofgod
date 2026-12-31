(() => {
  'use strict';

  const CLEARANCE_KEY = 'eyeofgod.clearance.v9';
  const ASSESSMENT_KEY = 'eyeofgod.assessment.v5';
  const QUICK_INTERVAL = 10000;
  const NETWORK_INTERVAL = 60000;

  const signals = {
    javascript: 0,
    resources: 0,
    rejections: 0,
    csp: 0,
    last: 'No runtime errors observed'
  };

  const tests = [
    { group: 'SESSION', tier: 'quick', name: 'Clearance record exists', run: () => Boolean(readClearance()) },
    { group: 'SESSION', tier: 'quick', name: 'Clearance protocol is v9', run: () => readClearance()?.version === 9 },
    { group: 'SESSION', tier: 'quick', name: 'Session token uses Base32 format', run: () => /^[A-HJ-NP-Z2-9]{8}$/.test(readClearance()?.token || '') },
    { group: 'SESSION', tier: 'quick', name: 'URL token matches stored token', run: () => (new URL(location.href)).searchParams.get('eg') === readClearance()?.token },
    { group: 'SESSION', tier: 'quick', name: 'Proof digest is 64 hexadecimal characters', run: () => /^[a-f0-9]{64}$/i.test(readClearance()?.proof || '') },
    { group: 'SESSION', tier: 'quick', name: 'Assessment record is readable', run: () => Boolean(window.eyeOfGodAssessment && typeof window.eyeOfGodAssessment === 'object') },

    { group: 'BROWSER', tier: 'quick', name: 'Secure browser context', run: () => window.isSecureContext === true },
    { group: 'BROWSER', tier: 'quick', name: 'Web Crypto API available', run: () => Boolean(window.crypto && window.crypto.subtle) },
    { group: 'BROWSER', tier: 'quick', name: 'SHA-256 digest completes', run: async () => {
      if (!window.crypto?.subtle) return false;
      const digest = await crypto.subtle.digest('SHA-256', new Uint8Array([69, 79, 71]));
      return digest.byteLength === 32;
    }},
    { group: 'BROWSER', tier: 'quick', name: 'Web Workers supported', run: () => typeof window.Worker === 'function' },
    { group: 'BROWSER', tier: 'quick', name: 'BigInt supported', run: () => typeof BigInt === 'function' },
    { group: 'BROWSER', tier: 'quick', name: 'TextEncoder supported', run: () => typeof window.TextEncoder === 'function' },
    { group: 'BROWSER', tier: 'quick', name: 'Session storage read/write works', run: () => {
      const key = 'eyeofgod.tests.probe.' + Date.now();
      try {
        sessionStorage.setItem(key, 'ok');
        const valid = sessionStorage.getItem(key) === 'ok';
        sessionStorage.removeItem(key);
        return valid;
      } catch (_) {
        try { sessionStorage.removeItem(key); } catch (_) {}
        return false;
      }
    }},

    { group: 'DOCUMENT', tier: 'quick', name: 'Document language is declared', run: () => Boolean(document.documentElement.lang.trim()) },
    { group: 'DOCUMENT', tier: 'quick', name: 'Page title is present', run: () => Boolean(document.title.trim()) },
    { group: 'DOCUMENT', tier: 'quick', name: 'Responsive viewport is configured', run: () => Boolean(document.querySelector('meta[name="viewport"]')) },
    { group: 'DOCUMENT', tier: 'quick', name: 'Main content landmark exists', run: () => Boolean(document.querySelector('main#site-content')) },
    { group: 'DOCUMENT', tier: 'quick', name: 'Page shell exists', run: () => Boolean(document.querySelector('#site-content .page-shell')) },
    { group: 'DOCUMENT', tier: 'quick', name: 'Exactly one primary page heading', run: () => document.querySelectorAll('#site-content .page-shell h1').length === 1 },
    { group: 'DOCUMENT', tier: 'quick', name: 'All expected content sections exist', run: () => ['about', 'how-it-works', 'limits'].every(id => Boolean(document.getElementById(id))) },
    { group: 'DOCUMENT', tier: 'quick', name: 'Footer exists', run: () => Boolean(document.querySelector('.site-footer')) },
    { group: 'DOCUMENT', tier: 'quick', name: 'HTML element IDs are unique', run: () => {
      const ids = Array.from(document.querySelectorAll('[id]')).map(element => element.id);
      return ids.length === new Set(ids).size;
    }},
    { group: 'DOCUMENT', tier: 'quick', name: 'Verified page is visible', run: () => document.documentElement.classList.contains('eyeofgod-verified') && getComputedStyle(document.body).visibility === 'visible' },

    { group: 'NAVIGATION', tier: 'quick', name: 'Main navigation has an accessible name', run: () => Boolean(document.querySelector('nav.site-nav[aria-label]')) },
    { group: 'NAVIGATION', tier: 'quick', name: 'Navigation targets resolve', run: () => {
      const links = Array.from(document.querySelectorAll('.site-nav a[href^="#"]'));
      return links.length >= 3 && links.every(link => Boolean(document.getElementById(link.getAttribute('href').slice(1))));
    }},
    { group: 'NAVIGATION', tier: 'quick', name: 'Every same-page anchor resolves', run: () => Array.from(document.querySelectorAll('a[href^="#"]')).every(link => {
      const target = link.getAttribute('href').slice(1);
      return Boolean(target && document.getElementById(target));
    })},
    { group: 'NAVIGATION', tier: 'quick', name: 'All links have accessible names', run: () => Array.from(document.querySelectorAll('a')).every(link => Boolean((link.getAttribute('aria-label') || link.textContent || '').trim())) },
    { group: 'NAVIGATION', tier: 'quick', name: 'Brand link has an accessible label', run: () => Boolean(document.querySelector('a.brand[aria-label]')) },
    { group: 'NAVIGATION', tier: 'quick', name: 'Buttons have accessible names', run: () => Array.from(document.querySelectorAll('button')).every(button => Boolean((button.getAttribute('aria-label') || button.textContent || '').trim())) },

    { group: 'INTERFACE', tier: 'quick', name: 'Main stylesheet is loaded', run: () => {
      const link = document.querySelector('link[href*="assets/css/site.css"]');
      return Boolean(link && link.sheet);
    }},
    { group: 'INTERFACE', tier: 'quick', name: 'Diagnostics stylesheet is loaded', run: () => {
      const link = document.querySelector('link[href*="tests/panel.css"]');
      return Boolean(link && link.sheet);
    }},
    { group: 'INTERFACE', tier: 'quick', name: 'Site session guard initialized', run: () => typeof window.eyeOfGodResetVerification === 'function' && document.documentElement.classList.contains('eyeofgod-verified') },
    { group: 'INTERFACE', tier: 'quick', name: 'Reset verification control exists', run: () => {
      const button = document.getElementById('reset-verification');
      return Boolean(button && button.type === 'button');
    }},
    { group: 'INTERFACE', tier: 'quick', name: 'Both eye marks are present', run: () => document.querySelectorAll('.eye-mark').length === 2 },
    { group: 'INTERFACE', tier: 'quick', name: 'All eye artwork has loaded', run: () => {
      const images = Array.from(document.querySelectorAll('.eye-mark img'));
      return images.length === 4 && images.every(image => image.complete && image.naturalWidth > 0 && image.naturalHeight > 0);
    }},
    { group: 'INTERFACE', tier: 'quick', name: 'Eye artwork uses same-origin assets', run: () => Array.from(document.querySelectorAll('.eye-mark img')).every(image => {
      try { return new URL(image.currentSrc || image.src, document.baseURI).origin === location.origin; }
      catch (_) { return false; }
    })},
    { group: 'INTERFACE', tier: 'quick', name: 'Diagnostics panel has rounded black outline', run: () => {
      const panel = document.getElementById('eog-test-panel');
      if (!panel) return false;
      const style = getComputedStyle(panel);
      return parseFloat(style.borderRadius) >= 8 && /rgb\(\s*0,\s*0,\s*0\s*\)|rgb\(\s*17,\s*17,\s*17\s*\)/i.test(style.borderTopColor);
    }},

    { group: 'SECURITY & RUNTIME', tier: 'quick', name: 'Content Security Policy is present', run: () => Boolean(document.querySelector('meta[http-equiv="Content-Security-Policy"]')) },
    {
      group: 'SECURITY & RUNTIME',
      tier: 'quick',
      name: 'CSP restricts scripts to same origin',
      run: () => {
        const policies = Array.from(document.getElementsByTagName('meta'))
          .filter(meta => (meta.getAttribute('http-equiv') || '').toLowerCase() === 'content-security-policy');
        if (!policies.length) return false;

        return policies.every(meta => {
          const directives = (meta.getAttribute('content') || '')
            .split(';')
            .map(part => part.trim())
            .filter(Boolean)
            .map(part => part.match(/\S+/g) || [])
            .filter(parts => parts.length > 0)
            .map(parts => ({ name: parts.shift().toLowerCase(), sources: parts }));

          const scriptDirective =
            directives.find(item => item.name === 'script-src-elem') ||
            directives.find(item => item.name === 'script-src') ||
            directives.find(item => item.name === 'default-src');

          if (!scriptDirective || !scriptDirective.sources.includes("'self'")) return false;

          return scriptDirective.sources.every(source =>
            source === "'self'" ||
            /^'nonce-[^']+'$/i.test(source) ||
            /^'sha(?:256|384|512)-[A-Za-z0-9+/=]+'$/i.test(source)
          );
        });
      }
    },
    { group: 'SECURITY & RUNTIME', tier: 'quick', name: 'CSP restricts workers to same origin', run: () => /worker-src\s+'self'/.test(document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || '') },
    { group: 'SECURITY & RUNTIME', tier: 'quick', name: 'Browser is currently online', run: () => navigator.onLine === true },
    { group: 'SECURITY & RUNTIME', tier: 'quick', name: 'No uncaught JavaScript errors observed', run: () => signals.javascript === 0 },
    { group: 'SECURITY & RUNTIME', tier: 'quick', name: 'No unhandled promise rejections observed', run: () => signals.rejections === 0 },
    { group: 'SECURITY & RUNTIME', tier: 'quick', name: 'No failed resource events observed', run: () => signals.resources === 0 },
    { group: 'SECURITY & RUNTIME', tier: 'quick', name: 'No Content Security Policy violations observed', run: () => signals.csp === 0 },

    { group: 'NETWORK RESOURCES', tier: 'network', name: 'Gate entry page responds', run: () => headOk('index.html') },
    { group: 'NETWORK RESOURCES', tier: 'network', name: 'Proof-of-work worker responds', run: () => headOk('assets/js/gate/pow-worker.js') },
    { group: 'NETWORK RESOURCES', tier: 'network', name: 'Decoy worker responds', run: () => headOk('assets/js/workers/decoy-worker.js') },
    { group: 'NETWORK RESOURCES', tier: 'network', name: 'Administration decoy responds', run: () => headOk('admin.html') },
    { group: 'NETWORK RESOURCES', tier: 'network', name: 'Bodies decoy responds', run: () => headOk('v2/admin.html') },
    { group: 'NETWORK RESOURCES', tier: 'network', name: 'Gate script responds', run: () => headOk('assets/js/gate/index.js') }
  ];

  function readClearance() {
    try { return JSON.parse(sessionStorage.getItem(CLEARANCE_KEY) || 'null'); }
    catch (_) { return null; }
  }

  async function headOk(path) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 7000);
    try {
      const response = await fetch(new URL(path, document.baseURI).href, {
        method: 'HEAD',
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller.signal
      });
      return response.ok;
    } catch (_) {
      return false;
    } finally {
      window.clearTimeout(timeout);
    }
  }

  function el(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }

  function makePanel() {
    const panel = el('aside', 'eog-test-panel');
    panel.id = 'eog-test-panel';
    panel.setAttribute('aria-label', 'Eye of God live diagnostics');

    const top = el('div', 'eog-test-topline');
    const title = el('div', 'eog-test-title', 'EYE OF GOD');
    const subtitle = el('div', 'eog-test-subtitle', 'SYSTEM DIAGNOSTICS');
    const identity = el('div', 'eog-test-identity');
    identity.append(title, subtitle);

    const live = el('span', 'eog-test-live', 'LIVE');
    const liveDot = el('span', 'eog-test-live-dot');
    live.prepend(liveDot);
    top.append(identity, live);

    const summary = el('div', 'eog-test-summary');
    summary.id = 'eog-test-summary';
    summary.setAttribute('role', 'status');
    summary.setAttribute('aria-live', 'polite');

    const meter = el('div', 'eog-test-meter');
    const meterFill = el('span', 'eog-test-meter-fill');
    meter.append(meterFill);

    const signalLine = el('div', 'eog-test-signals', 'JS 0 · RES 0 · REJECT 0 · CSP 0');
    signalLine.id = 'eog-test-signals';

    const actions = el('div', 'eog-test-actions');
    const toggle = el('button', 'eog-test-button eog-test-toggle', 'SHOW TESTS');
    toggle.type = 'button';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', 'eog-test-groups');

    const rerun = el('button', 'eog-test-button eog-test-rerun', 'RUN NOW');
    rerun.type = 'button';

    const lastRun = el('div', 'eog-test-last-run', 'INITIALISING');
    lastRun.id = 'eog-test-last-run';

    const groups = el('div', 'eog-test-groups');
    groups.id = 'eog-test-groups';
    groups.hidden = true;

    const rowMap = new Map();
    const groupLists = new Map();
    for (const check of tests) {
      if (!groupLists.has(check.group)) {
        const section = el('section', 'eog-test-group');
        const heading = el('h3', 'eog-test-group-title', check.group);
        const list = el('ul', 'eog-test-list');
        section.append(heading, list);
        groups.append(section);
        groupLists.set(check.group, list);
      }
      const item = el('li', 'eog-test-item');
      const name = el('span', 'eog-test-name', check.name);
      const status = el('span', 'eog-test-state', 'WAIT');
      item.append(name, status);
      groupLists.get(check.group).append(item);
      rowMap.set(check.name, { item, status });
    }

    actions.append(toggle, rerun);
    panel.append(top, summary, meter, signalLine, actions, lastRun, groups);
    document.body.append(panel);

    toggle.addEventListener('click', () => {
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!expanded));
      groups.hidden = expanded;
      toggle.textContent = expanded ? 'SHOW TESTS' : 'HIDE TESTS';
    });

    rerun.addEventListener('click', () => runScan(true));

    return { panel, summary, meterFill, signalLine, lastRun, rerun, rowMap };
  }

  function renderSignalCounts(ui) {
    ui.signalLine.textContent =
      'JS ' + signals.javascript +
      ' · RES ' + signals.resources +
      ' · REJECT ' + signals.rejections +
      ' · CSP ' + signals.csp;
  }

  function renderSummary(ui) {
    const rows = Array.from(ui.rowMap.values());
    const passed = rows.filter(row => row.item.dataset.state === 'pass').length;
    const failed = rows.filter(row => row.item.dataset.state === 'fail').length;
    const complete = passed + failed;
    const total = tests.length;
    ui.summary.textContent = failed
      ? passed + ' / ' + total + ' PASS · ' + failed + ' FAIL'
      : passed + ' / ' + total + ' CHECKS PASSED';
    ui.meterFill.style.width = (complete ? (passed / total) * 100 : 0) + '%';
    ui.panel.dataset.state = failed ? 'fail' : (complete === total ? 'pass' : 'running');
    ui.panel.setAttribute(
      'aria-label',
      'Eye of God diagnostics: ' + passed + ' passed, ' + failed + ' failed, ' + total + ' checks'
    );
  }

  let ui;
  let scanning = false;
  let lastNetworkAt = 0;

  async function runScan(includeNetwork) {
    if (!ui || scanning) return;
    scanning = true;
    ui.rerun.disabled = true;
    const selected = tests.filter(test => test.tier === 'quick' || includeNetwork);
    try {
      const results = await Promise.all(selected.map(async test => {
        try { return { test, passed: (await test.run()) === true }; }
        catch (_) { return { test, passed: false }; }
      }));

      for (const result of results) {
        const row = ui.rowMap.get(result.test.name);
        row.item.dataset.state = result.passed ? 'pass' : 'fail';
        row.status.textContent = result.passed ? 'PASS' : 'FAIL';
      }

      if (includeNetwork) lastNetworkAt = Date.now();
      renderSummary(ui);
      renderSignalCounts(ui);
      ui.lastRun.textContent = 'UPDATED ' + new Date().toLocaleTimeString();
    } finally {
      scanning = false;
      ui.rerun.disabled = false;
    }
  }

  function noteSignal(kind, label) {
    signals[kind]++;
    signals.last = label;
    renderSignalCounts(ui);
    runScan(false);
  }

  function start() {
    if (!document.body ||
        !document.documentElement.classList.contains('eyeofgod-verified') ||
        document.getElementById('eog-test-panel')) return;

    ui = makePanel();

    window.addEventListener('error', event => {
      if (event.target && event.target !== window && event.target.tagName) {
        noteSignal('resources', 'Resource failed to load');
      } else {
        noteSignal('javascript', 'Uncaught JavaScript error');
      }
    }, true);

    window.addEventListener('unhandledrejection', () => {
      noteSignal('rejections', 'Unhandled promise rejection');
    });

    document.addEventListener('securitypolicyviolation', () => {
      noteSignal('csp', 'Content Security Policy violation');
    });

    window.addEventListener('online', () => runScan(true));
    window.addEventListener('offline', () => runScan(false));
    window.addEventListener('pageshow', () => runScan(Date.now() - lastNetworkAt >= NETWORK_INTERVAL));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        runScan(Date.now() - lastNetworkAt >= NETWORK_INTERVAL);
      }
    });

    runScan(true);
    window.setInterval(() => runScan(false), QUICK_INTERVAL);
    window.setInterval(() => {
      if (Date.now() - lastNetworkAt >= NETWORK_INTERVAL) runScan(true);
    }, NETWORK_INTERVAL);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();