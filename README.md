# Eye of God

Minimal GitHub Pages verification preview. The eye keeps the two supplied PNG layers: eye-base.png and eye-pupil.png. The visual gate contains only the eye, progress bar, and kH/s rate; the destination page has a small reset-verification control.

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

### Detectable CLI and automation browsers

A heavier profile is selected when the browser exposes signals such as navigator.webdriver, headless/automation user-agent strings, Playwright/Puppeteer/Selenium/Phantom globals, or a command-line HTTP client user-agent:

- 72 chained SHA-256 rounds per candidate.
- 19 leading zero bits (1 in 524,288 expected candidates).
- 128 MiB of memory (falls back to 64 MiB if allocation fails).
- 4,194,304 memory-mixing accesses.
- PBKDF2-HMAC-SHA-512 with 240,000 iterations.
- 300,000 sequential 521-bit modular squarings.

This is detection of exposed automation fingerprints, not a guarantee that every CLI-controlled browser is detected. A Playwright/Puppeteer setup can hide or patch its fingerprints; an ordinary browser with an unusual setup can also be misclassified. The browser score is a heuristic, not a probability or identity check.

The rate display counts completed nonce candidates per second, not individual SHA-256 calls. Each candidate performs the profile's full sequential hash chain.

### Independent checks

The main page independently recomputes the winning SHA-256 chain and checks the selected profile's target. After the follow-on workload, it independently recomputes the final digest that binds the challenge, PBKDF2 output, and modular-squaring result.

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
