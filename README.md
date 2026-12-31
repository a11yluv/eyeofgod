# eyeofgod

Minimal GitHub Pages gate: black background, the two eye PNG layers, one progress bar, and kH/s. The post-check page is `site.html`.

## Publish
In GitHub **Settings → Pages**, select **Deploy from a branch**, choose the default branch, and select `/(root)`. Edit `site.html` to change the page shown after the check.

## Session
The proof is stored in `sessionStorage`. It survives reloads in the same tab and normally clears when that tab/window is closed.

## Security
GitHub Pages is static hosting. It cannot run a reverse proxy, keep an HMAC secret, validate work independently, or issue an HttpOnly cookie. This is a client-side gate only: the check and token can be bypassed, and all files remain publicly fetchable. Use a separately hosted server-side verifier/reverse proxy if the content must actually be protected.