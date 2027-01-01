# Architecture

## Main request flow

```text
index.html
  └─ assets/js/gate/index.js
       ├─ browser-signal inspection
       ├─ HTE (High Trust Engine) browser + worker sub-math checks
       ├─ EPoW (Egocentric Proof of Work) WebAssembly math kernel
       ├─ shared phone/device classifier (User-Agent + touch + pointer + screen)
       ├─ challenge-profile selection (including reduced phone workload)
       ├─ assets/js/gate/pow-worker.js
       └─ independent proof verification
            └─ site.html?eg=<8-character Base32 token>
                 └─ assets/js/site/site.js
                      └─ clearance-version, proof and token validation
```

The gate runs the proof-of-work process in dedicated Web Workers. The main thread independently verifies the results before creating the session clearance.

The destination remains a separate page. Its session guard executes before the introduction is revealed. Invalid or missing clearances reveal a recovery panel and return link rather than triggering an automatic redirect cycle.

## Honeypot flow

```text
admin.html ─┐
            ├─ assets/js/decoys/viewer-confidence.js
v2/admin.html┘        └─ in-memory browser assessment
                      └─ assets/js/decoys/decoy-workload.js
                           └─ assets/js/workers/decoy-worker.js
                                ├─ chained SHA-256
                                ├─ bounded memory mixing
                                └─ modular arithmetic
```

Each honeypot records a same-tab session marker. A subsequent visit to the gate in that tab can use the marker as a stronger challenge signal. Honeypot pages do not grant destination clearance.

## Runtime configuration

The hosted pages embed their runtime paths, challenge settings and workload budgets in their own HTML and JavaScript. The JSON file under `installation/` is a structured installation/reference configuration and is not loaded by the public pages.

## Asset organisation

Root HTML paths provide stable GitHub Pages routes. Supporting files are grouped under `assets/`:

- `assets/images/` contains the layered eye artwork.
- `assets/css/` contains gate, destination and decoy stylesheets.
- `assets/js/gate/` contains the verification controller and proof worker.
- `assets/js/shared/device-profile.js` classifies phone/non-phone browsers and flags inconsistent mobile claims.
- `assets/js/shared/system-check.js` coordinates HTE checks and the bounded worker governor.
- `assets/wasm/epow-kernel.c` builds the EPoW module. WASM accelerates the deterministic memory-mixing and 521-bit modular-squaring stages; HTE compares selected outputs with JavaScript known-answer implementations before proof work begins.
- `assets/js/site/` contains the destination session guard.
- `assets/js/decoys/` contains honeypot controllers, Viewer Confidence and the shared workload client.
- `assets/js/workers/` contains the decoy calculation worker.

The installer utilities and technical guides are maintained separately from the hosted runtime.
