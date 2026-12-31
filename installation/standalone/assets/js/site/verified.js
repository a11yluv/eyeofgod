(async () => {
  'use strict';
  const title = document.getElementById('status-title');
  const copy = document.getElementById('status-copy');
  const continueLink = document.getElementById('continue-link');
  try {
    const config = await (window.EOGConfigReady || fetch(new URL('config.json', document.baseURI), { cache: 'no-store' }).then(response => {
      if (!response.ok) throw new Error('Could not load config.json.');
      return response.json();
    }));
    const clearance = JSON.parse(sessionStorage.getItem('eyeofgod.clearance.v9') || 'null');
    const token = new URL(location.href).searchParams.get('eg') || '';
    const valid = !!clearance && clearance.version === Number(config.protocol.clearanceVersion || 9) &&
      typeof clearance.proof === 'string' && /^[a-f0-9]{64}$/i.test(clearance.proof) &&
      typeof clearance.token === 'string' && /^[A-HJ-NP-Z2-9]{8}$/.test(clearance.token) &&
      token === clearance.token;
    if (!valid) {
      title.textContent = 'Session not confirmed';
      copy.textContent = 'This tab does not contain a matching verification result. Return to the gate and try again.';
      continueLink.hidden = true;
      return;
    }
    continueLink.href = new URL(config.gate.afterVerification || 'protected-content.html', document.baseURI).href;
    title.textContent = 'The door is open.';
    copy.textContent = 'The browser-side verification session passed. Continue to the configured destination.';
    continueLink.hidden = false;
    document.documentElement.dataset.eogVerified = 'true';
    window.eyeOfGodResetVerification = () => {
      ['eyeofgod.clearance.v9', 'eyeofgod.assessment.v5'].forEach(key => sessionStorage.removeItem(key));
      location.replace(new URL('index.html?retry=1', document.baseURI).href);
    };
  } catch (error) {
    title.textContent = 'Configuration error';
    copy.textContent = 'Eye of God could not read its configuration or session. Check config.json and browser storage.';
    console.error('EOG verified page error:', error);
  }
})();
