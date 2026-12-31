'use strict';

function addDisallowRules(existingText, paths) {
  const lines = String(existingText || 'User-agent: *').split(/\r?\n/).filter(Boolean);
  if (!lines.some(line => /^User-agent:\s*\*/i.test(line))) lines.unshift('User-agent: *');
  const present = new Set(lines.filter(line => /^Disallow:/i.test(line)).map(line => line.replace(/^Disallow:\s*/i, '')));
  for (const path of paths) {
    if (typeof path !== 'string' || !path.startsWith('/')) throw new Error('Disallow paths must begin with /.');
    if (!present.has(path)) { lines.push('Disallow: ' + path); present.add(path); }
  }
  return lines.join('\n') + '\n';
}

module.exports = addDisallowRules;