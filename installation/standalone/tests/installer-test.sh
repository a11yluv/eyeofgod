#!/usr/bin/env bash
set -Eeuo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
TEMP="$(mktemp -d)"
trap 'rm -rf "$TEMP"' EXIT
SITE="$TEMP/site"
mkdir -p "$SITE/about"
printf '<!doctype html><html><head><title>Existing home</title></head><body><h1>My original homepage</h1></body></html>\n' > "$SITE/index.html"
printf '<!doctype html><html><head></head><body><p>Original article</p></body></html>\n' > "$SITE/about/index.htm"
printf '<!doctype html><html><head><title>External page</title></head><body><p>Outside document root</p></body></html>\n' > "$TEMP/external.html"
ln -s "$TEMP/external.html" "$SITE/external.html"
cp "$SITE/index.html" "$TEMP/original-index.html"
printf 'User-agent: *\nDisallow: /private/\n' > "$SITE/robots.txt"

if bash "$ROOT/install.sh" --package-dir "$ROOT" --site-root "$SITE" --base-path /safe/../outside --skip-creator-dashboard >/dev/null 2>&1; then
  echo "Installer accepted a parent-directory base path." >&2
  exit 1
fi
if bash "$ROOT/install.sh" --package-dir "$ROOT" --site-root "$SITE" --ref ../other --skip-creator-dashboard >/dev/null 2>&1; then
  echo "Installer accepted a parent-directory repository ref." >&2
  exit 1
fi
if bash "$ROOT/install.sh" --package-dir "$ROOT" --site-root "$SITE" --base-path /double//segment --skip-creator-dashboard >/dev/null 2>&1; then
  echo "Installer accepted an empty base-path segment." >&2
  exit 1
fi
printf 'user:hashed-password\n' > "$SITE/creator.htpasswd"
if bash "$ROOT/install.sh" --package-dir "$ROOT" --site-root "$SITE" --base-path /demo/nested --creator-auth-file "$SITE/creator.htpasswd" >/dev/null 2>&1; then
  echo "Installer accepted a creator password file inside the public document root." >&2
  exit 1
fi
test ! -e "$SITE/demo"
mkdir -p "$TEMP/outside-root"
ln -s "$TEMP/outside-root" "$SITE/linked"
if bash "$ROOT/install.sh" --package-dir "$ROOT" --site-root "$SITE" --base-path /linked --skip-creator-dashboard >/dev/null 2>&1; then
  echo "Installer followed a symbolic link in the base path." >&2
  exit 1
fi
test ! -e "$TEMP/outside-root/eyeofgod"
if bash "$ROOT/install.sh" --package-dir "$ROOT" --site-root "$SITE" --base-path /demo/nested --creator-auth-file "$TEMP/missing-auth" >/dev/null 2>&1; then
  echo "Installer accepted a missing creator auth file." >&2
  exit 1
fi
test ! -e "$SITE/demo"

bash "$ROOT/install.sh" --package-dir "$ROOT" --site-root "$SITE" --base-path /demo/nested --skip-creator-dashboard
test -f "$SITE/demo/nested/eyeofgod/gate.html"
test -f "$SITE/demo/nested/eyeofgod/config.json"
test -f "$SITE/.eog-backups/index.html.eog-original"
test -f "$SITE/.eog-backups/robots.txt.eog-original"
grep -q 'Disallow: /demo/nested/eyeofgod/admin.html' "$SITE/robots.txt"
grep -Fq 'Disallow: /*?eg=' "$SITE/robots.txt"
grep -q 'Allow: /demo/nested/eyeofgod/assets/' "$SITE/robots.txt"
grep -q 'Disallow: /private/' "$SITE/robots.txt"
! grep -q 'pow-worker.js' "$SITE/robots.txt"
grep -q 'href="/demo/nested/eyeofgod/protect.css?v=1"' "$SITE/index.html"
grep -q 'src="/demo/nested/eyeofgod/protect.js?v=1"' "$SITE/index.html"
grep -q 'href="/demo/nested/eyeofgod/admin.html"' "$SITE/about/index.htm"
grep -q 'My original homepage' "$SITE/index.html"
grep -q 'Outside document root' "$TEMP/external.html"
! grep -q 'EOG-INSTALL:' "$TEMP/external.html"

# A second install must not duplicate markers or replace the owner's config.
printf '{"ownerSetting":"keep-me"}\n' > "$SITE/demo/nested/eyeofgod/config.json"
bash "$ROOT/install.sh" --package-dir "$ROOT" --site-root "$SITE" --base-path /demo/nested --skip-creator-dashboard
test "$(grep -c 'EOG-INSTALL:HEAD:BEGIN' "$SITE/index.html")" -eq 1
grep -q 'keep-me' "$SITE/demo/nested/eyeofgod/config.json"

bash "$ROOT/install.sh" --package-dir "$ROOT" --site-root "$SITE" --base-path /demo/nested --uninstall
! grep -q 'EOG-INSTALL:' "$SITE/index.html"
! grep -q 'EOG-INSTALL:' "$SITE/about/index.htm"
grep -q 'My original homepage' "$SITE/index.html"
grep -q 'Original article' "$SITE/about/index.htm"
grep -q 'Outside document root' "$TEMP/external.html"
! grep -q 'EOG-INSTALL:' "$TEMP/external.html"
test ! -e "$SITE/demo/nested/eyeofgod"
test -f "$SITE/.eog-backups/index.html.eog-original"
! grep -q 'EOG-INSTALL:ROBOTS:' "$SITE/robots.txt"
grep -q 'Disallow: /private/' "$SITE/robots.txt"

# A CMS/server-rendered site can stage the runtime before adding shared template hooks.
CMS_SITE="$TEMP/cms"
mkdir -p "$CMS_SITE"
printf '<?php echo "dynamic site"; ?>\n' > "$CMS_SITE/index.php"
bash "$ROOT/install.sh" --package-dir "$ROOT" --site-root "$CMS_SITE" --base-path /portal --skip-creator-dashboard
test -f "$CMS_SITE/portal/eyeofgod/protect.js"
bash "$ROOT/install.sh" --package-dir "$ROOT" --site-root "$CMS_SITE" --base-path /portal --uninstall
test ! -e "$CMS_SITE/portal/eyeofgod"
test ! -e "$CMS_SITE/robots.txt"

echo "Standalone installer test passed (nested base path, symlink rejection, creator auth preflight, CMS staging, upgrade, and uninstall)."
