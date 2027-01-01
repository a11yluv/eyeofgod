# Security and privacy

## Static-site capabilities

The current GitHub Pages implementation can run browser-side checks, compute proof-of-work locally, maintain a tab-scoped session marker and display a destination page after a client-side verification sequence.

## Static-site limitations

GitHub Pages serves static files. It does not provide a request-time server process for proof validation, private server-side state, visitor request logging, rate limiting or secure cookie issuance. HTML, CSS, JavaScript, Workers and images are public resources.

Client-side JavaScript and browser storage can be modified, and the destination URL can be requested directly. The eight-character Base32 token is a 40-bit random session identifier associated with the stored tab clearance; it is not a server-side identity or an authentication secret.

## Viewer Confidence data

Viewer Confidence runs on honeypot pages only. The current implementation keeps the assessment in memory for the page lifetime. It does not transmit the profile, persist the report or inspect `navigator.webdriver`.

The score is a heuristic based on browser signals. It is not proof of automation, human identity or intent. Missing APIs and privacy-oriented browser configurations should not be treated as conclusive evidence.

## Third-party image requests

The Bodies stage requests cat photographs from CATAAS. The external image service receives those image requests and can observe their network origin. No credentials are requested by the honeypot.

## Crawler conventions

The `robots.txt` file asks compliant crawlers to avoid the destination, honeypot and worker paths. Robots rules are voluntary and do not enforce authorization.

## Production access control

Protection of private content requires a server-side verifier or trusted reverse proxy. The server must independently validate proof submissions, apply rate limits, keep secrets off the client, issue signed expiring HttpOnly credentials and prevent direct access to the origin where possible.

## HTE and EPoW

The High Trust Engine (HTE) runs known-answer checks in both the page and a dedicated proof worker. It compares selected memory-mixing and 521-bit modular-squaring results from the WebAssembly kernel against independent JavaScript calculations. Egocentric Proof of Work (EPoW) uses the WASM kernel for the full memory-mixing and modular-squaring workload while retaining browser-native WebCrypto for SHA-256 and PBKDF2. The module is locally hosted and included in the standalone runtime. These checks are integrity and compatibility tests, not remote attestation: a visitor controls their browser and can modify or bypass client-side code. Production access control still requires an independent server-side proof verifier.
