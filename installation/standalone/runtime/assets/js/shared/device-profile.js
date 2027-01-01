(() => {
  'use strict';
  function classify(input) {
    const userAgent = String(input.userAgent || '');
    const platform = String(input.platform || '');
    const mobileUserAgent = /iPhone|iPod|Android[^)]*Mobile|Windows Phone|IEMobile|BlackBerry|BB10|Opera Mini/i.test(userAgent);
    const userAgentDataMobile = input.uaDataMobile === true;
    const mobileClaim = mobileUserAgent || userAgentDataMobile;
    const maxTouchPoints = Math.max(0, Number(input.maxTouchPoints) || 0);
    const touchSupported = maxTouchPoints > 0;
    const coarsePointer = input.coarsePointer === true;
    const finePointer = input.finePointer === true;
    const hover = input.hover === true;
    const width = Math.max(0, Number(input.screenWidth) || 0);
    const height = Math.max(0, Number(input.screenHeight) || 0);
    const shortEdge = Math.min(width, height);
    const longEdge = Math.max(width, height);
    const compactPhoneScreen = shortEdge > 0 && shortEdge <= 720 && longEdge <= 1600;
    const devicePixelRatio = Math.max(1, Number(input.devicePixelRatio) || 1);
    const platformConflict = mobileClaim && /^(?:Win|Mac|Linux x86_64|CrOS)/i.test(platform);
    const spoofReasons = [];
    if (mobileClaim && !touchSupported) spoofReasons.push('mobile claim without touch points');
    if (mobileClaim && !coarsePointer) spoofReasons.push('mobile claim without a coarse pointer');
    if (mobileClaim && !compactPhoneScreen) spoofReasons.push('mobile claim with a non-phone-sized screen');
    if (platformConflict) spoofReasons.push('mobile claim conflicts with desktop platform');
    const isPhone = mobileClaim
      ? spoofReasons.length === 0 && touchSupported && coarsePointer && compactPhoneScreen
      : touchSupported && coarsePointer && compactPhoneScreen &&
        devicePixelRatio >= 1.5 && !finePointer && !hover;
    return {
      version: 1, classification: isPhone ? 'phone' : 'non-phone', isPhone: isPhone,
      mobileUserAgent: mobileUserAgent, userAgentDataMobile: userAgentDataMobile,
      mobileSpoofSuspected: spoofReasons.length > 0, spoofReasons: spoofReasons,
      touchSupported: touchSupported, maxTouchPoints: maxTouchPoints,
      coarsePointer: coarsePointer, finePointer: finePointer, hover: hover,
      compactPhoneScreen: compactPhoneScreen,
      screen: { width: width, height: height, shortEdge: shortEdge, longEdge: longEdge },
      devicePixelRatio: devicePixelRatio, platform: platform || 'unavailable'
    };
  }
  function detect() {
    const nav = navigator;
    const screenInfo = window.screen || {};
    const matches = query => {
      try { return typeof window.matchMedia === 'function' && window.matchMedia(query).matches; }
      catch (_) { return false; }
    };
    return classify({
      userAgent: nav.userAgent || '',
      uaDataMobile: !!(nav.userAgentData && nav.userAgentData.mobile === true),
      platform: (nav.userAgentData && nav.userAgentData.platform) || nav.platform || '',
      maxTouchPoints: nav.maxTouchPoints || 0,
      coarsePointer: matches('(pointer: coarse)') || matches('(any-pointer: coarse)'),
      finePointer: matches('(pointer: fine)') || matches('(any-pointer: fine)'),
      hover: matches('(hover: hover)') || matches('(any-hover: hover)'),
      screenWidth: screenInfo.width || window.innerWidth,
      screenHeight: screenInfo.height || window.innerHeight,
      devicePixelRatio: window.devicePixelRatio || 1
    });
  }
  window.EOGDeviceProfile = Object.freeze({ version: 1, detect: detect, classify: classify });
})();
