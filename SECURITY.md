# Security notes

## What this repository does

Eye of God is a browser-side friction gate for a public static site. Its three checks are:
1. a sequential SHA-256 nonce search;
2. an independent recomputation of the winning nonce in the main page;
3. a memory/PBKDF2/modular-arithmetic workload, followed by a separately recomputed final proof digest binding the workload outputs to the challenge.

These checks make unattended automation more expensive, but they do not establish identity and are not a substitute for server-side verification.

## Browser and HTML/JavaScript safeguards

- Keep JavaScript and CSS in separate same-origin files; do not add inline executable scripts.
- Keep the restrictive CSP meta policy in both HTML files.
- Do not add third-party scripts, styles, frames, forms, or connections without reviewing the policy first.
- Do not use innerHTML with untrusted data. Prefer textContent and safe DOM APIs.
- Treat all values in sessionStorage, URL parameters, browser headers, and client-side risk scores as attacker-controlled.
- Never put secrets, private API keys, or access-control decisions in this repository.

## Deployment

GitHub Pages serves public static files. It cannot validate proof submissions, issue HttpOnly cookies, rate-limit clients, or protect the direct URL to site.html. A meta CSP also cannot set response-header-only protections such as frame-ancestors, HSTS, or X-Frame-Options.

For actual access control, put a server-side verifier/reverse proxy in front of the content. It must validate proof work and issue a signed, expiring session. Ensure the origin cannot be reached directly around the trusted proxy.

robots.txt is only a crawler request, not an access-control mechanism.