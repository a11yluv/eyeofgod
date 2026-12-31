import { readFile, stat, readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const required = [
  'index.html', 'verified.html', 'site.html', 'protected-content.html', 'config.json', 'robots.txt',
  'admin.html', 'v2/admin.html', 'assets/css/index.css', 'assets/css/site.css', 'assets/css/admin.css',
  'assets/css/verified.css', 'assets/images/eye-base.png', 'assets/images/eye-pupil.png',
  'assets/js/shared/config.js', 'assets/js/gate/index.js', 'assets/js/gate/pow-worker.js', 'assets/js/site/site.js', 'assets/js/site/verified.js',
  'assets/js/decoys/admin.js', 'assets/js/decoys/bodies.js', 'assets/js/decoys/decoy-workload.js',
  'assets/js/decoys/viewer-confidence.js', 'assets/js/workers/decoy-worker.js',
  'creator/diagnostics.html', 'creator/diagnostics.js', 'creator/diagnostics.css',
  'creator/.htaccess', 'creator/nginx-location.conf.example'
];
const errors = [];
for (const file of required) {
  try { const info = await stat(path.join(root, file)); if (!info.isFile() || info.size === 0) errors.push('Missing or empty: ' + file); }
  catch { errors.push('Missing: ' + file); }
}
let config;
try {
  config = JSON.parse(await readFile(path.join(root, 'config.json'), 'utf8'));
  if (config.schemaVersion !== 1) errors.push('config.json schemaVersion must be 1');
  if (!['standard','cli','shadowrealm'].includes(config.gate?.profile)) errors.push('gate.profile is invalid');
  if (!['adaptive','fixed'].includes(config.gate?.profileMode)) errors.push('gate.profileMode is invalid');
  for (const profile of ['standard','cli','shadowrealm']) for (const key of ['chainRounds','difficultyBits','memoryMiB','memoryMixRounds','accessesPerRound','pbkdf2Iterations','modularSteps']) {
    if (!Number.isFinite(Number(config.gate?.profiles?.[profile]?.[key])) || Number(config.gate.profiles[profile][key]) <= 0) errors.push('Invalid profile setting: ' + profile + '.' + key);
  }
  if (Number(config.decoyWorkload?.maximumDurationMs) > 30000) errors.push('decoyWorkload duration exceeds 30000 ms');
  if (Number(config.decoyWorkload?.maximumMemoryMiB) > 16) errors.push('decoyWorkload memory exceeds 16 MiB');
  if (Number(config.decoyWorkload?.workersPerPage) > 1) errors.push('decoyWorkload workersPerPage exceeds 1');
} catch (error) { errors.push('config.json: ' + error.message); }

const htmlFiles = ['index.html','verified.html','site.html','protected-content.html','admin.html','v2/admin.html','creator/diagnostics.html'];
for (const file of htmlFiles) {
  try {
    const html = await readFile(path.join(root, file), 'utf8');
    const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(match => match[1]);
    for (const ref of refs) {
      if (/^(?:[a-z]+:|#|\/\/|data:)/i.test(ref)) continue;
      const clean = ref.split(/[?#]/)[0];
      if (!clean || clean.startsWith('mailto:')) continue;
      const resolved = path.resolve(path.dirname(path.join(root, file)), decodeURIComponent(clean));
      if (resolved !== root && !resolved.startsWith(root + path.sep)) continue;
      try { await stat(resolved); } catch { errors.push(file + ' references missing file: ' + ref); }
    }
  } catch (error) { errors.push(file + ': ' + error.message); }
}
const jsFiles = [];
async function walk(dir) {
  for (const item of await readdir(dir, { withFileTypes:true })) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) await walk(full);
    else if (/\.(?:js|mjs)$/.test(item.name)) jsFiles.push(full);
  }
}
await walk(root);
for (const file of jsFiles) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding:'utf8' });
  if (result.status !== 0) errors.push(path.relative(root, file) + ': ' + (result.stderr || result.stdout).trim());
}
if (errors.length) {
  console.error('Standalone package verification failed:');
  for (const error of errors) console.error(' - ' + error);
  process.exitCode = 1;
} else console.log('Standalone package verified: ' + required.length + ' required files, config, local HTML references, and ' + jsFiles.length + ' JavaScript files passed.');
