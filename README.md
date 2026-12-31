# Eye of God

Minimal black-and-white pixel-art verification screen. The eye uses the supplied eye and pupil images without changing their design; the page keeps the single progress bar and kH/s readout.

## Files
- `index.html` — verification screen and eye movement.
- `pow-worker.js` — browser worker for the CPU, memory-mixing, PBKDF2, and sequential-work stages.
- `eye-base.png` and `eye-pupil.png` — the two supplied 512×512 eye layers.
- `site.html` — page shown after the preview check.

## Publish with GitHub Pages
Open **Settings → Pages**, choose **Deploy from a branch**, select `main` and `/(root)`, then save. Edit `site.html` to change the page shown after the check.

## Security boundary
This root-folder version is a client-side preview. GitHub Pages is static hosting, so browser JavaScript and session storage can be bypassed and all files remain directly fetchable. It is not a security boundary for confidential content. Put protected content behind a server-side verifier/reverse proxy before using it to control access.
