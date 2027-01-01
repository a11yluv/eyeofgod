# Eye of God — install protection on an existing site

**This is an installer, not a replacement website.** It places the EOG runtime in a small `/eyeofgod/` folder, then adds a reversible hook to your existing HTML pages. Visitors keep the same website, URLs, page names and content. When a tab has no valid EOG clearance, it is sent through the Eye of God gate and returned to the exact page it originally requested.

## Windows setup

Install [Git for Windows](https://git-scm.com/download/win), then open Command Prompt in the extracted standalone package and run:

```bat
setup.bat --site-root "C:\inetpub\wwwroot"
```

Or double-click `setup.bat` and enter the website document root and optional URL prefix when prompted. The batch launcher calls the same tested `install.sh` as Linux/macOS; it does not maintain a separate Windows-only install path. Git Bash is required. Run `setup.bat --help` to see the supported arguments.

## The easy install

Run this on the web host (SSH or the hosting provider's terminal). It downloads the runtime from this repository and installs it into your existing site:

```sh
curl -fsSL https://raw.githubusercontent.com/a11yluv/eyeofgod/main/installation/standalone/install.sh -o eog-install.sh
sudo bash eog-install.sh --site-root /var/www/example.com
```

Replace `/var/www/example.com` with your site's actual document root. The command requires `curl`, `tar`, `python3`, and write access to the site's document root.

For a site hosted under a URL prefix such as `https://example.com/docs/`, add the prefix:

```sh
sudo bash eog-install.sh --site-root /var/www/html --base-path /docs
```

The installer downloads EOG, places the runtime at `/eyeofgod/` (or `/docs/eyeofgod/`), backs up each page it changes, and adds the gate hook to every `.html` and `.htm` file it finds. It also adds a clearly marked EOG block to the existing `robots.txt`: decoy/creator routes and clearance-query variants are excluded, while runtime assets remain allowed. Uninstall removes only that marked block and preserves the site's other crawler rules. It skips the EOG runtime, backups, Git metadata, package directories and common dependency folders. It does not rename your `index.html`, replace your home page, or create a new destination website.

After installation, open your **normal existing site URL**. The first visit in a new tab should pass through EOG; after successful verification, the browser returns to that same page, including its path and query string.

## Creator-only diagnostics

The live dashboard is `/eyeofgod/creator/diagnostics.html` by default. With `--base-path /docs`, it is served at `/docs/eyeofgod/creator/diagnostics.html`. It is installed only when you supply a server-side password file. This prevents the installer from publishing a dashboard and merely hoping that nobody discovers its URL.

Create a password file outside the public document root:

```sh
sudo htpasswd -c /etc/eyeofgod-creator.htpasswd yourusername
```

Then install with that file:

```sh
sudo bash eog-install.sh --site-root /var/www/example.com --creator-auth-file /etc/eyeofgod-creator.htpasswd
```

On Apache, the installer writes a protected `.htaccess` file for the dashboard. Apache must allow authentication directives in that directory (`AllowOverride AuthConfig`, or an equivalent server configuration).

On Nginx, the installer writes `/eyeofgod/creator/nginx-location.conf` with the correct password-file path. Add that location block to the site's `server {}` block and reload Nginx. Nginx does not read `.htaccess`.

The dashboard checks the installed configuration, pages, assets, browser APIs and both actual Web Workers. Worker checks use a small handshake; they do **not** run proof-of-work or the decoy workload. The verification gate separately runs HTE known-answer checks for SHA-256, PBKDF2-SHA-512, WASM memory mixing, sub-math and Mersenne-521 arithmetic in both the page and proof worker before starting EPoW.

For static hosting (including GitHub Pages), there is no server-side folder authentication. The installer therefore does not install the creator dashboard unless you explicitly provide an authentication file, and a static host still cannot enforce it. Use an authenticated server route or a separate private diagnostics host.

## Existing CMS or server-rendered sites

The automatic installer edits `.html` and `.htm` files only. It deliberately does not recursively rewrite PHP, WordPress core, plugins, or application templates.

For WordPress or another server-rendered CMS, install the runtime folder, then add the following to the shared `<head>` template that appears on every public page. Change `/eyeofgod` to include your URL prefix when needed:

```html
<link rel="stylesheet" href="/eyeofgod/protect.css?v=1">
<script src="/eyeofgod/protect.js?v=1"></script>
```

Add the canary links just inside the shared `<body>` opening tag:

```html
<nav class="eog-canary" aria-hidden="true">
  <a href="/eyeofgod/admin.html">Administration</a>
  <a href="/eyeofgod/v2/admin.html">The Bodies</a>
</nav>
```

The script must be early in `<head>` so the browser hides the page before it is displayed. If your Content Security Policy blocks same-origin scripts or styles, allow the `/eyeofgod/` paths in the applicable policy. The effective response-header `script-src` directive must also include `'wasm-unsafe-eval'` so the gate can compile its WebAssembly proof kernel. This narrowly permits WebAssembly compilation; it does not enable general JavaScript string evaluation.

## Configure

Edit `/eyeofgod/config.json` on the host, or `/docs/eyeofgod/config.json` when installed with `--base-path /docs`. The installer preserves your existing config on upgrades. It controls:

- Adaptive or fixed proof profiles (`phone`, `standard`, `cli`, `shadowrealm`).
- Northstar and THE BODIES honeypots, route names, images and workloads.
- Bounded decoy workload limits.
- Creator diagnostics metadata.

The adaptive gate checks whether the browser is a phone. It cross-checks mobile User-Agent or browser device-hint claims against touch points, a coarse pointer and phone-sized screen measurements. A mobile User-Agent by itself is never enough: missing or conflicting signals are flagged as a likely mobile spoof and do not receive the phone shortcut.

A consistently detected phone receives the lower-cost `phone` profile: one worker, a shorter hash chain, a 12-bit proof target, 12 MiB of working memory and smaller follow-up calculations. Other visitors use `standard`; suspicious browser automation signals still use the existing elevated profiles. These checks are browser-side heuristics, not proof of device identity: sophisticated device emulation can reproduce several signals, so do not use them as server-side authorization.

The default standard profile is the normal non-phone visitor path. The higher profiles can consume substantially more CPU and memory; don't increase them casually.

## Upgrade and remove

Run the install command again to update EOG. The installer preserves your custom `config.json` and does not duplicate page hooks.

To uninstall a default root installation:

```sh
sudo bash eog-install.sh --site-root /var/www/example.com --uninstall
```

When the install used a URL prefix, pass the same prefix again so the installer removes the matching on-disk directory. For example, for an installation made with `--base-path /docs`:

```sh
sudo bash eog-install.sh --site-root /var/www/example.com --base-path /docs --uninstall
```

This removes the EOG markers from the HTML pages and deletes the managed `<base-path>/eyeofgod/` runtime. Original page backups remain under `.eog-backups/`; the uninstaller does not overwrite later edits to your pages. Any creator password file you created is left in place.

## What the installer can and cannot enforce

This package is a browser-side gate. On a static host, the original HTML response is already delivered to the browser; EOG hides the rendered page and redirects through the gate, but it cannot prevent someone from fetching source files or bypassing JavaScript. It is bot friction, not server-side authorization.

For genuinely private content or enforced access control, validate clearance on the server/reverse proxy before serving protected pages and assets. Don't treat a client-side session value as an authorization credential.

The normal site page is not moved or replaced. EOG sits in front of it.

## HTE and EPoW runtime

The standalone runtime includes `assets/wasm/epow-kernel.wasm`. HTE (High Trust Engine) checks the module's memory-mixing and Mersenne-521 modular arithmetic against JavaScript known-answer calculations in both the page and proof worker. EPoW (Egocentric Proof of Work) uses WebAssembly for the full memory-mixing and modular-squaring stages, with WebCrypto retained for SHA-256 and PBKDF2. The installer carries the same WASM binary as the hosted gate. The system check includes known-answer tests for both SHA-256 and PBKDF2-SHA-512, checks the WASM module on the page and inside a worker, and gives the worker up to ten seconds to complete its bounded self-test. A worker failure reports a diagnostic reason instead of silently collapsing every failure into a generic result. The WASM workload governor measures hashing separately from the first module fetch. These checks confirm local calculation consistency; they do not attest that an untrusted visitor executed every instruction or replace server-side proof validation.
