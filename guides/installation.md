# Installation and deployment

## GitHub Pages

The repository is structured for deployment through GitHub Pages from the `main` branch and repository root.

The publishing configuration is:

- Source: **Deploy from a branch**
- Branch: `main`
- Folder: `/(root)`

The root HTML entry points remain in place. Supporting assets use relative paths and are organised under `assets/`, allowing the project to be published at a repository subpath.

## Installation-library requirements

The installation utilities use built-in Node.js modules and require no third-party packages. Commands are executed from the repository root.

Validate the checked-in configuration:

```sh
node installation/scripts/validate-config.js installation/config.json
```

Run the library self-tests:

```sh
node installation/scripts/self-test.js
```

Check the expected runtime files and configuration:

```sh
node installation/scripts/verify-installation.js .
```

Regenerate the configuration from the canonical defaults:

```sh
node installation/scripts/create-config.js --force
```

Generate the standard directory layout in another project directory:

```sh
node installation/scripts/install-layout.js ./my-site
```

## Runtime and installer configuration

`installation/config.json` is an editable installer/reference configuration. Hosted pages do not fetch it. Runtime paths, challenge parameters and workload budgets are embedded in the relevant page scripts so the public pages can operate independently on static hosting.

The installation scripts are reusable building blocks rather than an automatic deployment pipeline. Generated pages and policies require review before publication.
