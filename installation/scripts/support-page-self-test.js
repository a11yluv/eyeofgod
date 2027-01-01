'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const site = read('site.html');
const page = read('support.html');
const siteCss = read('assets/css/site.css');
const supportCss = read('assets/css/support.css');
const script = read('assets/js/site/support.js');
const verifier = read('installation/scripts/verify-installation.js');
const address = 'UQDAwwDICDVjc4IaV8bgvKztgNPy2SbEbxjsM2KmIl4zN9FQ';

assert.ok(site.includes('assets/images/support-banner-gram.png'), 'The main site must show the GRAM support banner.');
assert.ok(site.includes('aria-label="Support Eye of God with GRAM"'));
assert.ok(site.includes('class="support-banner-caption">SUPPORT EOG · GRAM</span>'), 'The banner must explain its destination without relying on tiny artwork text.');
assert.ok(siteCss.includes('flex: 0 1 140px;'), 'The desktop support banner must be slightly more compact.');
assert.ok(siteCss.includes('.support-banner-caption'));
assert.ok(siteCss.includes('width: clamp(96px, 26vw, 108px);'), 'The mobile banner must remain large enough to read.');
assert.ok(site.indexOf('class="support-banner-link"') < site.indexOf('<nav class="site-nav"'), 'The main-site banner must sit beside the brand, before navigation.');
assert.ok(!site.includes('support-banner-section'), 'The main-site banner must not be a full-width footer section.');
assert.ok(site.includes('assets/css/site.css?v=13'));
assert.ok(!site.includes('assets/css/support.css'), 'The main page should not need donation-control styling.');

assert.ok(page.includes('<title>Eye of God — Support</title>'));
assert.ok(page.includes('assets/css/site.css?v=13'), 'The support page must retain the shared typography and base styles.');
assert.ok(page.includes('assets/css/support.css?v=4'), 'The support page must use the updated support-specific stylesheet.');
assert.ok(site.includes('fonts.googleapis.com/css2?family=Source+Sans+3') && page.includes('fonts.googleapis.com/css2?family=Source+Sans+3'));
assert.ok(page.includes('<html lang="en" class="eyeofgod-verified">'), 'Standalone support page must show the styled body.');
assert.ok(page.includes('<header class="support-header">'), 'The support page must have its own header.');
assert.ok(page.includes('<a class="support-return-link" href="site.html#top">'), 'A direct route back to EOG must always be present.');
assert.ok(page.includes('Back to EOG'), 'The return control must be clearly labelled.');
assert.ok(!page.includes('class="site-nav"'), 'The support page must not copy the main-site navigation.');
assert.ok(!page.includes('>About</a>') && !page.includes('>How it works</a>') && !page.includes('>Limitations</a>'), 'Main-site navigation links must be absent from the support page.');
assert.ok(!page.includes('class="support-banner-link"') && !page.includes('support-banner-gram.png'), 'The support page must not show a banner linking back to itself.');
assert.ok(page.includes('<footer class="support-footer">'), 'The support page must have its own footer.');
assert.ok(!page.includes('class="site-footer"'), 'The support page must not duplicate the main-site footer.');
assert.ok(siteCss.includes('.support-banner-link'), 'The main-site banner must be styled by the common site stylesheet.');
assert.ok(siteCss.includes('grid-template-areas: "brand support" "nav nav"'), 'Responsive main-site header layout must live in the common site stylesheet.');
assert.ok(!supportCss.includes('.site-header'), 'Support-specific CSS must not override the common site header.');
assert.ok(!supportCss.includes('.support-banner-link'), 'Support-specific CSS must not override the main-site banner.');
assert.ok(supportCss.includes('.support-header') && supportCss.includes('.support-return-link') && supportCss.includes('.support-footer'));
assert.ok(supportCss.includes('.support-address-row'));
assert.ok(page.includes('Send GRAM via TON'));
assert.equal(page.split(address).length - 1, 1, 'The receiving address must appear exactly once.');
assert.ok(page.includes('Do not send native Toncoin (TON) or other assets'));
assert.ok(page.includes('id="copy-gram-address"'));
assert.ok(page.includes('assets/js/site/support.js?v=2'));
assert.ok(page.includes("script-src 'self'"));
assert.ok(!page.includes(' onclick=') && !page.includes(' onload=') && !page.includes(' onerror='));
assert.ok(script.includes('navigator.clipboard.writeText'));
assert.ok(verifier.includes('support.html') && verifier.includes('support-banner-gram.png'));

function exerciseSupportReturnLinks(initialClearance) {
  let storedClearance = initialClearance;
  const handlers = [{}, {}];
  const links = [
    { href: 'site.html#top', getAttribute() { return 'site.html#top'; }, addEventListener(type, callback) { handlers[0][type] = callback; } },
    { href: 'site.html#top', getAttribute() { return 'site.html#top'; }, addEventListener(type, callback) { handlers[1][type] = callback; } }
  ];
  const copyButton = { disabled: true, textContent: '', addEventListener() {} };
  const statusNode = { textContent: '' };
  const addressNode = { textContent: address };
  const documentStub = {
    querySelectorAll(selector) {
      assert.equal(selector, 'a[href^="site.html"]');
      return links;
    },
    getElementById(id) {
      return ({
        'gram-wallet-address': addressNode,
        'copy-gram-address': copyButton,
        'copy-status': statusNode
      })[id] || null;
    }
  };
  const windowStub = {
    location: { href: 'https://eog.example/project/support.html' },
    sessionStorage: {
      getItem(key) {
        return key === 'eyeofgod.clearance.v9' && storedClearance
          ? JSON.stringify(storedClearance)
          : null;
      }
    }
  };

  vm.runInNewContext(script, {
    document: documentStub,
    window: windowStub,
    navigator: {},
    URL
  });

  return {
    links,
    clickHandlers: handlers,
    setClearance(value) { storedClearance = value; }
  };
}

const validClearance = {
  version: 9,
  deviceProfileVersion: 1,
  token: 'ABCDEFGH',
  proof: 'a'.repeat(64)
};
const returnTest = exerciseSupportReturnLinks(validClearance);
returnTest.links.forEach((link, index) => {
  const url = new URL(link.href);
  assert.equal(url.pathname, '/project/site.html');
  assert.equal(url.searchParams.get('eg'), 'ABCDEFGH', 'Both the logo and Back to EOG must preserve the verified tab token.');
  assert.equal(url.hash, '#top');
});
returnTest.setClearance({ ...validClearance, token: 'JKLMNPQR' });
returnTest.clickHandlers.forEach(handlers => handlers.click());
returnTest.links.forEach(link => {
  assert.equal(new URL(link.href).searchParams.get('eg'), 'JKLMNPQR', 'Both return links must refresh their token immediately before navigation.');
});

const unverifiedReturnTest = exerciseSupportReturnLinks(null);
unverifiedReturnTest.links.forEach(link => {
  assert.equal(new URL(link.href).searchParams.has('eg'), false, 'Unverified tabs must not receive a fabricated token.');
});

process.stdout.write('Banner clarity/responsive sizing, token-preserving support return, standalone support page, GRAM address, and copy-control checks passed.\\n');
