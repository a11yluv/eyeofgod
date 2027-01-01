# Creator diagnostics

The browser diagnostics dashboard must be protected by the web server, not by a hidden URL or front-end password.

The installer publishes this directory only when you pass `--creator-auth-file /absolute/path/to/htpasswd`. Apache protection is written to `.htaccess`. For Nginx, add the generated `nginx-location.conf` block to the site's `server {}` configuration and reload Nginx.

The dashboard runs more than 130 checks across installed assets, configuration, route responses, browser capabilities, CSP and robots policy. Its results can be filtered, exported to CSV, and inspected in the timestamped console. Worker checks are lightweight handshakes, not proof-of-work or decoy workloads. GitHub Pages and other static hosts cannot enforce private-folder authentication; do not publish this directory on those hosts.
