# Eye of God

Minimal GitHub Pages verification preview. The eye keeps the two supplied PNG layers: eye-base.png and eye-pupil.png. The visual gate contains only the eye, progress bar, and kH/s rate; the destination page has a small reset-verification control.

## Motion and layout

The pupil snaps to the latest pointer position in discrete 10–20 FPS steps, clamped to the eye's tracking range. It does not drift or randomly jump when the pointer is still. The eye does not blink, squint, or hide the pupil during verification. The eye and progress readout are centered vertically and horizontally, with the bar directly under the eye.

## Separate challenge profiles

### Normal browsers

The standard profile is deliberately kept close to the previous v3 workload:

- 40 chained SHA-256 rounds per candidate (previously 36).
- The same 16 leading zero bits, plus a 16-bit tail below 60,000. That makes the expected nonce search about 1.21× the previous first-stage work: (40 / 36) × (65,536 / 60,000).
- 80 MiB of memory (previously 64 MiB).
- 2,560,000 memory-mixing accesses (previously about 2,097,000).
- PBKDF2-HMAC-SHA-512 with 150,000 iterations (previously 120,000).
- 180,000 sequential 521-bit modular squarings (previously 150,000).

The normal path therefore gets a modest increase, not the old four-times first-stage increase. Actual time varies by CPU, browser, memory availability, and chance.

### CLI / Playwright tier

The existing CLI profile is selected by weaker automation hints, never by privacy hardening alone:

- Headless/automation user-agent strings.
- Command-line HTTP client user-agent strings.
- SwiftShader or llvmpipe together with zero outer window dimensions.
- Synthetic click events where `event.isTrusted === false`.

It keeps 72 chained SHA-256 rounds, a 19-bit target, 128 MiB of memory, 4,194,304 memory-mixing accesses, 240,000 PBKDF2 iterations, and 300,000 modular squarings. These signals are imperfect and do not establish identity.

The rate display counts completed nonce candidates per second, not individual SHA-256 calls. Each candidate performs the profile's full sequential hash chain.

### Shadowrealm (explicit strong automation indicators)

The shadowrealm profile is selected only by at least one explicit strong indicator: `navigator.webdriver === true`, a CDP Error.stack serialization getter firing on `console.debug`, recognized automation-driver globals such as `$cdc_*`, `__playwright`, `__pw_manual` or Selenium/WebDriver globals, a same-tab visit to one of the administrative decoy pages, or a large `Date.now()` versus `performance.now()` discontinuity. It uses approximately 30× the CLI profile's expected challenge workload: 19 leading zero bits plus a 16-bit tail threshold of 2,184 (about 30× the nonce search), 128 MiB memory, 125,829,120 memory-mixing accesses, 7,200,000 PBKDF2 iterations, and 9,000,000 modular squarings. It deliberately keeps the same minimal loading screen.

A browser cannot establish 100% human-versus-bot or AI identity from client-side signals. The compound fingerprint is a high-confidence automation match, not mathematical certainty; a patched automation browser can hide it, and a legitimate custom browser can expose it. The workload duration is hardware-dependent: 30× the CLI work does **not** guarantee exactly 10,000 seconds on every machine. This is also not server-enforced; the client can bypass it.

### Independent checks

The main page independently recomputes the winning SHA-256 chain and checks the selected profile's target. After the follow-on workload, it independently recomputes the final digest that binds the challenge, PBKDF2 output, and modular-squaring result.

## Automation assessment data

After verification, the destination page can inspect:

- window.eyeOfGodAssessment.automationRisk — heuristic score from 0 to 100.
- window.eyeOfGodAssessment.strongSignals — high-confidence automation indicators.
- window.eyeOfGodAssessment.weakerSignals — hints that select only the CLI tier.
- window.eyeOfGodAssessment.signals — input-event counts, recorded only as context; inactivity does not raise the score.
- window.eyeOfGodAssessment.identityEstablished — always false.

The score is **not a percentage probability of being a bot or a human**. Browser automation can hide or spoof these signals, and assistive technology, privacy settings, mobile browsers, and unusual configurations can produce false positives. Do not use this score as identity verification or as the sole reason to deny a person access. It is a client-side friction signal only.

## Session handoff and recovery

The gate and destination now share clearance version 8 and versioned asset URLs. The successful handoff opens `site.html?eg=8` so a stale cached destination document is less likely to run an older session guard. If the destination cannot validate the session, it clears all Eye of God clearance/assessment versions and displays a recovery link instead of automatically redirecting. That fail-closed recovery screen prevents an index.html/site.html redirect loop. The recovery link returns to a cache-busted gate URL and deliberately starts a fresh verification.

The bottom-right reset control clears Eye of God's current and legacy session keys, then returns to the gate. If browser session storage is unavailable, the destination displays the recovery message rather than bouncing between pages.

## Administrative decoys and Viewer Confidence

The old `bot-honeypot.html` and `bot-honeypot.js` names have been retired.

