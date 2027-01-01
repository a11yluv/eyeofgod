#!/usr/bin/env bash
set -Eeuo pipefail

REPO="a11yluv/eyeofgod"
REF="main"
SITE_ROOT=""
BASE_PATH="/"
PACKAGE_DIR=""
CREATOR_AUTH_FILE=""
SKIP_CREATOR=0
UNINSTALL=0
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"

usage() {
  cat <<'HELP'
Eye of God site installer

Install EOG on an existing static HTML website:
  sudo ./install.sh --site-root /var/www/example.com

Install into a site published below a URL prefix:
  sudo ./install.sh --site-root /var/www/html --base-path /docs

Install the private creator dashboard (Apache .htaccess / Nginx snippet):
  sudo ./install.sh --site-root /var/www/html --creator-auth-file /etc/eyeofgod/creator.htpasswd

Run the script directly on the web host. It downloads the complete EOG runtime
from GitHub, backs up changed pages, and inserts a reversible hook into every
.html/.htm page it finds. Existing page names and content are preserved.

Options:
  --site-root PATH          Existing website document root (required)
  --base-path PATH          Public URL prefix for this website (default: /)
  --creator-auth-file PATH  Existing htpasswd file, stored outside the web root
  --skip-creator-dashboard  Do not install creator-only browser diagnostics
  --ref REF                 Git branch/tag to download (default: main)
  --package-dir PATH        Use a local standalone package instead of downloading
  --uninstall               Remove EOG hooks and its managed runtime
  -h, --help                Show this help
HELP
}

while (($#)); do
  case "$1" in
    --site-root) SITE_ROOT="${2:?Missing value for --site-root}"; shift 2 ;;
    --base-path) BASE_PATH="${2:?Missing value for --base-path}"; shift 2 ;;
    --creator-auth-file) CREATOR_AUTH_FILE="${2:?Missing value for --creator-auth-file}"; shift 2 ;;
    --skip-creator-dashboard) SKIP_CREATOR=1; shift ;;
    --ref) REF="${2:?Missing value for --ref}"; shift 2 ;;
    --package-dir) PACKAGE_DIR="${2:?Missing value for --package-dir}"; shift 2 ;;
    --uninstall) UNINSTALL=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done

if [[ -z "$SITE_ROOT" ]]; then
  echo "ERROR: --site-root is required." >&2
  usage >&2
  exit 2
fi
SITE_ROOT="$(cd -- "$SITE_ROOT" 2>/dev/null && pwd)" || {
  echo "ERROR: site root does not exist: $SITE_ROOT" >&2
  exit 2
}
if [[ ! -d "$SITE_ROOT" || ! -w "$SITE_ROOT" ]]; then
  echo "ERROR: site root must be a writable directory: $SITE_ROOT" >&2
  exit 2
fi
if [[ ! "$BASE_PATH" =~ ^/[A-Za-z0-9._~/-]*$ ]]; then
  echo "ERROR: --base-path must be an absolute URL path containing only letters, numbers, / . _ ~ -." >&2
  exit 2
fi
if [[ "$BASE_PATH" =~ (^|/)\.\.?(/|$) ]]; then
  echo "ERROR: --base-path must not contain . or .. path segments." >&2
  exit 2
fi
if [[ "$BASE_PATH" == *"//"* ]]; then
  echo "ERROR: --base-path must not contain empty path segments." >&2
  exit 2
fi
if [[ "$BASE_PATH" != "/" ]]; then BASE_PATH="${BASE_PATH%/}"; fi
if [[ "$REF" =~ [^A-Za-z0-9._/-] ]]; then
  echo "ERROR: --ref contains unsupported characters." >&2
  exit 2
fi
if [[ "$REF" =~ (^|/)\.\.?(/|$) ]]; then
  echo "ERROR: --ref must not contain . or .. path segments." >&2
  exit 2
fi

