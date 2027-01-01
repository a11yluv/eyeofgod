(function () {
  'use strict';
  const script = document.currentScript;
  const configUrl = new URL('../../../config.json', script.src);
  window.EOGConfigReady = fetch(configUrl.href, { cache: 'no-store', credentials: 'same-origin' })
    .then(response => {
      if (!response.ok) throw new Error('Could not load config.json (' + response.status + ').');
      return response.json();
    })
    .then(config => {
      if (config.schemaVersion !== 1 || !config.gate || !config.honeypots || !config.decoyWorkload) {
        throw new Error('config.json does not match the supported EOG schema.');
      }
      if (!['phone', 'standard', 'cli', 'shadowrealm'].includes(config.gate.profile)) {
        throw new Error('config.json has an unsupported gate.profile.');
      }
      const canaries = document.getElementById('crawler-canaries');
      if (canaries) {
        const links = canaries.querySelectorAll('a');
        if (links[0] && config.honeypots.rootAdmin) {
          links[0].href = config.honeypots.rootAdmin.path || 'admin.html';
          links[0].hidden = config.honeypots.enabled === false || config.honeypots.rootAdmin.enabled === false;
        }
        if (links[1] && config.honeypots.bodies) {
          links[1].href = config.honeypots.bodies.path || 'v2/admin.html';
          links[1].hidden = config.honeypots.enabled === false || config.honeypots.bodies.enabled === false;
        }
        if (config.honeypots.enabled === false) canaries.hidden = true;
      }
      return config;
    });
  window.EOGConfigReady.catch(error => {
    console.error('Eye of God configuration error:', error);
    document.documentElement.dataset.eogConfigError = 'true';
  });
})();
