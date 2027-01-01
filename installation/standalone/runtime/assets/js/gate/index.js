(async () => {
  'use strict';

  const CONFIG = await (window.EOGConfigReady || fetch(new URL('config.json', document.baseURI), { cache: 'no-store', credentials: 'same-origin' }).then(response => {
    if (!response.ok) throw new Error('Could not load config.json (' + response.status + ').');
    return response.json();
  }));
  if (CONFIG.schemaVersion !== 1 || !CONFIG.gate || !CONFIG.gate.profiles) throw new Error('Invalid Eye of God config.json.');

  const canaries = document.getElementById('crawler-canaries');
  if (canaries && CONFIG.honeypots) {
    const links = canaries.querySelectorAll('a');
    const admin = CONFIG.honeypots.rootAdmin || {};
    const bodies = CONFIG.honeypots.bodies || {};
    if (links[0]) {
      links[0].href = admin.path || 'admin.html';
      links[0].hidden = CONFIG.honeypots.enabled === false || admin.enabled === false;
    }
    if (links[1]) {
      links[1].href = bodies.path || 'v2/admin.html';
      links[1].hidden = CONFIG.honeypots.enabled === false || bodies.enabled === false;
    }
    if (CONFIG.honeypots.enabled === false) canaries.hidden = true;
  }

  const CLEARANCE_KEY = 'eyeofgod.clearance.v9';
  const ASSESSMENT_KEY = 'eyeofgod.assessment.v5';
  const DECOY_KEY = 'eyeofgod.admin-decoy.v1';
  const SALT = String(CONFIG.gate.salt || 'eyeofgod-standalone-v1');
  const gate = document.getElementById('gate');
  const bar = document.getElementById('bar');
  const progress = document.getElementById('progress');
  const rate = document.getElementById('rate');
  const eye = document.getElementById('eye');
  const pupil = document.getElementById('pupil');
  const encoder = new TextEncoder();

  const inputSignals = {
    trustedPointerMoves: 0,
    pointerDirectionChanges: 0,
    trustedKeyEvents: 0,
    trustedTouchEvents: 0,
    trustedClicks: 0,
    trustedScrollEvents: 0,
    syntheticClicks: 0
  };
  const inputFlags = [];
  let pupilTargetX = 0;
  let pupilTargetY = 0;
  let pupilX = 0;
  let pupilY = 0;
  let previousPointer = null;
  let previousDirection = null;

  function readJson(key) {
    try {
      return JSON.parse(sessionStorage.getItem(key) || 'null');
    } catch (_) {
      return null;
    }
  }

  function clearLegacySessions() {
    [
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
    ].forEach(key => sessionStorage.removeItem(key));
  }

  const TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const TOKEN_PATTERN = /^[A-HJ-NP-Z2-9]{8}$/;

  function createSessionToken() {
    const random = crypto.getRandomValues(new Uint8Array(8));
    return Array.from(random, value => TOKEN_ALPHABET[value & 31]).join('');
  }

  function enterSite(token) {
    const destination = new URL(CONFIG.gate.successPage || 'verified.html', document.baseURI);
    destination.searchParams.set('eg', token);
    location.replace(destination.href);
  }

  try {
    const adminDecoyHit = sessionStorage.getItem(DECOY_KEY) === '1';
    sessionStorage.removeItem(DECOY_KEY);
    window.__eyeOfGodAdminDecoyHit = adminDecoyHit;
    clearLegacySessions();

    // Recovery links deliberately invalidate any stale clearance before retrying.
    const retryRequested = new URL(location.href).searchParams.get('retry') === '1';
    if (retryRequested) {
      sessionStorage.removeItem(CLEARANCE_KEY);
      sessionStorage.removeItem(ASSESSMENT_KEY);
    }

    const saved = readJson(CLEARANCE_KEY);
    if (saved && saved.version === 9 && saved.deviceProfileVersion === 1 && typeof saved.proof === 'string' &&
        /^[a-f0-9]{64}$/i.test(saved.proof) && typeof saved.token === 'string' &&
        TOKEN_PATTERN.test(saved.token) && !adminDecoyHit) {
      enterSite(saved.token);
      return;
    }
    if (adminDecoyHit) {
      sessionStorage.removeItem(CLEARANCE_KEY);
      sessionStorage.removeItem(ASSESSMENT_KEY);
    }
  } catch (error) {
    console.warn('Eye of God session storage is unavailable.', error);
    window.__eyeOfGodAdminDecoyHit = false;
  }

  function inspectDriverGlobals() {
    const names = Object.getOwnPropertyNames(window);
    const exactAutomationGlobal = /^(?:__playwright|__pw_manual|__pwInitScripts|__selenium|__webdriver|__driver_|__fxdriver|_WEBDRIVER_ELEM_CACHE|ChromeDriver|__lastWatir|domAutomation)/i;
    const cdcGlobal = /^\$cdc_[\w$]+/i;
    return names.filter(name => exactAutomationGlobal.test(name) || cdcGlobal.test(name));
  }

  function inspectGpuProfile() {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      if (!gl) return { available: false, renderer: '', suspiciousHeadlessGpu: false };

      const extension = gl.getExtension('WEBGL_debug_renderer_info');
      if (!extension) return { available: true, renderer: '', suspiciousHeadlessGpu: false };

      const renderer = String(gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) || '');
      const softwareRenderer = /SwiftShader|llvmpipe/i.test(renderer);
      const zeroOuterSize = window.outerWidth === 0 && window.outerHeight === 0;

      return {
        available: true,
        renderer: renderer,
        suspiciousHeadlessGpu: softwareRenderer && zeroOuterSize
      };
    } catch (_) {
      // Missing or blocked WebGL is normal for privacy-hardened browsers: never flag it.
      return { available: false, renderer: '', suspiciousHeadlessGpu: false };
    }
  }

  function inspectBrowser() {
    const ua = navigator.userAgent || '';
    const driverGlobals = inspectDriverGlobals();
    const webdriver = navigator.webdriver === true;
    const headlessUA = /HeadlessChrome|HeadlessFirefox|PhantomJS|SlimerJS|Puppeteer|Playwright|Selenium|WebDriver/i.test(ua);
    const commandLineUA = /curl|wget|httpie|python-requests|scrapy|lynx|w3m|links/i.test(ua);
    const gpu = inspectGpuProfile();
    const adminDecoyHit = window.__eyeOfGodAdminDecoyHit === true;
    const device = window.EOGDeviceProfile ? window.EOGDeviceProfile.detect() : null;

    return {
      webdriver: webdriver,
      driverGlobals: driverGlobals,
      headlessUserAgent: headlessUA,
      commandLineUserAgent: commandLineUA,
      gpu: gpu,
      device: device,
      adminDecoyHit: adminDecoyHit
    };
  }

  async function detectCDPSerializationLeak() {
    if (typeof console === 'undefined' || typeof console.debug !== 'function') return false;

    let stackGetterFired = false;
    const probe = new Error('Eye of God CDP serialization probe');
    try {
      Object.defineProperty(probe, 'stack', {
        configurable: true,
        get() {
          stackGetterFired = true;
          return 'Eye of God probe stack';
        }
      });
      console.debug(probe);
      await new Promise(resolve => window.setTimeout(resolve, 120));
    } catch (_) {
      return false;
    }
    return stackGetterFired;
  }

  async function detectVirtualTimeTampering() {
    const wallStart = Date.now();
    const monotonicStart = performance.now();
    await new Promise(resolve => window.setTimeout(resolve, 600));
    const wallElapsed = Date.now() - wallStart;
    const monotonicElapsed = performance.now() - monotonicStart;

    // Require a large discontinuity; timezone and locale differences do not affect Date.now().
    return !Number.isFinite(wallElapsed) || !Number.isFinite(monotonicElapsed) ||
      Math.abs(wallElapsed - monotonicElapsed) > 2000;
  }

  function makeProfile(profile) {
    const configured = CONFIG.gate.profiles || {};
    const phoneDefaults = {
      chainRounds: 20, difficultyBits: 12, tailThreshold: 60000,
      memoryMiB: 12, memoryMixRounds: 600, accessesPerRound: 256,
      pbkdf2Iterations: 30000, modularSteps: 30000
    };
    const values = configured[profile] || (profile === 'phone' ? phoneDefaults : configured.standard);
    if (!values) throw new Error('Missing proof profile: ' + profile);
    const threshold = Number(values.tailThreshold || 0);
    const expectedCandidates = profile === 'shadowrealm'
      ? Math.ceil(524288 * (65536 / Math.max(1, threshold)))
      : profile === 'cli'
        ? 524288
        : profile === 'phone'
          ? Math.ceil(4096 * (65536 / Math.max(1, threshold)))
          : Math.ceil(65536 * (65536 / Math.max(1, threshold)));
    return {
      chainRounds: Number(values.chainRounds),
      difficultyBits: Number(values.difficultyBits),
      tailThreshold: threshold,
      memoryMiB: Number(values.memoryMiB),
      memoryMixRounds: Number(values.memoryMixRounds),
      accessesPerRound: Number(values.accessesPerRound),
      pbkdf2Iterations: Number(values.pbkdf2Iterations),
      modularSteps: Number(values.modularSteps),
      expectedCandidates: Number(values.expectedCandidates) || expectedCandidates
    };
  }

  function hasLeadingZeroBits(bytes, bits) {
    const completeBytes = Math.floor(bits / 8);
    const remainingBits = bits % 8;
    for (let index = 0; index < completeBytes; index++) {
      if (bytes[index] !== 0) return false;
    }
    if (remainingBits > 0) {
      const mask = (0xff << (8 - remainingBits)) & 0xff;
      if ((bytes[completeBytes] & mask) !== 0) return false;
    }
    return true;
  }

  let challengeProfile = CONFIG.gate.profile || 'standard';
  let profileSettings = makeProfile(challengeProfile);
  let shadowRealmSignalMatch = false;
  let signalFlags = [];
  let workers = [];
  let remainingWorker = null;
  let cores = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(32)))
    .map(value => value.toString(16).padStart(2, '0')).join('');
  const workerUrl = new URL(CONFIG.gate.worker || 'assets/js/gate/pow-worker.js', document.baseURI);
  workerUrl.searchParams.set('v', '6');
  const wasmUrl = new URL('assets/wasm/epow-kernel.wasm?v=2', document.baseURI);
  let classificationReady = false;
  let currentBrowserSignals = null;
  let activeRun = 0;
  let stageOneFinishedAt = 0;
  let startedAt = performance.now();
  let candidateCount = 0;
  let stageOneDone = false;
  let candidatePending = false;

  function setProgress(value) {
    const amount = Math.max(0, Math.min(100, value));
    progress.style.width = amount + '%';
    bar.setAttribute('aria-valuenow', String(Math.round(amount)));
    eye.style.setProperty('--open', String(.9 + .1 * amount / 100));
  }

  function setRate(count) {
    const end = stageOneFinishedAt || performance.now();
    const seconds = Math.max(.001, (end - startedAt) / 1000);
    rate.textContent = (count / seconds / 1000).toFixed(1) + ' kH/s';
  }

  function meetsChallengeTarget(bytes) {
    if (challengeProfile === 'shadowrealm') {
      const shadowTail = (bytes[3] << 8) | bytes[4];
      return hasLeadingZeroBits(bytes, 19) && shadowTail < profileSettings.tailThreshold;
    }
    if (challengeProfile === 'phone') {
      const phoneTail = (bytes[2] << 8) | bytes[3];
      return hasLeadingZeroBits(bytes, 12) && phoneTail < profileSettings.tailThreshold;
    }
    if (challengeProfile === 'cli') return hasLeadingZeroBits(bytes, 19);
    const partialTarget = (bytes[2] << 8) | bytes[3];
    return hasLeadingZeroBits(bytes, 16) && partialTarget < profileSettings.tailThreshold;
  }

  async function independentlyVerify(candidate, rounds) {
    if (!Number.isSafeInteger(candidate.counter) || candidate.counter < 0) return false;
    if (typeof candidate.hash !== 'string' || !/^[a-f0-9]{64}$/i.test(candidate.hash)) return false;

    let digest = new Uint8Array(await crypto.subtle.digest(
      'SHA-256',
      encoder.encode(SALT + '|' + nonce + '|' + String(candidate.counter))
    ));

    for (let round = 1; round < rounds; round++) {
      const input = new Uint8Array(36);
      input.set(digest, 0);
      new DataView(input.buffer).setUint32(32, round, false);
      digest = new Uint8Array(await crypto.subtle.digest('SHA-256', input));
    }

    const actualHash = Array.from(digest)
      .map(value => value.toString(16).padStart(2, '0')).join('');
    return actualHash === candidate.hash.toLowerCase() && meetsChallengeTarget(digest);
  }

  function makeAssessment(browserSignals) {
    const risk = challengeProfile === 'shadowrealm' ? 100 :
      (challengeProfile === 'cli' ? 70 : 0);
    return {
      version: 5,
      deviceProfileVersion: 1,
      deviceProfile: browserSignals.device || null,
      kind: 'client-side-automation-risk-heuristic',
      automationRisk: risk,
      scoreMeaning: 'heuristic score, not a human probability or identity result',
      identityEstablished: false,
      challengeProfile: challengeProfile,
      shadowRealmSignalMatch: shadowRealmSignalMatch,
      strongSignals: signalFlags.slice(),
      weakerSignals: browserSignals.weakerSignals.slice(),
      gpuRenderer: browserSignals.gpu.renderer || null,
      systemCheck: browserSignals.systemCheck || null,
      proofEngine: 'EPoW',
      highTrustEngineVersion: 1,
      signals: { ...inputSignals },
      assessedAt: new Date().toISOString()
    };
  }

  async function independentlyVerifyFinal(result, salt, challenge) {
    if (typeof result.stageTwoHash !== 'string' ||
        !/^[a-f0-9]{128}$/i.test(result.stageTwoHash) ||
        typeof result.finalValueHex !== 'string' ||
        !/^[a-f0-9]+$/i.test(result.finalValueHex)) return false;

    const expected = new Uint8Array(await crypto.subtle.digest(
      'SHA-256',
      encoder.encode(
        salt + '|' + challenge + '|' + result.stageOneHash + '|' +
        result.stageTwoHash + '|' + result.finalValueHex
      )
    ));
    const expectedHex = Array.from(expected)
      .map(value => value.toString(16).padStart(2, '0')).join('');
    return expectedHex === String(result.proof || '').toLowerCase();
  }

  function finish(result, browserSignals) {
    if (result.proofEngine !== 'EPoW' || result.highTrustEngineVersion !== 1) {
      rate.textContent = 'PROOF ENGINE VERIFY ERROR';
      return;
    }
    const assessment = makeAssessment(browserSignals);
    const token = createSessionToken();
    const clearance = {
      version: 9,
      token: token,
      profile: challengeProfile,
      proof: result.proof,
      deviceProfileVersion: 1,
      proofEngine: 'EPoW',
      highTrustEngineVersion: 1,
      challenge: nonce,
      stageOneCounter: result.stageOneCounter,
      stageOneHash: result.stageOneHash,
      difficultyBits: profileSettings.difficultyBits,
      tailThreshold: profileSettings.tailThreshold,
      chainRounds: profileSettings.chainRounds,
      completedAt: new Date().toISOString()
    };

    try {
      sessionStorage.setItem(ASSESSMENT_KEY, JSON.stringify(assessment));
      sessionStorage.setItem(CLEARANCE_KEY, JSON.stringify(clearance));
    } catch (error) {
      console.error('Eye of God could not save the session result.', error);
      rate.textContent = 'SESSION ERROR';
      return;
    }

    setProgress(100);
    enterSite(token);
  }

  function stopCurrentWork() {
    activeRun++;
    workers.forEach(worker => worker.terminate());
    workers = [];
    if (remainingWorker) {
      remainingWorker.terminate();
      remainingWorker = null;
    }
  }

  function upgradeToCli() {
    if (CONFIG.gate.profileMode === 'fixed' || (challengeProfile !== 'standard' && challengeProfile !== 'phone')) return;
    challengeProfile = 'cli';
    profileSettings = makeProfile('cli');
    if (currentBrowserSignals && !currentBrowserSignals.weakerSignals.includes('synthetic untrusted click events')) {
      currentBrowserSignals.weakerSignals.push('synthetic untrusted click events');
    }
    stopCurrentWork();
    stageOneFinishedAt = 0;
    startedAt = performance.now();
    candidateCount = 0;
    stageOneDone = false;
    candidatePending = false;
    setProgress(0);
    if (classificationReady && currentBrowserSignals) startChallenge(currentBrowserSignals);
  }

  function startRemaining(candidate, runId, browserSignals) {
    if (stageOneDone || runId !== activeRun) return;
    stageOneDone = true;
    stageOneFinishedAt = performance.now();
    candidateCount += candidate.count || 0;
    setRate(candidateCount);
    workers.forEach(worker => worker.terminate());
    workers = [];
    setProgress(35);

    const worker = new Worker(workerUrl);
    remainingWorker = worker;
    worker.onmessage = event => {
      if (runId !== activeRun) return;
      const message = event.data;
      if (message.type === 'progress') setProgress(35 + message.progress * .65);
      if (message.type === 'done') {
        independentlyVerifyFinal(message, SALT, nonce).then(valid => {
          if (runId !== activeRun) return;
          if (!valid) {
            rate.textContent = 'FINAL VERIFY ERROR';
            worker.terminate();
            remainingWorker = null;
            return;
          }
          finish(message, browserSignals);
          worker.terminate();
          remainingWorker = null;
        }).catch(error => {
          console.error('Final proof verification failed.', error);
          rate.textContent = 'FINAL VERIFY ERROR';
          worker.terminate();
          remainingWorker = null;
        });
      }
      if (message.type === 'error') {
        console.error('Eye of God workload failed:', message.message);
        rate.textContent = 'WORK ERROR';
        worker.terminate();
        remainingWorker = null;
      }
    };
    worker.onerror = event => {
      if (runId !== activeRun) return;
      console.error('Eye of God workload worker failed:', event.message);
      rate.textContent = 'WORK ERROR';
      worker.terminate();
      remainingWorker = null;
    };
    worker.postMessage({
      mode: 'remaining',
      wasmUrl: wasmUrl.href,
      salt: SALT,
      nonce: nonce,
      stageOneHash: candidate.hash,
      stageOneCounter: candidate.counter,
      difficultyBits: profileSettings.difficultyBits,
      profile: challengeProfile
    });
  }

  async function startChallenge(browserSignals) {
    const runId = ++activeRun;
    for (let index = 0; index < cores; index++) {
      const worker = new Worker(workerUrl);
      workers.push(worker);
      worker.onmessage = async event => {
        if (runId !== activeRun) return;
        const message = event.data;
        if (message.type === 'hashes') {
          candidateCount += message.count;
          setRate(candidateCount);
          setProgress(Math.min(34,
            (candidateCount / profileSettings.expectedCandidates) * 34));
        }
        if (message.type === 'found' && !stageOneDone && !candidatePending) {
          candidatePending = true;
          candidateCount += message.count || 0;
          setRate(candidateCount);
          try {
            const rounds = profileSettings.chainRounds;
            const verified = await independentlyVerify(message, rounds);
            if (runId !== activeRun) return;
            if (!verified) {
              rate.textContent = 'VERIFY ERROR';
              workers.forEach(active => active.terminate());
              return;
            }
            startRemaining(message, runId, browserSignals);
          } catch (error) {
            if (runId !== activeRun) return;
            console.error('Independent proof verification failed.', error);
            rate.textContent = 'VERIFY ERROR';
            workers.forEach(active => active.terminate());
          }
        }
      };
      worker.onerror = event => {
        if (runId !== activeRun) return;
        console.error('Eye of God proof worker failed:', event.message);
        rate.textContent = 'WORK ERROR';
        workers.forEach(active => active.terminate());
      };
      worker.postMessage({
        mode: 'pow',
        salt: SALT,
        nonce: nonce,
        worker: index,
        workers: cores,
        chainRounds: profileSettings.chainRounds,
        difficultyBits: profileSettings.difficultyBits,
        profile: challengeProfile
      });
    }
  }

  window.addEventListener('pointermove', event => {
    const rect = eye.getBoundingClientRect();
    const nx = (event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    const ny = (event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    pupilTargetX = Math.max(-1, Math.min(1, nx)) * 25;
    pupilTargetY = Math.max(-1, Math.min(1, ny)) * 8;

    if (event.isTrusted) {
      inputSignals.trustedPointerMoves++;
      const point = { x: event.clientX, y: event.clientY };
      if (previousPointer) {
        const dx = point.x - previousPointer.x;
        const dy = point.y - previousPointer.y;
        if (Math.abs(dx) + Math.abs(dy) > 1) {
          if (previousDirection) {
            const dot = dx * previousDirection.x + dy * previousDirection.y;
            const magnitude = Math.hypot(dx, dy) *
              Math.hypot(previousDirection.x, previousDirection.y);
            if (magnitude > 0 && dot / magnitude < .35) {
              inputSignals.pointerDirectionChanges++;
            }
          }
          previousDirection = { x: dx, y: dy };
        }
      }
      previousPointer = point;
    }
  }, { passive: true });

  window.addEventListener('keydown', event => {
    if (event.isTrusted) inputSignals.trustedKeyEvents++;
  }, { passive: true });
  window.addEventListener('touchstart', event => {
    if (event.isTrusted) inputSignals.trustedTouchEvents++;
  }, { passive: true });
  window.addEventListener('scroll', event => {
    if (event.isTrusted) inputSignals.trustedScrollEvents++;
  }, { passive: true });
  window.addEventListener('click', event => {
    if (event.isTrusted) {
      inputSignals.trustedClicks++;
    } else {
      inputSignals.syntheticClicks++;
      inputFlags.push('synthetic-click-event');
      upgradeToCli();
    }
  }, { capture: true, passive: true });

  // Update the pupil in discrete 10–20 FPS steps; no idle cursor jumps.
  function schedulePupilStep() {
    const fps = 10 + Math.random() * 10;
    window.setTimeout(() => {
      pupilX = Math.max(-25, Math.min(25, Math.round(pupilTargetX)));
      pupilY = Math.max(-8, Math.min(8, Math.round(pupilTargetY)));
      pupil.style.transform = 'translate3d(' + pupilX + 'px,' + pupilY + 'px,0)';
      schedulePupilStep();
    }, 1000 / fps);
  }
  schedulePupilStep();

  const browserSignals = inspectBrowser();
  rate.textContent = 'SYSTEM CHECK';
  const [cdpLeak, virtualTimeTampering, systemCheck] = await Promise.all([
    detectCDPSerializationLeak(),
    detectVirtualTimeTampering(),
    window.EOGSystemCheck.run({
      workerUrl: workerUrl.href,
      wasmUrl: wasmUrl.href,
      isPhone: !!(browserSignals.device && browserSignals.device.isPhone)
    })
  ]);
  if (!systemCheck.ready) {
    const failedChecks = systemCheck.failedChecks || Object.keys(systemCheck.checks)
      .filter(name => name !== 'webAssembly' && systemCheck.checks[name] !== true);
    const failureDetails = failedChecks.slice();
    if (systemCheck.hteError) failureDetails.push('HTE: ' + systemCheck.hteError);
    if (systemCheck.workerError) failureDetails.push('worker: ' + systemCheck.workerError);
    const wasmFailure = /wasm|webassembly/i.test(
      String(systemCheck.hteError || '') + ' ' + String(systemCheck.workerError || '')
    );
    rate.textContent = wasmFailure ? 'WASM CHECK FAILED' : 'SYSTEM CHECK FAILED';
    rate.setAttribute('aria-label', 'Browser system check failed: ' + failureDetails.join(', '));
    rate.title = 'Required browser calculations failed: ' + failureDetails.join(', ');
    return;
  }
  cores = systemCheck.recommendedWorkers;
  rate.textContent = 'SYSTEM OK';

  const strongSignals = [];
  if (browserSignals.webdriver) strongSignals.push('navigator.webdriver === true');
  if (cdpLeak) strongSignals.push('CDP Error.stack serialization getter');
  if (browserSignals.driverGlobals.length) {
    strongSignals.push('automation driver globals: ' + browserSignals.driverGlobals.join(', '));
  }
  if (browserSignals.adminDecoyHit) strongSignals.push('administrative decoy page visited');
  if (virtualTimeTampering) strongSignals.push('Date.now/performance.now virtual-time mismatch');

  const weakerSignals = [];
  if (browserSignals.headlessUserAgent) weakerSignals.push('headless/automation user-agent');
  if (browserSignals.commandLineUserAgent) weakerSignals.push('command-line user-agent');
  if (browserSignals.gpu.suspiciousHeadlessGpu) {
    weakerSignals.push('SwiftShader/llvmpipe plus zero outer window size');
  }
  if (inputSignals.syntheticClicks > 0) weakerSignals.push('synthetic untrusted click events');
  if (browserSignals.device && browserSignals.device.mobileSpoofSuspected) {
    weakerSignals.push('mobile User-Agent conflicts with touch, pointer, platform or screen signals');
  }

  shadowRealmSignalMatch = strongSignals.length > 0;
  signalFlags = strongSignals.slice();
  if (CONFIG.gate.profileMode === 'fixed') {
    challengeProfile = CONFIG.gate.profile || 'standard';
  } else if (shadowRealmSignalMatch) {
    challengeProfile = 'shadowrealm';
  } else if (weakerSignals.length > 0) {
    challengeProfile = 'cli';
  } else if (browserSignals.device && browserSignals.device.isPhone) {
    challengeProfile = 'phone';
  } else {
    challengeProfile = 'standard';
  }
  profileSettings = makeProfile(challengeProfile);
  if (challengeProfile === 'phone') cores = 1;

  const finalSignals = {
    strongSignals: strongSignals,
    weakerSignals: weakerSignals,
    gpu: browserSignals.gpu,
    device: browserSignals.device,
    systemCheck: systemCheck
  };
  currentBrowserSignals = finalSignals;
  classificationReady = true;

  // If a synthetic click occurs after the page has begun its normal challenge,
  // restart once with the CLI profile. It never escalates a visitor to Shadowrealm.
  if (CONFIG.gate.profileMode !== 'fixed' && inputSignals.syntheticClicks > 0 && (challengeProfile === 'standard' || challengeProfile === 'phone')) {
    challengeProfile = 'cli';
    profileSettings = makeProfile('cli');
  }
  startChallenge(finalSignals);
})().catch(error => {
  console.error('Eye of God initialization failed:', error);
  const rate = document.getElementById('rate');
  if (rate) rate.textContent = 'INIT ERROR';
});