BASE_RELATIVE="${BASE_PATH#/}"
EOG_PARENT="$SITE_ROOT"
if [[ -n "$BASE_RELATIVE" ]]; then
  IFS='/' read -r -a BASE_SEGMENTS <<< "$BASE_RELATIVE"
  for segment in "${BASE_SEGMENTS[@]}"; do
    EOG_PARENT="$EOG_PARENT/$segment"
    if [[ -L "$EOG_PARENT" ]]; then
      echo "ERROR: --base-path must not traverse a symbolic link: $EOG_PARENT" >&2
      exit 2
    fi
  done
fi
EOG_DIR="$EOG_PARENT/eyeofgod"
if [[ -L "$EOG_DIR" ]]; then
  echo "ERROR: refusing to install through a symbolic link: $EOG_DIR" >&2
  exit 2
fi
BACKUP_DIR="$SITE_ROOT/.eog-backups"
EOG_URL="${BASE_PATH%/}/eyeofgod"
if [[ "$BASE_PATH" == "/" ]]; then EOG_URL="/eyeofgod"; fi

if ((UNINSTALL)); then
  if [[ ! -f "$EOG_DIR/.eog-managed" ]]; then
    echo "No managed Eye of God installation found at $EOG_DIR."
    exit 0
  fi
  python3 - "$SITE_ROOT" "$BACKUP_DIR" "$EOG_URL" "$BASE_PATH" uninstall <<'PY'
import os, re, sys
root, backup, eog_url, base_path, mode = sys.argv[1:]
ignored = {".git", ".eog-backups", "eyeofgod", "node_modules", "vendor", "bower_components"}
head_pattern = re.compile(r"\s*<!-- EOG-INSTALL:HEAD:BEGIN -->.*?<!-- EOG-INSTALL:HEAD:END -->", re.I | re.S)
body_pattern = re.compile(r"\s*<!-- EOG-INSTALL:BODY:BEGIN -->.*?<!-- EOG-INSTALL:BODY:END -->", re.I | re.S)
changed = 0
for current, dirs, files in os.walk(root, followlinks=False):
    dirs[:] = [d for d in dirs if d not in ignored and not os.path.islink(os.path.join(current,d))]
    for name in files:
        if not name.lower().endswith((".html", ".htm")): continue
        path = os.path.join(current, name)
        if os.path.islink(path):
            continue
        try:
            original = open(path, encoding="utf-8").read()
        except (UnicodeDecodeError, OSError):
            continue
        updated = head_pattern.sub("", original)
        updated = body_pattern.sub("", updated)
        if updated != original:
            with open(path, "w", encoding="utf-8", newline="") as handle: handle.write(updated)
            changed += 1

# Remove only the EOG-owned robots block. Preserve the owner's directives.
robots_path = os.path.join(root, "robots.txt")
robots_created_marker = os.path.join(backup, "robots.txt.eog-created")
robots_begin = "# EOG-INSTALL:ROBOTS:BEGIN"
robots_end = "# EOG-INSTALL:ROBOTS:END"
robots_pattern = re.compile(re.escape(robots_begin) + r".*?" + re.escape(robots_end), re.I | re.S)
if os.path.isfile(robots_path) and not os.path.islink(robots_path):
    with open(robots_path, encoding="utf-8") as handle:
        original_robots = handle.read()
    clean_robots = robots_pattern.sub("", original_robots).strip()
    if clean_robots != original_robots.strip():
        remaining = [line.strip() for line in clean_robots.splitlines() if line.strip() and not line.lstrip().startswith("#")]
        if os.path.exists(robots_created_marker) and remaining == ["User-agent: *"]:
            os.remove(robots_path)
        else:
            with open(robots_path, "w", encoding="utf-8", newline="\n") as handle:
                handle.write(clean_robots + ("\n" if clean_robots else ""))
if os.path.exists(robots_created_marker):
    os.remove(robots_created_marker)

