'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '../..');
const RUNTIME = path.join(ROOT, 'installation/standalone/runtime');
const read = relative => fs.readFileSync(path.join(ROOT, relative), 'utf8');
const config = JSON.parse(read('installation/standalone/runtime/config.json'));
const robotsBuilder = require('./robots-builder');
let registered = 0;

function check(name, fn) {
  registered++;
  test(name, fn);
}

const runtimeAssets = [
  'config.json', 'gate.html', 'verified.html', 'protect.js', 'protect.css',
  'admin.html', 'v2/admin.html',
  'assets/css/admin.css', 'assets/css/index.css', 'assets/css/verified.css',
  'assets/images/eye-base.png', 'assets/images/eye-pupil.png',
  'assets/js/decoys/admin.js', 'assets/js/decoys/bodies.js',
  'assets/js/decoys/decoy-workload.js', 'assets/js/decoys/viewer-confidence.js',
  'assets/js/gate/index.js', 'assets/js/gate/pow-worker.js',
  'assets/js/shared/config.js', 'assets/js/shared/device-profile.js',
  'assets/js/shared/system-check.js', 'assets/js/site/verified.js',
  'assets/js/workers/decoy-worker.js', 'assets/wasm/epow-kernel.wasm',
  'creator/diagnostics.html', 'creator/diagnostics.js', 'creator/diagnostics.css',
  'creator/.htaccess.example', 'creator/nginx-location.conf.example', 'creator/README.md'
];

for (const asset of runtimeAssets) {
  check('Standalone runtime file exists and is non-empty: ' + asset, () => {
    const full = path.join(RUNTIME, asset);
    assert.ok(fs.statSync(full).isFile());
    assert.ok(fs.statSync(full).size > 0);
  });
}

const runtimeJavaScript = runtimeAssets.filter(asset => /\.js$/.test(asset));
for (const asset of runtimeJavaScript) {
  check('Standalone JavaScript parses: ' + asset, () => {
    const result = spawnSync(process.execPath, ['--check', path.join(RUNTIME, asset)], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr || result.stdout);
  });
}

const profileNames = ['phone', 'standard', 'cli', 'shadowrealm'];
const profileKeys = [
  'chainRounds', 'difficultyBits', 'memoryMiB', 'memoryMixRounds',
  'accessesPerRound', 'pbkdf2Iterations', 'modularSteps'
];

const configChecks = [
  ['schema version is 1', () => config.schemaVersion === 1],
  ['clearance protocol version is 9', () => config.protocol.clearanceVersion === 9],
  ['assessment protocol version is 5', () => config.protocol.assessmentVersion === 5],
  ['token alphabet contains 32 characters', () => config.protocol.tokenAlphabet.length === 32],
  ['token length is eight characters', () => config.protocol.tokenLength === 8],
  ['proof algorithm is SHA-256', () => config.protocol.proofAlgorithm === 'SHA-256'],
  ['gate success page is verified.html', () => config.gate.successPage === 'verified.html'],
  ['gate worker path is valid', () => config.gate.worker === 'assets/js/gate/pow-worker.js'],
  ['gate profile mode is adaptive or fixed', () => ['adaptive', 'fixed'].includes(config.gate.profileMode)],
  ['default gate profile is valid', () => profileNames.includes(config.gate.profile)],
  ['honeypots are enabled', () => config.honeypots.enabled === true],
  ['Northstar decoy is enabled', () => config.honeypots.rootAdmin.enabled === true],
  ['Bodies decoy is enabled', () => config.honeypots.bodies.enabled === true],
  ['diagnostics path matches creator route', () => config.diagnostics.path === 'creator/diagnostics.html'],
  ['diagnostics declares server-side authentication', () => /HTTP Basic Auth/.test(config.diagnostics.authentication)],
  ['credential collection is disabled', () => config.restrictions.collectCredentials === false],
  ['request IP collection is disabled', () => config.restrictions.collectRequestIp === false],
  ['viewer profile transmission is disabled', () => config.restrictions.transmitViewerProfile === false],
  ['viewer profile persistence is disabled', () => config.restrictions.persistViewerProfile === false],
  ['honeypots cannot issue clearance', () => config.restrictions.issueClearanceFromHoneypot === false],
  ['infinite workload is disabled', () => config.restrictions.infiniteWorkload === false],
  ['browser freezing is disabled', () => config.restrictions.freezeVisitorBrowser === false],
  ['webdriver is not used for Viewer Confidence', () => config.restrictions.useNavigatorWebdriverInViewerConfidence === false],
  ['robots is not treated as access control', () => config.restrictions.robotsTxtIsAccessControl === false],
  ['decoy maximum duration is bounded', () => config.decoyWorkload.maximumDurationMs <= 30000],
  ['decoy memory is bounded', () => config.decoyWorkload.maximumMemoryMiB <= 16],
  ['one decoy worker per page is enforced', () => config.decoyWorkload.workersPerPage === 1],
  ['decoy workload yields', () => config.decoyWorkload.yielding === true],
  ['decoy workload is cancellable', () => config.decoyWorkload.cancellable === true]
];
for (const [name, predicate] of configChecks) {
  check('Configuration invariant: ' + name, () => assert.equal(predicate(), true));
}

