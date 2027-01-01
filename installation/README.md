# Eye of God installation library

> **Existing-site installer:** see [`standalone/README.md`](standalone/README.md) for the shell installer that downloads EOG and puts the gate in front of an existing site's HTML pages without replacing the site's own destination page. This library remains available for custom integrations.

The installation library contains **18 JavaScript utilities** with no third-party package dependencies. Two additional integration test scripts, `epow-self-test.js` and `system-check-self-test.js`, verify the WebAssembly kernel and browser/worker system-check path. It combines Node.js configuration and validation tools with browser and Web Worker integration modules.

## Configuration and protocol utilities

| Script | Function |
| --- | --- |
| `config-defaults.js` | Canonical default EOG configuration. |
| `create-config.js` | Generates `installation/config.json` from the defaults. |
| `validate-config.js` | Validates protocol versions, token format, workload caps and restrictions. |
| `generate-token.js` | Generates an eight-character Base32 token using Node's cryptographic random source. |
| `validate-token.js` | Validates the Base32 token format. |
| `session-store.js` | Provides guarded browser session-storage operations. |
| `clearance-guard.js` | Checks clearance version, proof format and URL/session token equality. |
| `clearance-issue.js` | Creates a clearance object after proof verification. |

## Page and honeypot integration

| Script | Function |
| --- | --- |
| `mount-honeypot-links.js` | Adds visually hidden links for configured honeypot routes. |
| `render-honeypot.js` | Writes an Administration or The Bodies page starter. |
| `decoy-workload.js` | Starts and manages a bounded decoy Worker. |
| `decoy-worker.js` | Performs chained hashing, memory mixing and modular arithmetic. |
| `viewer-confidence.js` | Collects browser capability and automation-signal clues without inspecting `navigator.webdriver`. |

## Publishing and maintenance utilities

| Script | Function |
| --- | --- |
| `robots-builder.js` | Adds crawler disallow rules without duplicating existing entries. |
| `csp-builder.js` | Builds a baseline Content Security Policy with optional font and cat-image sources. |
| `install-layout.js` | Creates the recommended directory structure. |
| `verify-installation.js` | Checks expected runtime files and validates the installation configuration. |
| `self-test.js` | Runs tests for tokens, clearances, configuration, robots and CSP helpers. |

## Commands

Run from the repository root:

```sh
node installation/scripts/validate-config.js installation/config.json
node installation/scripts/self-test.js
node installation/scripts/verify-installation.js .
```

Configuration generation:

```sh
node installation/scripts/create-config.js --force
```

The library scripts are integration utilities, not a complete deployment pipeline. Generated documents, CSP policies and route configuration require review before publication.

The hosted GitHub Pages implementation embeds its runtime settings in the relevant page scripts. It does not load `installation/config.json` at visitor runtime. The crawler-rule helper preserves existing user-agent groups, leaves CSS/JavaScript/worker assets crawlable, and excludes decoy routes and clearance-query URL variants. Run `node --test installation/scripts/diagnostics-self-test.js` for the 100+ diagnostics contract suite. The standalone installer applies the same policy in a reversible marked block within the target site's `robots.txt`.
