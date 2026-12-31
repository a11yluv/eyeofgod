(() => {
  'use strict';

  const CLEARANCE_KEY = 'eyeofgod.clearance.v6';
  const ASSESSMENT_KEY = 'eyeofgod.assessment.v2';
  const SALT = 'eyeofgod-pages-preview-v6';
  const gate = document.getElementById('gate');
  const bar = document.getElementById('bar');
  const progress = document.getElementById('progress');
  const rate = document.getElementById('rate');
  const eye = document.getElementById('eye');
  const pupil = document.getElementById('pupil');
  const encoder = new TextEncoder();

  function removeLegacyState() {
    [
      'eyeofgod.clearance',
      'eyeofgod.clearance.v2',
      'eyeofgod.clearance.v3',
      'eyeofgod.clearance.v4',
      'eyeofgod.clearance.v5',
      'eyeofgod.assessment.v1'
    ].forEach(key => sessionStorage.removeItem(key));
  }

  function readJson(key) {
    try {
      return JSON.parse(sessionStorage.getItem(key) || 'null');
    } catch (_) {
      return null;
    }
  }

  function enterSite() {
    location.replace(new URL('site.html', location.href).href);
  }

  try {
    removeLegacyState();
    const saved = readJson(CLEARANCE_KEY);
    if (saved && saved.version === 6 && typeof saved.proof === 'string' && /^[a-f0-9]{64}$/i.test(saved.proof)) {
      enterSite();
      return;
    }
  } catch (error) {
    console.warn('Eye of God session storage is unavailable.', error);
  }

  function inspectAutomation() {
    const ua = navigator.userAgent || '';
    const flags = [];
    const webdriver = navigator.webdriver === true;
    const headlessUA = /HeadlessChrome|HeadlessFirefox|PhantomJS|SlimerJS|Puppeteer|Playwright|Selenium|WebDriver/i.test(ua);
    const commandLineUA = /curl|wget|httpie|python-requests|scrapy|lynx|w3m|links/i.test(ua);
    const markerChecks = [
      ['playwright-binding', () => '__playwright__binding__' in window],
      ['playwright-init-scripts', () => '__pwInitScripts' in window],
      ['playwright-global', () => 'playwright' in window || '_playwright' in window],
      ['puppeteer-global', () => '__puppeteer_evaluation_script__' in window || 'puppeteer' in window],
      ['selenium-global', () => Object.keys(window).some(key => /^(__webdriver|__selenium|__driver_evaluate|__fxdriver)/i.test(key))],
      ['phantom-global', () => 'callPhantom' in window || '_phantom' in window],
      ['browser-automation-global', () => 'domAutomation' in window || 'domAutomationController' in window]
    ];

    if (webdriver) flags.push('navigator.webdriver');
    if (headlessUA) flags.push('headless-or-automation-user-agent');
    if (commandLineUA) flags.push('command-line-user-agent');

    markerChecks.forEach(([name, check]) => {
      try {
        if (check()) flags.push(name);
      } catch (_) {
        // A missing or guarded browser property is not by itself proof of automation.
      }
    });

    const automationMarker = flags.some(flag =>
      !['navigator.webdriver', 'headless-or-automation-user-agent', 'command-line-user-agent'].includes(flag)
    );
    const cliAutomation = webdriver || headlessUA || commandLineUA || automationMarker;
    // Shadowrealm requires two distinct signal classes: an automation marker plus a
    // browser/UA automation flag. This is a high-confidence fingerprint match, not certainty.
    const shadowRealm = automationMarker && (webdriver || headlessUA || commandLineUA);
    let risk = 0;
    if (webdriver) risk += 55;
    if (headlessUA) risk += 40;
    if (commandLineUA) risk += 60;
    if (automationMarker) risk += 55;
    risk = Math.min(100, risk);

    return {
      webdriver: webdriver,
      headlessUserAgent: headlessUA,
      commandLineUA: commandLineUA,
      automationMarker: automationMarker,
      cliAutomation: cliAutomation,
      shadowRealm: shadowRealm,
      markers: flags,
      initialRisk: risk
    };
  }

  const initialSignals = inspectAutomation();
  // Distinct automation fingerprints receive the shadowrealm profile; ordinary CLI/headless
  // fingerprints receive the CLI profile; everyone else gets the light standard profile.
  const elevatedChallenge = initialSignals.cliAutomation;
  const shadowRealmChallenge = initialSignals.shadowRealm;
  const challengeProfile = shadowRealmChallenge ? 'shadowrealm' : (elevatedChallenge ? 'cli' : 'standard');
  const profileSettings = shadowRealmChallenge ? {
    chainRounds: 72,
    difficultyBits: 19,
    tailThreshold: 2184,
    memoryMiB: 128,
    memoryMixRounds: 122880,
    accessesPerRound: 1024,
    pbkdf2Iterations: 7200000,
    modularSteps: 9000000,
    expectedCandidates: Math.ceil(524288 * (65536 / 2184))
  } : elevatedChallenge ? {
    chainRounds: 72,
    difficultyBits: 19,
    tailThreshold: 0,
    memoryMiB: 128,
    memoryMixRounds: 4096,
    accessesPerRound: 1024,
    pbkdf2Iterations: 240000,
    modularSteps: 300000,
    expectedCandidates: 524288
  } : {
    chainRounds: 40,
    difficultyBits: 16,
    tailThreshold: 60000,
    memoryMiB: 80,
    memoryMixRounds: 2500,
    accessesPerRound: 1024,
    pbkdf2Iterations: 150000,
    modularSteps: 180000,
    expectedCandidates: Math.ceil(65536 * (65536 / 60000))
  };
  const CHAIN_ROUNDS = profileSettings.chainRounds;
  const difficultyBits = profileSettings.difficultyBits;
  const cores = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(32)))
    .map(value => value.toString(16).padStart(2, '0')).join('');
  const workerUrl = new URL('pow-worker.js?v=6', location.href);
  const workers = [];
  const startedAt = performance.now();
  let stageOneFinishedAt = 0;
  let candidateCount = 0;
  let stageOneDone = false;
  let candidatePending = false;
  let pupilTargetX = 0;
  let pupilTargetY = 0;
  let pupilX = 0;
  let pupilY = 0;
  let previousPointer = null;
  let previousDirection = null;
  const inputSignals = {
    trustedPointerMoves: 0,
    pointerDirectionChanges: 0,
    trustedKeyEvents: 0,
    trustedTouchEvents: 0,
    trustedClicks: 0,
    trustedScrollEvents: 0
  };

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

  function hasLeadingZeroBits(bytes, bits) {
    const completeBytes = Math.floor(bits / 8);
    const remainingBits = bits % 8;
    for (let i = 0; i < completeBytes; i++) {
      if (bytes[i] !== 0) return false;
    }
    if (remainingBits > 0) {
      const mask = (0xff << (8 - remainingBits)) & 0xff;
      if ((bytes[completeBytes] & mask) !== 0) return false;
    }
    return true;
  }

  function meetsChallengeTarget(bytes) {
    if (shadowRealmChallenge) {
      const shadowTail = (bytes[3] << 8) | bytes[4];
      return hasLeadingZeroBits(bytes, 19) && shadowTail < profileSettings.tailThreshold;
    }
    if (elevatedChallenge) return hasLeadingZeroBits(bytes, 19);
    const partialTarget = (bytes[2] << 8) | bytes[3];
    return hasLeadingZeroBits(bytes, 16) && partialTarget < profileSettings.tailThreshold;
  }

  async function independentlyVerify(candidate) {
    if (!Number.isSafeInteger(candidate.counter) || candidate.counter < 0) return false;
    if (typeof candidate.hash !== 'string' || !/^[a-f0-9]{64}$/i.test(candidate.hash)) return false;

    let digest = new Uint8Array(await crypto.subtle.digest(
      'SHA-256',
      encoder.encode(SALT + '|' + nonce + '|' + String(candidate.counter))
    ));

    for (let round = 1; round < CHAIN_ROUNDS; round++) {
      const input = new Uint8Array(36);
      input.set(digest, 0);
      new DataView(input.buffer).setUint32(32, round, false);
      digest = new Uint8Array(await crypto.subtle.digest('SHA-256', input));
    }

    const actualHash = Array.from(digest)
      .map(value => value.toString(16).padStart(2, '0')).join('');
    return actualHash === candidate.hash.toLowerCase() && meetsChallengeTarget(digest);
  }

  function makeAssessment() {
    const flags = initialSignals.markers.slice();
    let risk = initialSignals.initialRisk;
    const trustedKinds = [
      inputSignals.trustedPointerMoves >= 3,
      inputSignals.trustedKeyEvents > 0,
      inputSignals.trustedTouchEvents > 0,
      inputSignals.trustedClicks > 0,
      inputSignals.trustedScrollEvents > 0
    ].filter(Boolean).length;

    if (trustedKinds === 0) {
      risk += 10;
      flags.push('no-trusted-input-observed');
    }
    if (inputSignals.trustedPointerMoves >= 8 && inputSignals.pointerDirectionChanges >= 2) {
      risk -= 5;
      flags.push('varied-pointer-input-observed');
    }
    if (trustedKinds >= 2) risk -= 5;
    risk = Math.max(0, Math.min(100, Math.round(risk)));

    let signalQuality = 'limited';
    if (trustedKinds >= 2) signalQuality = 'some';
    if (trustedKinds >= 3) signalQuality = 'several';

    return {
      version: 2,
      kind: 'client-side-automation-risk-heuristic',
      automationRisk: risk,
      scoreMeaning: 'heuristic score, not a human probability or identity result',
      identityEstablished: false,
      signalQuality: signalQuality,
      challengeProfile: challengeProfile,
      shadowRealmSignalMatch: shadowRealmChallenge,
      challenge: {
        difficultyBits: difficultyBits,
        tailThreshold: profileSettings.tailThreshold,
        chainRounds: CHAIN_ROUNDS,
        memoryMiB: profileSettings.memoryMiB,
        memoryMixRounds: profileSettings.memoryMixRounds,
        pbkdf2Iterations: profileSettings.pbkdf2Iterations,
        modularSteps: profileSettings.modularSteps,
        workerCount: cores
      },
      flags: Array.from(new Set(flags)),
      signals: { ...inputSignals },
      webdriver: initialSignals.webdriver,
      headlessUserAgent: initialSignals.headlessUserAgent,
      assessedAt: new Date().toISOString()
    };
  }

  async function independentlyVerifyFinal(result) {
    if (typeof result.stageTwoHash !== 'string' ||
        !/^[a-f0-9]{128}$/i.test(result.stageTwoHash) ||
        typeof result.finalValueHex !== 'string' ||
        !/^[a-f0-9]+$/i.test(result.finalValueHex)) return false;
    const expected = new Uint8Array(await crypto.subtle.digest(
      'SHA-256',
      encoder.encode(
        SALT + '|' + nonce + '|' + result.stageOneHash + '|' +
        result.stageTwoHash + '|' + result.finalValueHex
      )
    ));
    const expectedHex = Array.from(expected)
      .map(value => value.toString(16).padStart(2, '0')).join('');
    return expectedHex === String(result.proof || '').toLowerCase();
  }

  function finish(result) {
    const assessment = makeAssessment();
    const clearance = {
      version: 6,
      profile: challengeProfile,
      proof: result.proof,
      challenge: nonce,
      stageOneCounter: result.stageOneCounter,
      stageOneHash: result.stageOneHash,
      difficultyBits: difficultyBits,
      tailThreshold: profileSettings.tailThreshold,
      chainRounds: CHAIN_ROUNDS,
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
    enterSite();
  }

  function startRemaining(candidate) {
    if (stageOneDone) return;
    stageOneDone = true;
    stageOneFinishedAt = performance.now();
    candidateCount += candidate.count || 0;
    setRate(candidateCount);
    workers.forEach(worker => worker.terminate());
    workers.length = 0;
    setProgress(35);

    const worker = new Worker(workerUrl);
    worker.onmessage = event => {
      const message = event.data;
      if (message.type === 'progress') setProgress(35 + message.progress * 0.65);
      if (message.type === 'done') {
        independentlyVerifyFinal(message).then(valid => {
          if (!valid) {
            rate.textContent = 'FINAL VERIFY ERROR';
            worker.terminate();
            return;
          }
          finish(message);
          worker.terminate();
        }).catch(error => {
          console.error('Final proof verification failed.', error);
          rate.textContent = 'FINAL VERIFY ERROR';
          worker.terminate();
        });
      }
      if (message.type === 'error') {
        console.error('Eye of God workload failed:', message.message);
        rate.textContent = 'WORK ERROR';
        worker.terminate();
      }
    };
    worker.onerror = event => {
      console.error('Eye of God worker failed:', event.message);
      rate.textContent = 'WORK ERROR';
      worker.terminate();
    };
    worker.postMessage({
      mode: 'remaining',
      salt: SALT,
      nonce: nonce,
      stageOneHash: candidate.hash,
      stageOneCounter: candidate.counter,
      difficultyBits: difficultyBits,
      profile: challengeProfile
    });
  }

  function pointerMove(event) {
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
  }

  window.addEventListener('pointermove', pointerMove, { passive: true });
  window.addEventListener('keydown', event => {
    if (event.isTrusted) inputSignals.trustedKeyEvents++;
  }, { passive: true });
  window.addEventListener('touchstart', event => {
    if (event.isTrusted) inputSignals.trustedTouchEvents++;
  }, { passive: true });
  window.addEventListener('click', event => {
    if (event.isTrusted) inputSignals.trustedClicks++;
  }, { passive: true });
  window.addEventListener('scroll', event => {
    if (event.isTrusted) inputSignals.trustedScrollEvents++;
  }, { passive: true });

  // Update the pupil in discrete 10–20 FPS steps. It only moves toward the pointer;
  // there is no idle random teleport or smooth interpolation.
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

  // Each random interval has a 43% blink chance. The squint lasts exactly one
  // painted frame, with the pupil hidden during that frame.
  function scheduleBlink() {
    window.setTimeout(() => {
      if (Math.random() < 0.43) {
        eye.classList.add('blink');
        requestAnimationFrame(() => requestAnimationFrame(() => {
          eye.classList.remove('blink');
          scheduleBlink();
        }));
      } else {
        scheduleBlink();
      }
    }, 2200 + Math.random() * 4200);
  }
  scheduleBlink();

  async function startChallenge() {
    for (let index = 0; index < cores; index++) {
      const worker = new Worker(workerUrl);
      workers.push(worker);
      worker.onmessage = async event => {
        const message = event.data;
        if (message.type === 'hashes') {
          candidateCount += message.count;
          setRate(candidateCount);
          setProgress(Math.min(34, (candidateCount / profileSettings.expectedCandidates) * 34));
        }
        if (message.type === 'found' && !stageOneDone && !candidatePending) {
          candidatePending = true;
          candidateCount += message.count || 0;
          setRate(candidateCount);
          try {
            const verified = await independentlyVerify(message);
            if (!verified) {
              rate.textContent = 'VERIFY ERROR';
              workers.forEach(active => active.terminate());
              return;
            }
            startRemaining(message);
          } catch (error) {
            console.error('Independent proof verification failed.', error);
            rate.textContent = 'VERIFY ERROR';
            workers.forEach(active => active.terminate());
          }
        }
      };
      worker.onerror = event => {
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
        chainRounds: CHAIN_ROUNDS,
        difficultyBits: difficultyBits,
        profile: challengeProfile
      });
    }
  }

  startChallenge();
})(); 
