'use strict';

const fs = require('node:fs');
const path = require('node:path');
const validateConfig = require('./validate-config');

const requiredFiles = [
  'index.html', 'site.html', 'support.html', 'admin.html', 'v2/admin.html',
  'assets/images/eye-base.png', 'assets/images/eye-pupil.png', 'assets/images/support-banner-gram.png',
  'assets/css/support.css', 'assets/js/site/support.js',
  'assets/css/index.css', 'assets/css/admin.css',
  'assets/js/gate/index.js', 'assets/js/gate/pow-worker.js',
  'assets/js/shared/system-check.js',
  'assets/wasm/epow-kernel.c', 'assets/wasm/epow-kernel.wasm',
  'assets/js/site/site.js', 'assets/js/decoys/admin.js',
  'assets/js/decoys/bodies.js', 'assets/js/decoys/decoy-workload.js',
  'assets/js/decoys/viewer-confidence.js', 'assets/js/workers/decoy-worker.js',
  'installation/config.json'
];

function verify(rootDirectory) {
  const root = path.resolve(rootDirectory || process.cwd());
  const missing = requiredFiles.filter(file => !fs.existsSync(path.join(root, file)));
  let configErrors = [];
  const configPath = path.join(root, 'installation/config.json');
  if (fs.existsSync(configPath)) {
    try { configErrors = validateConfig(JSON.parse(fs.readFileSync(configPath, 'utf8'))).errors; }
    catch (error) { configErrors = [error.message]; }
  }
  return { valid: missing.length === 0 && configErrors.length === 0, missing, configErrors };
}

if (require.main === module) {
  const result = verify(process.argv[2] || process.cwd());
  if (result.valid) process.stdout.write('Installation tree is complete.\n');
  else {
    result.missing.forEach(file => process.stderr.write('Missing: ' + file + '\n'));
    result.configErrors.forEach(error => process.stderr.write('Config: ' + error + '\n'));
    process.exitCode = 1;
  }
}

module.exports = verify;
