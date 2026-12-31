# Eye of God installation library

This folder contains **18 standalone JavaScript utilities**. It has no npm dependencies and is divided between Node.js installation helpers and browser/Worker modules.

## Configuration and protocol

- `config-defaults.js` — canonical default EOG configuration.
- `create-config.js` — writes `installation/config.json` from the defaults.
- `validate-config.js` — validates protocol versions, token settings, workload caps and restrictions.
- `generate-token.js` — generates an eight-character Base32 token using Node's cryptographic random source.
- `validate-token.js` — checks the Base32 token format.
- `session-store.js` — safe wrapper around browser session storage.
- `clearance-guard.js` — verifies version, proof format and URL/session token equality.
- `clearance-issue.js` — creates a clearance object after a proof has been independently verified.

## Page integration

- `mount-honeypot-links.js` — adds visually hidden links for configured honeypot routes.
- `render-honeypot.js` — writes a minimal admin or Bodies page starter.
- `decoy-workload.js` — starts and manages a bounded decoy Worker.
- `decoy-worker.js` — Worker implementation for hashing, memory mixing and modular arithmetic.
- `viewer-confidence.js` — browser-side capability and automation-signal probe; it does not read `navigator.webdriver`.

## Publishing and maintenance

- `robots-builder.js` — adds disallow rules without duplicating existing ones.
- `csp-builder.js` — builds a baseline Content Security Policy with optional font and cat-image sources.
- `install-layout.js` — creates the recommended directory tree in another project.
- `verify-installation.js` — checks for the expected runtime files and validates the configuration.
- `self-test.js` — runs basic tests for tokens, clearances, configuration, robots and CSP helpers.

## Commands

Run from the repository root:

```sh
node installation/scripts/create-config.js --force
node installation/scripts/validate-config.js installation/config.json
node installation/scripts/self-test.js
node installation/scripts/verify-installation.js .
```

The scripts are building blocks, not an automatic deployment system. Review generated pages and policies before publishing them.

The live GitHub Pages implementation keeps its runtime configuration inside its page scripts. It does not load this directory's `config.json` at visitor runtime.