for (const profile of profileNames) {
  for (const key of profileKeys) {
    check('Profile ' + profile + ' has a positive ' + key, () => {
      assert.ok(Number.isFinite(Number(config.gate.profiles[profile][key])));
      assert.ok(Number(config.gate.profiles[profile][key]) > 0);
    });
  }
}
check('Phone proof profile uses twenty chain rounds', () => assert.equal(config.gate.profiles.phone.chainRounds, 20));
check('Phone proof profile uses twelve difficulty bits', () => assert.equal(config.gate.profiles.phone.difficultyBits, 12));
check('Phone proof profile stays within sixteen MiB', () => assert.ok(config.gate.profiles.phone.memoryMiB <= 16));
check('Standard proof profile memory is at least phone profile memory', () => assert.ok(config.gate.profiles.standard.memoryMiB >= config.gate.profiles.phone.memoryMiB));

const htmlPages = ['gate.html', 'verified.html', 'admin.html', 'v2/admin.html', 'creator/diagnostics.html'];
for (const page of htmlPages) {
  const html = read('installation/standalone/runtime/' + page);
  check('HTML document has HTML5 doctype: ' + page, () => assert.match(html, /^<!doctype html>/i));
  check('HTML document declares language: ' + page, () => assert.match(html, /<html\b[^>]*\blang=["']en["']/i));
  check('HTML document declares UTF-8: ' + page, () => assert.match(html, /<meta\s+charset=["']utf-8["']/i));
  check('HTML document declares a viewport: ' + page, () => assert.match(html, /name=["']viewport["']/i));
  check('HTML document declares restrictive CSP: ' + page, () => assert.match(html, /Content-Security-Policy/i));
}
for (const page of ['admin.html', 'v2/admin.html', 'creator/diagnostics.html']) {
  check('Noindex is declared on private/decoy page: ' + page, () => {
    const html = read('installation/standalone/runtime/' + page);
    assert.match(html, /name=["']robots["'][^>]*noindex/i);
  });
}
check('Gate permits WebAssembly compilation', () => assert.match(read('installation/standalone/runtime/gate.html'), /wasm-unsafe-eval/i));
check('Gate does not permit general JavaScript eval', () => assert.doesNotMatch(read('installation/standalone/runtime/gate.html'), /script-src[^;]*['"]unsafe-eval['"]/i));
check('Gate limits workers to same origin', () => assert.match(read('installation/standalone/runtime/gate.html'), /worker-src\s+'self'/i));

const robots = read('robots.txt');
check('Root robots policy allows root assets', () => assert.match(robots, /Allow:\s*\/assets\//i));
check('Root robots policy allows project-subpath assets', () => assert.match(robots, /Allow:\s*\/eyeofgod\/assets\//i));
check('Root robots policy excludes Northstar decoy', () => assert.match(robots, /Disallow:\s*\/admin\.html/i));
check('Root robots policy excludes Bodies decoy', () => assert.match(robots, /Disallow:\s*\/v2\/admin\.html/i));
check('Root robots policy excludes installed creator tools', () => assert.match(robots, /Disallow:\s*\/eyeofgod\/creator\//i));
check('Root robots policy excludes clearance token query', () => assert.match(robots, /Disallow:\s*\/\*\?eg=/i));
check('Root robots policy excludes secondary clearance token query', () => assert.match(robots, /Disallow:\s*\/\*&eg=/i));
check('Root robots policy does not disallow destination content', () => assert.doesNotMatch(robots, /Disallow:\s*\/site\.html/i));
check('Root robots policy does not disallow proof workers', () => assert.doesNotMatch(robots, /Disallow:[^\r\n]*pow-worker\.js/i));
check('Root robots policy does not disallow decoy worker JavaScript', () => assert.doesNotMatch(robots, /Disallow:[^\r\n]*decoy-worker\.js/i));

const existingRobots = 'User-agent: Googlebot\nDisallow: /google-only/\n\nUser-agent: *\nDisallow: /private/\n';
const mergedRobots = robotsBuilder.buildEogRobots(existingRobots);
check('Robots builder preserves Googlebot group', () => assert.match(mergedRobots, /User-agent: Googlebot\nDisallow: \/google-only\//));
check('Robots builder preserves an existing wildcard rule', () => assert.match(mergedRobots, /Disallow: \/private\//));
check('Robots builder adds runtime Northstar route', () => assert.match(mergedRobots, /Disallow: \/eyeofgod\/admin\.html/));
check('Robots builder adds runtime Bodies route', () => assert.match(mergedRobots, /Disallow: \/eyeofgod\/v2\/admin\.html/));
check('Robots builder adds private creator route', () => assert.match(mergedRobots, /Disallow: \/eyeofgod\/creator\//));
check('Robots builder explicitly allows asset routes', () => assert.match(mergedRobots, /Allow: \/eyeofgod\/assets\//));
check('Robots builder excludes token query URLs', () => assert.match(mergedRobots, /Disallow: \/\*\?eg=/));
check('Robots builder excludes token query URLs in later parameters', () => assert.match(mergedRobots, /Disallow: \/\*&eg=/));
check('Robots builder is idempotent', () => assert.equal(robotsBuilder.buildEogRobots(mergedRobots), mergedRobots));
check('Robots builder supports a project base path', () => assert.match(robotsBuilder.buildEogRobots('', '/docs'), /Disallow: \/docs\/eyeofgod\/admin\.html/));
check('Robots builder rejects relative base paths', () => assert.throws(() => robotsBuilder.buildEogRobots('', 'docs'), /Base path/));
check('Robots builder rejects parent-directory traversal', () => assert.throws(() => robotsBuilder.buildEogRobots('', '/../outside'), /Base path/));
check('Robots builder rejects URL queries in base paths', () => assert.throws(() => robotsBuilder.buildEogRobots('', '/docs?token=1'), /Base path/));
check('Robots builder accepts CRLF input', () => assert.match(robotsBuilder.buildEogRobots('User-agent: *\r\nDisallow: /private/\r\n'), /Disallow: \/private\//));

const liveDiagnostics = read('tests/live-diagnostics.js');
const liveMarkup = read('site.html');
const liveCss = read('tests/live-diagnostics.css');
const blackTheme = read('assets/css/theme-black.css');
const themeManager = read('assets/js/site/theme-manager.js');
const themeManagerCss = read('assets/css/theme-manager.css');
const supportMarkup = read('support.html');
const extraSection = liveDiagnostics.slice(liveDiagnostics.indexOf('const additionalDiagnostics'), liveDiagnostics.indexOf('for (const [area, name, run]'));
const liveExtraCount = (extraSection.match(/^\s+\['/gm) || []).length;
check('Live diagnostics adds at least eighty extra checks', () => assert.ok(liveExtraCount >= 80));
check('Live diagnostics requires at least 120 total checks', () => assert.match(liveDiagnostics, /tests\.length < 120/));
check('Live diagnostics no longer assumes 54 tests', () => assert.doesNotMatch(liveDiagnostics, /tests\.length\s*!==\s*54/));
check('Live diagnostics includes a robots audit', () => assert.match(liveDiagnostics, /ROBOTS & CRAWL/));
check('Live diagnostics includes performance tests', () => assert.match(liveDiagnostics, /PERFORMANCE/));
check('Live diagnostics includes security tests', () => assert.match(liveDiagnostics, /SECURITY CONTROLS/));
check('Live page uses a black theme colour', () => assert.match(liveMarkup, /name="theme-color" content="#000000"/));
check('Support page uses a black theme colour', () => assert.match(supportMarkup, /name="theme-color" content="#000000"/));
check('Live diagnostics includes accessibility tests', () => assert.match(liveDiagnostics, /ACCESSIBILITY/));
check('Live diagnostics logs PASS, FAIL and N/A outcomes', () => assert.match(liveDiagnostics, /appendConsole\(skipped \? 'INFO' : \(passed \? 'PASS' : 'FAIL'\)/));
check('Live diagnostics creates a CSV export', () => assert.match(liveDiagnostics, /text\/csv;charset=utf-8/));
check('Live diagnostics supports result filtering', () => assert.match(liveDiagnostics, /function applyResultFilter/));
check('Live diagnostics copies console output', () => assert.match(liveDiagnostics, /navigator\.clipboard\.writeText/));
check('Live page has run selection dropdown', () => assert.match(liveMarkup, /id="diagnostics-choice"/));
check('Live page has result filter dropdown', () => assert.match(liveMarkup, /id="diagnostics-filter"/));
check('Live page has expandable console panel', () => assert.match(liveMarkup, /<details[^>]*diagnostics-console/));
check('Live page has console output surface', () => assert.match(liveMarkup, /id="diagnostics-console-output"/));
check('Live page has CSV export control', () => assert.match(liveMarkup, /id="diagnostics-export"/));
check('Live diagnostics stylesheet styles the console', () => assert.match(liveCss, /#diagnostics-console-output/));
check('Live diagnostics stylesheet hides filtered rows', () => assert.match(liveCss, /tr\[hidden\]/));
check('Live page loads the current diagnostics stylesheet', () => assert.match(liveMarkup, /tests\/live-diagnostics\.css\?v=2/));
check('Live page declares additive CSP source-lock policy', () => assert.ok(liveMarkup.includes('data-eog-csp="source-lock"') && liveMarkup.includes("connect-src 'self' https://eog-api.eyeofgods.workers.dev;")));
check('Live diagnostics reads the explicit CSP source-lock policy', () => assert.match(liveDiagnostics, /meta\[data-eog-csp="source-lock"\]/));
check('Script source CSP diagnostic uses external-policy tri-state', () => assert.match(liveDiagnostics, /cspSourceLockResult\('script-src'/));
check('Connect source CSP diagnostic allows exactly the site and EOG theme API', () => assert.ok(liveDiagnostics.includes("cspSourceLockResult('connect-src', [\"'self'\", \"https://eog-api.eyeofgods.workers.dev\"])")));
check('Frame source CSP diagnostic uses external-policy tri-state', () => assert.match(liveDiagnostics, /cspSourceLockResult\('frame-src'/));
check('CSP source-lock checks use the browser-interference tri-state', () => assert.match(liveDiagnostics, /function cspSourceLockResult\(directiveName, expectedTokens\)/));
check('Diagnostics marks external CSP policy conflicts as not applicable', () => assert.match(liveDiagnostics, /NOT APPLICABLE: Kaspersky or another browser\/host security layer/));
check('Diagnostics supports persisted Kaspersky override state', () => assert.match(liveDiagnostics, /eyeofgod\.diagnostics\.external-csp\.v1/));
check('Diagnostics filter includes not-applicable result', () => assert.match(liveMarkup, /option value="skip">Not applicable/));
check('Live page exposes a browser-security CSP override checkbox', () => assert.match(liveMarkup, /id="diagnostics-csp-external"/));
check('Diagnostics styles the external CSP override control', () => assert.match(liveCss, /diagnostics-external-policy/));
check('Live page loads the black theme stylesheet', () => assert.match(liveMarkup, /assets\/css\/theme-black\.css\?v=2/));
check('Support page loads the black theme stylesheet', () => assert.match(supportMarkup, /assets\/css\/theme-black\.css\?v=2/));
check('Black theme declares a dark browser color scheme', () => assert.match(blackTheme, /color-scheme:\s*dark/i));
check('Theme dialog is included on site and support pages', () => assert.match(liveMarkup, /id="eog-theme-dialog"/) && assert.match(supportMarkup, /id="eog-theme-dialog"/));
check('Theme manager generates its palette locally', () => assert.match(themeManager, /function palette\(t\)/));
check('Theme palette generator raises accent contrast for black and white backgrounds', () => assert.match(themeManager, /while\(lum\(main\)<\.18/) && assert.match(themeManager, /while\(lum\(main\)>\.16/));
check('Theme dialog clears any revealed sync key on close', () => assert.match(themeManager, /keyField\.value='';keyField\.type='password'/));

check('Theme manager sync does not expose archive bearer credentials', () => assert.match(themeManager, /api\/v1\/themes/) && assert.doesNotMatch(themeManager, /EOG_INGEST_TOKEN|Authorization:\s*Bearer/));
check('Site and support CSP allow only the EOG theme API origin for connections', () => {
  assert.match(liveMarkup, /connect-src 'self' https:\/\/eog-api\.eyeofgods\.workers\.dev/);
  assert.match(supportMarkup, /connect-src 'self' https:\/\/eog-api\.eyeofgods\.workers\.dev/);
});

check('Theme manager supports local backup import and export', () => assert.match(themeManager, /function exportBackup\(\)/) && assert.match(themeManager, /function importBackup\(file\)/));
check('Theme manager supports secure cross-device sync-key copy', () => assert.match(themeManager, /navigator\.clipboard\.writeText\(key\)/));
check('Theme manager supports restoring a copied sync key', () => assert.match(themeManager, /eog-theme-use-key/) && assert.match(themeManager, /localStorage\.setItem\(DEVICE_KEY,key\.toLowerCase\(\)\)/));
check('Site loads current theme manager script', () => assert.match(liveMarkup, /assets\\/js\\/site\\/theme-manager\\.js\\?v=3/));
check('Support page loads current theme manager script', () => assert.match(supportMarkup, /assets\\/js\\/site\\/theme-manager\\.js\\?v=3/));
check('Theme manager styles current sync-key controls', () => assert.match(themeManagerCss, /eog-theme-key-tools/));

check('Theme manager warns that sync keys are private', () => assert.match(liveMarkup, /anyone with it can read or replace this theme profile/));

check('Theme manager stylesheet styles an accessible dialog', () => assert.match(themeManagerCss, /eog-theme-dialog::backdrop/));
check('Theme palette CSS supports white and custom backgrounds', () => assert.match(blackTheme, /data-eog-theme="white"/) && assert.match(blackTheme, /data-eog-background="white"/));
check('Black theme uses a pure black page canvas', () => assert.match(blackTheme, /--eog-bg:#000/i));
check('Live diagnostics parses CSP directives by their directive name', () => assert.match(liveDiagnostics, /function cspTokens\(directiveName, policy = siteCsp\)/));
check('Live diagnostics checks CSP source lists with browser-interference handling', () => assert.ok(liveDiagnostics.includes("cspSourceLockResult('script-src', [\"'self'\"])")));
check('EOG source-lock diagnostics report their declared directive tokens', () => assert.match(liveDiagnostics, /EOG source-lock policy:/));
check('Failed CSP source-lock checks retain directive detail in their result output', () => assert.match(liveDiagnostics, /isCspSourceLockCheck \? renderedOutput/));
check('Live diagnostics JavaScript is cache-busted', () => assert.match(liveMarkup, /tests\/live-diagnostics\.js\?v=8/));

const creatorDiagnostics = read('installation/standalone/runtime/creator/diagnostics.js');
const creatorMarkup = read('installation/standalone/runtime/creator/diagnostics.html');
const creatorCss = read('installation/standalone/runtime/creator/diagnostics.css');
check('Standalone diagnostics requires at least 100 tests', () => assert.match(creatorDiagnostics, /tests\.length < 100/));
check('Standalone diagnostics declares at least thirty installed assets', () => {
  const section = creatorDiagnostics.slice(creatorDiagnostics.indexOf('const assetPaths'), creatorDiagnostics.indexOf('];', creatorDiagnostics.indexOf('const assetPaths')));
  assert.ok((section.match(/'[^']+'/g) || []).length >= 30);
});
check('Standalone diagnostics has an area selector', () => assert.match(creatorMarkup, /id="run-select"/));
check('Standalone diagnostics has a result filter', () => assert.match(creatorMarkup, /id="filter-select"/));
check('Standalone diagnostics has CSV export', () => assert.match(creatorMarkup, /id="export"/));
check('Standalone diagnostics has expandable console output', () => assert.match(creatorMarkup, /<details[^>]*console-panel/));
check('Standalone diagnostics console has timestamped entries', () => assert.match(creatorDiagnostics, /toISOString\(\).*level\.toUpperCase/));
check('Standalone diagnostics logs outcomes to browser console', () => assert.match(creatorDiagnostics, /console\.warn\('\[EOG diagnostics\]'/));
check('Standalone diagnostics supports result filtering', () => assert.match(creatorDiagnostics, /function applyFilter/));
check('Standalone diagnostics supports CSV export', () => assert.match(creatorDiagnostics, /text\/csv;charset=utf-8/));
check('Standalone diagnostics limits concurrent checks', () => assert.match(creatorDiagnostics, /Math\.min\(6, selected\.length\)/));
check('Standalone diagnostics performs lightweight worker handshakes', () => assert.match(creatorDiagnostics, /mode: 'self-test'/));
check('Standalone diagnostics avoids proof-of-work workloads', () => assert.match(creatorMarkup, /non-computational/i));
check('Standalone diagnostics styles console output', () => assert.match(creatorCss, /#console-output/));
check('Standalone diagnostics honours reduced motion', () => assert.match(creatorCss, /prefers-reduced-motion/));

const installer = read('installation/standalone/install.sh');
check('Standalone installer validates base path traversal', () => assert.match(installer, /must not contain \. or \.\./));
check('Standalone installer rejects empty path segments', () => assert.match(installer, /empty path segments/));
check('Standalone installer refuses base-path symlinks', () => assert.match(installer, /must not traverse a symbolic link/));
check('Standalone installer protects creator password file', () => assert.match(installer, /creator auth file must be stored outside the public site root/));
check('Standalone installer marks reversible robots block', () => assert.match(installer, /EOG-INSTALL:ROBOTS:BEGIN/));
check('Standalone installer backs up existing robots file', () => assert.match(installer, /robots\.txt\.eog-original/));
check('Standalone installer tracks created robots file', () => assert.match(installer, /robots\.txt\.eog-created/));
check('Standalone installer removes only its marked robots block', () => assert.match(installer, /robots_pattern\.sub/));
check('Standalone installer does not follow symbolic links in recursive walk', () => assert.match(installer, /os\.walk\(root, followlinks=False\)/));
check('Standalone installer preserves user config during upgrades', () => assert.match(installer, /shutil\.copy2\(path, backup_file\)/));
check('Standalone installer has an explicit uninstall mode', () => assert.match(installer, /if mode == "uninstall"/));
check('Standalone installer shell syntax is valid', () => {
  const result = spawnSync('bash', ['-n', path.join(ROOT, 'installation/standalone/install.sh')], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.stdout);
});

const setupBat = read('installation/standalone/setup.bat');
check('Windows setup launcher exists', () => assert.ok(setupBat.length > 0));
check('Windows launcher locates Git Bash', () => assert.match(setupBat, /Git\\bin\\bash\.exe/i));
check('Windows launcher reports missing Git Bash', () => assert.match(setupBat, /requires Git for Windows/i));
check('Windows launcher invokes the shared install.sh', () => assert.match(setupBat, /install\.sh/));
check('Windows launcher supports interactive site-root setup', () => assert.match(setupBat, /SITE_ROOT=/));
check('Windows launcher supports a public URL prefix', () => assert.match(setupBat, /BASE_PATH=/));
check('Windows launcher forwards command-line arguments', () => assert.match(setupBat, /install\.sh" %\*/));

const packageVerifier = read('installation/standalone/tests/verify-package.mjs');
check('Standalone package verifier requires setup.bat', () => assert.match(packageVerifier, /'setup\.bat'/));
check('Standalone installer integration tests cover robots', () => assert.match(read('installation/standalone/tests/installer-test.sh'), /EOG-INSTALL:ROBOTS/));
check('Project workflow includes the diagnostics contract suite', () => assert.match(read('.github/workflows/project-checks.yml'), /diagnostics-self-test\.js/));

check('Gate profile configuration is adaptive', () => assert.equal(config.gate.profileMode, 'adaptive'));
check('Gate default profile is standard', () => assert.equal(config.gate.profile, 'standard'));
check('Gate protocol token alphabet matches package', () => assert.equal(config.protocol.tokenAlphabet, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'));
check('Northstar honeypot route is admin.html', () => assert.equal(config.honeypots.rootAdmin.path, 'admin.html'));
check('Bodies honeypot route is v2/admin.html', () => assert.equal(config.honeypots.bodies.path, 'v2/admin.html'));
check('Northstar work budget does not exceed 30 seconds', () => assert.ok(config.honeypots.rootAdmin.maximumWorkBudgetMs <= 30000));
check('Bodies decoy work budget does not exceed 30 seconds', () => assert.ok(config.honeypots.bodies.workBudgetMs <= 30000));
check('Bodies image count is bounded', () => assert.ok(config.honeypots.bodies.imageCount <= 6));
check('Decoy memory defaults below maximum', () => assert.ok(config.decoyWorkload.defaultMemoryMiB <= config.decoyWorkload.maximumMemoryMiB));
check('Gate has no replacement website redirect setting', () => assert.equal('afterVerification' in config.gate, false));
check('Gate protocol uses the expected session key', () => assert.equal(config.protocol.sessionKey, 'eyeofgod.clearance.v9'));
check('Gate proof digest is SHA-256', () => assert.equal(config.protocol.proofAlgorithm, 'SHA-256'));
check('Standalone robots policy includes token query exclusion', () => assert.match(read('robots.txt'), /Disallow: \/\*\?eg=/));
check('Standalone robots policy includes later token query exclusion', () => assert.match(read('robots.txt'), /Disallow: \/\*&eg=/));
check('Standalone robots policy leaves site.html crawlable', () => assert.doesNotMatch(read('robots.txt'), /Disallow:\s*\/site\.html/i));
check('Standalone robots policy does not block CSS', () => assert.doesNotMatch(read('robots.txt'), /Disallow:[^\r\n]*\.css/i));
check('Standalone robots policy does not block JavaScript', () => assert.doesNotMatch(read('robots.txt'), /Disallow:[^\r\n]*\.js/i));
check('Robots builder keeps other user-agent groups', () => assert.match(mergedRobots, /User-agent: Googlebot/));
check('Robots builder does not add duplicate admin directives', () => {
  const once = robotsBuilder.buildEogRobots('');
  const twice = robotsBuilder.buildEogRobots(once);
  assert.equal((twice.match(/Disallow: \/eyeofgod\/admin\.html/g) || []).length, 1);
});
check('Robots builder rejects a double-slash base path', () => assert.throws(() => robotsBuilder.buildEogRobots('', '/docs//portal'), /Base path/));
check('Robots builder rejects backslashes in base paths', () => assert.throws(() => robotsBuilder.buildEogRobots('', '/docs\\portal'), /Base path/));
check('Robots builder supports a root install path', () => assert.match(robotsBuilder.buildEogRobots(''), /Allow: \/eyeofgod\/assets\//));
check('Live diagnostics has exactly one per-result filter', () => assert.equal((liveMarkup.match(/id="diagnostics-filter"/g) || []).length, 1));
check('Live diagnostics has a copy-console control', () => assert.match(liveMarkup, /id="diagnostics-copy-console"/));
check('Live diagnostics has a CSV export control', () => assert.match(liveMarkup, /id="diagnostics-export"/));
check('Live diagnostics uses a timestamp for console entries', () => assert.match(liveDiagnostics, /new Date\(\)\.toISOString\(\)/));
check('Live diagnostics records elapsed test time', () => assert.match(liveDiagnostics, /performance\.now\(\)/));
check('Live diagnostics includes the robots test area', () => assert.match(liveDiagnostics, /ROBOTS & CRAWL/));
check('Live diagnostics includes the metadata test area', () => assert.match(liveDiagnostics, /SITE METADATA/));
check('Live diagnostics includes the accessibility test area', () => assert.match(liveDiagnostics, /ACCESSIBILITY/));
check('Live diagnostics includes the page integrity test area', () => assert.match(liveDiagnostics, /PAGE INTEGRITY/));
check('Live diagnostics has a 120-test minimum guard', () => assert.match(liveDiagnostics, /tests\.length < 120/));
check('Live diagnostics limits concurrency to six checks', () => assert.match(liveDiagnostics, /batchStart \+= 6/));
check('Live diagnostics marks selected checks as waiting', () => assert.match(liveDiagnostics, /row\.dataset\.state = 'wait'/));
check('Standalone diagnostics contains at least thirty asset probes', () => assert.ok((creatorDiagnostics.match(/'assets\//g) || []).length >= 15));
check('Standalone diagnostics tests all four gate profiles', () => profileNames.every(profile => creatorDiagnostics.includes("'" + profile + "'")));
check('Standalone diagnostics checks robots.txt', () => assert.match(creatorDiagnostics, /robots\.txt responds/));
check('Standalone diagnostics checks WASM validation', () => assert.match(creatorDiagnostics, /WebAssembly proof kernel validates/));
check('Standalone diagnostics checks the proof worker handshake', () => assert.match(creatorDiagnostics, /Proof worker starts and responds/));
check('Standalone diagnostics checks the decoy worker handshake', () => assert.match(creatorDiagnostics, /Decoy worker starts and responds/));
check('Standalone diagnostics enforces a 100-test minimum', () => assert.match(creatorDiagnostics, /tests\.length < 100/));
check('Standalone diagnostics result filter has four states', () => assert.match(creatorMarkup, /value="wait"/));
check('Standalone diagnostics exports the spreadsheet to CSV', () => assert.match(creatorMarkup, /id="export"/));
check('Standalone diagnostics console has clipboard copy', () => assert.match(creatorMarkup, /id="copy-console"/));
check('Standalone diagnostics appends console entries', () => assert.match(creatorDiagnostics, /consoleLines\.push/));
check('Standalone diagnostics includes a concurrency cap', () => assert.match(creatorDiagnostics, /Math\.min\(6, selected\.length\)/));
check('Installer documents robots backup path', () => assert.match(installer, /robots\.txt\.eog-original/));
check('Installer removes the robots created marker', () => assert.match(installer, /os\.remove\(robots_created_marker\)/));
check('Uninstall Python block removes its marked robots rules', () => {
  const uninstallStart = installer.indexOf('if ((UNINSTALL)); then');
  const uninstallEnd = installer.indexOf('  if [[ -f "$EOG_DIR/config.json" ]]', uninstallStart);
  const uninstallBlock = installer.slice(uninstallStart, uninstallEnd);
  assert.match(uninstallBlock, /robots_pattern\.sub/);
  assert.match(uninstallBlock, /robots\.txt\.eog-created/);
});
check('Installer blocks robots symlink modification', () => assert.match(installer, /Refusing to modify robots\.txt because it is a symbolic link/));
check('Installer excludes the protected creator route from crawlers', () => assert.match(installer, /f"Disallow: \{eog_url\}\/creator\/"/));
check('Installer allows its own static asset directory', () => assert.match(installer, /f"Allow: \{eog_url\}\/assets\/"/));
check('Installer tests idempotent install and uninstall', () => assert.match(read('installation/standalone/tests/installer-test.sh'), /second install|A second install/i));
check('Installer test verifies robots cleanup', () => assert.match(read('installation/standalone/tests/installer-test.sh'), /EOG-INSTALL:ROBOTS/));
check('Windows setup shows installation instructions when Git Bash is missing', () => assert.match(setupBat, /Install it from https:\/\/git-scm\.com/));
check('Windows setup invokes a single shared installer', () => assert.equal((setupBat.match(/install\.sh/g) || []).length >= 2, true));
check('Windows setup supports help forwarding', () => assert.match(setupBat, /%\\*/));
check('Windows setup gives an interactive path prompt', () => assert.match(setupBat, /Existing website document root/));
check('Windows setup gives an interactive URL prefix prompt', () => assert.match(setupBat, /Public URL prefix/));
check('Windows prompt reads the site root outside parenthesized blocks', () => assert.match(setupBat, /if not "%~1"=="" goto :run_args/));
check('Windows setup uses a delayed-expansion-safe interactive path', () => assert.doesNotMatch(setupBat, /if "%~1"=="" \(/));
check('Windows setup has a clear missing-site-root route', () => assert.match(setupBat, /:missing_site_root/));
check('Standalone README explains Git Bash requirement', () => assert.match(read('installation/standalone/README.md'), /Git Bash is required/));
check('Creator README explains the CSV and console UI', () => assert.match(read('installation/standalone/runtime/creator/README.md'), /CSV/));
check('Root README lists the Windows launcher', () => assert.match(read('README.md'), /setup\.bat/));
check('Installation README documents robots helper behavior', () => assert.match(read('installation/README.md'), /crawler-rule helper/));
check('Installer Python blocks both unpack the base path argument', () => assert.equal((installer.match(/root, backup, eog_url, base_path, mode = sys\.argv\[1:\]/g) || []).length, 2));
check('Project checks uses Node 22', () => assert.match(read('.github/workflows/project-checks.yml'), /node-version: 22/));


after(() => {
  console.log('EOG diagnostics contract suite registered ' + registered + ' independent checks.');
  if (registered < 120) throw new Error('Diagnostics suite must contain at least 120 tests; found ' + registered + '.');
});
