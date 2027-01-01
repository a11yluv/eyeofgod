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

assert.ok(site.includes('assets/images/support-banner-gram.png'), 'The site must show the GRAM support banner.');
assert.ok(site.indexOf('class="support-banner-link"') < site.indexOf('<nav class="site-nav"'), 'The banner must sit beside the brand, before the main navigation.');
assert.ok(!site.includes('support-banner-section'), 'The banner must not remain as a full-width footer section.');
assert.ok(site.includes('assets/css/support.css?v=2'), 'The compact header styling must be loaded.');
assert.ok(page.includes('<title>Eye of God — Support</title>'));
assert.ok(page.includes('assets/css/site.css?v=11'), 'The support page must load the exact shared site stylesheet.');
assert.ok(page.includes('fonts.googleapis.com/css2?family=Source+Sans+3'), 'The support page must use the same font as site.html.');
assert.ok(page.includes('<html lang="en" class="eyeofgod-verified">'), 'The standalone support page must make the shared stylesheet body visible.');
assert.ok(page.includes('class="site-header"') && page.includes('class="site-nav"'), 'The support page must share the site header structure.');
assert.ok(page.includes('class="site-footer"'), 'The support page must share the site footer structure.');
assert.ok(page.includes('Send GRAM via TON'));
assert.equal(page.split(address).length - 1, 1, 'The receiving address must appear exactly once.');
assert.ok(page.includes('Do not send native Toncoin (TON) or other assets'));
assert.ok(page.includes('id="copy-gram-address"'));
assert.ok(page.includes('assets/js/site/support.js'));
assert.ok(page.includes("script-src 'self'"), 'The support page must restrict scripts to same-origin files.');
assert.ok(!page.includes(' onclick=') && !page.includes(' onload=') && !page.includes(' onerror='), 'The support page must not use inline event handlers.');
assert.ok(script.includes('navigator.clipboard.writeText'));
assert.ok(css.includes('.support-banner-link'));
assert.ok(css.includes('width: 156px'), 'The desktop banner must be compact.');
assert.ok(css.includes('grid-template-areas: "brand support" "nav nav"'), 'The mobile header must keep the banner beside the brand.');
assert.ok(css.includes('.support-address-row'));
assert.ok(verifier.includes('support.html'));
assert.ok(verifier.includes('support-banner-gram.png'));

process.stdout.write('GRAM support page shared styling, compact header banner, wallet address, and copy-control checks passed.\\n');
