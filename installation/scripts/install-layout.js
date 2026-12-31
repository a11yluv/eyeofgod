'use strict';

const fs = require('node:fs');
const path = require('node:path');

const directories = [
  'assets/images',
  'assets/css',
  'assets/js/gate',
  'assets/js/site',
  'assets/js/decoys',
  'assets/js/workers',
  'installation/scripts',
  'guides',
  'v2'
];

function createLayout(rootDirectory) {
  const root = path.resolve(rootDirectory || process.cwd());
  directories.forEach(directory => fs.mkdirSync(path.join(root, directory), { recursive: true }));
  return directories.map(directory => path.join(root, directory));
}

if (require.main === module) {
  try {
    const created = createLayout(process.argv[2] || process.cwd());
    created.forEach(directory => process.stdout.write(directory + '\n'));
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}

module.exports = createLayout;