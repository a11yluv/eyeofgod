(function () {
  'use strict';
  const script = document.currentScript;
  if (!script) return;
  const root = new URL('.', script.src);
  if (location.pathname.startsWith(root.pathname)) return;

  document.documentElement.classList.add('eog-checking');

  function hasClearance() {
    try {
      const saved = JSON.parse(sessionStorage.getItem('eyeofgod.clearance.v9') || 'null');
      return !!saved && saved.version === 9 && saved.deviceProfileVersion === 1 &&
        typeof saved.proof === 'string' && /^[a-f0-9]{64}$/i.test(saved.proof) &&
        typeof saved.token === 'string' && /^[A-HJ-NP-Z2-9]{8}$/.test(saved.token);
    } catch (_) {
      return false;
    }
  }

  if (hasClearance()) {
    try {
      const assessment = JSON.parse(sessionStorage.getItem('eyeofgod.assessment.v5') || 'null');
      const deviceProfile = assessment && assessment.deviceProfile;
      if (deviceProfile && ['phone', 'non-phone'].includes(deviceProfile.classification)) {
        document.documentElement.dataset.eogDeviceClass = deviceProfile.classification;
        document.documentElement.dataset.eogMobileSpoof = String(deviceProfile.mobileSpoofSuspected === true);
      }
    } catch (_) {}
    document.documentElement.classList.remove('eog-checking');
    return;
  }

  try {
    sessionStorage.setItem('eyeofgod.return-url.v1', location.href);
    location.replace(new URL('gate.html', root).href);
  } catch (error) {
    console.error('Eye of God could not start verification:', error);
    // Fail closed: keep the existing page hidden if tab storage is unavailable.
  }
})();
