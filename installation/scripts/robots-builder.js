'use strict';

function normaliseBasePath(value) {
  const path = String(value || '/').trim();
  if (!path.startsWith('/') || /[?#\\]/.test(path) || /(^|\/)\.{1,2}(?:\/|$)/.test(path) || path.includes('//')) {
    throw new Error('Base path must be an absolute URL path without query, fragment, backslash or dot segments.');
  }
  return path === '/' ? '' : path.replace(/\/$/, '');
}

function addDirectiveRules(existingText, directive, rules) {
  const name = String(directive || '').trim().toLowerCase();
  if (!['allow', 'disallow'].includes(name)) throw new Error('Only Allow and Disallow robots directives are supported.');
  if (!Array.isArray(rules)) throw new Error('Rules must be supplied as an array.');

  const lines = String(existingText || '').replace(/\r\n?/g, '\n').split('\n');
  while (lines.length && lines[lines.length - 1] === '') lines.pop();

  const wildcardStarts = [];
  for (let index = 0; index < lines.length; index++) {
    if (/^\s*User-agent:\s*\*\s*$/i.test(lines[index])) wildcardStarts.push(index);
  }
  if (!wildcardStarts.length) {
    if (lines.length) lines.push('');
    lines.push('User-agent: *');
    wildcardStarts.push(lines.length - 1);
  }

  const start = wildcardStarts[wildcardStarts.length - 1];
  let end = lines.length;
  for (let index = start + 1; index < lines.length; index++) {
    if (/^\s*User-agent:/i.test(lines[index])) { end = index; break; }
  }

  const present = new Set();
  for (const line of lines) {
    const match = line.match(/^\s*(Allow|Disallow):\s*(.*?)\s*$/i);
    if (match && match[1].toLowerCase() === name) present.add(match[2]);
  }

  const additions = [];
  for (const rule of rules) {
    if (typeof rule !== 'string' || !rule.startsWith('/')) {
      throw new Error('Robots rule paths must begin with /.');
    }
    if (!present.has(rule)) {
      additions.push((name === 'allow' ? 'Allow: ' : 'Disallow: ') + rule);
      present.add(rule);
    }
  }
  if (additions.length) lines.splice(end, 0, ...additions);
  return lines.join('\n') + '\n';
}

function addDisallowRules(existingText, paths) {
  return addDirectiveRules(existingText || 'User-agent: *\n', 'disallow', paths);
}

function buildEogRobots(existingText, basePath = '/') {
  const prefix = normaliseBasePath(basePath);
  const eogPath = prefix + '/eyeofgod';
  const disallow = [
    eogPath + '/admin.html',
    eogPath + '/v2/admin.html',
    eogPath + '/creator/',
    '/*?eg=',
    '/*&eg='
  ];
  const allow = [
    prefix + '/assets/',
    eogPath + '/assets/'
  ];
  let output = addDirectiveRules(existingText || 'User-agent: *\n', 'disallow', disallow);
  output = addDirectiveRules(output, 'allow', allow);
  return output;
}

module.exports = addDisallowRules;
module.exports.buildEogRobots = buildEogRobots;
module.exports.normaliseBasePath = normaliseBasePath;
