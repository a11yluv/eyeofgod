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

assert.match(site, /assets\\/images\\/support-banner-gram\\.png/, 'The site must show the GRAM support banner.');
assert.ok(site.indexOf('class="support-banner-link"') < site.indexOf('<nav class="site-nav"'), 'The banner must sit beside the brand, before the main navigation.');
assert.doesNotMatch(site, /support-banner-section/, 'The banner must not remain as a full-width footer section.');
assert.match(site, /assets\\/css\\/support\\.css\\?v=2/);
assert.match(page, /<title>Eye of God — Support<\\/title>/);
assert.match(page, /assets\\/css\\/site\\.css\\?v=11/, 'The support page must load the exact shared site stylesheet.');
assert.match(page, /fonts\\.googleapis\\.com\\/css2\\?family=Source\\+Sans\\+3/, 'The support page must use the same font as site.html.');
assert.match(page, /class="eyeofgod-verified"/, 'The shared stylesheet hides unverified content; support.html must explicitly show its body.');
assert.match(page, /class="site-header"[\\s\\S]*class="site-nav"/, 'The support page must share the site header structure.');
assert.match(page, /class="site-footer"/, 'The support page must share the site footer structure.');
assert.match(page, /Send GRAM via TON/);
assert.equal((page.match(new RegExp(address, 'g')) || []).length, 1, 'The public receiving address must appear exactly once.');
assert.match(page, /Do not send native Toncoin \\(TON\\) or other assets/);
assert.match(page, /id="copy-gram-address"/);
assert.match(page, /assets\\/js\\/site\\/support\\.js/);
assert.match(page, /script-src 'self'/, 'The support page must restrict scripts to same-origin files.');
assert.doesNotMatch(page, /\\son(?:click|load|error)\\s*=/i, 'The support page must not use inline event handlers.');
assert.match(script, /navigator\\.clipboard\\.writeText/);
assert.match(css, /\\.support-banner-link/);
assert.match(css, /width: 156px/, 'The desktop banner must be compact.');
assert.match(css, /grid-template-areas: "brand support" "nav nav"/, 'The mobile header must keep the banner beside the brand.');
assert.match(css, /\\.support-address-row/);
assert.match(verifier, /support\\.html/);
assert.match(verifier, /support-banner-gram\\.png/);

process.stdout.write('GRAM support page shared styling, compact header banner, wallet address, and copy-control checks passed.\\n');
