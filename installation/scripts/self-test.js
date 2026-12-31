'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const defaults = require('./config-defaults');
const createConfig = require('./create-config');
const validateConfig = require('./validate-config');
const generateToken = require('./generate-token');
const validateToken = require('./validate-token');
const checkClearance = require('./clearance-guard');
const issueClearance = require('./clearance-issue');
const addDisallowRules = require('./robots-builder');
const buildPolicy = require('./csp-builder');

function run() {
  assert.equal(validateConfig(defaults).valid, true);
  const token = generateToken();
  assert.equal(token.length, 8);
  assert.equal(validateToken(token), true);
  assert.equal(validateToken('12345678'), false);
  const proof = 'a'.repeat(64);
  const clearance = issueClearance({ proof }, { version: 9, profile: 'standard' });
  assert.equal(checkClearance(clearance, clearance.token, 9).valid, true);
  assert.equal(checkClearance(clearance, 'AAAAAAAA', 9).valid, false);
  assert.match(addDisallowRules('User-agent: *\n', ['/admin.html']), /Disallow: \/admin.html/);
  assert.match(buildPolicy({ catImageService: true }), /cataas\.com/);
  assert.equal(defaults.honeypots.bodies.stageName, 'THE BODIES');
  process.stdout.write('EOG installation library self-test passed.\n');
}

if (require.main === module) {
  try { run(); } catch (error) { process.stderr.write(error.stack + '\n'); process.exitCode = 1; }
}

module.exports = run;