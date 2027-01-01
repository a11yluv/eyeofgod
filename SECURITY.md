# Security policy

## Scope

Eye of God is an experimental static-site browser gate. Its client-side checks add friction to automated browsing but do not establish visitor identity or provide server-enforced access control.

The repository contains public HTML, CSS, JavaScript, Web Workers, images and installation utilities. Client-side session tokens, proof values, browser assessments and page paths must be treated as attacker-controlled inputs.

## Current safeguards

- The gate and destination use a versioned, tab-scoped clearance hand-off.
- The destination checks the proof format and matching eight-character Base32 session token.
- Proof-of-work candidates and final proof digests are independently recomputed by the main thread.
- Honeypot workloads are bounded, cancellable and isolated in Web Workers.
- Viewer Confidence is a heuristic and is not transmitted or persisted.
- The Viewer Confidence implementation does not inspect `navigator.webdriver`.
- The honeypots do not collect credentials or grant destination clearance.
- Content Security Policy meta directives restrict resource loading.

## Deployment limitations

GitHub Pages serves static files and does not provide request-time proof validation, private server-side state, visitor request logs, rate limiting or secure cookie issuance. A visitor can modify client-side code or browser storage and can request the destination URL directly.

A CSP meta element cannot set response-header-only protections such as `frame-ancestors`, HSTS or X-Frame-Options. The repository's `robots.txt` file is a crawler convention, not an authorization mechanism.

The browser gate remains an experimental friction mechanism and must not be used to protect private content or as the sole control for sensitive operations. The separate archive API has its own authenticated ingestion boundary; that does not make the static Pages destination server-protected.

## Reporting

Security reports should include the affected file or route, the observed behaviour, reproduction conditions and potential impact. Reports should avoid including passwords, access tokens, private visitor data or other secrets.

GitHub's private vulnerability reporting feature is the preferred channel where it is enabled for the repository. Non-sensitive issues can be reported through the repository's issue tracker.

## Production recommendations

Enforced protection requires a server-side verifier or trusted reverse proxy that independently validates proof submissions, applies rate limits, keeps secrets off the client and issues signed, expiring, HttpOnly session credentials. The origin should not be directly reachable around the trusted proxy.
