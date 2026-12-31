(() => {
  'use strict';
  const nav = navigator;
  const ua = nav.userAgent || '';
  const names = Object.getOwnPropertyNames(window);
  const patterns = [
    /^\$cdc_[\w$]+/i, /^__playwright/i, /^__pw_/i, /^__selenium/i,
    /^__webdriver/i, /^__driver_/i, /^__fxdriver/i, /^ChromeDriver/i,
    /^domAutomation/i, /^__nightmare/i, /^__puppeteer/i
  ];
  const drivers = names.filter(name => patterns.some(pattern => pattern.test(name)));
  const commandLine = /^(curl|wget|httpie|python-requests|scrapy|lynx|w3m|links)\b/i.test(ua);
  const headless = /HeadlessChrome|HeadlessFirefox|PhantomJS|SlimerJS/i.test(ua);
  let cdpHint = false;
  try {
    const error = new Error('EOG Viewer Confidence');
    Object.defineProperty(error, 'stack', { get() { cdpHint = true; return 'EOG'; } });
    console.debug(error);
  } catch (_) {}
  const signals = [];
  let score = 0;
  if (commandLine) { score += 75; signals.push('command-line User-Agent'); }
  if (headless) { score += 45; signals.push('headless User-Agent'); }
  if (drivers.length) { score += 55; signals.push('automation globals'); }
  if (cdpHint) { score += 25; signals.push('CDP serialization behaviour'); }
  score = Math.min(100, score);
  const profile = {
    score, quarantined: score >= 100, signals,
    browser: /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /(Chrome|Chromium)\//.test(ua) ? 'Chromium' : /Safari\//.test(ua) ? 'Safari' : 'Unknown',
    userAgent: ua.slice(0, 300),
    platform: nav.userAgentData?.platform || nav.platform || 'unavailable',
    language: nav.language || 'unavailable',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'unavailable',
    hardwareConcurrency: nav.hardwareConcurrency || null,
    deviceMemory: nav.deviceMemory || null,
    gpu: 'not inspected by this compact library probe',
    driverGlobals: drivers,
    webdriverSignalUsed: false,
    storedOrTransmitted: false
  };
  window.eyeOfGodViewerProfile = profile;
  window.dispatchEvent(new CustomEvent('eyeofgod:viewer-confidence', { detail: profile }));
})();