# Creator diagnostics access

This directory is intentionally not linked from the public gate. The dashboard is `diagnostics.html`.

Protect the entire `creator/` directory at the web-server layer before publishing:

- Apache: configure `.htaccess` with a valid absolute `AuthUserFile` path, and ensure `AllowOverride AuthConfig` (or equivalent) is enabled.
- Nginx: use `nginx-location.conf.example` in the site's server block and point it to an `htpasswd` file outside the document root.

Use HTTPS. Verify in a private/incognito browser that an unauthenticated request receives HTTP 401 before assuming this page is private. A static HTML/JavaScript check cannot identify its creator, and GitHub Pages does not enforce either server configuration format.

The tests inspect actual hosted files and execute lightweight worker self-tests. They do not perform expensive proof-of-work, persist visitor data, or send a viewer profile to a server.
