(() => {
  'use strict';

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
