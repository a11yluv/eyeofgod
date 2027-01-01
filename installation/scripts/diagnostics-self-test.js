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
check('Gate does not permit general JavaScript eval', () => assert.doesNotMatch(read('installation/standalone/runtime/gate.html'), /script-src[^>]*unsafe-eval/i));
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
const extraSection = liveDiagnostics.slice(liveDiagnostics.indexOf('const additionalDiagnostics'), liveDiagnostics.indexOf('for (const [area, name, run]'));
const liveExtraCount = (extraSection.match(/^\s+\['/gm) || []).length;
check('Live diagnostics adds at least eighty extra checks', () => assert.ok(liveExtraCount >= 80));
check('Live diagnostics requires at least 120 total checks', () => assert.match(liveDiagnostics, /tests\.length < 120/));
check('Live diagnostics no longer assumes 54 tests', () => assert.doesNotMatch(liveDiagnostics, /tests\.length\s*!==\s*54/));
check('Live diagnostics includes a robots audit', () => assert.match(liveDiagnostics, /ROBOTS & CRAWL/));
check('Live diagnostics includes performance tests', () => assert.match(liveDiagnostics, /PERFORMANCE/));
check('Live diagnostics includes security tests', () => assert.match(liveDiagnostics, /SECURITY CONTROLS/));
check('Live diagnostics includes accessibility tests', () => assert.match(liveDiagnostics, /ACCESSIBILITY/));
check('Live diagnostics logs PASS and FAIL outcomes', () => assert.match(liveDiagnostics, /appendConsole\(passed \? 'PASS' : 'FAIL'/));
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

after(() => {
  console.log('EOG diagnostics contract suite registered ' + registered + ' independent checks.');
  if (registered < 120) throw new Error('Diagnostics suite must contain at least 120 tests; found ' + registered + '.');
});
