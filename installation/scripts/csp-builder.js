'use strict';

function buildPolicy(options = {}) {
  const directives = [
    "default-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self'",
    "img-src 'self' data:",
    "worker-src 'self'",
    "connect-src 'self'",
    "form-action 'self'",
    "frame-src 'none'",
    "upgrade-insecure-requests"
  ];
  if (options.googleFonts) {
    directives[4] = "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com";
    directives.push("font-src 'self' https://fonts.gstatic.com");
  }
  if (options.catImageService) directives[5] += ' https://cataas.com';
  if (options.noStyles) {
    directives[4] = "style-src 'none'";
    directives.push("style-src-attr 'none'");
  }
  return directives.join('; ');
}

module.exports = buildPolicy;