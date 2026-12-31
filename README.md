# Eye of God

Eye of God is an experimental browser gate for a static website. It combines browser-side automation signals with a proof-of-work challenge, then grants a temporary tab-scoped clearance before showing the introduction page.

The project is deliberately modest in appearance: the gate is minimal, the introduction is monochrome, and the two honeypot stages are kept separate from the real destination.

## What is in the project

- **Gate** — `index.html` and `assets/js/gate/index.js`. Assesses browser signals and runs the selected proof-of-work profile in a Web Worker.
- **Destination** — `site.html`, `assets/css/site.css` and `assets/js/site/site.js`. Displays the project introduction only when the session guard accepts the current clearance.
- **Administration decoy** — `admin.html`. A restrained operations-console page. It starts a bounded background workload.
- **The Bodies** — `v2/admin.html`. A deliberately unstyled page containing three centered cat photographs. Its script also starts the bounded background workload.
- **Viewer Confidence** — `assets/js/decoys/viewer-confidence.js`. Runs on honeypot pages only and makes a temporary in-memory browser assessment.
- **Installation library** — `installation/scripts/`. Eighteen reusable JavaScript utilities for configuration, tokens, clearance handling, honeypots, worker workloads, CSP and installation checks.
- **Guides** — `guides/`. Project architecture, installation, configuration, honeypot and security documentation.

## Repository layout

```text
.
├── index.html
├── site.html
├── admin.html
├── v2/
│   └── admin.html
├── assets/
│   ├── images/
│   │   ├── eye-base.png
│   │   └── eye-pupil.png
│   ├── css/
│   │   ├── index.css
│   │   ├── site.css
│   │   └── admin.css
│   └── js/
│       ├── gate/
│       │   ├── index.js
│       │   └── pow-worker.js
│       ├── site/
│       │   └── site.js
│       ├── decoys/
│       │   ├── admin.js
│       │   ├── bodies.js
│       │   ├── decoy-workload.js
│       │   └── viewer-confidence.js
│       └── workers/
│           └── decoy-worker.js
├── installation/
│   ├── config.json
│   └── scripts/
└── guides/
```

The root HTML routes are retained so existing entry points and decoy links continue to work. Styles, images, page scripts and workers are stored under `assets/`.

## Verification flow

1. The gate inspects its browser environment and selects a challenge profile.
2. A worker searches for a valid first-stage SHA-256 candidate.
3. The main thread independently verifies that candidate and the final proof result.
4. On success, the gate creates a fresh eight-character Base32 token and stores it with the full 64-character proof in `sessionStorage`.
5. The browser is sent to `site.html?eg=XXXXXXXX`.
6. The destination checks the protocol version, proof shape, token alphabet and equality between the URL token and stored token.

The Base32 alphabet is `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`. Eight characters provide 40 bits of random token space. The token is a per-verification tab/session identifier; it is not a user account or a server-issued authentication credential.

## Honeypot workload limits

The two decoys use the shared **Gates of Hell** worker client and a dedicated Web Worker. The worker performs chained SHA-256 hashing, memory mixing and modular squaring while periodically yielding to the event loop.

| Stage | Normal budget | Maximum budget |
| --- | ---: | ---: |
| Administration | 10 seconds | 30 seconds when Viewer Confidence reaches 100 |
| The Bodies | 30 seconds | 30 seconds |

The worker is limited to one instance per page, at most 30 seconds, and at most 16 MiB of working memory. It is terminated when the page is left. This is a finite browser workload, not an infinite loop or a browser-freezing mechanism. Actual completed calculations depend on the visitor's hardware and browser.

## Installation library

The scripts in `installation/scripts/` are reusable building blocks. Some are Node.js utilities (configuration creation, validation, installation checks); others are browser or Worker modules (session storage, hidden links, Viewer Confidence and decoy workload). They have no third-party package dependencies.

Generate or validate the installation configuration from the repository root:

```sh
node installation/scripts/create-config.js --force
node installation/scripts/validate-config.js installation/config.json
node installation/scripts/self-test.js
node installation/scripts/verify-installation.js .
```

The configuration file describes the default protocol, gate profiles, stages, honeypot budgets and restrictions. The hosted pages intentionally keep their runtime settings embedded in their own HTML and JavaScript; they do not fetch `installation/config.json` at visitor runtime.

See [the installation library guide](installation/README.md) and [the guides directory](guides/).

## Publishing with GitHub Pages

In the repository's GitHub settings, enable **Pages → Deploy from a branch**, choose `main`, and select the repository root. Relative asset paths are used so the project also works when published under a repository subpath.

The honeypot paths are disallowed in `robots.txt` as a crawler hint. This is not access control; crawlers can ignore it.

## Security and privacy boundaries

Eye of God currently runs as a static GitHub Pages project. All page code and assets are public. A visitor can inspect or modify client-side JavaScript and browser storage, request the destination directly, or bypass the gate. The browser-held token and proof are not validated by a server.

Viewer Confidence is a heuristic. It does not inspect `navigator.webdriver`, does not transmit the profile, and does not store the report persistently. The decoys do not collect credentials or issue clearance. The Bodies page requests its photographs from CATAAS, which means that third-party image service receives those image requests.

For real access control, put verification behind a server or trusted reverse proxy. The server must validate the proof, enforce rate limits, keep secrets off the client and issue a signed, expiring session credential.
