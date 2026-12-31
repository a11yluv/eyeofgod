'use strict';

const validateToken = require('./validate-token');

function checkClearance(clearance, urlToken, expectedVersion = 9) {
  if (!clearance || clearance.version !== expectedVersion) return { valid: false, reason: 'version' };
  if (typeof clearance.proof !== 'string' || !/^[a-f0-9]{64}$/i.test(clearance.proof)) {
    return { valid: false, reason: 'proof' };
  }
  if (!validateToken(clearance.token) || clearance.token !== urlToken) {
    return { valid: false, reason: 'token' };
  }
  return { valid: true, reason: null };
}

module.exports = checkClearance;