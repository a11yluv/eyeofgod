(() => {
  'use strict';
  const MAX_DURATION_MS = 30000;
  const MAX_MEMORY_MIB = 16;
  function bounded(value, fallback, min, max) {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? Math.max(min, Math.min(max, Math.floor(numeric))) : fallback;
  }

  function start(settings, handlers = {}) {
    const durationMs = bounded(settings.durationMs, 10000, 1000, MAX_DURATION_MS);
    const memoryMiB = bounded(settings.memoryMiB, 8, 1, MAX_MEMORY_MIB);
    const chainRounds = bounded(settings.chainRounds, 72, 8, 96);
    const memoryTouches = bounded(settings.memoryTouches, 2048, 64, 8192);
    const modularSteps = bounded(settings.modularSteps, 64, 1, 256);
    let worker;
    let finished = false;
    try { worker = new Worker(settings.workerUrl); }
    catch (error) { handlers.onError?.(error); return { cancel() {} }; }

    const finish = () => {
      if (finished) return;
      finished = true;
      worker.terminate();
    };
    worker.onmessage = event => {
      const message = event.data || {};
      if (message.type === 'progress') handlers.onProgress?.(message);
      else if (message.type === 'complete') { handlers.onComplete?.(message); finish(); }
      else if (message.type === 'cancelled') finish();
      else if (message.type === 'error') { handlers.onError?.(new Error(message.message || 'Decoy workload failed.')); finish(); }
    };
    worker.onerror = event => { handlers.onError?.(new Error(event.message || 'Decoy worker error.')); finish(); };
    worker.postMessage({
      type: 'start', durationMs, memoryMiB, chainRounds, memoryTouches,
      modularSteps, seed: String(settings.seed || location.pathname)
    });
    return {
      cancel() {
        if (finished) return;
        try { worker.postMessage({ type: 'cancel' }); } catch (_) {}
        finish();
      }
    };
  }
  window.EOGDecoyWorkload = Object.freeze({ start });
})();