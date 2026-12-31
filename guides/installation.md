# Installation

## Publish the project

1. Open the repository settings on GitHub.
2. Open **Pages**.
3. Choose **Deploy from a branch**.
4. Select `main` and `/(root)`.
5. Save and wait for GitHub Pages to publish the branch.

The HTML entry points remain at the repository root. All supporting assets are referenced with relative paths, so publishing under a repository subpath is supported.

## Check the installation library

The library uses built-in Node.js modules only. From the repository root:

```sh
node installation/scripts/validate-config.js installation/config.json
node installation/scripts/self-test.js
node installation/scripts/verify-installation.js .
```

To regenerate the configuration file from the defaults:

```sh
node installation/scripts/create-config.js --force
```

To create the standard directory tree in another project folder:

```sh
node installation/scripts/install-layout.js ./my-site
```

## Runtime versus installer configuration

`installation/config.json` is an editable installer/reference configuration. The hosted pages do not fetch it. This is intentional: a static page cannot write files or generate server-side configuration at request time. Runtime budgets and paths are embedded in the relevant page scripts so each stage works independently.
