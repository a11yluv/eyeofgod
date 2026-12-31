'use strict';

const fs = require('node:fs');
const defaults = require('./config-defaults');

function validateConfig(config) {
  const errors = [];
  if (!config || config.schemaVersion !== 1) errors.push('schemaVersion must be 1.');
  if (config?.protocol?.clearanceVersion !== defaults.protocol.clearanceVersion) errors.push('Unsupported clearance protocol version.');
  const token = config?.protocol?.sessionToken;
  if (token?.encoding !== 'Base32' || token?.length !== 8 || token?.alphabet?.length !== 32) {
    errors.push('Session token must be eight characters from a 32-character Base32 alphabet.');
  }
  if (config?.decoyWorkload?.maximumDurationMs > 30000) errors.push('Decoy duration cannot exceed 30 seconds.');
  if (config?.decoyWorkload?.maximumMemoryMiB > 16) errors.push('Decoy worker memory cannot exceed 16 MiB.');
  if (config?.decoyWorkload?.maximumWorkersPerPage !== 1) errors.push('Only one decoy worker is permitted per page.');
  for (const [name, stage] of Object.entries(config?.gate?.profiles || {})) {
    if (!Number.isInteger(stage.chainRounds) || stage.chainRounds < 1) errors.push(name + ': chainRounds must be a positive integer.');
    if (!Number.isInteger(stage.memoryMiB) || stage.memoryMiB < 1) errors.push(name + ': memoryMiB must be a positive integer.');
  }
  if (config?.honeypots?.rootAdmin?.maximumWorkBudgetMs > config?.decoyWorkload?.maximumDurationMs) {
    errors.push('Root admin work budget exceeds the global decoy limit.');
  }
  if (config?.honeypots?.bodies?.workBudgetMs > config?.decoyWorkload?.maximumDurationMs) {
    errors.push('Bodies work budget exceeds the global decoy limit.');
  }
  if (config?.restrictions?.infiniteWorkload !== false) errors.push('Infinite workloads must remain disabled.');
  if (config?.restrictions?.collectCredentials !== false) errors.push('Credential collection must remain disabled.');
  return { valid: errors.length === 0, errors };
}

if (require.main === module) {
  try {
    const file = process.argv[2] || require('node:path').join(__dirname, '..', 'config.json');
    const result = validateConfig(JSON.parse(fs.readFileSync(file, 'utf8')));
    if (!result.valid) {
      result.errors.forEach(error => process.stderr.write('- ' + error + '\n'));
      process.exitCode = 1;
    } else process.stdout.write('Configuration is valid.\n');
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}

module.exports = validateConfig;