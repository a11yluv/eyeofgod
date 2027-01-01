'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const site = read('site.html');
const page = read('support.html');
const css = read('assets/css/support.css');
const script = read('assets/js/site/support.js');
const verifier = read('installation/scripts/verify-installation.js');
const address = 'UQDAwwDICDVjc4IaV8bgvKztgNPy2SbEbxjsM2KmIl4zN9FQ';

assert.match(site, /assets\/images\/support-banner-gram\.png/, 'The site must show the GRAM support banner.');
assert.match(site, /href="support\.html"/, 'The support banner must open the support page.');
assert.match(site, /assets\/css\/support\.css/, 'The site must load support banner styles.');
assert.match(page, /<title>Support Eye of God<\/title>/);
assert.match(page, /Send GRAM/);
assert.match(page, /Network[\s\S]*?TON/);
assert.equal((page.match(new RegExp(address, 'g')) || []).length, 1, 'The public receiving address must appear exactly once.');
assert.match(page, /Do not send Toncoin \(TON\) or other assets/, 'The page must distinguish GRAM from native Toncoin.');
assert.match(page, /id="copy-gram-address"/);
assert.match(page, /assets\/js\/site\/support\.js/);
assert.match(page, /script-src 'self'/, 'The support page must restrict scripts to same-origin files.');
assert.doesNotMatch(page, /\son(?:click|load|error)\s*=/i, 'The support page must not use inline event handlers.');
assert.match(script, /navigator\.clipboard\.writeText/);
assert.match(css, /\.support-banner-link/);
assert.match(verifier, /support\.html/);
assert.match(verifier, /support-banner-gram\.png/);

process.stdout.write('GRAM support page, receiving address, asset, and copy-control checks passed.\n');