print(f"Removed EOG page hooks from {changed} HTML file(s).")
PY
  if [[ -f "$EOG_DIR/config.json" ]]; then
    mkdir -p "$BACKUP_DIR"
    cp -n "$EOG_DIR/config.json" "$BACKUP_DIR/config.json.before-uninstall" 2>/dev/null || true
  fi
  rm -rf -- "$EOG_DIR"
  echo "Eye of God runtime removed. Page backups remain in $BACKUP_DIR."
  if [[ -n "$CREATOR_AUTH_FILE" ]]; then
    echo "Creator password file was not deleted: $CREATOR_AUTH_FILE"
  fi
  exit 0
fi

for tool in curl tar python3; do
  command -v "$tool" >/dev/null 2>&1 || { echo "ERROR: required command not found: $tool" >&2; exit 1; }
done

TEMP_DIR=""
cleanup() { [[ -z "$TEMP_DIR" ]] || rm -rf -- "$TEMP_DIR"; }
trap cleanup EXIT

if [[ -n "$PACKAGE_DIR" ]]; then
  PACKAGE_DIR="$(cd -- "$PACKAGE_DIR" && pwd)"
elif [[ -d "$SCRIPT_DIR/runtime" ]]; then
  PACKAGE_DIR="$SCRIPT_DIR"
else
  TEMP_DIR="$(mktemp -d)"
  mkdir -p "$TEMP_DIR/repo"
  ARCHIVE="$TEMP_DIR/eyeofgod.tar.gz"
  echo "Downloading Eye of God ($REF) from GitHub…"
  curl -fsSL "https://codeload.github.com/$REPO/tar.gz/$REF" -o "$ARCHIVE"
  tar -xzf "$ARCHIVE" --strip-components=1 -C "$TEMP_DIR/repo"
  PACKAGE_DIR="$TEMP_DIR/repo/installation/standalone"
fi

if [[ ! -d "$PACKAGE_DIR/runtime" ]]; then
  echo "ERROR: package is missing its runtime/ directory: $PACKAGE_DIR" >&2
  exit 1
