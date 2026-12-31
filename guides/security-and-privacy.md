# Security and privacy

## What the static site can do

Eye of God can run browser-side checks, compute proof-of-work locally, maintain a same-tab session marker and show a destination page after a client-side check.

## What it cannot enforce

GitHub Pages serves static files. It does not provide a request-time server process to validate the proof, read visitor request logs, keep secrets, or issue secure cookies. All HTML, CSS, JavaScript, workers and images are public. A visitor can alter JavaScript or browser storage, or request `site.html` directly.

The eight-character Base32 token is a 40-bit random session identifier bound to the current browser tab's stored clearance. It is not a server-side identity and must not be treated as an authentication secret.

## Viewer Confidence

Viewer Confidence runs only on honeypot pages. It records browser and capability clues in memory for the current page. It intentionally does not inspect `navigator.webdriver`, and it does not send or persist the profile. Its score is a heuristic, not proof that a visitor is automated.

## Third-party cat images

The Bodies page requests image files from CATAAS. That service receives the image requests and can observe their network origin. No credentials are requested by the decoy.

## Crawler rules

The `robots.txt` file asks compliant crawlers not to visit the destination, worker files and honeypot paths. Robots rules are voluntary and are not access control.

## Production protection

For meaningful access control, place the gate behind a server or trusted reverse proxy. Independently validate the proof, enforce rate limits, keep secrets on the server, and issue a signed, expiring, HttpOnly session credential. Restrict direct access to the origin where possible.
