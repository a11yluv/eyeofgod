(() => {
  'use strict';
  const nav = navigator;
  const screenInfo = window.screen || {};
  const userAgent = nav.userAgent || '';
  const globalNames = Object.getOwnPropertyNames(window);
  const driverPatterns = [
    /^\$cdc_[\w$]+/i, /^__playwright/i, /^__pw_/i, /^__selenium/i,
    /^__webdriver/i, /^__driver_/i, /^__fxdriver/i, /^ChromeDriver/i,
    /^domAutomation/i, /^__nightmare/i, /^__puppeteer/i
  ];
  const driverGlobals = globalNames.filter(name => driverPatterns.some(pattern => pattern.test(name)));
  const commandLine = /^(curl|wget|httpie|python-requests|scrapy|lynx|w3m|links)\b/i.test(userAgent);
  const headless = /HeadlessChrome|HeadlessFirefox|PhantomJS|SlimerJS/i.test(userAgent);
  const browser = /Edg\//.test(userAgent) ? 'Edge' :
    /Firefox\//.test(userAgent) ? 'Firefox' :
    /(Chrome|Chromium)\//.test(userAgent) ? 'Chromium' :
    /Safari\//.test(userAgent) ? 'Safari' : 'Unknown';

  const available = {
    canvas2d: !!document.createElement('canvas').getContext('2d'),
    webAssembly: typeof WebAssembly !== 'undefined',
    offscreenCanvas: typeof OffscreenCanvas !== 'undefined',
    serviceWorker: !!nav.serviceWorker,
    indexedDB: !!window.indexedDB,
    localStorage: (() => { try { return !!window.localStorage; } catch (_) { return false; } })(),
    sessionStorage: (() => { try { return !!window.sessionStorage; } catch (_) { return false; } })(),
    permissions: !!nav.permissions,
    mediaDevices: !!nav.mediaDevices,
    webGPU: !!nav.gpu,
    touch: 'ontouchstart' in window || Number(nav.maxTouchPoints || 0) > 0
  };
  let renderer = '';
  let vendor = '';
  let softwareRenderer = false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    const gl2 = canvas.getContext('webgl2');
    available.webgl = !!gl;
    available.webgl2 = !!gl2;
    if (gl) {
      const extension = gl.getExtension('WEBGL_debug_renderer_info');
      renderer = String(extension ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
      vendor = String(extension ? gl.getParameter(extension.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR));
      softwareRenderer = /SwiftShader|llvmpipe|software/i.test(renderer);
    }
  } catch (_) { available.webgl = false; available.webgl2 = false; }

  // The WebDriver indicator is intentionally not consulted.
  let cdpSerializationHint = false;
  try {
    if (typeof console.debug === 'function') {
      const error = new Error('Viewer Confidence probe');
      Object.defineProperty(error, 'stack', {
        configurable: true,
        get() { cdpSerializationHint = true; return 'Viewer Confidence probe'; }
      });
      console.debug(error);
    }
  } catch (_) {}

  const signals = [];
  let score = 0;
  if (commandLine) { score += 75; signals.push('command-line User-Agent signature'); }
  if (headless) { score += 45; signals.push('headless browser User-Agent'); }
  if (driverGlobals.length) { score += 55; signals.push('automation globals detected'); }
  if (cdpSerializationHint) { score += 25; signals.push('CDP-style Error.stack serialization'); }
  if (softwareRenderer && window.outerWidth === 0 && window.outerHeight === 0) {
    score += 20;
    signals.push('software renderer with zero outer window size');
  }
  score = Math.min(100, score);

  const profile = {
    score, quarantined: score >= 100, signals,
    browser, userAgent: userAgent.slice(0, 300),
    platform: nav.userAgentData?.platform || nav.platform || 'unavailable',
    vendor: nav.vendor || 'unavailable',
    language: nav.language || 'unavailable',
    languages: Array.from(nav.languages || []),
    timezone: (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'unavailable'; } catch (_) { return 'unavailable'; } })(),
    hardwareConcurrency: nav.hardwareConcurrency || null,
    deviceMemory: nav.deviceMemory || null,
    maxTouchPoints: nav.maxTouchPoints || 0,
    screen: { width: screenInfo.width || 0, height: screenInfo.height || 0, colorDepth: screenInfo.colorDepth || 0 },
    viewport: { width: innerWidth, height: innerHeight, outerWidth, outerHeight, devicePixelRatio: devicePixelRatio || 1 },
    gpu: { renderer: renderer || 'unavailable', vendor: vendor || 'unavailable', softwareRenderer },
    available, unavailable: Object.keys(available).filter(key => !available[key]),
    driverGlobals, webdriverSignalUsed: false, storedOrTransmitted: false
  };
  window.eyeOfGodViewerProfile = profile;
  document.documentElement.dataset.viewerConfidence = String(score);
  document.documentElement.dataset.viewerQuarantined = String(profile.quarantined);
  window.dispatchEvent(new CustomEvent('eyeofgod:viewer-confidence', { detail: profile }));
})();