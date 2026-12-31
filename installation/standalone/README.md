# Eye of God — standalone installation

A complete, self-contained copy of Eye of God for installing on another website. Copy the **contents of this folder** into your website document root (or a dedicated subfolder). No npm packages, build step, bundler, or external JavaScript library is required.

> **Important security boundary:** this package runs the same browser-side gate and proof-of-work used by the EOG Pages project. Browser-side checks are friction, not enforced access control. A visitor can edit client JavaScript/session storage or request static destination files directly. To protect private content, validate clearance on your server or put the destination behind server authentication. The included creator diagnostics are separately protected by your web server's HTTP Basic Authentication configuration.

## 1. Install

1. Upload everything in this folder to the directory where you want the gate to live.
2. Keep the directory structure exactly as shipped. In particular, keep `assets/`, `admin.html`, and `v2/admin.html` beside `index.html`.
3. Edit `config.json` (see the settings below).
4. Serve the files over HTTPS. Web Workers and Web Crypto require a secure context (localhost is also suitable for development).
5. Open `index.html` in a browser. The default destination is `site.html`, a standalone copy of the EOG introduction. Replace it with your own content, or change `gate.afterVerification` in `config.json` to point to an existing page. `protected-content.html` is included as an optional sample destination.

For a subfolder install such as `https://example.com/eog/`, upload the folder contents to `/eog/`, then set `gate.afterVerification` to the intended site path (for example `/members/`).

## 2. Configure

The included `config.json` is a working starting configuration. The gate reads it at runtime.

| Setting | Purpose |
| --- | --- |
| `project.name` / `project.tagline` | Display name and short caption. |
| `gate.profileMode` | `adaptive` (normal signal-based EOG behaviour) or `fixed` (always use the selected profile). |
| `gate.profile` | `standard`, `cli`, or `shadowrealm`; used when profile mode is fixed. |
| `gate.successPage` | Same-origin page that checks the session after the proof succeeds. Keep this as `verified.html` unless you build an equivalent guard page. |
| `gate.afterVerification` | Same-site path opened by the Continue button after session validation (defaults to `site.html`). |
| `gate.profiles` | Proof-of-work settings for each profile. Keep the standard profile as the default. |
| `honeypots.enabled` | Master switch for the decoy routes. |
| `honeypots.rootAdmin` | Northstar decoy route and workload thresholds. |
| `honeypots.bodies` | THE BODIES route, image endpoint and workload duration. |
| `decoyWorkload` | Hard workload caps. The worker enforces its own limits even if config values are raised. |
| `diagnostics` | Owner-only test route metadata. Actual privacy is enforced by web-server authentication, not this JSON setting. |

Avoid increasing the work profiles casually. `standard` is the default; the other profiles can use substantially more CPU and memory.

## 3. Protect the creator diagnostics

The live browser test dashboard is at `creator/diagnostics.html`. It tests the installed site's configuration, local assets, page routes, Web Crypto, session storage, and both worker runtimes. The worker tests use a lightweight handshake; they do **not** run proof-of-work or a decoy workload.

The `creator/` directory includes an Apache `.htaccess` example and an Nginx location example. Configure one of them before deploying the package:

### Apache

1. Create a password file **outside** the public document root, for example `/etc/eyeofgod/creator.htpasswd`.
2. Create the owner account with `htpasswd -c /etc/eyeofgod/creator.htpasswd yourusername`.
3. Edit `creator/.htaccess` so `AuthUserFile` points to that exact absolute path.
4. Ensure Apache permits authentication directives in that directory (`AllowOverride AuthConfig` or an equivalent server config).
5. Open `/creator/diagnostics.html`. The browser should request credentials.

### Nginx

1. Create an `htpasswd` file outside the public document root, for example `/etc/nginx/eog-creator.htpasswd`.
2. Add an account with `htpasswd -c /etc/nginx/eog-creator.htpasswd yourusername`.
3. Copy the contents of `creator/nginx-location.conf.example` into the relevant `server` block and update the password-file path.
4. Reload Nginx and open `/creator/diagnostics.html`. The browser should request credentials.

**Verify the protection:** an unauthenticated private/incognito request to `/creator/diagnostics.html` must receive HTTP `401` (or your host's equivalent login challenge). If it loads without asking for credentials, the folder is not protected. Do not rely on the page being unlinked or visually hidden.

GitHub Pages does not process `.htaccess` or Nginx configuration and cannot provide a private creator-only folder. For GitHub Pages, do not publish the `creator/` directory; use a host with access control or a separate authenticated diagnostics origin.

## 4. What is included

- Eye verification page, layered eye images, browser assessment and proof-of-work.
- Proof worker with a non-computational diagnostics handshake.
- Standalone EOG introduction page, clearance/session validation page, and sample destination.
- Northstar and THE BODIES decoy/honeypot pages.
- Viewer Confidence browser heuristic and bounded, cancellable decoy workload.
- Configurable `config.json`, crawler canary links and `robots.txt`.
- Creator-only diagnostics dashboard plus server authentication examples.
- Dependency-free Node package verifier and browser-based live checks.

## 5. Verify before publishing

From this directory, run:

```sh
node tests/verify-package.mjs
```

The check validates the configuration, required assets, local HTML references and JavaScript syntax. After uploading, use the authenticated creator dashboard to test the actual hosted copy.

## 6. Privacy and operational notes

- The gate uses browser signals and local proof-of-work. It does not establish a visitor's identity.
- Clearance is stored in `sessionStorage` for the current tab.
- Honeypot workload is bounded, yields to the event loop and is cancelled when the page is left.
- The BODIES page requests images from CATAAS when enabled. That third party receives the image request and ordinary network metadata; set `honeypots.bodies.imageEndpoint` to your own endpoint or disable that route if you do not want the external request.
- Viewer Confidence is a heuristic, not a verified human/bot verdict. It is not sent to a server by this package.
- `robots.txt` is a voluntary crawler instruction, not an access-control mechanism.
- Keep the EOG destination behind your own server-side authorization if its contents are private.
