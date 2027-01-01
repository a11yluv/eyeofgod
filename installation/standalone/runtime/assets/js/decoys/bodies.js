(async () => {
  'use strict';
  const response = await fetch(new URL('../config.json', document.baseURI), { cache: 'no-store' });
  if (!response.ok) throw new Error('Could not load config.json');
  const CONFIG = await response.json();
  const BODIES = CONFIG.honeypots?.bodies || {};
  const WORK = CONFIG.decoyWorkload || {};
  if (CONFIG.honeypots?.enabled === false || BODIES.enabled === false) { document.body.textContent = 'Not found'; return; }
  const SESSION_MARKER = 'eyeofgod.admin-decoy.v1';
  const CAT_ENDPOINT = BODIES.imageEndpoint || 'https://cataas.com/cat?width=640&height=480&cache=';
  try { sessionStorage.setItem(SESSION_MARKER, '1'); } catch (_) {}

  const stage = document.querySelector('center') || document.body;
  const imageCount = Math.max(1, Math.min(8, Number(BODIES.imageCount || 3)));
  stage.replaceChildren();
  for (let index = 0; index < imageCount; index++) {
    const image = document.createElement('img');
    image.className = 'body-image';
    image.alt = 'Cat photograph';
    image.width = 320;
    image.height = 240;
    const nonce = Date.now().toString(36) + '-' + index + '-' +
      Array.from(crypto.getRandomValues(new Uint8Array(6)), byte => byte.toString(16).padStart(2, '0')).join('');
    image.src = CAT_ENDPOINT + nonce;
    stage.append(image);
    if (index < imageCount - 1) stage.append(document.createElement('br'));
  }

  if (!window.EOGDecoyWorkload) return;
  const job = window.EOGDecoyWorkload.start({
    workerUrl: new URL(BODIES.worker || '../assets/js/workers/decoy-worker.js', document.baseURI).href,
    durationMs: Math.min(Number(BODIES.workBudgetMs || 30000), Number(WORK.maximumDurationMs || 30000)),
    memoryMiB: Number(WORK.defaultMemoryMiB || 8),
    chainRounds: Number(WORK.chainRounds || 72),
    memoryTouches: Number(WORK.memoryTouchesPerBatch || 4096),
    modularSteps: Number(WORK.modularStepsPerBatch || 64),
    seed: 'the-bodies'
  });
  window.addEventListener('pagehide', job.cancel, { once: true });
})().catch(error => console.error('EOG Bodies decoy could not start:', error));