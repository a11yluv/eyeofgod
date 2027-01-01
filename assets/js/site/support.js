(() => {
  'use strict';

  const returnLinks = Array.from(document.querySelectorAll('a[href^="site.html"]'));
  if (returnLinks.length) {
    const CLEARANCE_KEY = 'eyeofgod.clearance.v9';
    const TOKEN_PATTERN = /^[A-HJ-NP-Z2-9]{8}$/;
    const PROOF_PATTERN = /^[a-f0-9]{64}$/i;

    function updateReturnDestinations() {
      let clearance = null;
      try {
        clearance = JSON.parse(window.sessionStorage.getItem(CLEARANCE_KEY) || 'null');
      } catch (_) {
        // The destination guard will show recovery if session storage is unavailable.
      }

      const validClearance = clearance && clearance.version === 9 &&
        clearance.deviceProfileVersion === 1 &&
        typeof clearance.token === 'string' && TOKEN_PATTERN.test(clearance.token) &&
        typeof clearance.proof === 'string' && PROOF_PATTERN.test(clearance.proof);

      returnLinks.forEach(link => {
        const destination = new URL(link.getAttribute('href'), window.location.href);
        destination.searchParams.delete('eg');
        if (validClearance) destination.searchParams.set('eg', clearance.token);
        link.href = destination.href;
      });
    }

    updateReturnDestinations();
    returnLinks.forEach(link => link.addEventListener('click', updateReturnDestinations));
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
