# Eye of God

Minimal black-and-white verification screen. The eye keeps the two supplied PNG layers unchanged: `eye-base.png` and `eye-pupil.png`. The visible UI stays limited to the eye, progress bar, and kH/s readout.

## Challenge work

- `index.html` runs the challenge and tracks browser interaction signals without collecting key values or pointer coordinates.
- `pow-worker.js` searches for a nonce whose final digest has four leading zero hexadecimal characters. Each candidate is a 36-round sequential SHA-256 chain, and the readout counts completed chains per second (not raw SHA-256 calls). At about 4.0 kH/s, the expected nonce search is roughly 16 seconds; actual time varies by device and chance.
- After finding a nonce, the worker runs an additional memory-mixing stage over 64 MiB, PBKDF2-HMAC-SHA-512 (120,000 iterations), and 150,000 sequential modular squarings.
- `site.html` is the page shown after the check. Edit its body to add your site.

## Browser interaction assessment

After the check, `sessionStorage["eyeofgod.assessment.v1"]` contains a small heuristic assessment. The destination page can read it as `window.eyeOfGodAssessment`. It includes an `automationRisk` score from 0 to 100, a signal-quality label, observed input counts, and flags such as WebDriver/headless indicators.

This is **not** a human/AI identity test and the score is **not a probability**. Browser automation can imitate trusted input, browser signals can be spoofed, and legitimate people may produce few interaction events. Treat it only as a weak risk signal, never as proof that a visitor is human or a bot.

## Publish with GitHub Pages

Open **Settings → Pages**, choose **Deploy from a branch**, select `main` and `/(root)`, then save. Edit `site.html` to change the page shown after the check.

## Security boundary

This root-folder GitHub Pages build is client-side only. The challenge, score, and session storage can all be bypassed or forged by a visitor, and every file (including `site.html`) remains directly fetchable. The browser does not send the nonce to a server for verification and the session is not cryptographically signed. This cannot protect private content or enforce access control.

For real enforcement, put the site behind a server-side verifier or reverse proxy. It must issue a fresh challenge, independently validate the submitted nonce/work, score bot signals server-side, and issue a signed, expiring session cookie. A service such as Anubis does this server-side; GitHub Pages alone does not.
