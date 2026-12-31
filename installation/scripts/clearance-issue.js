'use strict';

const generateToken = require('./generate-token');

function issueClearance(proofResult, options = {}) {
  const proof = String(proofResult && proofResult.proof || '');
  if (!/^[a-f0-9]{64}$/i.test(proof)) throw new Error('A verified 64-character SHA-256 proof is required.');
  return {
    version: Number(options.version || 9),
    token: generateToken(),
    profile: String(options.profile || 'standard'),
    proof: proof.toLowerCase(),
    issuedAt: new Date().toISOString()
  };
}

module.exports = issueClearance;