'use strict';

const fs = require('node:fs');
const path = require('node:path');

const templates = {
  admin: '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Administration</title>\n<link rel="stylesheet" href="assets/css/admin.css">\n<script defer src="assets/js/decoys/decoy-workload.js"></script>\n<script defer src="assets/js/decoys/admin.js"></script>\n</head>\n<body><main><h1>System overview</h1><p id="job-state">Starting</p><span id="job-fill"></span><span id="job-percent">0%</span><p id="job-label">Initialising</p><p id="job-detail">Preparing</p></main></body>\n</html>\n',
  bodies: '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>THE BODIES</title>\n<script defer src="../assets/js/decoys/decoy-workload.js"></script>\n<script defer src="../assets/js/decoys/bodies.js"></script>\n</head>\n<body><center><img class="body-image" alt="Cat photograph" width="320" height="240"></center></body>\n</html>\n'
};

function renderHoneypot(kind, destination) {
  if (!Object.prototype.hasOwnProperty.call(templates, kind)) throw new Error('Unknown honeypot kind: ' + kind);
  const target = path.resolve(destination);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, templates[kind], 'utf8');
  return target;
}

module.exports = renderHoneypot;