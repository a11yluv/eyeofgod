# Architecture

## Request flow

```text
index.html
  └─ assets/js/gate/index.js
       ├─ browser signal inspection
       ├─ challenge profile selection
       ├─ assets/js/gate/pow-worker.js
       └─ independent proof checks
            └─ site.html?eg=<8-character Base32 token>
                 └─ assets/js/site/site.js
                      └─ version, proof and token validation
```

The destination remains a separate page. The session guard runs before the introduction is shown. An invalid session reveals the recovery panel and offers a return to the gate instead of creating a redirect loop.

## Honeypot flow

```text
admin.html ─┐
            ├─ viewer-confidence.js (local assessment)
v2/admin.html┘
            └─ decoy-workload.js
                 └─ assets/js/workers/decoy-worker.js
                      ├─ chained SHA-256
                      ├─ bounded memory mixing
                      └─ modular arithmetic
```

The decoys set a same-tab session marker. When that tab returns to the gate, the marker selects the existing stronger challenge path. Visiting a decoy never grants destination clearance.

## Asset organisation

Root HTML paths are retained for stable GitHub Pages routes. All implementation assets are under `assets/`: CSS, images, page scripts and workers. The installation library and end-user documentation are separate from the hosted runtime.
