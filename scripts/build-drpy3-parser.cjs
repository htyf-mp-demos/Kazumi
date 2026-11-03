/* Rebuild the Worker-only parser from the pinned upstream files and the
 * existing JavaScript dependency tree. No native module is required. */
const { createHash } = require('node:crypto');
const { readFileSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const esbuild = require('esbuild');

const root = resolve(__dirname, '..');
const vendor = resolve(root, 'vendor/drpy3-parser');
const sha256 = value => createHash('sha256').update(value).digest('hex');
const sources = {
  'htmlParser.js': '44c4f722534512e68953b83fbfbad89df44d516b5751a0e5eb0d68f44a4e7f82',
  'jsonpathplus.min.js': 'f6ed124c5ae9126499176a2a523dfb2acc9aacfa7521ae15f5ca8f0fff0aa3a3',
};
for (const [name, hash] of Object.entries(sources)) {
  if (sha256(readFileSync(resolve(vendor, name))) !== hash) throw Error(`Parser source mismatch: ${name}`);
}
if (esbuild.version !== '0.25.5') throw Error('Parser generation requires esbuild 0.25.5');
const result = esbuild.buildSync({
  entryPoints: [resolve(vendor, 'htmlParser.js')], bundle:true, platform:'browser',
  format:'esm', minify:true, write:false, legalComments:'none',
});
const code = result.outputFiles[0].text;
const licenses = readFileSync(resolve(vendor, 'LICENSES.txt'), 'utf8');
writeFileSync(resolve(root, 'src/collector/script/drpy3-parser.json'), JSON.stringify({code, licenses}) + '\n');
console.log(`Generated parser: ${Buffer.byteLength(code)} bytes, SHA-256 ${sha256(code)}`);
