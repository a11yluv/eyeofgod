# Eye of God

Eye of God (EOG) is an experimental browser-verification gate for static websites. It combines browser-environment signals with a locally computed proof-of-work challenge. A successful challenge creates temporary, tab-scoped clearance before the destination introduction is displayed.

The public static site remains dependency-free at visitor runtime: a minimal monochrome gate, a plain-language project introduction, two isolated honeypot stages, reusable installation utilities and browser diagnostics. A separate Cloudflare Worker provides the server-side archive API and token-fingerprint store.

## Standalone install package

Windows users can run `installation/standalone/setup.bat` after installing Git for Windows (Git Bash). The batch launcher forwards to the same standalone installer used on Linux/macOS.

For the installer that adds EOG in front of an existing site, see [`installation/standalone/`](installation/standalone/README.md). It downloads the runtime, patches existing static HTML pages with reversible hooks, preserves their URLs/content, backs up changes, and supports uninstall. It also includes the gate, honeypots, eye assets, config, creator diagnostics and installer tests. The creator dashboard is published only with a server-side password file.

## Get it running

**Requirements:** a modern browser. Python 3 is only needed for the simple local preview below. The hosted pages do not need Node.js, npm or a build step.

```sh
git clone https://github.com/a11yluv/eyeofgod.git
cd eyeofgod
python3 -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000) in your browser. Use a local HTTP server rather than opening `index.html` as a `file://` URL: the gate uses Web Workers, which require an appropriate origin.

To publish with GitHub Pages, open **Settings → Pages**, choose **Deploy from a branch**, select **main** and **/(root)**, then save. The root HTML entry points and relative asset paths are already arranged for a repository-subpath deployment.

## Project components

| Component | Entry point | Purpose |
| --- | --- | --- |
| Verification gate | `index.html` | Runs browser assessment and proof-of-work. |
| Project introduction | `site.html` | Shows the destination after the session guard succeeds; includes live diagnostics and the support banner. |
| Support page | `support.html` | Shows the public GRAM receiving address and a copy control for voluntary direct-wallet donations. |
| Administration decoy | `admin.html` | Read-only operations-console honeypot with a bounded background workload. |
| The Bodies | `v2/admin.html` | Unstyled cat-image honeypot with a bounded background workload. |
| Viewer Confidence | `assets/js/decoys/viewer-confidence.js` | In-memory browser-signal assessment for honeypot pages. |
| EOG API | `cloudflare-worker/src/index.js` | Cloudflare Worker API for PGP-protected sensitive archives, compressed log archives and token-reuse fingerprints. |
| Installation library | `installation/scripts/` | Reusable configuration, token, clearance, integration and validation utilities. |
| Browser diagnostics | `tests/` | On-page checks for session, browser, document, navigation, security and resources. |
| Guides | `guides/` | Architecture, installation, configuration, honeypot and security documentation. |

## Repository layout

```text
.
├── .github/
│   ├── ISSUE_TEMPLATE/
│   └── workflows/
├── index.html
├── site.html
├── support.html
├── admin.html
├── v2/
│   └── admin.html
├── assets/
│   ├── images/
│   ├── css/
│   └── js/
│       ├── gate/
│       ├── site/
│       ├── decoys/
│       └── workers/
├── installation/
│   ├── config.json
│   └── scripts/
├── cloudflare-worker/
│   ├── client/
│   ├── migrations/
│   ├── src/
│   └── test/
├── guides/
└── tests/
```

The root HTML files preserve the public routes. Stylesheets, images, browser scripts and browser workers are grouped under `assets/`. The server-side Cloudflare Worker, D1 migration, OpenPGP/ZIP dependencies and build configuration live separately under `cloudflare-worker/`. GitHub issue forms, the pull-request template and automated checks live in `.github/`.

## Verification sequence

1. The gate inspects browser-environment signals and selects a challenge profile.
2. Web Workers search for a valid first-stage SHA-256 candidate.
3. The main thread independently recomputes the candidate and checks the challenge target.
4. EPoW runs its memory-mixing, PBKDF2-SHA-512 and Mersenne-521 workload in the proof worker. HTE checks the WASM memory, sub-math and modular operations against independent JavaScript known-answer vectors in both the page and worker; the gate independently verifies the first-stage hash and final proof digest. This is local consistency checking, not server attestation.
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

