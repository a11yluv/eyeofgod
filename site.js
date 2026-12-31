(() => {
  'use strict';

  const CLEARANCE_KEY = 'eyeofgod.clearance.v7';
  const ASSESSMENT_KEY = 'eyeofgod.assessment.v3';

  function readJson(key) {
    try {
      return JSON.parse(sessionStorage.getItem(key) || 'null');
    } catch (_) {
      return null;
    }
  }

  function resetVerification() {
    [
      CLEARANCE_KEY,
      ASSESSMENT_KEY,
      'eyeofgod.clearance',
      'eyeofgod.clearance.v2',
      'eyeofgod.clearance.v3',
      'eyeofgod.clearance.v4',
      'eyeofgod.clearance.v5',
      'eyeofgod.clearance.v6',
      'eyeofgod.assessment.v1',
      'eyeofgod.assessment.v2'
    ].forEach(key => sessionStorage.removeItem(key));
    location.replace(new URL('index.html', location.href).href);
  }

  const clearance = readJson(CLEARANCE_KEY);
  if (!clearance || clearance.version !== 7 ||
      typeof clearance.proof !== 'string' ||
      !/^[a-f0-9]{64}$/i.test(clearance.proof)) {
    location.replace(new URL('index.html', location.href).href);
    return;
  }

  window.eyeOfGodAssessment = readJson(ASSESSMENT_KEY);
  window.eyeOfGodResetVerification = resetVerification;
  document.documentElement.classList.add('eyeofgod-verified');

  const resetButton = document.getElementById('reset-verification');
  if (resetButton) {
    resetButton.addEventListener('click', resetVerification);
  }
})();
