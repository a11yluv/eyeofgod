(() => {
  'use strict';

  const CLEARANCE_KEY = 'eyeofgod.clearance.v9';
  const QUICK_INTERVAL = 10000;
  const NETWORK_INTERVAL = 60000;

  const signals = {
    javascript: 0,
    resources: 0,
    rejections: 0,
    csp: 0
  };

  const tests = [
    {
      area: 'SESSION',
      tier: 'quick',
      name: 'Clearance record exists',
      description: 'Confirms a clearance object is stored in this browser tab.',
      run: () => Boolean(readClearance())
    },
    {
      area: 'SESSION',
      tier: 'quick',
      name: 'Clearance protocol is v9',
      description: 'Checks that the stored clearance uses the protocol version expected by the destination guard.',
      run: () => readClearance()?.version === 9
    },
    {
      area: 'SESSION',
      tier: 'quick',
      name: 'Session token uses Base32 format',
      description: 'Checks that the session token contains exactly eight characters from the project Base32 alphabet.',
      run: () => /^[A-HJ-NP-Z2-9]{8}$/.test(readClearance()?.token || '')
    },
    {
      area: 'SESSION',
      tier: 'quick',
      name: 'URL token matches stored token',
      description: 'Compares the token in the current page URL with the token stored in session storage.',
      run: () => (new URL(location.href)).searchParams.get('eg') === readClearance()?.token
    },
    {
      area: 'SESSION',
      tier: 'quick',
      name: 'Proof digest has valid format',
      description: 'Checks that the stored proof digest is exactly 64 hexadecimal characters.',
      run: () => /^[a-f0-9]{64}$/i.test(readClearance()?.proof || '')
    },
    {
      area: 'SESSION',
      tier: 'quick',
      name: 'Assessment record is readable',
      description: 'Confirms that the browser assessment created by the gate is available to the destination page.',
      run: () => Boolean(window.eyeOfGodAssessment && typeof window.eyeOfGodAssessment === 'object')
    },

    {
      area: 'BROWSER',
      tier: 'quick',
      name: 'Secure browser context',
      description: 'Checks whether the page is running in a secure context, required by browser cryptography APIs.',
      run: () => window.isSecureContext === true
    },
    {
      area: 'BROWSER',
      tier: 'quick',
      name: 'Web Crypto API available',
      description: 'Checks that the browser exposes the SubtleCrypto interface used by the verification system.',
      run: () => Boolean(window.crypto && window.crypto.subtle)
    },
    {
      area: 'BROWSER',
      tier: 'quick',
      name: 'SHA-256 digest completes',
      description: 'Performs a tiny SHA-256 operation and confirms that the browser returns a 256-bit digest.',
      run: async () => {
        if (!window.crypto?.subtle) return false;
        const digest = await crypto.subtle.digest('SHA-256', new Uint8Array([69, 79, 71]));
        return digest.byteLength === 32;
      }
    },
    {
      area: 'BROWSER',
      tier: 'quick',
      name: 'Web Workers supported',
      description: 'Checks that the browser provides the Web Worker constructor used by EOG background tasks.',
      run: () => typeof window.Worker === 'function'
    },
    {
      area: 'BROWSER',
      tier: 'quick',
      name: 'BigInt arithmetic supported',
      description: 'Checks that arbitrary-precision integer arithmetic is available for modular calculations.',
      run: () => typeof BigInt === 'function' && (BigInt(5) * BigInt(5) === BigInt(25))
    },
    {
      area: 'BROWSER',
      tier: 'quick',
      name: 'TextEncoder supported',
      description: 'Checks that the browser can encode text into bytes for hashing and cryptographic operations.',
      run: () => typeof window.TextEncoder === 'function' && new TextEncoder().encode('EOG').length === 3
    },
    {
      area: 'BROWSER',
      tier: 'quick',
      name: 'Session storage read/write works',
      description: 'Writes a temporary test value, reads it back and removes it without changing the EOG clearance.',
      run: () => {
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
      }
    },

    {
      area: 'DOCUMENT',
      tier: 'quick',
      name: 'Document language is declared',
      description: 'Checks that the root HTML element declares a language for assistive technology and browsers.',
      run: () => Boolean(document.documentElement.lang.trim())
    },
    {
      area: 'DOCUMENT',
      tier: 'quick',
      name: 'Page title is present',
      description: 'Checks that the browser document has a non-empty title.',
      run: () => Boolean(document.title.trim())
    },
    {
      area: 'DOCUMENT',
      tier: 'quick',
      name: 'Responsive viewport is configured',
      description: 'Checks for the viewport meta element used to size the page correctly on mobile screens.',
      run: () => Boolean(document.querySelector('meta[name="viewport"]'))
    },
    {
      area: 'DOCUMENT',
      tier: 'quick',
      name: 'Main content landmark exists',
      description: 'Checks that the page content is wrapped in a semantic main landmark.',
      run: () => Boolean(document.querySelector('main#site-content'))
    },
    {
      area: 'DOCUMENT',
      tier: 'quick',
      name: 'Page shell exists',
      description: 'Checks that the main site layout container is present.',
      run: () => Boolean(document.querySelector('#site-content .page-shell'))
    },
    {
      area: 'DOCUMENT',
      tier: 'quick',
      name: 'Exactly one primary page heading',
      description: 'Checks that the visible introduction has one primary H1 heading inside the page shell.',
      run: () => document.querySelectorAll('#site-content .page-shell h1').length === 1
    },
    {
      area: 'DOCUMENT',
      tier: 'quick',
      name: 'All expected content sections exist',
      description: 'Checks that the About, How it works and Limitations sections are present.',
      run: () => ['about', 'how-it-works', 'limits'].every(id => Boolean(document.getElementById(id)))
    },
    {
      area: 'DOCUMENT',
      tier: 'quick',
      name: 'Footer exists',
      description: 'Checks that the site footer is present at the end of the page.',
      run: () => Boolean(document.querySelector('.site-footer'))
    },
    {
      area: 'DOCUMENT',
      tier: 'quick',
      name: 'HTML element IDs are unique',
      description: 'Scans the document for duplicate id attributes that could break scripts or fragment navigation.',
      run: () => {
        const ids = Array.from(document.querySelectorAll('[id]')).map(element => element.id);
        return ids.length === new Set(ids).size;
      }
    },
    {
      area: 'DOCUMENT',
      tier: 'quick',
      name: 'Verified page is visible',
      description: 'Checks that the session guard marked the document verified and the page body is visible.',
      run: () => document.documentElement.classList.contains('eyeofgod-verified') && getComputedStyle(document.body).visibility === 'visible'
    },

    {
      area: 'NAVIGATION',
      tier: 'quick',
      name: 'Main navigation has an accessible name',
      description: 'Checks that the main navigation landmark has an accessible label.',
      run: () => Boolean(document.querySelector('nav.site-nav[aria-label]'))
    },
    {
      area: 'NAVIGATION',
      tier: 'quick',
      name: 'Navigation targets resolve',
      description: 'Checks that each main navigation link points to an element that exists on this page.',
      run: () => {
        const links = Array.from(document.querySelectorAll('.site-nav a[href^="#"]'));
        return links.length >= 3 && links.every(link => Boolean(document.getElementById(link.getAttribute('href').slice(1))));
      }
    },
    {
      area: 'NAVIGATION',
      tier: 'quick',
      name: 'Every same-page anchor resolves',
      description: 'Checks that every link using a page fragment has a matching target element.',
      run: () => Array.from(document.querySelectorAll('a[href^="#"]')).every(link => {
        const target = link.getAttribute('href').slice(1);
        return Boolean(target && document.getElementById(target));
      })
    },
    {
      area: 'NAVIGATION',
      tier: 'quick',
      name: 'All links have accessible names',
      description: 'Checks that every link has readable text or an explicit accessible label.',
      run: () => Array.from(document.querySelectorAll('a')).every(link => Boolean((link.getAttribute('aria-label') || link.textContent || '').trim()))
    },
    {
      area: 'NAVIGATION',
      tier: 'quick',
      name: 'Brand link has an accessible label',
      description: 'Checks that the Eye of God brand link has an explicit accessible name.',
      run: () => Boolean(document.querySelector('a.brand[aria-label]'))
    },
    {
      area: 'NAVIGATION',
      tier: 'quick',
      name: 'Buttons have accessible names',
      description: 'Checks that every button has visible text or an explicit accessible label.',
      run: () => Array.from(document.querySelectorAll('button')).every(button => Boolean((button.getAttribute('aria-label') || button.textContent || '').trim()))
    },

    {
      area: 'INTERFACE',
      tier: 'quick',
      name: 'Main stylesheet is loaded',
      description: 'Checks that the main site stylesheet has been loaded by the browser.',
      run: () => {
        const link = document.querySelector('link[href*="assets/css/site.css"]');
        return Boolean(link && link.sheet);
      }
    },
    {
      area: 'INTERFACE',
      tier: 'quick',
      name: 'Diagnostics stylesheet is loaded',
      description: 'Checks that the stylesheet for the diagnostics table has been loaded.',
      run: () => {
        const link = document.querySelector('link[href*="tests/panel.css"]');
        return Boolean(link && link.sheet);
      }
    },
    {
      area: 'INTERFACE',
      tier: 'quick',
      name: 'Site session guard initialized',
      description: 'Checks that the destination session guard exposed its reset function and marked the page verified.',
      run: () => typeof window.eyeOfGodResetVerification === 'function' && document.documentElement.classList.contains('eyeofgod-verified')
    },
    {
      area: 'INTERFACE',
      tier: 'quick',
      name: 'Reset verification control exists',
      description: 'Checks that the reset-verification button exists and is a button control.',
      run: () => {
        const button = document.getElementById('reset-verification');
        return Boolean(button && button.type === 'button');
      }
    },
    {
      area: 'INTERFACE',
      tier: 'quick',
      name: 'Both eye marks are present',
      description: 'Checks that both the small brand mark and the large introduction eye are present.',
      run: () => document.querySelectorAll('.eye-mark').length === 2
    },
    {
      area: 'INTERFACE',
      tier: 'quick',
      name: 'All eye artwork has loaded',
      description: 'Checks that all four base and pupil images have completed loading and have real image dimensions.',
      run: () => {
        const images = Array.from(document.querySelectorAll('.eye-mark img'));
        return images.length === 4 && images.every(image => image.complete && image.naturalWidth > 0 && image.naturalHeight > 0);
      }
    },
    {
      area: 'INTERFACE',
      tier: 'quick',
      name: 'Eye artwork uses same-origin assets',
      description: 'Checks that both eye marks load images from the current site rather than another host.',
      run: () => Array.from(document.querySelectorAll('.eye-mark img')).every(image => {
        try { return new URL(image.currentSrc || image.src, document.baseURI).origin === location.origin; }
        catch (_) { return false; }
      })
    },
    {
      area: 'INTERFACE',
      tier: 'quick',
      name: 'Diagnostics panel has rounded black outline',
      description: 'Checks that the diagnostics container has rounded corners and a dark visible border.',
      run: () => {
        const panel = document.getElementById('eog-diagnostics');
        if (!panel) return false;
        const style = getComputedStyle(panel);
        return parseFloat(style.borderRadius) >= 8 &&
          /rgb\(\s*17,\s*17,\s*17\s*\)/i.test(style.borderTopColor);
      }
    },

    {
      area: 'SECURITY & RUNTIME',
      tier: 'quick',
      name: 'Content Security Policy is present',
      description: 'Checks that the page declares a Content Security Policy meta element.',
      run: () => Array.from(document.getElementsByTagName('meta')).some(meta =>
        (meta.getAttribute('http-equiv') || '').toLowerCase() === 'content-security-policy'
      )
    },
    {
      area: 'SECURITY & RUNTIME',
      tier: 'quick',
      name: 'No inline executable scripts',
      description: 'Checks that non-empty executable JavaScript is loaded from script files instead of being embedded in the HTML.',
      run: () => Array.from(document.scripts).every(script => {
        const type = (script.getAttribute('type') || '').trim().toLowerCase();
        const executable = !type || type === 'module' ||
          type === 'text/javascript' || type === 'application/javascript';
        return !executable || Boolean(script.src) || !script.textContent.trim();
      })
    },
    {
      area: 'SECURITY & RUNTIME',
      tier: 'quick',
      name: 'CSP restricts workers to same origin',
      description: 'Checks that the effective worker policy only permits same-origin worker sources.',
      run: () => {
        const policy = Array.from(document.getElementsByTagName('meta')).find(meta =>
          (meta.getAttribute('http-equiv') || '').toLowerCase() === 'content-security-policy'
        )?.getAttribute('content') || '';
        const directives = policy.split(';').map(part => part.trim()).filter(Boolean);
        const worker = directives.find(part => /^worker-src\b/i.test(part)) ||
          directives.find(part => /^child-src\b/i.test(part)) ||
          directives.find(part => /^default-src\b/i.test(part));
        if (!worker) return false;
        const tokens = worker.match(/\S+/g) || [];
        tokens.shift();
        return tokens.length === 1 && tokens[0] === "'self'";
      }
    },
    {
      area: 'SECURITY & RUNTIME',
      tier: 'quick',
      name: 'Browser is currently online',
      description: 'Checks the browser network status indicator at the time of the scan.',
      run: () => navigator.onLine === true
    },
    {
      area: 'SECURITY & RUNTIME',
      tier: 'quick',
      name: 'No uncaught JavaScript errors observed',
      description: 'Checks whether the page has reported any uncaught JavaScript errors since diagnostics started.',
      run: () => signals.javascript === 0
    },
    {
      area: 'SECURITY & RUNTIME',
      tier: 'quick',
      name: 'No unhandled promise rejections observed',
      description: 'Checks whether the page has reported any unhandled Promise rejections since diagnostics started.',
      run: () => signals.rejections === 0
    },
    {
      area: 'SECURITY & RUNTIME',
      tier: 'quick',
      name: 'No failed resource events observed',
      description: 'Checks whether scripts, styles, images or other page resources have emitted load errors since diagnostics started.',
      run: () => signals.resources === 0
    },
    {
      area: 'SECURITY & RUNTIME',
      tier: 'quick',
      name: 'No Content Security Policy violations observed',
      description: 'Checks whether the browser has reported a CSP violation event since diagnostics started.',
      run: () => signals.csp === 0
    },

    {
      area: 'NETWORK RESOURCES',
      tier: 'network',
      name: 'Gate entry page responds',
      description: 'Sends a same-origin HEAD request and checks that the public verification entry page responds successfully.',
      run: () => headOk('index.html')
    },
    {
      area: 'NETWORK RESOURCES',
      tier: 'network',
      name: 'Proof-of-work worker responds',
      description: 'Checks that the proof-of-work worker file is reachable; it does not execute the worker.',
      run: () => headOk('assets/js/gate/pow-worker.js')
    },
    {
      area: 'NETWORK RESOURCES',
      tier: 'network',
      name: 'Decoy worker responds',
      description: 'Checks that the shared honeypot worker file is reachable from the current site.',
      run: () => headOk('assets/js/workers/decoy-worker.js')
    },
    {
      area: 'NETWORK RESOURCES',
      tier: 'network',
      name: 'Administration decoy responds',
      description: 'Checks that the Administration honeypot route returns a successful response.',
      run: () => headOk('admin.html')
    },
    {
      area: 'NETWORK RESOURCES',
      tier: 'network',
      name: 'Bodies decoy responds',
      description: 'Checks that the Bodies honeypot route returns a successful response.',
      run: () => headOk('v2/admin.html')
    },
    {
      area: 'NETWORK RESOURCES',
      tier: 'network',
      name: 'Gate script responds',
      description: 'Checks that the main verification gate JavaScript file is reachable from this deployment.',
      run: () => headOk('assets/js/gate/index.js')
    }
  ];

  if (tests.length !== 51) {
    throw new Error('Expected 51 diagnostics tests; found ' + tests.length + '.');
  }

  function readClearance() {
    try { return JSON.parse(sessionStorage.getItem(CLEARANCE_KEY) || 'null'); }
    catch (_) { return null; }
  }

  async function headOk(path) {
    if (typeof AbortController !== 'function') return false;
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

  function makeElement(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }

  let resultsBody;
  let summary;
  let updated;
  let runButton;
  let scanning = false;
  let lastNetworkAt = 0;

  function buildRows() {
    resultsBody = document.getElementById('diagnostics-results');
    if (!resultsBody) throw new Error('Diagnostics table body is missing.');
    resultsBody.textContent = '';

    tests.forEach((test, index) => {
      const row = document.createElement('tr');
      row.dataset.area = test.area;

      const number = makeElement('td', 'diagnostics-number', String(index + 1).padStart(2, '0'));
      const area = makeElement('td', 'diagnostics-area', test.area);
      const name = makeElement('th', 'diagnostics-test-name', test.name);
      name.scope = 'row';
      const description = makeElement('td', 'diagnostics-test-description', test.description);
      const result = makeElement('td', 'diagnostics-result', 'WAIT');
      result.dataset.result = 'wait';

      row.append(number, area, name, description, result);
      resultsBody.append(row);
    });
  }

  function renderSummary() {
    const rows = Array.from(resultsBody.querySelectorAll('.diagnostics-result'));
    const yes = rows.filter(row => row.dataset.result === 'yes').length;
    const no = rows.filter(row => row.dataset.result === 'no').length;
    const wait = tests.length - yes - no;

    summary.textContent = wait
      ? yes + ' YES · ' + no + ' NO · ' + wait + ' WAIT'
      : yes + ' YES · ' + no + ' NO';

    summary.dataset.state = no ? 'fail' : (wait ? 'running' : 'pass');
    updated.textContent = 'LAST UPDATE ' + new Date().toLocaleTimeString();
  }

  async function runScan(includeNetwork) {
    if (scanning) return;
    scanning = true;
    runButton.disabled = true;
    runButton.textContent = 'CHECKING…';

    const selected = tests.filter(test => test.tier === 'quick' || includeNetwork);
    try {
      const outcomes = await Promise.all(selected.map(async test => {
        try {
          return { test, passed: (await test.run()) === true };
        } catch (_) {
          return { test, passed: false };
        }
      }));

      outcomes.forEach(outcome => {
        const index = tests.indexOf(outcome.test);
        const row = resultsBody.rows[index];
        const result = row?.querySelector('.diagnostics-result');
        if (!result) return;

        result.dataset.result = outcome.passed ? 'yes' : 'no';
        result.textContent = outcome.passed ? 'YES' : 'NO';
      });

      if (includeNetwork) lastNetworkAt = Date.now();
      renderSummary();
    } finally {
      scanning = false;
      runButton.disabled = false;
      runButton.textContent = 'RUN ALL TESTS';
    }
  }

  function updateRuntimeSignal(kind) {
    signals[kind]++;
    renderSummary();
    runScan(false);
  }

  function start() {
    if (!document.body ||
        !document.documentElement.classList.contains('eyeofgod-verified') ||
        document.getElementById('diagnostics-results')?.dataset.ready === 'true') return;

    summary = document.getElementById('diagnostics-summary');
    updated = document.getElementById('diagnostics-updated');
    runButton = document.getElementById('diagnostics-run');
    if (!summary || !updated || !runButton) return;

    buildRows();
    resultsBody.dataset.ready = 'true';

    runButton.addEventListener('click', () => runScan(true));

    window.addEventListener('error', event => {
      if (event.target && event.target !== window && event.target.tagName) {
        updateRuntimeSignal('resources');
      } else {
        updateRuntimeSignal('javascript');
      }
    }, true);

    window.addEventListener('unhandledrejection', () => updateRuntimeSignal('rejections'));
    document.addEventListener('securitypolicyviolation', () => updateRuntimeSignal('csp'));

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