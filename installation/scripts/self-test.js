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
const buildEogRobots = addDisallowRules.buildEogRobots;
const buildPolicy = require('./csp-builder');
const createSessionStore = require('./session-store');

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
  const robots = buildEogRobots('User-agent: *\nDisallow: /private/\n');
  assert.match(robots, /Disallow: \/eyeofgod\/admin.html/);
  assert.match(robots, /Allow: \/assets\//);
  assert.match(robots, /Disallow: \/\*\?eg=/);
  assert.doesNotMatch(robots, /Disallow: \/site.html/);
  assert.equal(buildEogRobots(robots), robots, 'EOG robots rules must be idempotent');
  assert.throws(() => buildEogRobots('', '/../outside'), /Base path/);
  assert.match(buildPolicy({ catImageService: true }), /cataas\.com/);
  const baselinePolicy = buildPolicy();
  assert.match(baselinePolicy, /script-src 'self' 'wasm-unsafe-eval'/);
  assert.equal(baselinePolicy.includes("'unsafe-eval'"), false);
  assert.equal(defaults.honeypots.bodies.stageName, 'THE BODIES');
  const unavailableStore = createSessionStore();
  assert.equal(unavailableStore.read('missing'), null);
  assert.equal(unavailableStore.write('key', 'value'), false);
  const previousWindow = global.window;
  try {
    Object.defineProperty(global, 'window', {
      configurable: true,
      value: Object.defineProperty({}, 'sessionStorage', {
        get() { throw new Error('storage blocked'); }
      })
    });
    const blockedStore = createSessionStore();
    assert.equal(blockedStore.read('missing'), null);
    assert.equal(blockedStore.write('key', 'value'), false);
  } finally {
    if (previousWindow === undefined) delete global.window;
    else Object.defineProperty(global, 'window', { configurable: true, writable: true, value: previousWindow });
  }
  process.stdout.write('EOG installation library self-test passed.\n');
}

if (require.main === module) {
  try { run(); } catch (error) { process.stderr.write(error.stack + '\n'); process.exitCode = 1; }
}

module.exports = run;