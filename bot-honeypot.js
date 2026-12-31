(() => {
  'use strict';
  try {
    sessionStorage.setItem('eyeofgod.honeypot.v1', '1');
  } catch (_) {}
  location.replace(new URL('index.html', location.href).href);
})();
