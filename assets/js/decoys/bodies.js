(() => {
  'use strict';
  const SESSION_MARKER = 'eyeofgod.admin-decoy.v1';
  const CAT_ENDPOINT = 'https://cataas.com/cat?width=640&height=480&cache=';
  try { sessionStorage.setItem(SESSION_MARKER, '1'); } catch (_) {}

  document.querySelectorAll('.body-image').forEach((image, index) => {
    const nonce = Date.now().toString(36) + '-' + index + '-' +
      Array.from(crypto.getRandomValues(new Uint8Array(6)), byte => byte.toString(16).padStart(2, '0')).join('');
    image.src = CAT_ENDPOINT + nonce;
  });

  if (!window.EOGDecoyWorkload) return;
  const job = window.EOGDecoyWorkload.start({
    workerUrl: '../assets/js/workers/decoy-worker.js',
    durationMs: 30000,
    memoryMiB: 8,
    chainRounds: 72,
    memoryTouches: 4096,
    modularSteps: 64,
    seed: 'the-bodies'
  });
  window.addEventListener('pagehide', job.cancel, { once: true });
})();