'use strict';

const { randomBytes } = require('node:crypto');
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateToken() {
  const bytes = randomBytes(8);
  let token = '';
  for (const byte of bytes) token += ALPHABET[byte & 31];
  return token;
}

if (require.main === module) process.stdout.write(generateToken() + '\n');

module.exports = generateToken;