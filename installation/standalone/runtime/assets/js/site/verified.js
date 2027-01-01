(async () => {
  'use strict';
  const title = document.getElementById('status-title');
  const copy = document.getElementById('status-copy');
  const continueLink = document.getElementById('continue-link');
  const RETURN_KEY = 'eyeofgod.return-url.v1';
  try {
    const config = await (window.EOGConfigReady || fetch(new URL('config.json', document.baseURI), { cache: 'no-store' }).then(response => {
      if (!response.ok) throw new Error('Could not load config.json.');
      return response.json();
    }));
    const clearance = JSON.parse(sessionStorage.getItem('eyeofgod.clearance.v9') || 'null');
    const token = new URL(location.href).searchParams.get('eg') || '';
    const valid = !!clearance && clearance.version === Number(config.protocol.clearanceVersion || 9) &&
      clearance.deviceProfileVersion === 1 &&
      typeof clearance.proof === 'string' && /^[a-f0-9]{64}$/i.test(clearance.proof) &&
      typeof clearance.token === 'string' && /^[A-HJ-NP-Z2-9]{8}$/.test(clearance.token) &&
      token === clearance.token;
    if (!valid) throw new Error('The verification session could not be confirmed.');

    let destination;
    const savedReturn = sessionStorage.getItem(RETURN_KEY);
    if (savedReturn) destination = new URL(savedReturn, location.origin);
    else destination = new URL('../', document.baseURI);

    if (destination.origin !== location.origin) throw new Error('The saved destination is not on this site.');
    const eogRoot = new URL('./', document.baseURI);
    if (destination.pathname.startsWith(eogRoot.pathname)) throw new Error('The saved destination points inside the EOG runtime.');
    sessionStorage.removeItem(RETURN_KEY);

    title.textContent = 'The door is open.';
    copy.textContent = 'Verification passed. Returning you to the page you requested…';
    if (continueLink) {
      continueLink.href = destination.href;
      continueLink.hidden = false;
      continueLink.textContent = 'CONTINUE';
    }
    document.documentElement.dataset.eogVerified = 'true';
    window.setTimeout(() => location.replace(destination.href), 100);
  } catch (error) {
    title.textContent = 'Session not confirmed';
    copy.textContent = error.message || 'Return to the site and try verification again.';
    if (continueLink) {
      continueLink.hidden = false;
      continueLink.href = new URL('gate.html?retry=1', document.baseURI).href;
      continueLink.textContent = 'RETRY VERIFICATION';
    }
    console.error('EOG verified page error:', error);
  }
})();
