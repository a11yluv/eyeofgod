'use strict';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TOKEN_PATTERN = /^[A-HJ-NP-Z2-9]{8}$/;

function validateToken(value) {
  return typeof value === 'string' && TOKEN_PATTERN.test(value) &&
    Array.from(value).every(character => ALPHABET.includes(character));
}

module.exports = validateToken;