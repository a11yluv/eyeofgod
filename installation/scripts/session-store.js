(() => {
  'use strict';

  function createSessionStore(storage) {
    let target = storage || null;
    if (!target) {
      try {
        target = typeof window !== 'undefined' ? window.sessionStorage : null;
      } catch (_) {
        target = null;
      }
    }
    return Object.freeze({
      read(key) {
        try { return target.getItem(key); } catch (_) { return null; }
      },
      readJson(key) {
        try { return JSON.parse(target.getItem(key) || 'null'); } catch (_) { return null; }
      },
      write(key, value) {
        try { target.setItem(key, String(value)); return true; } catch (_) { return false; }
      },
      writeJson(key, value) {
        try { target.setItem(key, JSON.stringify(value)); return true; } catch (_) { return false; }
      },
      remove(key) {
        try { target.removeItem(key); return true; } catch (_) { return false; }
      }
    });
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = createSessionStore;
  else window.EOGSessionStore = createSessionStore();
})();