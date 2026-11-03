#!/usr/bin/env node
import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';

// CLI 可能在 Repack 编译错误时仍返回 0；迁移交付必须同时核对日志与 ZIP 实际内容。
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const cli = path.join(
  path.dirname(require.resolve('@htyf-mp/cli/package.json')),
  'src/index.mjs',
);
const AdmZip = createRequire(cli)('adm-zip');
const platform = process.argv[2] ?? 'ios';
if (!['ios', 'android'].includes(platform)) {
  throw new Error('platform 必须为 ios 或 android');
}
function calculateInputHash() {
  const hash = crypto.createHash('sha256');
  function hashPath(relative) {
    const abs = path.join(root, relative),
      stat = fs.statSync(abs);
    if (stat.isDirectory()) {
      for (const child of fs.readdirSync(abs).sort())
        hashPath(path.join(relative, child));
    } else {
      hash.update(relative + '\0');
      hash.update(fs.readFileSync(abs));
    }
  }
  for (const name of [
    'src',
    'assets',
    'app.json',
    'package.json',
    'package-lock.json',
    'webpack.config.mjs',
    'babel.config.js',
    'react-native.config.js',
    'tsconfig.json',
    'scripts/build.mjs',
  ])
    hashPath(name);
  return hash.digest('hex');
}
const inputSha256 = calculateInputHash();
const folder = path.join(root, '.htyf-migration/evidence');
fs.mkdirSync(folder, { recursive: true });
const logPath = path.join(folder, `build-${platform}.log`);
const child = spawn(
  process.execPath,
  [
    cli,
    'build',
    '--non-interactive',
    '--project',
    root,
    '--platform',
    platform,
  ],
  { cwd: root, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] },
);
let output = '';
for (const stream of [child.stdout, child.stderr]) {
  stream.on('data', data => {
    output += data.toString();
    process.stdout.write(data);
  });
}
const status = await new Promise((resolve, reject) => {
  child.once('error', reject);
  child.once('close', resolve);
});
fs.writeFileSync(logPath, output);
const clean = output.replace(/\u001b\[[0-9;]*m/g, '');
if (
  status !== 0 ||
  /Compilation failed|compiled with [1-9]\d* errors|ERROR in /i.test(clean)
) {
  throw new Error(`HTYF ${platform} 编译失败；详见 ${logPath}`);
}
if (calculateInputHash() !== inputSha256)
  throw new Error('构建期间输入发生变化，请基于当前代码重新构建');
const archive = path.join(root, 'dist/dist.dgz');
if (!fs.existsSync(archive)) {
  throw new Error('CLI 没有生成 dist/dist.dgz');
}
const zip = new AdmZip(archive);
const bundles = zip
  .getEntries()
  .filter(entry => /\.(?:js)?bundle$/.test(entry.entryName));
if (!bundles.length || bundles.every(entry => entry.getData().length < 4096)) {
  throw new Error('构建包缺少可执行 bundle，不能交付');
}
const dest = path.join(root, 'artifacts', platform);
fs.mkdirSync(dest, { recursive: true });
for (const name of ['dist.dgz', 'app.json', 'qrcode.png', 'manifest.json']) {
  const from = path.join(root, 'dist', name);
  if (fs.existsSync(from)) {
    fs.copyFileSync(from, path.join(dest, name));
  }
}
fs.writeFileSync(
  path.join(dest, 'verification.json'),
  JSON.stringify(
    {
      platform,
      builtAt: new Date().toISOString(),
      cliVersion: require('@htyf-mp/cli/package.json').version,
      inputSha256,
      archiveSha256: crypto
        .createHash('sha256')
        .update(fs.readFileSync(archive))
        .digest('hex'),
      version: JSON.parse(
        fs.readFileSync(path.join(root, 'dist/app.json'), 'utf8'),
      ).version,
      bundles: bundles.map(entry => ({
        name: entry.entryName,
        bytes: entry.getData().length,
      })),
      archiveBytes: fs.statSync(archive).size,
    },
    null,
    2,
  ),
);
const verified = JSON.parse(
  fs.readFileSync(path.join(dest, 'verification.json'), 'utf8'),
);
const versionEvidence = path.join(folder, 'builds', verified.version);
fs.mkdirSync(versionEvidence, { recursive: true });
fs.copyFileSync(
  path.join(dest, 'verification.json'),
  path.join(versionEvidence, `${platform}.json`),
);
console.log(`\n已严格验证 ${platform} 构建：${dest}\n`);
