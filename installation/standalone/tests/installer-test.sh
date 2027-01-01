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

if bash "$ROOT/install.sh" --package-dir "$ROOT" --site-root "$SITE" --base-path /safe/../outside --skip-creator-dashboard >/dev/null 2>&1; then
  echo "Installer accepted a parent-directory base path." >&2
  exit 1
fi
if bash "$ROOT/install.sh" --package-dir "$ROOT" --site-root "$SITE" --ref ../other --skip-creator-dashboard >/dev/null 2>&1; then
  echo "Installer accepted a parent-directory repository ref." >&2
  exit 1
fi

bash "$ROOT/install.sh" --package-dir "$ROOT" --site-root "$SITE" --base-path /demo --skip-creator-dashboard
test -f "$SITE/eyeofgod/gate.html"
test -f "$SITE/eyeofgod/config.json"
test -f "$SITE/.eog-backups/index.html.eog-original"
grep -q 'href="/demo/eyeofgod/protect.css?v=1"' "$SITE/index.html"
grep -q 'src="/demo/eyeofgod/protect.js?v=1"' "$SITE/index.html"
grep -q 'href="/demo/eyeofgod/admin.html"' "$SITE/about/index.htm"
grep -q 'My original homepage' "$SITE/index.html"
grep -q 'Outside document root' "$TEMP/external.html"
! grep -q 'EOG-INSTALL:' "$TEMP/external.html"

# A second install must not duplicate markers or replace the owner's config.
printf '{"ownerSetting":"keep-me"}\n' > "$SITE/eyeofgod/config.json"
bash "$ROOT/install.sh" --package-dir "$ROOT" --site-root "$SITE" --base-path /demo --skip-creator-dashboard
test "$(grep -c 'EOG-INSTALL:HEAD:BEGIN' "$SITE/index.html")" -eq 1
grep -q 'keep-me' "$SITE/eyeofgod/config.json"

bash "$ROOT/install.sh" --package-dir "$ROOT" --site-root "$SITE" --base-path /demo --uninstall
! grep -q 'EOG-INSTALL:' "$SITE/index.html"
! grep -q 'EOG-INSTALL:' "$SITE/about/index.htm"
grep -q 'My original homepage' "$SITE/index.html"
grep -q 'Original article' "$SITE/about/index.htm"
grep -q 'Outside document root' "$TEMP/external.html"
! grep -q 'EOG-INSTALL:' "$TEMP/external.html"
test ! -e "$SITE/eyeofgod"
test -f "$SITE/.eog-backups/index.html.eog-original"

echo "Standalone installer test passed (install, idempotent upgrade, backup, and uninstall)."
