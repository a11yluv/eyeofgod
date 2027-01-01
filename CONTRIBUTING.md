# Contributing

Thanks for taking an interest in Eye of God. Small, focused contributions are easiest to review and safest to integrate.

## Before changing code

- Read the [project overview](README.md), [architecture guide](guides/architecture.md) and [security boundaries](SECURITY.md).
- Keep the static-hosting model and existing public paths in mind. GitHub Pages serves this repository from its root, and asset references must continue to work from a repository subpath.
- Keep browser runtime changes dependency-free unless a dependency is clearly justified.
- Update the relevant guide when changing protocol versions, configuration fields, workload limits, routes or installation behaviour.

## Run the project locally

Use a local HTTP server so Web Workers run under an HTTP origin:

```sh
python3 -m http.server 8000
```

Then open [http://localhost:8000](http://localhost:8000). Avoid opening the pages directly through `file://`.

## Run the checks

Use Node.js 22 for the Cloudflare Worker package and Node.js 20 or later for the dependency-free installation library. From the repository root:

```sh
node installation/scripts/validate-config.js installation/config.json
node installation/scripts/self-test.js
node installation/scripts/verify-installation.js .
```

GitHub Actions also checks the syntax of tracked JavaScript files, runs the installation checks, uses `npm ci` from the Worker lockfile, audits dependencies, and runs the Worker/API-client tests. The installation library itself has no third-party dependencies.

## Runtime and safety expectations

Please preserve the project's documented boundaries:

- Keep honeypot workloads finite, cancellable and bounded to the documented 30-second / 16 MiB maximum and one worker per page.
- Do not add credential collection, request-IP collection, hidden transmission or persistent storage of Viewer Confidence data.
- Do not treat browser signals, a successful proof or a client-side token as proof of identity.
- Do not describe the GitHub Pages implementation as server-enforced access control.
- Keep the existing gate worker path and session hand-off in sync if either side changes.

## Pull requests

A useful pull request explains the problem, the chosen change and any trade-offs. Include the commands you ran and, for browser-facing changes, the browsers or devices you checked. Keep unrelated cleanup out of focused fixes.

Do not include passwords, tokens, private visitor data or other secrets in issues or pull requests. For a suspected vulnerability, follow [SECURITY.md](SECURITY.md) rather than publishing exploit details in an issue.
