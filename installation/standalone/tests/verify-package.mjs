import { readFile, stat, readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtime = path.join(root, 'runtime');
const required = [
  'README.md', 'install.sh', 'setup.bat', 'tests/installer-test.sh',
  'runtime/config.json', 'runtime/gate.html', 'runtime/verified.html',
  'runtime/protect.js', 'runtime/protect.css', 'runtime/admin.html', 'runtime/v2/admin.html',
  'runtime/assets/css/index.css', 'runtime/assets/css/admin.css', 'runtime/assets/css/verified.css',
  'runtime/assets/images/eye-base.png', 'runtime/assets/images/eye-pupil.png',
  'runtime/assets/js/shared/config.js', 'runtime/assets/js/shared/device-profile.js',
  'runtime/assets/js/shared/system-check.js', 'runtime/assets/js/gate/index.js',
  'runtime/assets/js/gate/pow-worker.js', 'runtime/assets/wasm/epow-kernel.wasm', 'runtime/assets/js/site/verified.js',
  'runtime/assets/js/decoys/admin.js', 'runtime/assets/js/decoys/bodies.js',
  'runtime/assets/js/decoys/decoy-workload.js', 'runtime/assets/js/decoys/viewer-confidence.js',
  'runtime/assets/js/workers/decoy-worker.js',
  'runtime/creator/diagnostics.html', 'runtime/creator/diagnostics.js',
  'runtime/creator/diagnostics.css', 'runtime/creator/.htaccess.example',
  'runtime/creator/nginx-location.conf.example'
];
const errors = [];
const diagnosticsSource = await readFile(path.join(runtime, 'creator/diagnostics.js'), 'utf8');
const diagnosticsHtml = await readFile(path.join(runtime, 'creator/diagnostics.html'), 'utf8');
for (const [label, condition] of [
  ['100+ diagnostics guard', diagnosticsSource.includes('tests.length < 100')],
  ['selection dropdown', /id="run-select"/.test(diagnosticsHtml)],
  ['PASS/FAIL filter dropdown', /id="filter-select"/.test(diagnosticsHtml)],
  ['CSV export control', /id="export"/.test(diagnosticsHtml)],
  ['timestamped console output', /id="console-output"/.test(diagnosticsHtml)],
  ['clipboard console action', /id="copy-console"/.test(diagnosticsHtml)]
]) {
  if (!condition) errors.push('Creator diagnostics is missing: ' + label);
}
for (const file of required) {
  try {
    const info = await stat(path.join(root, file));
    if (!info.isFile() || info.size === 0) errors.push('Missing or empty: ' + file);
  } catch {
    errors.push('Missing: ' + file);
  }
}

let config;
try {
  config = JSON.parse(await readFile(path.join(runtime, 'config.json'), 'utf8'));
  if (config.schemaVersion !== 1) errors.push('runtime/config.json schemaVersion must be 1');
  if (!['phone','standard','cli','shadowrealm'].includes(config.gate?.profile)) errors.push('gate.profile is invalid');
  if (!['adaptive','fixed'].includes(config.gate?.profileMode)) errors.push('gate.profileMode is invalid');
  if (config.gate?.successPage !== 'verified.html') errors.push('gate.successPage must be verified.html');
  if ('afterVerification' in (config.gate || {})) errors.push('gate.afterVerification must not point to a replacement website');
  for (const profile of ['phone','standard','cli','shadowrealm']) {
    for (const key of ['chainRounds','difficultyBits','memoryMiB','memoryMixRounds','accessesPerRound','pbkdf2Iterations','modularSteps']) {
      const value = Number(config.gate?.profiles?.[profile]?.[key]);
      if (!Number.isFinite(value) || value <= 0) errors.push('Invalid profile setting: ' + profile + '.' + key);
    }
  }
  if (Number(config.gate?.profiles?.phone?.chainRounds) !== 20) errors.push('phone.chainRounds must be 20');
  if (Number(config.gate?.profiles?.phone?.difficultyBits) !== 12) errors.push('phone.difficultyBits must be 12');
  if (Number(config.gate?.profiles?.phone?.memoryMiB) > 16) errors.push('phone.memoryMiB exceeds 16 MiB');
  if (Number(config.decoyWorkload?.maximumDurationMs) > 30000) errors.push('decoyWorkload duration exceeds 30000 ms');
  if (Number(config.decoyWorkload?.maximumMemoryMiB) > 16) errors.push('decoyWorkload memory exceeds 16 MiB');
  if (Number(config.decoyWorkload?.workersPerPage) > 1) errors.push('decoyWorkload workersPerPage exceeds 1');
} catch (error) {
  errors.push('runtime/config.json: ' + error.message);
}

const htmlFiles = ['gate.html','verified.html','admin.html','v2/admin.html','creator/diagnostics.html'];
for (const file of htmlFiles) {
  try {
    const html = await readFile(path.join(runtime, file), 'utf8');
    if (file === 'gate.html') {
      if (!/script-src[^;]*'wasm-unsafe-eval'/.test(html)) errors.push('runtime/gate.html CSP must allow WebAssembly compilation.');
      if (/script-src[^;]*'unsafe-eval'/.test(html)) errors.push('runtime/gate.html CSP must not allow general JavaScript eval.');
    }
    const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(match => match[1]);
    for (const ref of refs) {
      if (/^(?:[a-z]+:|#|\/\/|data:)/i.test(ref)) continue;
      const clean = ref.split(/[?#]/)[0];
      if (!clean || clean.startsWith('mailto:')) continue;
      const resolved = path.resolve(path.dirname(path.join(runtime, file)), decodeURIComponent(clean));
      if (resolved !== runtime && !resolved.startsWith(runtime + path.sep)) continue;
      try { await stat(resolved); } catch { errors.push(file + ' references missing file: ' + ref); }
    }
  } catch (error) {
    errors.push('runtime/' + file + ': ' + error.message);
  }
}

const jsFiles = [];
async function walk(dir) {
  for (const item of await readdir(dir, { withFileTypes:true })) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) await walk(full);
    else if (/\.(?:js|mjs)$/.test(item.name)) jsFiles.push(full);
  }
}
await walk(runtime);
for (const file of jsFiles) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding:'utf8' });
  if (result.status !== 0) errors.push(path.relative(root, file) + ': ' + (result.stderr || result.stdout).trim());
}

