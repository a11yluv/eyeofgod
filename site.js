(() => {
  'use strict';

  const CLEARANCE_KEY = 'eyeofgod.clearance.v8';
  const ASSESSMENT_KEY = 'eyeofgod.assessment.v4';
  const SESSION_KEYS = [
    CLEARANCE_KEY,
    ASSESSMENT_KEY,
    'eyeofgod.clearance',
    'eyeofgod.clearance.v2',
    'eyeofgod.clearance.v3',
    'eyeofgod.clearance.v4',
    'eyeofgod.clearance.v5',
    'eyeofgod.clearance.v6',
    'eyeofgod.clearance.v7',
    'eyeofgod.assessment.v1',
    'eyeofgod.assessment.v2',
    'eyeofgod.assessment.v3'
  ];

  function clearVerificationSession() {
    try {
      SESSION_KEYS.forEach(key => sessionStorage.removeItem(key));
    } catch (error) {
      console.warn('Eye of God could not clear the browser session.', error);
    }
  }

  function showRecovery(message) {
    document.documentElement.classList.remove('eyeofgod-verified');
    document.documentElement.classList.add('eyeofgod-recovery');

    const panel = document.getElementById('session-recovery');
    const messageNode = document.getElementById('session-recovery-message');
    if (panel) panel.hidden = false;
    if (messageNode) messageNode.textContent = message;
  }

  function resetVerification() {
    clearVerificationSession();
    const destination = new URL('index.html', location.href);
    destination.searchParams.set('eg', '8');
    destination.searchParams.set('retry', '1');
    location.replace(destination.href);
  }

  let clearance = null;
  try {
    clearance = JSON.parse(sessionStorage.getItem(CLEARANCE_KEY) || 'null');
  } catch (error) {
    console.warn('Eye of God could not read the browser session.', error);
    showRecovery('The browser could not read this verification session. Return to the gate and try again. Make sure this site is allowed to use session storage.');
    return;
  }

  if (!clearance || clearance.version !== 8 ||
      typeof clearance.proof !== 'string' ||
      !/^[a-f0-9]{64}$/i.test(clearance.proof)) {
    // Never redirect automatically on a failed guard check: that can create
    // an index.html <-> site.html loop when cached pages disagree.
    clearVerificationSession();
    showRecovery('This verification session is missing, expired, or from an older version. Return to the gate to verify again.');
    return;
  }

  window.eyeOfGodAssessment = (() => {
    try {
      return JSON.parse(sessionStorage.getItem(ASSESSMENT_KEY) || 'null');
    } catch (_) {
      return null;
    }
  })();
  window.eyeOfGodResetVerification = resetVerification;
  document.documentElement.classList.add('eyeofgod-verified');

  const resetButton = document.getElementById('reset-verification');
  if (resetButton) {
    resetButton.addEventListener('click', resetVerification);
  }
})();