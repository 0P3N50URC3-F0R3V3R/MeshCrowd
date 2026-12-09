'use strict';

const fs = require('node:fs');
const path = require('node:path');

// VERSION at the repo root is the single source of the release version (MAJOR.MINOR).
function readVersion(root = path.join(__dirname, '..')) {
  const v = fs.readFileSync(path.join(root, 'VERSION'), 'utf8').trim();
  if (!/^\d+\.\d+$/.test(v)) throw new Error(`VERSION must look like 3.32, got "${v}"`);
  return v;
}

module.exports = { readVersion };