for (const [label, args] of [
  ['install.sh syntax', ['-n', path.join(root, 'install.sh')]],
  ['installer-test.sh syntax', ['-n', path.join(root, 'tests/installer-test.sh')]]
]) {
  const result = spawnSync('bash', args, { encoding:'utf8' });
  if (result.status !== 0) errors.push(label + ': ' + (result.stderr || result.stdout).trim());
}
if (!errors.length) {
  const testPath = path.join(root, 'tests/installer-test.sh');
  const result = spawnSync('bash', [testPath], { encoding:'utf8', timeout:30000 });
  if (result.status !== 0) {
    const trace = spawnSync('bash', ['-x', testPath], { encoding:'utf8', timeout:30000 });
    errors.push(
      'installer integration test exited ' + result.status + '.\\nSTDOUT:\\n' + (trace.stdout || result.stdout || '') +
      '\\nSTDERR / SHELL TRACE:\\n' + (trace.stderr || result.stderr || '')
    );
  } else {
    console.log((result.stdout || '').trim());
  }
}

if (errors.length) {
  console.error('Standalone installer package verification failed:');
  for (const error of errors) console.error(' - ' + error);
  process.exitCode = 1;
} else {
  console.log('Standalone installer verified: ' + required.length + ' required files, config, local HTML references, ' + jsFiles.length + ' JavaScript files, shell syntax, and install/upgrade/uninstall test passed.');
}
