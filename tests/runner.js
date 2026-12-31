(() => {
  'use strict';

  const CLEARANCE_KEY = 'eyeofgod.clearance.v9';
  const checks = [
    {
      name: 'Verification clearance',
      run() {
        let clearance;
        try {
          clearance = JSON.parse(sessionStorage.getItem(CLEARANCE_KEY) || 'null');
        } catch (_) {
          return false;
        }
        const urlToken = new URL(location.href).searchParams.get('eg') || '';
        return document.documentElement.classList.contains('eyeofgod-verified') &&
          clearance?.version === 9 &&
          typeof clearance.token === 'string' &&
          /^[A-HJ-NP-Z2-9]{8}$/.test(clearance.token) &&
          clearance.token === urlToken &&
          typeof clearance.proof === 'string' &&
          /^[a-f0-9]{64}$/i.test(clearance.proof);
      }
    },
    {
      name: 'Page structure',
      run() {
        return Boolean(
          document.querySelector('#site-content .page-shell') &&
          document.querySelector('.site-header') &&
          document.querySelector('#intro-title') &&
          document.querySelector('#about') &&
          document.querySelector('#how-it-works') &&
          document.querySelector('#limits') &&
          document.querySelector('.site-footer')
        );
      }
    },
    {
      name: 'Navigation targets',
      run() {
        const links = Array.from(document.querySelectorAll('.site-nav a[href^="#"]'));
        return links.length > 0 && links.every(link => {
          const target = link.getAttribute('href').slice(1);
          return Boolean(target && document.getElementById(target));
        });
      }
    },
    {
      name: 'Eye artwork',
      async run() {
        const images = Array.from(document.querySelectorAll('.eye-mark img'));
        if (images.length < 4) return false;
        const results = await Promise.all(images.map(async image => {
          try {
            if (typeof image.decode === 'function') await image.decode();
            return image.complete && image.naturalWidth > 0 && image.naturalHeight > 0;
          } catch (_) {
            return false;
          }
        }));
        return results.every(Boolean);
      }
    },
    {
      name: 'Stylesheet loaded',
      run() {
        const link = document.querySelector('link[href*="assets/css/site.css"]');
        return Boolean(link && link.sheet && getComputedStyle(document.body).visibility === 'visible');
      }
    },
    {
      name: 'Reset control',
      run() {
        const button = document.getElementById('reset-verification');
        return Boolean(
          button &&
          button.type === 'button' &&
          typeof window.eyeOfGodResetVerification === 'function'
        );
      }
    },
    {
      name: 'Browser capabilities',
      run() {
        return Boolean(
          window.isSecureContext &&
          window.crypto &&
          window.crypto.subtle &&
          typeof window.Worker === 'function' &&
          typeof window.TextEncoder === 'function' &&
          typeof BigInt === 'function'
        );
      }
    },
    {
      name: 'Gate worker file',
      async run() {
        try {
          const url = new URL('assets/js/gate/pow-worker.js', document.baseURI);
          const response = await fetch(url.href, {
            method: 'HEAD',
            credentials: 'same-origin'
          });
          return response.ok;
        } catch (_) {
          return false;
        }
      }
    }
  ];

  function makeElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function mountPanel() {
    const panel = makeElement('aside', 'eog-test-panel');
    panel.id = 'eog-test-panel';
    panel.setAttribute('aria-label', 'Eye of God local diagnostics');

    const heading = makeElement('div', 'eog-test-heading');
    const identity = makeElement('span', 'eog-test-identity', 'EOG / SYSTEM CHECK');
    const summary = makeElement('span', 'eog-test-summary', 'RUNNING');
    summary.id = 'eog-test-summary';
    summary.setAttribute('role', 'status');
    summary.setAttribute('aria-live', 'polite');

    const toggle = makeElement('button', 'eog-test-toggle', 'SHOW');
    toggle.type = 'button';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', 'eog-test-results');

    const results = makeElement('ul', 'eog-test-results');
    results.id = 'eog-test-results';
    results.hidden = true;

    heading.append(identity, summary);
    panel.append(heading, toggle, results);
    document.body.append(panel);

    toggle.addEventListener('click', () => {
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!expanded));
      results.hidden = expanded;
      toggle.textContent = expanded ? 'SHOW' : 'HIDE';
    });

    return { panel, summary, results };
  }

  async function runChecks(ui) {
    let passed = 0;

    for (const check of checks) {
      const item = makeElement('li', 'eog-test-item');
      const name = makeElement('span', 'eog-test-name', check.name);
      const state = makeElement('span', 'eog-test-state', 'RUN');
      item.append(name, state);
      ui.results.append(item);

      try {
        const success = (await check.run()) === true;
        item.dataset.state = success ? 'pass' : 'fail';
        state.textContent = success ? 'PASS' : 'FAIL';
        if (success) passed++;
      } catch (_) {
        item.dataset.state = 'fail';
        state.textContent = 'FAIL';
      }

      ui.summary.textContent = passed + '/' + checks.length + ' PASS';
    }

    const complete = passed === checks.length;
    ui.panel.dataset.state = complete ? 'pass' : 'fail';
    ui.summary.textContent = passed + '/' + checks.length + ' PASS';
    ui.panel.setAttribute(
      'aria-label',
      'Eye of God diagnostics: ' + passed + ' of ' + checks.length + ' checks passed'
    );
  }

  function start() {
    if (!document.body ||
        !document.documentElement.classList.contains('eyeofgod-verified') ||
        document.getElementById('eog-test-panel')) return;
    const ui = mountPanel();
    runChecks(ui);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();