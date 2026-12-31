(() => {
  'use strict';

  const MAX_DURATION_MS = 30000;
  const MAX_MEMORY_MIB = 16;

  function limit(value, fallback, min, max) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(min, Math.min(max, Math.floor(number))) : fallback;
  }

  function start(settings, handlers = {}) {
    const worker = new Worker(settings.workerUrl);
    let closed = false;
    const stop = () => {
      if (closed) return;
      closed = true;
      try { worker.postMessage({ type: 'cancel' }); } catch (_) {}
      worker.terminate();
    };
    worker.onmessage = event => {
      const message = event.data || {};
      if (message.type === 'progress') handlers.onProgress?.(message);
      if (message.type === 'complete') { handlers.onComplete?.(message); worker.terminate(); closed = true; }
      if (message.type === 'cancelled') { worker.terminate(); closed = true; }
      if (message.type === 'error') { handlers.onError?.(message); worker.terminate(); closed = true; }
    };
    worker.onerror = error => { handlers.onError?.(error); worker.terminate(); closed = true; };
    worker.postMessage({
      type: 'start',
      durationMs: limit(settings.durationMs, 10000, 1000, MAX_DURATION_MS),
      memoryMiB: limit(settings.memoryMiB, 8, 1, MAX_MEMORY_MIB),
      chainRounds: limit(settings.chainRounds, 72, 8, 96),
      memoryTouches: limit(settings.memoryTouches, 2048, 64, 8192),
      modularSteps: limit(settings.modularSteps, 64, 1, 256),
      seed: String(settings.seed || 'eog-installation')
    });
    return Object.freeze({ cancel: stop });
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { start };
  else window.EOGDecoyWorkload = Object.freeze({ start });
})();