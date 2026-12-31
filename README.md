# Eye of God

Minimal GitHub Pages verification preview. The eye keeps the two supplied PNG layers: eye-base.png and eye-pupil.png. The visual gate contains only the eye, progress bar, and kH/s rate; the destination page has a small reset-verification control.

## Three layers of checking

1. **Proof of work:** each candidate runs a 72-round sequential SHA-256 chain. The prior worker used 36 rounds and required 16 leading zero bits. The standard profile now requires 17 leading zero bits (1 in 131,072 expected candidates); browsers with strong automation indicators use 19 bits (1 in 524,288).
2. **Independent verification and second workload:** the main page recomputes the winning 72-round chain and checks the difficulty before accepting it. The worker then runs a 128 MiB memory stage (falls back to 64 MiB if allocation fails), 4,194,304 memory-mixing accesses, PBKDF2-HMAC-SHA-512 with 240,000 iterations, and 300,000 sequential 521-bit modular squarings.
3. **Automation-risk assessment:** the browser checks WebDriver, known Playwright/Puppeteer/Selenium/Phantom markers, headless user-agent strings, and trusted input-event variety. Strong initial automation signals raise the proof-of-work difficulty from 17 to 19 bits.

The rate display counts completed 72-round nonce chains per second, not individual SHA-256 operations. The standard profile doubles the chain length and doubles the target from 16 to 17 bits, so its expected first-stage work is about four times the previous version. The elevated profile is about sixteen times the previous version's expected first-stage work. Actual time varies widely by device, browser, and chance.

## Automation assessment data

After verification, the destination page can inspect:

- window.eyeOfGodAssessment.automationRisk — heuristic score from 0 to 100.
- window.eyeOfGodAssessment.signalQuality — limited, some, or several observed input types.
- window.eyeOfGodAssessment.flags — browser automation markers and other observed signals.
- window.eyeOfGodAssessment.identityEstablished — always false.

The score is **not a percentage probability of being a bot or a human**. Browser automation can hide or spoof these signals, and assistive technology, privacy settings, mobile browsers, and unusual configurations can produce false positives. Do not use this score as identity verification or as the sole reason to deny a person access. It is a client-side friction signal only.

## Session reset

The button in the bottom-right of site.html removes Eye of God's session clearance and assessment, then returns to index.html. Other sessionStorage keys are left alone. The current session clearance is versioned so older, weaker tokens are not reused.

## Static-site security limits

This repository is configured for root-folder GitHub Pages. That means all HTML, JavaScript, images, and proof-of-work code are public and directly fetchable. A visitor can edit JavaScript, forge sessionStorage, skip the gate, or request site.html directly. The proof is not submitted to or validated by a server, and the browser assessment is not an identity check. **This cannot protect private content or enforce access control.**

The pages now use external scripts and styles, same-origin-only CSP meta policies, no-referrer metadata, and no-index metadata. This reduces some classes of injection and resource-loading risk, but a CSP meta tag cannot set every security response header. In particular, response-header-only controls such as frame-ancestors, HSTS, and X-Frame-Options require a host or reverse proxy that can set HTTP headers. Do not add inline scripts or third-party resources without deliberately updating the policy.

robots.txt disallows crawling by compliant crawlers. It is a request, not access control; crawlers and scrapers can ignore it.

## CDN and DDoS note

A CDN can absorb or filter attacks only when the domain's DNS and traffic are actually routed through the CDN and the origin is configured not to be directly exposed. A domain that does not resolve is unavailable; that is not proof of protection. This repository does not contain Fastly DNS, CDN, WAF, or origin configuration, so it cannot establish that the deployed domain is protected against DDoS.

## Real protection requires a server

For protected content, use a server-side verifier or reverse proxy. It should issue a fresh challenge, independently validate submitted work, apply server-side bot/rate-limit rules, keep secrets off the client, and issue a signed, expiring, HttpOnly session cookie. The origin must be reachable only through the trusted CDN/proxy where possible. GitHub Pages alone cannot do these jobs.

## Publish

In GitHub Settings → Pages, choose Deploy from a branch, select main, and select /(root). Edit the body of site.html to add your destination page. Keep its site.js script and the session guard intact.
