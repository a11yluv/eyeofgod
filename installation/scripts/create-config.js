'use strict';

const fs = require('node:fs');
const path = require('node:path');
const defaults = require('./config-defaults');

function createConfig(destination, options = {}) {
  const target = path.resolve(destination || path.join(__dirname, '..', 'config.json'));
  fs.mkdirSync(path.dirname(target), { recursive: true });
  if (fs.existsSync(target) && !options.force) {
    throw new Error('Refusing to overwrite ' + target + '. Pass --force to replace it.');
  }
  fs.writeFileSync(target, JSON.stringify(defaults, null, 2) + '\n', 'utf8');
  return target;
}

if (require.main === module) {
  try {
    const force = process.argv.includes('--force');
    const requested = process.argv.slice(2).find(value => !value.startsWith('--'));
    const target = createConfig(requested, { force });
    process.stdout.write('Created ' + target + '\n');
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}

module.exports = createConfig;