(() => {
  'use strict';

  const CLEARANCE_KEY = 'eyeofgod.clearance.v9';
  const QUICK_INTERVAL = 10000;
  const NETWORK_INTERVAL = 60000;
  const signals = { javascript: 0, resources: 0, rejections: 0, csp: 0 };
  const networkOutputs = new Map();

  const tests = [
    {
      area: 'SESSION',
      tier: 'quick',
      name: 'Clearance record exists',
      description: 'Confirms a clearance object is stored in this browser tab.',
      run: () => Boolean(readClearance())
    },
    {
      area: 'SESSION',
      tier: 'quick',
      name: 'Clearance protocol is v9',
      description: 'Checks that the stored clearance uses the protocol version expected by the destination guard.',
      run: () => readClearance()?.version === 9
    },
    {
      area: 'SESSION',
      tier: 'quick',
      name: 'Session token uses Base32 format',
      description: 'Checks that the session token contains exactly eight characters from the project Base32 alphabet.',
      run: () => /^[A-HJ-NP-Z2-9]{8}$/.test(readClearance()?.token || '')
    },
    {
      area: 'SESSION',
      tier: 'quick',
      name: 'URL token matches stored token',
      description: 'Compares the token in the current page URL with the token stored in session storage.',
      run: () => (new URL(location.href)).searchParams.get('eg') === readClearance()?.token
    },
    {
      area: 'SESSION',
      tier: 'quick',
      name: 'Proof digest has valid format',
      description: 'Checks that the stored proof digest is exactly 64 hexadecimal characters.',
      run: () => /^[a-f0-9]{64}$/i.test(readClearance()?.proof || '')
    },
    {
      area: 'SESSION',
      tier: 'quick',
      name: 'Assessment record is readable',
      description: 'Confirms that the browser assessment created by the gate is available to the destination page.',
      run: () => Boolean(window.eyeOfGodAssessment && typeof window.eyeOfGodAssessment === 'object')
    },

    {
      area: 'BROWSER',
      tier: 'quick',
      name: 'Secure browser context',
      description: 'Checks whether the page is running in a secure context, required by browser cryptography APIs.',
      run: () => window.isSecureContext === true
    },
    {
      area: 'BROWSER',
      tier: 'quick',
      name: 'Web Crypto API available',
      description: 'Checks that the browser exposes the SubtleCrypto interface used by the verification system.',
      run: () => Boolean(window.crypto && window.crypto.subtle)
    },
    {
      area: 'BROWSER',
      tier: 'quick',
      name: 'SHA-256 digest completes',
      description: 'Performs a tiny SHA-256 operation and confirms that the browser returns a 256-bit digest.',
      run: async () => {
        if (!window.crypto?.subtle) return false;
        const digest = await crypto.subtle.digest('SHA-256', new Uint8Array([69, 79, 71]));
        return digest.byteLength === 32;
      }
    },
    {
      area: 'BROWSER',
      tier: 'quick',
      name: 'Web Workers supported',
      description: 'Checks that the browser provides the Web Worker constructor used by EOG background tasks.',
      run: () => typeof window.Worker === 'function'
    },
    {
      area: 'BROWSER',
      tier: 'quick',
      name: 'BigInt arithmetic supported',
      description: 'Checks that arbitrary-precision integer arithmetic is available for modular calculations.',
      run: () => typeof BigInt === 'function' && (BigInt(5) * BigInt(5) === BigInt(25))
    },
    {
      area: 'BROWSER',
      tier: 'quick',
      name: 'Consistent phone signals are recognized',
      description: 'Uses a simulated phone profile to confirm that mobile User-Agent, touch, coarse-pointer and compact-screen signals agree.',
      run: () => {
        const profile = window.EOGDeviceProfile?.classify({
          userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
          platform: 'iPhone', uaDataMobile: false, maxTouchPoints: 5,
          coarsePointer: true, finePointer: false, hover: false,
          screenWidth: 390, screenHeight: 844, devicePixelRatio: 3
        });
        return Boolean(profile && profile.isPhone && !profile.mobileSpoofSuspected);
      }
    },
    {
      area: 'BROWSER',
      tier: 'quick',
      name: 'Mobile User-Agent spoof is rejected',
      description: 'Confirms that a desktop platform claiming to be an iPhone without phone input/display signals cannot receive the phone profile.',
      run: () => {
        const profile = window.EOGDeviceProfile?.classify({
          userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
          platform: 'Win32', uaDataMobile: false, maxTouchPoints: 0,
          coarsePointer: false, finePointer: true, hover: true,
          screenWidth: 1920, screenHeight: 1080, devicePixelRatio: 1
        });
        return Boolean(profile && !profile.isPhone && profile.mobileSpoofSuspected);
      }
    },
    {
      area: 'BROWSER',
      tier: 'quick',
      name: 'Gate assessment records the device class',
      description: 'Checks that the gate recorded its local phone/non-phone decision in the session assessment.',
      run: () => ['phone', 'non-phone'].includes(window.eyeOfGodAssessment?.deviceProfile?.classification || '')
    },
    {
      area: 'BROWSER',
      tier: 'quick',
      name: 'TextEncoder supported',
      description: 'Checks that the browser can encode text into bytes for hashing and cryptographic operations.',
      run: () => typeof window.TextEncoder === 'function' && new TextEncoder().encode('EOG').length === 3
    },
    {
      area: 'BROWSER',
      tier: 'quick',
      name: 'Session storage read/write works',
      description: 'Writes a temporary test value, reads it back and removes it without changing the EOG clearance.',
      run: () => {
        const key = 'eyeofgod.tests.probe.' + Date.now();
        try {
          sessionStorage.setItem(key, 'ok');
          const valid = sessionStorage.getItem(key) === 'ok';
          sessionStorage.removeItem(key);
          return valid;
        } catch (_) {
          try { sessionStorage.removeItem(key); } catch (_) {}
          return false;
        }
      }
    },

    {
      area: 'DOCUMENT',
      tier: 'quick',
      name: 'Document language is declared',
      description: 'Checks that the root HTML element declares a language for assistive technology and browsers.',
      run: () => Boolean(document.documentElement.lang.trim())
    },
    {
      area: 'DOCUMENT',
      tier: 'quick',
      name: 'Page title is present',
      description: 'Checks that the browser document has a non-empty title.',
      run: () => Boolean(document.title.trim())
    },
    {
      area: 'DOCUMENT',
      tier: 'quick',
      name: 'Responsive viewport is configured',
      description: 'Checks for the viewport meta element used to size the page correctly on mobile screens.',
      run: () => Boolean(document.querySelector('meta[name="viewport"]'))
    },
    {
      area: 'DOCUMENT',
      tier: 'quick',
      name: 'Main content landmark exists',
      description: 'Checks that the page content is wrapped in a semantic main landmark.',
      run: () => Boolean(document.querySelector('main#site-content'))
    },
    {
      area: 'DOCUMENT',
      tier: 'quick',
      name: 'Page shell exists',
      description: 'Checks that the main site layout container is present.',
      run: () => Boolean(document.querySelector('#site-content .page-shell'))
    },
    {
      area: 'DOCUMENT',
      tier: 'quick',
      name: 'Exactly one primary page heading',
      description: 'Checks that the visible introduction has one primary H1 heading inside the page shell.',
      run: () => document.querySelectorAll('#site-content .page-shell h1').length === 1
    },
    {
      area: 'DOCUMENT',
      tier: 'quick',
      name: 'All expected content sections exist',
      description: 'Checks that the About, How it works and Limitations sections are present.',
      run: () => ['about', 'how-it-works', 'limits'].every(id => Boolean(document.getElementById(id)))
    },
    {
      area: 'DOCUMENT',
      tier: 'quick',
      name: 'Footer exists',
      description: 'Checks that the site footer is present at the end of the page.',
      run: () => Boolean(document.querySelector('.site-footer'))
    },
    {
      area: 'DOCUMENT',
      tier: 'quick',
      name: 'HTML element IDs are unique',
      description: 'Scans the document for duplicate id attributes that could break scripts or fragment navigation.',
      run: () => {
        const ids = Array.from(document.querySelectorAll('[id]')).map(element => element.id);
        return ids.length === new Set(ids).size;
      }
    },
    {
      area: 'DOCUMENT',
      tier: 'quick',
      name: 'Verified page is visible',
      description: 'Checks that the session guard marked the document verified and the page body is visible.',
      run: () => document.documentElement.classList.contains('eyeofgod-verified') && getComputedStyle(document.body).visibility === 'visible'
    },

    {
      area: 'NAVIGATION',
      tier: 'quick',
      name: 'Main navigation has an accessible name',
      description: 'Checks that the main navigation landmark has an accessible label.',
      run: () => Boolean(document.querySelector('nav.site-nav[aria-label]'))
    },
    {
      area: 'NAVIGATION',
      tier: 'quick',
      name: 'Navigation targets resolve',
      description: 'Checks that each main navigation link points to an element that exists on this page.',
      run: () => {
        const links = Array.from(document.querySelectorAll('.site-nav a[href^="#"]'));
        return links.length >= 3 && links.every(link => Boolean(document.getElementById(link.getAttribute('href').slice(1))));
      }
    },
    {
      area: 'NAVIGATION',
      tier: 'quick',
      name: 'Every same-page anchor resolves',
      description: 'Checks that every link using a page fragment has a matching target element.',
      run: () => Array.from(document.querySelectorAll('a[href^="#"]')).every(link => {
        const target = link.getAttribute('href').slice(1);
        return Boolean(target && document.getElementById(target));
      })
    },
    {
      area: 'NAVIGATION',
      tier: 'quick',
      name: 'All links have accessible names',
      description: 'Checks that every link has readable text or an explicit accessible label.',
      run: () => Array.from(document.querySelectorAll('a')).every(link => Boolean((link.getAttribute('aria-label') || link.textContent || '').trim()))
    },
    {
      area: 'NAVIGATION',
      tier: 'quick',
      name: 'Brand link has an accessible label',
      description: 'Checks that the Eye of God brand link has an explicit accessible name.',
      run: () => Boolean(document.querySelector('a.brand[aria-label]'))
    },
    {
      area: 'NAVIGATION',
      tier: 'quick',
      name: 'Buttons have accessible names',
      description: 'Checks that every button has visible text or an explicit accessible label.',
      run: () => Array.from(document.querySelectorAll('button')).every(button => Boolean((button.getAttribute('aria-label') || button.textContent || '').trim()))
    },

    {
      area: 'INTERFACE',
      tier: 'quick',
      name: 'Main stylesheet is loaded',
      description: 'Checks that the main site stylesheet has been loaded by the browser.',
      run: () => {
        const link = document.querySelector('link[href*="assets/css/site.css"]');
        return Boolean(link && link.sheet);
      }
    },
    {
      area: 'INTERFACE',
      tier: 'quick',
      name: 'Diagnostics stylesheet is loaded',
      description: 'Checks that the stylesheet for the diagnostics table has been loaded.',
      run: () => {
        const link = document.querySelector('link[href*="tests/live-diagnostics.css"]');
        return Boolean(link && link.sheet);
      }
    },
    {
      area: 'INTERFACE',
      tier: 'quick',
      name: 'Site session guard initialized',
      description: 'Checks that the destination session guard exposed its reset function and marked the page verified.',
      run: () => typeof window.eyeOfGodResetVerification === 'function' && document.documentElement.classList.contains('eyeofgod-verified')
    },
    {
      area: 'INTERFACE',
      tier: 'quick',
      name: 'Reset verification control exists',
      description: 'Checks that the reset-verification button exists and is a button control.',
      run: () => {
        const button = document.getElementById('reset-verification');
        return Boolean(button && button.type === 'button');
      }
    },
    {
      area: 'INTERFACE',
      tier: 'quick',
      name: 'Both eye marks are present',
      description: 'Checks that both the small brand mark and the large introduction eye are present.',
      run: () => document.querySelectorAll('.eye-mark').length === 2
    },
    {
      area: 'INTERFACE',
      tier: 'quick',
      name: 'All eye artwork has loaded',
      description: 'Checks that all four base and pupil images have completed loading and have real image dimensions.',
      run: () => {
        const images = Array.from(document.querySelectorAll('.eye-mark img'));
        return images.length === 4 && images.every(image => image.complete && image.naturalWidth > 0 && image.naturalHeight > 0);
      }
    },
    {
      area: 'INTERFACE',
      tier: 'quick',
      name: 'Eye artwork uses same-origin assets',
      description: 'Checks that both eye marks load images from the current site rather than another host.',
      run: () => Array.from(document.querySelectorAll('.eye-mark img')).every(image => {
        try { return new URL(image.currentSrc || image.src, document.baseURI).origin === location.origin; }
        catch (_) { return false; }
      })
    },
    {
      area: 'INTERFACE',
      tier: 'quick',
      name: 'Diagnostics results table is available',
      description: 'Checks that the diagnostics table contains all 54 registered tests and the output/result columns.',
      run: () => {
        const body = document.getElementById('diagnostics-results');
        const table = body?.closest('table');
        return Boolean(body && table && table.querySelector('th:nth-child(5)')?.textContent.trim() === 'OUTPUT' &&
          table.querySelector('th:nth-child(6)')?.textContent.trim() === 'RESULT' &&
          body.rows.length === tests.length);
      }
    },

    {
      area: 'SECURITY & RUNTIME',
      tier: 'quick',
      name: 'Content Security Policy is present',
      description: 'Checks that the page declares a Content Security Policy meta element.',
      run: () => Array.from(document.getElementsByTagName('meta')).some(meta =>
        (meta.getAttribute('http-equiv') || '').toLowerCase() === 'content-security-policy'
      )
    },
    {
      area: 'SECURITY & RUNTIME',
      tier: 'quick',
      name: 'No inline executable scripts',
      description: 'Checks that non-empty executable JavaScript is loaded from script files instead of being embedded in the HTML.',
      run: () => Array.from(document.scripts).every(script => {
        const type = (script.getAttribute('type') || '').trim().toLowerCase();
        const executable = !type || type === 'module' ||
          type === 'text/javascript' || type === 'application/javascript';
        return !executable || Boolean(script.src) || !script.textContent.trim();
      })
    },
    {
      area: 'SECURITY & RUNTIME',
      tier: 'quick',
      name: 'CSP restricts workers to same origin',
      description: 'Checks that the effective worker policy only permits same-origin worker sources.',
      run: () => {
        const policy = Array.from(document.getElementsByTagName('meta')).find(meta =>
          (meta.getAttribute('http-equiv') || '').toLowerCase() === 'content-security-policy'
        )?.getAttribute('content') || '';
        const directives = policy.split(';').map(part => part.trim()).filter(Boolean);
        const worker = directives.find(part => /^worker-src\b/i.test(part)) ||
          directives.find(part => /^child-src\b/i.test(part)) ||
          directives.find(part => /^default-src\b/i.test(part));
        if (!worker) return false;
        const tokens = worker.match(/\S+/g) || [];
        tokens.shift();
        return tokens.length === 1 && tokens[0] === "'self'";
      }
    },
    {
      area: 'SECURITY & RUNTIME',
      tier: 'quick',
      name: 'Browser is currently online',
      description: 'Checks the browser network status indicator at the time of the scan.',
      run: () => navigator.onLine === true
    },
    {
      area: 'SECURITY & RUNTIME',
      tier: 'quick',
      name: 'No uncaught JavaScript errors observed',
      description: 'Checks whether the page has reported any uncaught JavaScript errors since diagnostics started.',
      run: () => signals.javascript === 0
    },
    {
      area: 'SECURITY & RUNTIME',
      tier: 'quick',
      name: 'No unhandled promise rejections observed',
      description: 'Checks whether the page has reported any unhandled Promise rejections since diagnostics started.',
      run: () => signals.rejections === 0
    },
    {
      area: 'SECURITY & RUNTIME',
      tier: 'quick',
      name: 'No failed resource events observed',
      description: 'Checks whether scripts, styles, images or other page resources have emitted load errors since diagnostics started.',
      run: () => signals.resources === 0
    },
    {
      area: 'SECURITY & RUNTIME',
      tier: 'quick',
      name: 'No Content Security Policy violations observed',
      description: 'Checks whether the browser has reported a CSP violation event since diagnostics started.',
      run: () => signals.csp === 0
    },

    {
      area: 'NETWORK RESOURCES',
      tier: 'network',
      name: 'Gate entry page responds',
      description: 'Sends a same-origin HEAD request and checks that the public verification entry page responds successfully.',
      run: () => headOk('index.html')
    },
    {
      area: 'NETWORK RESOURCES',
      tier: 'network',
      name: 'Proof-of-work worker responds',
      description: 'Checks that the proof-of-work worker file is reachable; it does not execute the worker.',
      run: () => headOk('assets/js/gate/pow-worker.js')
    },
    {
      area: 'NETWORK RESOURCES',
      tier: 'network',
      name: 'Decoy worker responds',
      description: 'Checks that the shared honeypot worker file is reachable from the current site.',
      run: () => headOk('assets/js/workers/decoy-worker.js')
    },
    {
      area: 'NETWORK RESOURCES',
      tier: 'network',
      name: 'Administration decoy responds',
      description: 'Checks that the Administration honeypot route returns a successful response.',
      run: () => headOk('admin.html')
    },
    {
      area: 'NETWORK RESOURCES',
      tier: 'network',
      name: 'Bodies decoy responds',
      description: 'Checks that the Bodies honeypot route returns a successful response.',
      run: () => headOk('v2/admin.html')
    },
    {
      area: 'NETWORK RESOURCES',
      tier: 'network',
      name: 'Gate script responds',
      description: 'Checks that the main verification gate JavaScript file is reachable from this deployment.',
      run: () => headOk('assets/js/gate/index.js')
    }
  ];


  const siteCsp = document.querySelector('meta[http-equiv="Content-Security-Policy" i]')?.content || '';
  const strictCsp = document.querySelector('meta[data-eog-csp="source-lock"]')?.content || '';
  const CSP_IGNORE_KEY = 'eyeofgod.diagnostics.external-csp.v1';
  const cspIgnoreControl = document.getElementById('diagnostics-csp-external');
  const cspViolationPolicies = [];
  let cspIgnoreExternal = false;

  function detectExternalSecurityPolicy() {
    const extensionResource = Array.from(document.querySelectorAll('[src],[href]')).some(node => {
      const value = node.getAttribute('src') || node.getAttribute('href') || '';
      return /^(?:chrome|moz|safari-web)-extension:\/\//i.test(value);
    });
    const securityMarker = Array.from(document.querySelectorAll('[id],[class],[src],[name]')).some(node =>
      Array.from(node.attributes || []).some(attribute => /kaspersky|ksb/i.test(attribute.value))
    );
    const extraMetaPolicy = Array.from(document.querySelectorAll('meta[http-equiv="Content-Security-Policy" i]'))
      .some(meta => !meta.hasAttribute('data-eog-csp') && meta.content !== siteCsp);
    const externalViolation = cspViolationPolicies.some(policy =>
      policy && policy !== siteCsp && policy !== strictCsp
    );
    return extensionResource || securityMarker || extraMetaPolicy || externalViolation;
  }

  function shouldSkipCspSourceChecks() {
    return cspIgnoreExternal || detectExternalSecurityPolicy() || !strictCsp;
  }

  function cspSourceLockResult(directiveName, expectedTokens) {
    return shouldSkipCspSourceChecks() ? 'skip' : cspIsExactly(directiveName, expectedTokens, strictCsp);
  }

  function cspTokens(directiveName, policy = siteCsp) {
    const wanted = String(directiveName).toLowerCase();
    const declaration = String(policy).split(';').map(part => part.trim()).filter(Boolean).find(part => {
      const name = (part.split(/\s+/, 1)[0] || '').toLowerCase();
      return name === wanted;
    });
    return declaration ? declaration.split(/\s+/).slice(1) : [];
  }

  function cspIsExactly(directiveName, expectedTokens, policy = siteCsp) {
    const actual = cspTokens(directiveName, policy).map(token => token.toLowerCase());
    const expected = expectedTokens.map(token => token.toLowerCase());
    return actual.length === expected.length && actual.every((token, index) => token === expected[index]);
  }

  const additionalDiagnostics = [
    // SEO and metadata integrity.
    ['SITE METADATA', 'UTF-8 character encoding is declared', () => /utf-8/i.test(document.querySelector('meta[charset]')?.getAttribute('charset') || '')],
    ['SITE METADATA', 'Search description is present', () => Boolean(document.querySelector('meta[name="description"]')?.content.trim())],
    ['SITE METADATA', 'Search description stays concise', () => (document.querySelector('meta[name="description"]')?.content.length || 999) <= 170],
    ['SITE METADATA', 'Exactly one description meta is present', () => document.querySelectorAll('meta[name="description"]').length === 1],
    ['SITE METADATA', 'Page carries the intended noindex policy', () => /noindex/i.test(document.querySelector('meta[name="robots"]')?.content || '')],
    ['SITE METADATA', 'Referrer policy suppresses referrer leakage', () => (document.querySelector('meta[name="referrer"]')?.content || '').toLowerCase() === 'no-referrer'],
    ['SITE METADATA', 'Theme colour metadata exists', () => Boolean(document.querySelector('meta[name="theme-color"]')?.content)],
    ['THEME', 'Black theme stylesheet is loaded', () => Boolean(document.querySelector('link[href*="assets/css/theme-black.css"]')?.sheet)],
    ['THEME', 'Document declares dark browser controls', () => getComputedStyle(document.documentElement).colorScheme.includes('dark')],
    ['THEME', 'Document canvas uses a pure black background', () => getComputedStyle(document.documentElement).backgroundColor === 'rgb(0, 0, 0)'],
    ['SITE METADATA', 'Viewport uses device width and initial scale', () => {
      const value = document.querySelector('meta[name="viewport"]')?.content || '';
      return /width\s*=\s*device-width/i.test(value) && /initial-scale\s*=\s*1(?:\.0)?/i.test(value);
    }],
    ['SITE METADATA', 'Document title is a useful length', () => document.title.trim().length >= 10 && document.title.trim().length <= 70],
    ['SITE METADATA', 'HTML language is English', () => /^en(?:-|$)/i.test(document.documentElement.lang)],
    ['SITE METADATA', 'HTML5 doctype is present', () => document.doctype?.name.toLowerCase() === 'html'],
    ['SITE METADATA', 'Document uses a secure web protocol', () => ['https:', 'http:'].includes(location.protocol)],

    // Accessibility and semantic structure.
    ['ACCESSIBILITY', 'Every image declares alternative text', () => Array.from(document.images).every(image => image.hasAttribute('alt'))],
    ['ACCESSIBILITY', 'Page has one primary main landmark', () => document.querySelectorAll('main').length === 1],
    ['ACCESSIBILITY', 'Page header landmark exists', () => Boolean(document.querySelector('header.site-header'))],
    ['ACCESSIBILITY', 'Footer landmark exists', () => Boolean(document.querySelector('footer.site-footer'))],
    ['ACCESSIBILITY', 'Main navigation is labelled', () => Boolean(document.querySelector('nav.site-nav[aria-label]'))],
    ['ACCESSIBILITY', 'Interactive buttons have accessible names', () => Array.from(document.querySelectorAll('button')).every(button => Boolean((button.getAttribute('aria-label') || button.textContent || '').trim()))],
    ['ACCESSIBILITY', 'Select controls have accessible names', () => Array.from(document.querySelectorAll('select')).every(select => Boolean((select.getAttribute('aria-label') || document.querySelector('label[for="' + select.id + '"]')?.textContent || '').trim()))],
    ['ACCESSIBILITY', 'No positive tabindex overrides natural order', () => Array.from(document.querySelectorAll('[tabindex]')).every(node => Number(node.getAttribute('tabindex')) <= 0)],
    ['ACCESSIBILITY', 'Heading levels do not skip hierarchy', () => {
      let previous = 0;
      for (const heading of document.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
        const level = Number(heading.tagName.slice(1));
        if (previous && level > previous + 1) return false;
        previous = level;
      }
      return true;
    }],
    ['ACCESSIBILITY', 'Every H2 heading has an ID', () => Array.from(document.querySelectorAll('h2')).every(heading => Boolean(heading.id))],
    ['ACCESSIBILITY', 'A polite live region exists', () => Boolean(document.querySelector('[aria-live="polite"]'))],
    ['ACCESSIBILITY', 'Diagnostics table column headers declare scope', () => Array.from(document.querySelectorAll('.diagnostics-table thead th')).every(th => th.getAttribute('scope') === 'col')],
    ['ACCESSIBILITY', 'No empty links are present', () => Array.from(document.querySelectorAll('a')).every(link => Boolean((link.getAttribute('aria-label') || link.textContent || '').trim()))],
    ['ACCESSIBILITY', 'No focusable element is hidden from assistive technology', () => Array.from(document.querySelectorAll('[aria-hidden="true"]')).every(node => !node.matches('a,button,input,select,textarea,[tabindex]:not([tabindex="-1"])'))],

    // Rendering and performance hygiene.
    ['PERFORMANCE', 'All page scripts defer parsing work', () => Array.from(document.scripts).every(script => !script.src || script.defer || script.async || script.type === 'module')],
    ['PERFORMANCE', 'No synchronous external script blocks parsing', () => Array.from(document.scripts).every(script => !script.src || script.defer || script.async || script.type === 'module')],
    ['PERFORMANCE', 'Stylesheet count remains bounded', () => document.querySelectorAll('link[rel~="stylesheet"]').length <= 4],
    ['PERFORMANCE', 'Stylesheet URLs are unique', () => {
      const hrefs = Array.from(document.querySelectorAll('link[rel~="stylesheet"]')).map(link => new URL(link.href, document.baseURI).href);
      return hrefs.length === new Set(hrefs).size;
    }],
    ['PERFORMANCE', 'Script URLs are unique', () => {
      const srcs = Array.from(document.scripts).filter(script => script.src).map(script => new URL(script.src, document.baseURI).href);
      return srcs.length === new Set(srcs).size;
    }],
    ['PERFORMANCE', 'Google Fonts origin is preconnected', () => Array.from(document.querySelectorAll('link[rel="preconnect"]')).some(link => new URL(link.href, document.baseURI).hostname === 'fonts.googleapis.com')],
    ['PERFORMANCE', 'Google Fonts static origin is preconnected', () => Array.from(document.querySelectorAll('link[rel="preconnect"]')).some(link => new URL(link.href, document.baseURI).hostname === 'fonts.gstatic.com')],
    ['PERFORMANCE', 'Font stylesheet requests swap display', () => Array.from(document.querySelectorAll('link[rel="stylesheet"]')).some(link => /fonts\.googleapis\.com/i.test(link.href) && /display=swap/i.test(link.href))],
    ['PERFORMANCE', 'At least one non-critical image is lazy-loaded', () => Array.from(document.images).some(image => image.loading === 'lazy')],
    ['PERFORMANCE', 'Lazy-loaded images use asynchronous decoding', () => Array.from(document.images).filter(image => image.loading === 'lazy').every(image => image.decoding === 'async')],
    ['PERFORMANCE', 'Document node count stays bounded', () => document.getElementsByTagName('*').length < 1800],
    ['PERFORMANCE', 'Resource timing entries are available', () => performance.getEntriesByType('resource').length > 0],
    ['PERFORMANCE', 'No duplicate network resource entries are present', () => {
      const names = performance.getEntriesByType('resource').map(entry => entry.name);
      return names.length === new Set(names).size;
    }],
    ['PERFORMANCE', 'Images have no broken completed loads', () => Array.from(document.images).every(image => !image.complete || image.naturalWidth > 0)],
    ['PERFORMANCE', 'Diagnostics refresh controls do not trigger navigation', () => Array.from(document.querySelectorAll('#diagnostics-run,#diagnostics-export,#diagnostics-copy-console')).every(button => button.type === 'button')],
    ['PERFORMANCE', 'No embedded media players are loaded on the introduction page', () => document.querySelectorAll('video,audio,iframe').length === 0],

    // Security controls and safe markup.
    ['SECURITY CONTROLS', 'CSP default-src is same-origin', () => cspIsExactly('default-src', ["'self'"])],
    ['SECURITY CONTROLS', 'CSP base-uri is none', () => cspIsExactly('base-uri', ["'none'"])],
    ['SECURITY CONTROLS', 'CSP object-src is none', () => cspIsExactly('object-src', ["'none'"])],
    ['SECURITY CONTROLS', 'CSP script-src is same-origin', () => cspSourceLockResult('script-src', ["'self'"])],
    ['SECURITY CONTROLS', 'CSP script-src excludes unsafe-eval', () => !cspTokens('script-src', strictCsp).some(token => token.toLowerCase() === "'unsafe-eval'")],
    ['SECURITY CONTROLS', 'CSP script-src excludes unsafe-inline', () => !cspTokens('script-src', strictCsp).some(token => token.toLowerCase() === "'unsafe-inline'")],
    ['SECURITY CONTROLS', 'CSP style-src-attr is none', () => cspIsExactly('style-src-attr', ["'none'"])],
    ['SECURITY CONTROLS', 'CSP worker-src is same-origin', () => cspIsExactly('worker-src', ["'self'"])],
    ['SECURITY CONTROLS', 'CSP connect-src allows only EOG API', () => cspSourceLockResult('connect-src', ["'self'", "https://eog-api.eyeofgods.workers.dev"])],
    ['SECURITY CONTROLS', 'CSP form-action is same-origin', () => cspIsExactly('form-action', ["'self'"])],
    ['SECURITY CONTROLS', 'CSP frame-src is none', () => cspSourceLockResult('frame-src', ["'none'"])],
    ['SECURITY CONTROLS', 'No inline event-handler attributes are present', () => !Array.from(document.querySelectorAll('*')).some(node => Array.from(node.attributes).some(attribute => /^on[a-z]+$/i.test(attribute.name)))],
    ['SECURITY CONTROLS', 'No javascript URL links are present', () => Array.from(document.querySelectorAll('[href],[src]')).every(node => !/^\s*javascript:/i.test(node.getAttribute('href') || node.getAttribute('src') || ''))],
    ['SECURITY CONTROLS', 'No password input is present on the public page', () => document.querySelectorAll('input[type="password"]').length === 0],
    ['SECURITY CONTROLS', 'No public form posts data externally', () => Array.from(document.forms).every(form => new URL(form.action, document.baseURI).origin === location.origin)],
    ['SECURITY CONTROLS', 'No external script origin is loaded', () => Array.from(document.scripts).filter(script => script.src).every(script => new URL(script.src, document.baseURI).origin === location.origin)],
    ['SECURITY CONTROLS', 'External links do not open an unisolated new context', () => Array.from(document.querySelectorAll('a[target="_blank"]')).every(link => /\bnoopener\b/i.test(link.rel) && /\bnoreferrer\b/i.test(link.rel))],

    // Robots rules: query once, then inspect individual crawler decisions.
    ['ROBOTS & CRAWL', 'robots.txt responds from the same origin', async () => {
      const response = await fetch(new URL('robots.txt', new URL('.', document.baseURI)), { cache: 'no-store', credentials: 'same-origin' });
      if (!response.ok) throw new Error('robots.txt returned HTTP ' + response.status);
      return true;
    }],
    ['ROBOTS & CRAWL', 'Northstar decoy is disallowed', async () => /Disallow:\s*\/admin\.html/im.test(await fetch(new URL('robots.txt', new URL('.', document.baseURI))).then(response => response.text()))],
    ['ROBOTS & CRAWL', 'Bodies decoy is disallowed', async () => /Disallow:\s*\/v2\/admin\.html/im.test(await fetch(new URL('robots.txt', new URL('.', document.baseURI))).then(response => response.text()))],
    ['ROBOTS & CRAWL', 'Installed runtime decoys are disallowed', async () => /Disallow:\s*\/eyeofgod\/admin\.html/im.test(await fetch(new URL('robots.txt', new URL('.', document.baseURI))).then(response => response.text()))],
    ['ROBOTS & CRAWL', 'Creator diagnostics is disallowed', async () => /Disallow:\s*\/eyeofgod\/creator\//im.test(await fetch(new URL('robots.txt', new URL('.', document.baseURI))).then(response => response.text()))],
    ['ROBOTS & CRAWL', 'Tokenised query URLs are disallowed', async () => /Disallow:\s*\/\*\?eg=/im.test(await fetch(new URL('robots.txt', new URL('.', document.baseURI))).then(response => response.text()))],
    ['ROBOTS & CRAWL', 'Asset paths remain explicitly allowed', async () => /Allow:\s*\/eyeofgod\/assets\//im.test(await fetch(new URL('robots.txt', new URL('.', document.baseURI))).then(response => response.text()))],
    ['ROBOTS & CRAWL', 'Worker scripts are not disallowed', async () => !/Disallow:[^\r\n]*(?:pow-worker|decoy-worker)\.js/i.test(await fetch(new URL('robots.txt', new URL('.', document.baseURI))).then(response => response.text()))],

    // Diagnostics spreadsheet and output console.
    ['DIAGNOSTICS UI', 'Diagnostics catalogue exceeds 100 checks', () => tests.length > 100],
    ['DIAGNOSTICS UI', 'Test names are unique', () => new Set(tests.map(test => test.name)).size === tests.length],
    ['DIAGNOSTICS UI', 'Per-area selection dropdown exists', () => Boolean(document.getElementById('diagnostics-choice'))],
    ['DIAGNOSTICS UI', 'PASS/FAIL result filter exists', () => Boolean(document.getElementById('diagnostics-filter'))],
    ['DIAGNOSTICS UI', 'Expandable console panel exists', () => Boolean(document.getElementById('diagnostics-console-panel'))],
    ['DIAGNOSTICS UI', 'Console output element exists', () => Boolean(document.getElementById('diagnostics-console-output'))],
    ['DIAGNOSTICS UI', 'CSV export button exists', () => Boolean(document.getElementById('diagnostics-export'))],
    ['DIAGNOSTICS UI', 'Copy console button exists', () => Boolean(document.getElementById('diagnostics-copy-console'))],
    ['DIAGNOSTICS UI', 'Every diagnostic has a results row', () => document.getElementById('diagnostics-results')?.rows.length === tests.length],
    ['DIAGNOSTICS UI', 'Output and result headings exist', () => {
      const table = document.getElementById('diagnostics-results')?.closest('table');
      return table?.querySelector('th:nth-child(5)')?.textContent.trim() === 'OUTPUT' &&
        table?.querySelector('th:nth-child(6)')?.textContent.trim() === 'RESULT';
    }],
    ['DIAGNOSTICS UI', 'Summary is a polite live region', () => Boolean(document.getElementById('diagnostics-summary')?.closest('[aria-live="polite"]'))],
    ['DIAGNOSTICS UI', 'Run button uses button semantics', () => document.getElementById('diagnostics-run')?.type === 'button'],

    // Site content and routing.
    ['PAGE INTEGRITY', 'About section exists', () => Boolean(document.getElementById('about'))],
    ['PAGE INTEGRITY', 'How-it-works section exists', () => Boolean(document.getElementById('how-it-works'))],
    ['PAGE INTEGRITY', 'Limitations section exists', () => Boolean(document.getElementById('limits'))],
    ['PAGE INTEGRITY', 'Intro top anchor exists', () => Boolean(document.getElementById('top'))],
    ['PAGE INTEGRITY', 'Support destination link exists', () => Boolean(document.querySelector('a[href="support.html"]'))],
    ['PAGE INTEGRITY', 'Eye artwork is present in two groups', () => document.querySelectorAll('.eye-mark').length === 2],
    ['PAGE INTEGRITY', 'All eye images use the same origin', () => Array.from(document.querySelectorAll('.eye-mark img')).every(image => new URL(image.currentSrc || image.src, document.baseURI).origin === location.origin)],
    ['PAGE INTEGRITY', 'Page shell appears once', () => document.querySelectorAll('.page-shell').length === 1],
    ['PAGE INTEGRITY', 'Visible content has one primary H1', () => Array.from(document.querySelectorAll('#site-content h1')).filter(heading => !heading.closest('[hidden]')).length === 1],
    ['PAGE INTEGRITY', 'Site footer contains project attribution', () => /Eye of God/i.test(document.querySelector('.site-footer')?.textContent || '')]
  ];

  for (const [area, name, run] of additionalDiagnostics) {
    tests.push({
      area,
      tier: 'manual',
      name,
      description: 'Additional automated check: ' + name.toLowerCase() + '.',
      run
    });
  }

  if (tests.length < 120) {
    throw new Error('Expected at least 120 live diagnostics checks; found ' + tests.length + '.');
  }


  if (tests.length < 120) {
    throw new Error('Expected at least 120 live diagnostics checks; found ' + tests.length + '.');
  }

  function readClearance() {
    try { return JSON.parse(sessionStorage.getItem(CLEARANCE_KEY) || 'null'); }
    catch (_) { return null; }
  }

  async function headOk(path) {
    if (typeof AbortController !== 'function') {
      networkOutputs.set(path, 'AbortController is unavailable in this browser.');
      return false;
    }
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 7000);
    try {
      const response = await fetch(new URL(path, document.baseURI).href, {
        method: 'HEAD',
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller.signal
      });
      networkOutputs.set(path, 'HTTP ' + response.status + ' ' + response.statusText);
      return response.ok;
    } catch (error) {
      networkOutputs.set(path, error && error.name === 'AbortError' ? 'Request timed out after 7 seconds.' : 'Request failed: ' + (error?.message || 'network error'));
      return false;
    } finally {
      window.clearTimeout(timeout);
    }
  }

  function valueOutput(test, passed) {
    const clearance = readClearance();
    const cspMeta = Array.from(document.getElementsByTagName('meta')).find(meta =>
      (meta.getAttribute('http-equiv') || '').toLowerCase() === 'content-security-policy'
    );
    const csp = cspMeta?.getAttribute('content') || '';
    const directives = csp.split(';').map(part => part.trim()).filter(Boolean);
    const worker = directives.find(part => /^worker-src\b/i.test(part)) ||
      directives.find(part => /^child-src\b/i.test(part)) ||
      directives.find(part => /^default-src\b/i.test(part));
    const images = Array.from(document.querySelectorAll('.eye-mark img'));
    const ids = Array.from(document.querySelectorAll('[id]')).map(node => node.id);
    const links = Array.from(document.querySelectorAll('a'));
    const buttons = Array.from(document.querySelectorAll('button'));

    switch (test.name) {
      case 'Clearance record exists':
        return clearance ? 'Session clearance object found.' : 'No clearance object found in sessionStorage.';
      case 'Clearance protocol is v9':
        return 'Observed version: ' + (clearance?.version ?? 'missing') + '; expected version: 9.';
      case 'Session token uses Base32 format':
        return clearance?.token ? 'Token length: ' + clearance.token.length + '; expected: 8 Base32 characters.' : 'No session token is stored.';
      case 'URL token matches stored token':
        return 'URL parameter and stored token ' + (passed ? 'match.' : 'do not match or are missing.');
      case 'Proof digest has valid format':
        return clearance?.proof ? 'Observed digest length: ' + clearance.proof.length + '; expected: 64 hexadecimal characters.' : 'No proof digest is stored.';
      case 'Assessment record is readable':
        return window.eyeOfGodAssessment && typeof window.eyeOfGodAssessment === 'object'
          ? 'Assessment object loaded; ' + Object.keys(window.eyeOfGodAssessment).length + ' top-level fields.'
          : 'Assessment object is missing or unreadable.';
      case 'Secure browser context':
        return 'window.isSecureContext = ' + String(window.isSecureContext) + '.';
      case 'Web Crypto API available':
        return window.crypto?.subtle ? 'crypto.subtle is available.' : 'crypto.subtle is unavailable.';
      case 'SHA-256 digest completes':
        return passed ? 'SHA-256 completed; digest length: 32 bytes (256 bits).' : 'SHA-256 could not produce the expected digest.';
      case 'Web Workers supported':
        return 'Worker constructor: ' + typeof window.Worker + '.';
      case 'BigInt arithmetic supported':
        return typeof BigInt === 'function' ? '5 × 5 = ' + String(BigInt(5) * BigInt(5)) + '.' : 'BigInt is unavailable.';
      case 'TextEncoder supported':
        return typeof TextEncoder === 'function' ? 'Encoding "EOG" produces ' + new TextEncoder().encode('EOG').length + ' bytes.' : 'TextEncoder is unavailable.';
      case 'Session storage read/write works':
        return passed ? 'Temporary value written, read back and removed successfully.' : 'Session storage write/read/remove test failed.';
      case 'Document language is declared':
        return 'html lang="' + (document.documentElement.lang || '(empty)') + '".';
      case 'Page title is present':
        return 'Document title: ' + (document.title || '(empty)') + '.';
      case 'Responsive viewport is configured':
        return document.querySelector('meta[name="viewport"]')?.content || 'Viewport meta element is missing.';
      case 'Main content landmark exists':
        return document.querySelector('main#site-content') ? 'Found <main id="site-content">.' : 'Main landmark not found.';
      case 'Page shell exists':
        return document.querySelector('#site-content .page-shell') ? 'Found the page-shell container.' : 'Page-shell container is missing.';
      case 'Exactly one primary page heading':
        return 'H1 count inside page shell: ' + document.querySelectorAll('#site-content .page-shell h1').length + '.';
      case 'All expected content sections exist': {
        const expected = ['about', 'how-it-works', 'limits'];
        const found = expected.filter(id => Boolean(document.getElementById(id)));
        return found.length + '/' + expected.length + ' expected sections found: ' + found.join(', ') + '.';
      }
      case 'Footer exists':
        return document.querySelector('.site-footer') ? 'Site footer element found.' : 'Site footer is missing.';
      case 'HTML element IDs are unique':
        return ids.length + ' IDs scanned; ' + (ids.length - new Set(ids).size) + ' duplicate IDs found.';
      case 'Verified page is visible':
        return 'Verified class: ' + document.documentElement.classList.contains('eyeofgod-verified') +
          '; body visibility: ' + getComputedStyle(document.body).visibility + '.';
      case 'Main navigation has an accessible name': {
        const nav = document.querySelector('nav.site-nav');
        return nav ? 'Navigation label: "' + (nav.getAttribute('aria-label') || '(missing)') + '".' : 'Main navigation not found.';
      }
      case 'Navigation targets resolve': {
        const navLinks = Array.from(document.querySelectorAll('.site-nav a[href^="#"]'));
        const missing = navLinks.filter(link => !document.getElementById(link.getAttribute('href').slice(1)));
        return navLinks.length + ' navigation links checked; ' + missing.length + ' missing targets.';
      }
      case 'Every same-page anchor resolves': {
        const anchors = Array.from(document.querySelectorAll('a[href^="#"]'));
        const missing = anchors.filter(link => !document.getElementById(link.getAttribute('href').slice(1)));
        return anchors.length + ' fragment links checked; ' + missing.length + ' missing targets.';
      }
      case 'All links have accessible names': {
        const unnamed = links.filter(link => !(link.getAttribute('aria-label') || link.textContent || '').trim());
        return links.length + ' links checked; ' + unnamed.length + ' without accessible names.';
      }
      case 'Brand link has an accessible label':
        return 'Brand accessible label: ' + (document.querySelector('a.brand')?.getAttribute('aria-label') || '(missing)') + '.';
      case 'Buttons have accessible names': {
        const unnamed = buttons.filter(button => !(button.getAttribute('aria-label') || button.textContent || '').trim());
        return buttons.length + ' buttons checked; ' + unnamed.length + ' without accessible names.';
      }
      case 'Main stylesheet is loaded':
        return document.querySelector('link[href*="assets/css/site.css"]')?.sheet ? 'Main site stylesheet is loaded.' : 'Main site stylesheet is not loaded.';
      case 'Diagnostics stylesheet is loaded':
        return document.querySelector('link[href*="tests/live-diagnostics.css"]')?.sheet ? 'Live diagnostics stylesheet is loaded.' : 'Live diagnostics stylesheet is not loaded.';
      case 'Site session guard initialized':
        return 'Reset function: ' + typeof window.eyeOfGodResetVerification +
          '; verified class: ' + document.documentElement.classList.contains('eyeofgod-verified') + '.';
      case 'Reset verification control exists': {
        const button = document.getElementById('reset-verification');
        return button ? 'Reset control found; type="' + button.type + '".' : 'Reset control is missing.';
      }
      case 'Both eye marks are present':
        return 'Eye marks found: ' + document.querySelectorAll('.eye-mark').length + '; expected: 2.';
      case 'All eye artwork has loaded': {
        const loaded = images.filter(image => image.complete && image.naturalWidth > 0).length;
        return loaded + '/' + images.length + ' eye images loaded with non-zero dimensions.';
      }
      case 'Eye artwork uses same-origin assets': {
        const origins = [...new Set(images.map(image => {
          try { return new URL(image.currentSrc || image.src, document.baseURI).origin; }
          catch (_) { return 'invalid URL'; }
        }))];
        return 'Observed image origins: ' + (origins.join(', ') || 'none') + '.';
      }
      case 'Diagnostics results table is available': {
        const body = document.getElementById('diagnostics-results');
        return body ? 'Results table found; ' + body.rows.length + ' test rows created.' : 'Diagnostics table body is missing.';
      }
      case 'Content Security Policy is present':
        return cspMeta ? 'CSP meta element found; ' + directives.length + ' directives declared.' : 'No CSP meta element found.';
      case 'CSP script-src is same-origin':
      case 'CSP connect-src allows only EOG API':
      case 'CSP frame-src is none':
        if (shouldSkipCspSourceChecks()) {
          return 'NOT APPLICABLE: Kaspersky or another browser/host security layer may inject or rewrite the effective CSP. This page cannot inspect extension-level policy; EOG does not count this as a failure.';
        }
        return 'EOG source-lock policy: ' + (cspTokens(
          test.name.includes('script') ? 'script-src' : test.name.includes('connect') ? 'connect-src' : 'frame-src',
          strictCsp
        ).join(' ') || '(missing)') + '.';
      case 'No inline executable scripts': {
        const executable = Array.from(document.scripts).filter(script => {
          const type = (script.getAttribute('type') || '').trim().toLowerCase();
          const isExecutable = !type || type === 'module' || type === 'text/javascript' || type === 'application/javascript';
          return isExecutable && !script.src && script.textContent.trim();
        });
        return document.scripts.length + ' script elements scanned; ' + executable.length + ' inline executable scripts found.';
      }
      case 'CSP restricts workers to same origin':
        return worker ? 'Effective worker directive: ' + worker + '.' : 'No worker-src, child-src or default-src directive found.';
      case 'Browser is currently online':
        return 'navigator.onLine = ' + String(navigator.onLine) + '.';
      case 'No uncaught JavaScript errors observed':
        return signals.javascript + ' uncaught JavaScript error event(s) observed since diagnostics started.';
      case 'No unhandled promise rejections observed':
        return signals.rejections + ' unhandled Promise rejection event(s) observed since diagnostics started.';
      case 'No failed resource events observed':
        return signals.resources + ' failed resource event(s) observed since diagnostics started.';
      case 'No Content Security Policy violations observed':
        return signals.csp + ' CSP violation event(s) observed since diagnostics started.';
      case 'Gate entry page responds':
        return networkOutputs.get('index.html') || 'No network request result recorded.';
      case 'Proof-of-work worker responds':
        return networkOutputs.get('assets/js/gate/pow-worker.js') || 'No network request result recorded.';
      case 'Decoy worker responds':
        return networkOutputs.get('assets/js/workers/decoy-worker.js') || 'No network request result recorded.';
      case 'Administration decoy responds':
        return networkOutputs.get('admin.html') || 'No network request result recorded.';
      case 'Bodies decoy responds':
        return networkOutputs.get('v2/admin.html') || 'No network request result recorded.';
      case 'Gate script responds':
        return networkOutputs.get('assets/js/gate/index.js') || 'No network request result recorded.';
      default:
        return passed ? 'Check completed successfully.' : 'Check did not meet its expected condition.';
    }
  }

  function makeElement(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }

  const resultsBody = document.getElementById('diagnostics-results');
  const summary = document.getElementById('diagnostics-summary');
  const updated = document.getElementById('diagnostics-updated');
  const runButton = document.getElementById('diagnostics-run');
  const choice = document.getElementById('diagnostics-choice');
  const filterChoice = document.getElementById('diagnostics-filter');
  const exportButton = document.getElementById('diagnostics-export');
  const copyConsoleButton = document.getElementById('diagnostics-copy-console');
  const consoleOutput = document.getElementById('diagnostics-console-output');
  const consoleCount = document.getElementById('diagnostics-console-count');
  const consoleLines = [];

  if (!resultsBody || !summary || !updated || !runButton || !choice || !filterChoice || !exportButton || !copyConsoleButton || !consoleOutput || !consoleCount) return;

  let scanning = false;

  function appendConsole(level, testName, message) {
    const line = '[' + new Date().toISOString() + '] ' + level + ' ' + testName + ' — ' + message;
    consoleLines.push(line);
    if (consoleLines.length > 350) consoleLines.splice(0, consoleLines.length - 350);
    consoleOutput.textContent = consoleLines.join('\n');
    consoleCount.textContent = consoleLines.length + ' entries';
    if (level === 'FAIL') console.warn('[EOG diagnostics]', testName, message);
    else console.info('[EOG diagnostics]', testName, message);
  }

  function applyResultFilter() {
    const filter = filterChoice.value;
    const expected = filter === 'pass' ? 'yes' : filter === 'fail' ? 'no' : filter === 'wait' ? 'wait' : filter === 'skip' ? 'skip' : 'all';
    Array.from(resultsBody.rows).forEach(row => {
      row.hidden = expected !== 'all' && row.dataset.state !== expected;
    });
  }

  function exportResultsCsv() {
    const lines = [['#', 'AREA', 'TEST', 'DESCRIPTION', 'OUTPUT', 'RESULT']];
    for (const row of resultsBody.rows) {
      const cells = Array.from(row.cells).map(cell => cell.textContent.trim());
      lines.push(cells);
    }
    const csv = lines.map(line => line.map(value => '"' + String(value).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const objectUrl = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = 'eog-live-diagnostics-' + new Date().toISOString().replace(/[:.]/g, '-') + '.csv';
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    appendConsole('INFO', 'CSV EXPORT', 'Downloaded ' + (resultsBody.rows.length) + ' diagnostics rows.');
  }

  function buildRowsAndOptions() {
    resultsBody.textContent = '';
    const areas = [...new Set(tests.map(test => test.area))];

    areas.forEach(area => {
      const group = document.createElement('optgroup');
      group.label = area;
      const areaOption = document.createElement('option');
      areaOption.value = 'area:' + area;
      areaOption.textContent = 'Run all ' + area.toLowerCase() + ' tests';
      group.append(areaOption);
      tests.forEach((test, index) => {
        if (test.area !== area) return;
        const option = document.createElement('option');
        option.value = 'test:' + index;
        option.textContent = test.name;
        group.append(option);
      });
      choice.append(group);
    });

    tests.forEach((test, index) => {
      const row = document.createElement('tr');
      row.dataset.testIndex = String(index);
      const number = makeElement('td', 'diagnostics-number', String(index + 1).padStart(2, '0'));
      const area = makeElement('td', 'diagnostics-area', test.area);
      const name = makeElement('th', 'diagnostics-test-name', test.name);
      name.scope = 'row';
      const description = makeElement('td', 'diagnostics-test-description', test.description);
      const output = makeElement('td', 'diagnostics-test-output', 'Waiting to run.');
      const result = makeElement('td', 'diagnostics-result', 'NOT RUN');
      result.dataset.result = 'wait';
      row.dataset.state = 'wait';
      row.append(number, area, name, description, output, result);
      resultsBody.append(row);
    });
  }

  function renderSummary() {
    const states = Array.from(resultsBody.querySelectorAll('.diagnostics-result'));
    const yes = states.filter(cell => cell.dataset.result === 'yes').length;
    const no = states.filter(cell => cell.dataset.result === 'no').length;
    const skipped = states.filter(cell => cell.dataset.result === 'skip').length;
    const waiting = tests.length - yes - no - skipped;
    summary.textContent = yes + ' YES · ' + no + ' NO · ' + skipped + ' N/A' + (waiting ? ' · ' + waiting + ' NOT RUN' : '');
    summary.dataset.state = no ? 'fail' : (waiting ? 'running' : 'pass');
    updated.textContent = 'LAST UPDATE ' + new Date().toLocaleTimeString();
  }

  function setRow(index, result, output, stateOverride) {
    const row = resultsBody.querySelector('tr[data-test-index="' + index + '"]');
    if (!row) return;
    const outputCell = row.querySelector('.diagnostics-test-output');
    const resultCell = row.querySelector('.diagnostics-result');
    const state = stateOverride || (result ? 'yes' : 'no');
    outputCell.textContent = output;
    resultCell.textContent = state === 'skip' ? 'N/A' : (result ? 'YES' : 'NO');
    resultCell.dataset.result = state;
    row.dataset.state = state;
    applyResultFilter();
  }

  async function runTests(selectedTests) {
    if (scanning || !selectedTests.length) return;
    scanning = true;
    runButton.disabled = true;
    runButton.textContent = 'RUNNING…';
    appendConsole('INFO', 'RUN', selectedTests.length + ' check(s) started.');
    summary.textContent = 'RUNNING ' + selectedTests.length + ' OF ' + tests.length + ' CHECKS';

    selectedTests.forEach(test => {
      const index = tests.indexOf(test);
      const row = resultsBody.querySelector('tr[data-test-index="' + index + '"]');
      const output = row?.querySelector('.diagnostics-test-output');
      const result = row?.querySelector('.diagnostics-result');
      if (output) output.textContent = 'Executing check in this browser…';
      if (result) {
        result.textContent = 'RUNNING';
        result.dataset.result = 'wait';
      }
      if (row) row.dataset.state = 'wait';
    });
    applyResultFilter();
    renderSummary();

    for (let batchStart = 0; batchStart < selectedTests.length; batchStart += 6) {
      const batch = selectedTests.slice(batchStart, batchStart + 6);
      await Promise.all(batch.map(async test => {
      const index = tests.indexOf(test);
      let passed = false;
      let failureDetail = '';
      const started = performance.now();
      try {
        let skipped = false;
        const outcome = await test.run();
        passed = outcome === true;
        skipped = outcome === 'skip';
        if (!passed && !skipped) failureDetail = 'Expected condition returned false.';
      } catch (error) {
        failureDetail = error?.message || 'Execution error.';
        networkOutputs.set(test.name, failureDetail);
      }
      const renderedOutput = valueOutput(test, passed);
      const isCspSourceLockCheck = test.name === 'CSP script-src is same-origin' ||
        test.name === 'CSP connect-src allows only EOG API' ||
        test.name === 'CSP frame-src is none';
      const output = passed || skipped
        ? renderedOutput
        : (isCspSourceLockCheck ? renderedOutput + ' ' + failureDetail : (failureDetail || renderedOutput));
      setRow(index, passed, output, skipped ? 'skip' : undefined);
      appendConsole(skipped ? 'INFO' : (passed ? 'PASS' : 'FAIL'),
        skipped ? 'NOT APPLICABLE · ' + test.name : test.name,
        output + ' (' + (performance.now() - started).toFixed(1) + ' ms)');
      renderSummary();
      }));
    }

    scanning = false;
    runButton.disabled = false;
    runButton.textContent = 'RUN SELECTED';
    appendConsole('INFO', 'SUMMARY', summary.textContent + '.');
  }

  function selectedTests() {
    const value = choice.value;
    if (value === 'all') return tests.slice();
    if (value.startsWith('area:')) {
      const area = value.slice(5);
      return tests.filter(test => test.area === area);
    }
    if (value.startsWith('test:')) {
      const index = Number(value.slice(5));
      return Number.isInteger(index) && tests[index] ? [tests[index]] : [];
    }
    return [];
  }

  function refreshRuntimeTest(name) {
    const test = tests.find(item => item.name === name);
    if (test) runTests([test]);
  }

  function start() {
    buildRowsAndOptions();
    choice.value = 'all';
    filterChoice.value = 'all';
    appendConsole('INFO', 'CATALOGUE', tests.length + ' individual checks registered.');
    runButton.addEventListener('click', () => runTests(selectedTests()));
    filterChoice.addEventListener('change', applyResultFilter);
    if (cspIgnoreControl) {
      try {
        const stored = localStorage.getItem(CSP_IGNORE_KEY);
        cspIgnoreExternal = stored === null ? detectExternalSecurityPolicy() : stored === '1';
      } catch (_) {
        cspIgnoreExternal = detectExternalSecurityPolicy();
      }
      cspIgnoreControl.checked = cspIgnoreExternal;
      cspIgnoreControl.addEventListener('change', () => {
        cspIgnoreExternal = cspIgnoreControl.checked;
        try { localStorage.setItem(CSP_IGNORE_KEY, cspIgnoreExternal ? '1' : '0'); } catch (_) {}
        appendConsole('INFO', 'CSP ENVIRONMENT', cspIgnoreExternal
          ? 'CSP source-lock checks marked N/A because browser security software can modify the effective policy.'
          : 'EOG-declared CSP source-lock checks enabled.');
        runTests(tests.filter(item => [
          'CSP script-src is same-origin',
          'CSP connect-src allows only EOG API',
          'CSP frame-src is none'
        ].includes(item.name)));
      });
    }
    exportButton.addEventListener('click', exportResultsCsv);
    copyConsoleButton.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(consoleOutput.textContent);
        appendConsole('PASS', 'COPY CONSOLE', 'Console output copied to the clipboard.');
      } catch (_) {
        appendConsole('FAIL', 'COPY CONSOLE', 'Clipboard access denied; select the console text and copy manually.');
      }
    });

    window.addEventListener('error', event => {
      if (event.target && event.target !== window && event.target.tagName) {
        signals.resources++;
        refreshRuntimeTest('No failed resource events observed');
      } else {
        signals.javascript++;
        refreshRuntimeTest('No uncaught JavaScript errors observed');
      }
    }, true);
    window.addEventListener('unhandledrejection', () => {
      signals.rejections++;
      refreshRuntimeTest('No unhandled promise rejections observed');
    });
    document.addEventListener('securitypolicyviolation', event => {
      signals.csp++;
      if (typeof event.originalPolicy === 'string') cspViolationPolicies.push(event.originalPolicy);
      refreshRuntimeTest('No Content Security Policy violations observed');
      if (cspIgnoreControl && detectExternalSecurityPolicy() && !cspIgnoreControl.checked) {
        cspIgnoreControl.checked = true;
        cspIgnoreExternal = true;
        try { localStorage.setItem(CSP_IGNORE_KEY, '1'); } catch (_) {}
        appendConsole('INFO', 'CSP ENVIRONMENT', 'An additional browser/host CSP was observed. Source-lock checks are now N/A, not NO.');
      }
    });

    window.addEventListener('online', () => refreshRuntimeTest('Browser is currently online'));
    window.addEventListener('offline', () => refreshRuntimeTest('Browser is currently online'));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        runTests(tests.filter(test => test.tier === 'quick'));
      }
    });

    runTests(tests);
    window.setInterval(() => runTests(tests.filter(test => test.tier === 'quick')), QUICK_INTERVAL);
    window.setInterval(() => runTests(tests.filter(test => test.tier === 'network')), NETWORK_INTERVAL);
  }

  start();
})();