- `/admin.html` is a disguised, read-only operations-console decoy. It contains no login form and does not collect credentials. Its status panel runs the Gates of Hell background workload for a fixed 10-second budget by default; a 100-point Viewer Confidence result raises this to the capped 30-second maximum.
- `/v2/admin.html` is the cat-gallery decoy titled **T?E B?D??S.** It requests a fresh random cat image from CATAAS when loaded and runs the same background workload for a fixed 30-second budget, approximately three times the first page's work budget on the same device.
- Both decoys set the same-tab marker `eyeofgod.admin-decoy.v1`. If a visitor later returns to the main gate in that tab, the existing gate classifies the decoy visit as a strong signal and selects Shadowrealm. Visiting a decoy does not grant clearance or redirect into `site.html`.

The decoy worker runs in one Web Worker, uses a 1 MiB working buffer, performs 72-round SHA-256 chains and bounded memory/BigInt mixing, and stops after its fixed time budget. It is cancellable on page exit. It does not freeze the browser, run indefinitely, or issue a clearance token. The 3× figure refers to the 30-second versus 10-second work budget, not a promise of a universal CPU duration or a tripling of every Shadowrealm parameter.

Viewer Confidence runs **only** on the two administrative decoys. It records a temporary in-memory profile of browser/engine family, User-Agent, platform, language, timezone, viewport/screen dimensions, hardware hints, API availability, WebGL renderer information when available, and recognized automation globals (including common ChromeDriver `$cdc_*` names). It intentionally does not inspect `navigator.webdriver`. Missing browser APIs are recorded as capability information but are not independently treated as proof of automation. The score is a heuristic index, not a probability or certain identity result. The profile is exposed as `window.eyeOfGodViewerProfile` in that page only; it is not uploaded, logged, or saved to persistent storage.

The root admin page's files are minified/compact to make casual source inspection less convenient. This is cosmetic obfuscation only: anything delivered to a browser can still be inspected or reverse-engineered. No secrets are present in either decoy.

The cat image is loaded from the third-party CATAAS image service (`https://cataas.com/cat`). CATAAS receives the image request and therefore can see the requesting IP address. The page does not make a separate crawler-log or analytics request.

## Static-site security limits

This repository is configured for root-folder GitHub Pages. That means all HTML, JavaScript, images, and proof-of-work code are public and directly fetchable. A visitor can edit JavaScript, forge sessionStorage, skip the gate, or request site.html directly. The proof is not submitted to or validated by a server, and the browser assessment is not an identity check. **This cannot protect private content or enforce access control.**

The pages now use external scripts and styles, same-origin-only CSP meta policies, no-referrer metadata, and no-index metadata. This reduces some classes of injection and resource-loading risk, but a CSP meta tag cannot set every security response header. In particular, response-header-only controls such as frame-ancestors, HSTS, and X-Frame-Options require a host or reverse proxy that can set HTTP headers. Do not add inline scripts or third-party resources without deliberately updating the policy.

robots.txt disallows the decoy and destination paths for compliant crawlers. It is a request, not access control; crawlers and scrapers can ignore it.

## CDN and DDoS note

A CDN can absorb or filter attacks only when the domain's DNS and traffic are actually routed through the CDN and the origin is configured not to be directly exposed. A domain that does not resolve is unavailable; that is not proof of protection. This repository does not contain Fastly DNS, CDN, WAF, or origin configuration, so it cannot establish that the deployed domain is protected against DDoS.

## Real protection requires a server

For protected content, use a server-side verifier or reverse proxy. It should issue a fresh challenge, independently validate submitted work, apply server-side bot/rate-limit rules, keep secrets off the client, and issue a signed, expiring, HttpOnly session cookie. The origin must be reachable only through the trusted CDN/proxy where possible. GitHub Pages alone cannot do these jobs.

## Publish

In GitHub Settings → Pages, choose Deploy from a branch, select main, and select /(root). Edit the body of site.html to add your destination page. Keep its site.js script and the session guard intact.


## Privacy-respecting automation classification

The classifier deliberately does **not** use missing browser plugins, blocked WebRTC, canvas/WebGL fingerprint noise, timezone/language mismatch, Linux user agents, or a lack of mouse movement as automation signals. Input counts are recorded only as context; inactivity does not raise risk or change the challenge profile.

Shadowrealm is selected by at least one explicit strong indicator: `navigator.webdriver === true`, an Error.stack getter fired by the CDP `console.debug` serialization probe, recognized driver globals (`$cdc_*`, Playwright/`__pw_manual`, Selenium/WebDriver and related names), a same-tab visit to `/admin.html or /v2/admin.html`, or a large `Date.now()` versus `performance.now()` discontinuity.

The CLI tier, not Shadowrealm, handles weaker hints: headless/automation user-agent strings, command-line user-agent strings, SwiftShader/llvmpipe together with zero outer window dimensions, and synthetic clicks where `event.isTrusted === false`. A synthetic click detected after the standard challenge begins restarts it at the CLI tier.

The CDP probe can also fire when a person has browser DevTools attached. That means it is a high-confidence automation/debugging signal, not proof of a bot or AI. Browser-side checks cannot guarantee 100% identity.

The robots.txt honeypot can only record a visit when a browser opens `/admin.html or /v2/admin.html` in the same tab and executes its JavaScript. GitHub Pages does not expose request logs to page JavaScript, so an ordinary HTTP request to the path alone cannot be observed from the static page.

When JavaScript is disabled, the gate displays a message asking the visitor to enable JavaScript for this domain. The main gate uses self-hosted scripts and does not load analytics or tracking scripts. The cat decoy separately requests its image from CATAAS.