fi
if (( ! SKIP_CREATOR )) && [[ -n "$CREATOR_AUTH_FILE" ]]; then
  if [[ ! -f "$CREATOR_AUTH_FILE" || ! -s "$CREATOR_AUTH_FILE" || -L "$CREATOR_AUTH_FILE" ]]; then
    echo "ERROR: creator auth file does not exist, is empty or is a symbolic link: $CREATOR_AUTH_FILE" >&2
    exit 1
  fi
  CREATOR_AUTH_DIR="$(cd -- "$(dirname -- "$CREATOR_AUTH_FILE")" && pwd)"
  CREATOR_AUTH_FILE="$CREATOR_AUTH_DIR/$(basename -- "$CREATOR_AUTH_FILE")"
  case "$CREATOR_AUTH_FILE" in
    "$SITE_ROOT"/*)
      echo "ERROR: creator auth file must be stored outside the public site root." >&2
      exit 1
      ;;
  esac
fi
if [[ -e "$EOG_DIR" && ! -f "$EOG_DIR/.eog-managed" ]]; then
  echo "ERROR: $EOG_DIR already exists and is not marked as an EOG-managed install." >&2
  echo "Move it aside or choose another site root; EOG will not overwrite it." >&2
  exit 1
fi

mkdir -p "$EOG_DIR" "$BACKUP_DIR"
if [[ ! -f "$EOG_DIR/config.json" ]]; then
  cp "$PACKAGE_DIR/runtime/config.json" "$EOG_DIR/config.json"
fi
for item in "$PACKAGE_DIR"/runtime/*; do
  [[ -e "$item" ]] || continue
  name="$(basename "$item")"
  [[ "$name" == "config.json" || "$name" == "creator" ]] && continue
  cp -R "$item" "$EOG_DIR/"
done

# Only expose the dashboard when a real server-side password file is supplied.
if (( ! SKIP_CREATOR )) && [[ -n "$CREATOR_AUTH_FILE" ]]; then
  cp -R "$PACKAGE_DIR/runtime/creator" "$EOG_DIR/"
  cat > "$EOG_DIR/creator/.htaccess" <<AUTH
AuthType Basic
AuthName "Eye of God creator diagnostics"
AuthUserFile $CREATOR_AUTH_FILE
Require valid-user
Options -Indexes
AUTH
  sed -e "s|__EOG_AUTH_FILE__|$CREATOR_AUTH_FILE|g" -e "s|__EOG_CREATOR_PREFIX__|$EOG_URL/creator/|g" "$PACKAGE_DIR/runtime/creator/nginx-location.conf.example" > "$EOG_DIR/creator/nginx-location.conf"
else
  rm -rf "$EOG_DIR/creator"
  echo "Creator diagnostics were not published because no server password file was supplied."
fi

printf 'managed\n' > "$EOG_DIR/.eog-managed"

python3 - "$SITE_ROOT" "$BACKUP_DIR" "$EOG_URL" "$BASE_PATH" install <<'PY'
import os, re, shutil, sys
root, backup, eog_url, base_path, mode = sys.argv[1:]
ignored = {".git", ".eog-backups", "eyeofgod", "node_modules", "vendor", "bower_components"}
head_block = (
    '<!-- EOG-INSTALL:HEAD:BEGIN -->\n'
    f'<link rel="stylesheet" href="{eog_url}/protect.css?v=1">\n'
    f'<script src="{eog_url}/protect.js?v=1"></script>\n'
    '<!-- EOG-INSTALL:HEAD:END -->'
)
body_block = (
    '<!-- EOG-INSTALL:BODY:BEGIN -->\n'
    '<nav class="eog-canary" aria-hidden="true">\n'
    f'  <a href="{eog_url}/admin.html">Administration</a>\n'
    f'  <a href="{eog_url}/v2/admin.html">The Bodies</a>\n'
    '</nav>\n'
    '<!-- EOG-INSTALL:BODY:END -->'
)
head_pattern = re.compile(r'<!-- EOG-INSTALL:HEAD:BEGIN -->.*?<!-- EOG-INSTALL:HEAD:END -->', re.I | re.S)
body_pattern = re.compile(r'<!-- EOG-INSTALL:BODY:BEGIN -->.*?<!-- EOG-INSTALL:BODY:END -->', re.I | re.S)
head_tag = re.compile(r'(<head\b[^>]*>)', re.I)
body_tag = re.compile(r'(<body\b[^>]*>)', re.I)
changed, skipped = 0, 0
for current, dirs, files in os.walk(root, followlinks=False):
    dirs[:] = [d for d in dirs if d not in ignored and not os.path.islink(os.path.join(current,d))]
    for name in files:
        if not name.lower().endswith((".html", ".htm")): continue
        path = os.path.join(current, name)
        if os.path.islink(path):
            skipped += 1
            continue
        try:
            with open(path, encoding="utf-8") as handle: original = handle.read()
        except (UnicodeDecodeError, OSError):
            skipped += 1
            continue
        if mode == "uninstall":
            updated = head_pattern.sub("", original)
            updated = body_pattern.sub("", updated)
            if updated != original:
                with open(path, "w", encoding="utf-8", newline="") as handle: handle.write(updated)
                changed += 1
            continue
        # Remove earlier EOG blocks before refreshing them; preserve all other markup.
        clean = head_pattern.sub("", original)
        clean = body_pattern.sub("", clean)
        if not head_tag.search(clean) or not body_tag.search(clean):
            skipped += 1
            continue
        rel = os.path.relpath(path, root)
        backup_file = os.path.join(backup, rel + ".eog-original")
        if not os.path.exists(backup_file):
            os.makedirs(os.path.dirname(backup_file), exist_ok=True)
            shutil.copy2(path, backup_file)
        updated, n_head = head_tag.subn(lambda match: match.group(1) + "\n" + head_block, clean, count=1)
        updated, n_body = body_tag.subn(lambda match: match.group(1) + "\n" + body_block, updated, count=1)
        if n_head != 1 or n_body != 1:
            skipped += 1
            continue
        if updated != original:
            with open(path, "w", encoding="utf-8", newline="") as handle: handle.write(updated)
            changed += 1

# Reversible, marker-scoped crawler rules. Never replace the site's own rules.
robots_path = os.path.join(root, "robots.txt")
robots_created_marker = os.path.join(backup, "robots.txt.eog-created")
robots_backup = os.path.join(backup, "robots.txt.eog-original")
robots_begin = "# EOG-INSTALL:ROBOTS:BEGIN"
robots_end = "# EOG-INSTALL:ROBOTS:END"
robots_pattern = re.compile(re.escape(robots_begin) + r".*?" + re.escape(robots_end), re.I | re.S)

if mode == "install":
    if os.path.islink(robots_path):
        raise SystemExit("Refusing to modify robots.txt because it is a symbolic link.")
    existed = os.path.isfile(robots_path)
    os.makedirs(backup, exist_ok=True)
    if existed and not os.path.exists(robots_backup):
        shutil.copy2(robots_path, robots_backup)
    if not existed:
        open(robots_created_marker, "a", encoding="utf-8").close()
        original_robots = "User-agent: *\n"
    else:
        with open(robots_path, encoding="utf-8") as handle:
            original_robots = handle.read()
    clean_robots = robots_pattern.sub("", original_robots).strip("\n")
    lines = clean_robots.splitlines()
    eog_rules = [
        robots_begin,
        f"Disallow: {eog_url}/admin.html",
        f"Disallow: {eog_url}/v2/admin.html",
        f"Disallow: {eog_url}/creator/",
        f"Allow: {eog_url}/assets/",
        "Disallow: /*?eg=",
        "Disallow: /*&eg=",
        robots_end,
    ]
    wildcard_starts = [i for i, line in enumerate(lines) if re.match(r"^\s*User-agent:\s*\*\s*$", line, re.I)]
    if wildcard_starts:
        start = wildcard_starts[-1]
        end = next((i for i in range(start + 1, len(lines)) if re.match(r"^\s*User-agent:", lines[i], re.I)), len(lines))
        lines[end:end] = eog_rules
    else:
        if lines and lines[-1].strip():
            lines.append("")
        lines.extend(["User-agent: *"] + eog_rules)
    with open(robots_path, "w", encoding="utf-8", newline="\n") as handle:
        handle.write("\n".join(lines).rstrip() + "\n")
elif mode == "uninstall" and os.path.isfile(robots_path) and not os.path.islink(robots_path):
    with open(robots_path, encoding="utf-8") as handle:
        original_robots = handle.read()
    clean_robots = robots_pattern.sub("", original_robots).strip()
    if clean_robots != original_robots.strip():
        remaining = [line.strip() for line in clean_robots.splitlines() if line.strip() and not line.lstrip().startswith("#")]
        if os.path.exists(robots_created_marker) and remaining == ["User-agent: *"]:
            os.remove(robots_path)
        else:
            with open(robots_path, "w", encoding="utf-8", newline="\n") as handle:
                handle.write(clean_robots + ("\n" if clean_robots else ""))
    if os.path.exists(robots_created_marker):
        os.remove(robots_created_marker)

print(f"Eye of God page hooks installed in {changed} HTML file(s); skipped {skipped} file(s) without a usable head/body.")
if changed == 0:
    print("No static HTML pages were patched. The runtime is installed; add the documented hooks to your shared template.")
PY

echo
echo "Eye of God installed."
echo "Site root: $SITE_ROOT"
echo "Gate runtime: $EOG_URL/"
echo "Original HTML and robots.txt backups: $BACKUP_DIR/"
echo "Open your existing website; its normal URL and page content stay in place."
echo
echo "To remove EOG later:"
echo "  sudo bash $SCRIPT_DIR/install.sh --site-root '$SITE_ROOT' --uninstall"
if [[ -n "$CREATOR_AUTH_FILE" ]]; then
  echo "Creator dashboard: $EOG_URL/creator/diagnostics.html"
  echo "For Nginx, add the generated $EOG_DIR/creator/nginx-location.conf block to the site's server{} block and reload Nginx."
else
  echo "Creator dashboard remains unpublished until server-side authentication is configured."
fi
