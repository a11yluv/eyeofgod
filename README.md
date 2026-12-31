# Eye of God

Eye of God is an experimental browser-verification gate for a static website. The gate combines browser-environment signals with a locally computed proof-of-work challenge. A successful challenge creates a temporary, tab-scoped clearance before the destination introduction is displayed.

The implementation is intentionally restrained: a minimal monochrome gate, a plain-language project introduction, and two isolated honeypot stages.

## Components

| Component | Entry point | Purpose |
| --- | --- | --- |
| Verification gate | `index.html` | Runs browser assessment and proof-of-work challenge. |
| Project introduction | `site.html` | Displays the destination after the session guard succeeds. |
| Administration decoy | `admin.html` | Read-only operations-console honeypot with a bounded background workload. |
| The Bodies | `v2/admin.html` | Unstyled cat-image honeypot with a bounded background workload. |
| Viewer Confidence | `assets/js/decoys/viewer-confidence.js` | In-memory browser-signal assessment for honeypot pages. |
| Installation library | `installation/scripts/` | Reusable configuration, token, clearance, integration and validation utilities. |
| Guides | `guides/` | Architecture, installation, configuration, honeypot and security documentation. |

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
│   ├── README.md
│   └── scripts/
└── guides/
```

The root HTML files preserve stable public routes. Supporting stylesheets, images, browser scripts and workers are grouped under `assets/`.

## Verification sequence

1. The gate inspects browser-environment signals and selects a challenge profile.
2. One or more Web Workers search for a valid first-stage SHA-256 candidate.
3. The main thread independently recomputes the candidate and checks the challenge target.
4. A follow-on memory, PBKDF2 and modular-arithmetic workload is completed and independently checked.
5. The gate generates a fresh eight-character Base32 token and stores it with the 64-character proof in `sessionStorage`.
6. The browser navigates to `site.html?eg=XXXXXXXX`.
7. The destination checks the clearance protocol version, proof format, token alphabet and equality between the URL token and stored token.

The token alphabet is `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`. Eight Base32 characters provide 40 bits of random token space. This is a tab-scoped session identifier, not an account identity or a server-issued authentication credential.

## Challenge profiles

### Standard

The standard profile uses a 40-round chained SHA-256 search, a 16-bit leading-zero condition with a tail threshold of 60,000, an 80 MiB memory array, 2,500 memory-mixing rounds, 150,000 PBKDF2-HMAC-SHA-512 iterations and 180,000 modular squarings.

### CLI

The CLI profile uses 72 chained SHA-256 rounds and a 19-bit leading-zero condition. Its follow-on workload uses 128 MiB of memory, 4,096 memory-mixing rounds, 240,000 PBKDF2 iterations and 300,000 modular squarings.

### Shadowrealm

The Shadowrealm profile is selected by stronger automation/debugging indicators. It uses 72 chained SHA-256 rounds, a 19-bit leading-zero condition and a tail threshold of 2,184, followed by 128 MiB of memory, 122,880 memory-mixing rounds, 7,200,000 PBKDF2 iterations and 9,000,000 modular squarings.

These profiles are client-side friction mechanisms. Their duration varies with hardware, browser implementation and available resources.

## Honeypot workloads

The Administration and The Bodies stages share a dedicated Web Worker that performs chained SHA-256 hashing, bounded memory mixing and modular squaring.

| Stage | Default workload budget | Maximum workload budget |
| --- | ---: | ---: |
| Administration | 10 seconds | 30 seconds at Viewer Confidence score 100 |
| The Bodies | 30 seconds | 30 seconds |

The worker allows one instance per page, limits working memory to 16 MiB, yields to the event loop and stops when the page is left. The workload is finite; it does not attempt to freeze the browser or run indefinitely. A time budget does not guarantee a fixed number of calculations.

## Installation library

The 18 scripts in `installation/scripts/` provide reusable building blocks for configuration generation and validation, Base32 tokens, session storage, clearance checks, honeypot integration, worker workloads, CSP generation, crawler rules and installation checks.

The library uses built-in Node.js APIs and has no third-party package dependencies.

From the repository root, the following commands validate the checked-in configuration and library:

```sh
node installation/scripts/validate-config.js installation/config.json
node installation/scripts/self-test.js
node installation/scripts/verify-installation.js .
```

The configuration can be regenerated from the canonical defaults:

```sh
node installation/scripts/create-config.js --force
```

The `installation/config.json` file is a structured installation/reference configuration. Hosted pages embed their runtime settings in their own HTML and JavaScript and do not fetch this file at visitor runtime.

## GitHub Pages deployment

The repository is structured for GitHub Pages deployment from the `main` branch and repository root. Relative asset URLs allow the site to be published under a repository subpath.

The `robots.txt` rules request that compliant crawlers avoid the destination, decoy and worker paths. Robots directives are voluntary and do not provide access control.

## Security and privacy boundaries

The current deployment is a static GitHub Pages site. HTML, CSS, JavaScript, workers and images are public resources. Client-side JavaScript and browser storage can be modified, and the destination can be requested directly. The proof and token are not validated by a server.

Viewer Confidence is a heuristic. The report is held in memory on honeypot pages only; it is not transmitted or persisted. The Viewer Confidence implementation does not inspect `navigator.webdriver`. Honeypot pages do not request credentials or issue clearance.

The Bodies loads cat photographs from CATAAS. The image service receives those image requests and can observe their network origin.

For enforced access control, a server-side verifier or trusted reverse proxy is required. The server must validate submitted proof, apply rate limits, keep secrets off the client and issue a signed, expiring session credential.
