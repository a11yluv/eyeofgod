(() => {
  'use strict';

  const CLEARANCE_KEY = 'eyeofgod.clearance.v9';
  const ASSESSMENT_KEY = 'eyeofgod.assessment.v5';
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
    'eyeofgod.clearance.v8',
    'eyeofgod.assessment.v1',
    'eyeofgod.assessment.v2',
    'eyeofgod.assessment.v3',
    'eyeofgod.assessment.v4'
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

  const urlToken = new URL(location.href).searchParams.get('eg') || '';
  const validToken = clearance?.deviceProfileVersion === 1 && typeof clearance?.token === 'string' &&
    /^[A-HJ-NP-Z2-9]{8}$/.test(clearance.token) &&
    urlToken === clearance.token;

  if (!clearance || clearance.version !== 9 ||
      typeof clearance.proof !== 'string' ||
      !/^[a-f0-9]{64}$/i.test(clearance.proof) ||
      !validToken) {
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
  const deviceProfile = window.eyeOfGodAssessment?.deviceProfile;
  if (deviceProfile && ['phone', 'non-phone'].includes(deviceProfile.classification)) {
    document.documentElement.dataset.eogDeviceClass = deviceProfile.classification;
    document.documentElement.dataset.eogMobileSpoof = String(deviceProfile.mobileSpoofSuspected === true);
  }
  window.eyeOfGodResetVerification = resetVerification;
  document.documentElement.classList.add('eyeofgod-verified');

  // Make the layered eye marks follow the visitor's pointer.
  const eyeMarks = document.querySelectorAll('.eye-mark');
  function resetEyeMarks() {
    eyeMarks.forEach(mark => {
      const pupil = mark.querySelector('.eye-pupil');
      if (pupil) pupil.style.transform = 'translate3d(0,0,0)';
    });
  }
  if (eyeMarks.length) {
    window.addEventListener('pointermove', event => {
      eyeMarks.forEach(mark => {
        const pupil = mark.querySelector('.eye-pupil');
        if (!pupil) return;
        const rect = mark.getBoundingClientRect();
        const x = (event.clientX - (rect.left + rect.width / 2)) / Math.max(1, rect.width / 2);
        const y = (event.clientY - (rect.top + rect.height / 2)) / Math.max(1, rect.height / 2);
        const range = Number(mark.dataset.pupilRange) || 4;
        const offsetX = Math.round(Math.max(-1, Math.min(1, x)) * range);
        const offsetY = Math.round(Math.max(-1, Math.min(1, y)) * range * 0.34);
        pupil.style.transform = 'translate3d(' + offsetX + 'px,' + offsetY + 'px,0)';
      });
    }, { passive: true });
    window.addEventListener('blur', resetEyeMarks);
  }

  const resetButton = document.getElementById('reset-verification');
  if (resetButton) {
    resetButton.addEventListener('click', resetVerification);
  }
})();