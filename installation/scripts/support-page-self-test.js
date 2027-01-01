'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const site = read('site.html');
const page = read('support.html');
const siteCss = read('assets/css/site.css');
const supportCss = read('assets/css/support.css');
const script = read('assets/js/site/support.js');
const verifier = read('installation/scripts/verify-installation.js');
const address = 'UQDAwwDICDVjc4IaV8bgvKztgNPy2SbEbxjsM2KmIl4zN9FQ';

function header(html) {
  const match = html.match(/<header class="site-header">[\s\S]*?<\/header>/);
  assert.ok(match, 'Every public page must have the shared site header.');
  return match[0].replace(/href="[^"]*"/g, 'href="#"');
}

function footer(html) {
  const match = html.match(/<footer class="site-footer">[\s\S]*?<\/footer>/);
  assert.ok(match, 'Every public page must have the shared site footer.');
  return match[0];
}

assert.ok(site.includes('assets/images/support-banner-gram.png'), 'The site must show the GRAM support banner.');
assert.ok(site.indexOf('class="support-banner-link"') < site.indexOf('<nav class="site-nav"'), 'The banner must sit beside the brand, before navigation.');
assert.ok(!site.includes('support-banner-section'), 'The banner must not be a full-width footer section.');
assert.ok(site.includes('assets/css/site.css?v=12'));
assert.ok(!site.includes('assets/css/support.css'), 'The main page should not need donation-control styling.');
assert.ok(page.includes('<title>Eye of God — Support</title>'));
assert.ok(page.includes('assets/css/site.css?v=12'), 'Both pages must use the exact same shared site stylesheet version.');
assert.ok(page.includes('assets/css/support.css?v=3'), 'The support page may load only its address-control additions.');
assert.ok(site.includes('fonts.googleapis.com/css2?family=Source+Sans+3') && page.includes('fonts.googleapis.com/css2?family=Source+Sans+3'));
assert.ok(page.includes('<html lang="en" class="eyeofgod-verified">'), 'Standalone support page must show the shared-styled body.');
assert.equal(header(site), header(page), 'The site and support page header markup must be identical apart from link destinations.');
assert.equal(footer(site), footer(page), 'The site and support page footer markup must be identical.');
assert.ok(siteCss.includes('.support-banner-link'), 'The banner must be styled by the common site stylesheet.');
assert.ok(siteCss.includes('grid-template-areas: "brand support" "nav nav"'), 'Responsive shared header layout must live in the common site stylesheet.');
assert.ok(!supportCss.includes('.site-header'), 'Support-specific CSS must not override the common site header.');
assert.ok(!supportCss.includes('.support-banner-link'), 'Support-specific CSS must not override the common banner.');
assert.ok(supportCss.includes('.support-address-row'));
assert.ok(page.includes('Send GRAM via TON'));
assert.equal(page.split(address).length - 1, 1, 'The receiving address must appear exactly once.');
assert.ok(page.includes('Do not send native Toncoin (TON) or other assets'));
assert.ok(page.includes('id="copy-gram-address"'));
assert.ok(page.includes('assets/js/site/support.js'));
assert.ok(page.includes("script-src 'self'"));
assert.ok(!page.includes(' onclick=') && !page.includes(' onload=') && !page.includes(' onerror='));
assert.ok(script.includes('navigator.clipboard.writeText'));
assert.ok(verifier.includes('support.html') && verifier.includes('support-banner-gram.png'));

process.stdout.write('Shared site/support page chrome, GRAM banner layout, wallet address, and copy-control checks passed.\\n');
