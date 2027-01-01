(() => {
  'use strict';

  const returnLink = document.querySelector('.support-return-link');
  if (returnLink) {
    const CLEARANCE_KEY = 'eyeofgod.clearance.v9';
    const TOKEN_PATTERN = /^[A-HJ-NP-Z2-9]{8}$/;
    const PROOF_PATTERN = /^[a-f0-9]{64}$/i;

    function updateReturnDestination() {
      const destination = new URL('site.html', window.location.href);
      destination.hash = 'top';

      try {
        const clearance = JSON.parse(window.sessionStorage.getItem(CLEARANCE_KEY) || 'null');
        const validClearance = clearance && clearance.version === 9 &&
          clearance.deviceProfileVersion === 1 &&
          typeof clearance.token === 'string' && TOKEN_PATTERN.test(clearance.token) &&
          typeof clearance.proof === 'string' && PROOF_PATTERN.test(clearance.proof);

        if (validClearance) destination.searchParams.set('eg', clearance.token);
      } catch (_) {
        // Keep the plain return URL; the destination guard will show recovery if
        // this browser cannot access the tab-scoped verification session.
      }

      returnLink.href = destination.href;
    }

    updateReturnDestination();
    returnLink.addEventListener('click', updateReturnDestination);
  }

  const addressNode = document.getElementById('gram-wallet-address');
  const copyButton = document.getElementById('copy-gram-address');
  const status = document.getElementById('copy-status');

  if (!addressNode || !copyButton || !status) return;

  copyButton.disabled = false;
  copyButton.addEventListener('click', async () => {
    const address = addressNode.textContent.trim();
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(address);
      copyButton.textContent = 'Copied!';
      status.textContent = 'Address copied. Double-check the GRAM asset and TON network in your wallet.';
    } catch (_) {
      status.textContent = 'Clipboard access is unavailable here. Select the address above and copy it manually.';
    }
  });
})();
