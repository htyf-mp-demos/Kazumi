// Node-only fixture IO stays outside the RN TypeScript/production boundary.
// Raw JSON goes through the actual rule decoder to retain numeric-key order.
const fs = require('node:fs');
const path = require('node:path');
module.exports = [
  ['source-uri184/cases.json', 'source-uri184/source-results.json'],
  ['source-uri184/port-cases.json', 'source-uri184/port-source-results.json'],
  ['source-uri187/cases.json', 'source-uri187/source-results.json'],
  ['source-uri187/boundary-cases.json', 'source-uri187/boundary-source-results.json'],
].map(([input, output]) => [
  fs.readFileSync(path.join(__dirname, input), 'utf8'),
  JSON.parse(fs.readFileSync(path.join(__dirname, output), 'utf8')),
]);
