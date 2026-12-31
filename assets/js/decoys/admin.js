(() => {
  'use strict';
  const SESSION_MARKER = 'eyeofgod.admin-decoy.v1';
  const DEFAULT_BUDGET_MS = 10000;
  const HIGH_CONFIDENCE_BUDGET_MS = 30000;
  const HIGH_CONFIDENCE_SCORE = 100;
  try { sessionStorage.setItem(SESSION_MARKER, '1'); } catch (_) {}

  const fill = document.getElementById('job-fill');
  const percent = document.getElementById('job-percent');
  const label = document.getElementById('job-label');
  const state = document.getElementById('job-state');
  const detail = document.getElementById('job-detail');
  const progressBar = document.querySelector('[role="progressbar"]');
  if (!fill || !percent || !label || !state || !detail || !window.EOGDecoyWorkload) return;

  const viewerScore = Number(window.eyeOfGodViewerProfile?.score || 0);
  const durationMs = viewerScore >= HIGH_CONFIDENCE_SCORE ? HIGH_CONFIDENCE_BUDGET_MS : DEFAULT_BUDGET_MS;

  const job = window.EOGDecoyWorkload.start({
    workerUrl: 'assets/js/workers/decoy-worker.js',
    durationMs,
    memoryMiB: 8,
    chainRounds: 72,
    memoryTouches: 4096,
    modularSteps: 64,
    seed: 'gates-of-hell-administration'
  }, {
    onProgress(result) {
      const value = Math.max(0, Math.min(100, Math.round(result.progress * 100)));
      fill.style.width = value + '%';
      percent.textContent = value + '%';
      label.textContent = 'Processing integrity workload';
      detail.textContent = result.units.toLocaleString() + ' calculation batches';
      progressBar?.setAttribute('aria-valuenow', String(value));
      state.textContent = 'Running';
    },
    onComplete(result) {
      fill.style.width = '100%';
      percent.textContent = '100%';
      label.textContent = 'Integrity review complete';
      detail.textContent = result.units.toLocaleString() + ' batches · ' + result.elapsedMs.toLocaleString() + ' ms';
      progressBar?.setAttribute('aria-valuenow', '100');
      state.textContent = 'Complete';
    },
    onError() {
      state.textContent = 'Unavailable';
      label.textContent = 'Background review stopped';
      detail.textContent = 'Worker could not complete the task';
    }
  });
  window.addEventListener('pagehide', job.cancel, { once: true });
})();