The 20 JavaScript files in `installation/scripts/` include 18 reusable utilities for configuration generation and validation, Base32 tokens, session storage, clearance checks, honeypot integration, worker workloads, CSP generation, crawler rules and installation checks, plus two EPoW/HTE integration self-tests.

The library uses built-in Node.js APIs and has no third-party package dependencies. From the repository root, run:

```sh
node installation/scripts/validate-config.js installation/config.json
node installation/scripts/self-test.js
node installation/scripts/verify-installation.js .
node --test installation/scripts/diagnostics-self-test.js
```

To regenerate the reference configuration from the canonical defaults:

```sh
node installation/scripts/create-config.js --force
```

`installation/config.json` is a structured installation/reference configuration. Hosted pages embed their runtime settings in their own HTML and JavaScript and do not fetch this file at visitor runtime.

## Project checks

GitHub Actions runs the project checks on pushes to `main`, pull requests and manual dispatches. It also builds the Cloudflare Worker separately, tests OpenPGP encryption/decryption and ZIP round-trips, and publishes a checksummed build bundle to the `eog-worker-build` branch for deployment.

For local maintenance, use Node.js 20 or later and run the three commands in the Installation library section. No `npm install` step is required.

## Documentation and contributing

Start at [the documentation index](guides/README.md). The server-side archive API and its client are documented in [the API integration guide](guides/api-reference.md). Contributions and local validation steps are described in [CONTRIBUTING.md](CONTRIBUTING.md). Security boundaries and responsible reporting are covered in [SECURITY.md](SECURITY.md) and [the security and privacy guide](guides/security-and-privacy.md).

## Security and privacy boundaries

The public gate and destination remain static GitHub Pages resources. Their current browser-side proof and clearance are not independently validated by the server, and the destination can still be requested directly. The separate Cloudflare EOG API now provides authenticated archive ingestion and token-fingerprint deduplication, but it is not yet the server-side verifier for the browser gate.

Viewer Confidence is a heuristic. The report is held in memory on honeypot pages only; it is not transmitted or persisted. The Viewer Confidence implementation does not inspect `navigator.webdriver`. Honeypot pages do not request credentials or issue clearance.

The Bodies loads cat photographs from CATAAS. The image service receives those image requests and can observe their network origin.

For enforced access control, a server-side verifier or trusted reverse proxy is still required. The server must validate submitted proof, apply rate limits, keep secrets off the client and issue a signed, expiring session credential. GitHub Pages does not expose raw web-server access logs to the Worker; full visitor/crawler/bot request logging will require routing those requests through a Cloudflare edge Worker or another server-side proxy. See [the storage architecture guide](guides/storage-architecture.md) for archive classification, PGP ownership and retention rules.

## License

Released under the [Unlicense](LICENSE).


## HTE and EPoW

The High Trust Engine (HTE) checks the browser's required arithmetic paths before proof work starts. It tests SHA-256, PBKDF2-HMAC-SHA-512, secure random generation, BigInt and memory operations, then loads the EPoW WebAssembly module in both the page and a dedicated worker. Known-answer checks compare WASM memory mixing, 32-bit sub-math and Mersenne-521 modular squaring with independent JavaScript results.

Egocentric Proof of Work (EPoW) uses the tested WASM kernel for bounded memory mixing and modular squaring. Browser-native WebCrypto performs SHA-256 and PBKDF2-SHA-512. The worker's performance sample measures hashing separately from module download and self-test setup so a slow first fetch does not masquerade as a slow CPU.

The C source is compiled with `assets/wasm/build.sh`; the build copies the same module into the standalone runtime. CI compiles the module before running known-answer tests and verifies both packaged copies. HTE can confirm local calculations are consistent, but code executing in an untrusted browser cannot prove to a remote server that every instruction was performed. Server-side proof validation is required for enforceable access control.
