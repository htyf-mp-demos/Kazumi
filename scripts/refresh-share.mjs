import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const platform = process.argv[2] ?? 'ios';
if (!['ios', 'android'].includes(platform)) throw new Error('ios/android only');
const from = path.join(root, 'artifacts', platform);
const config = JSON.parse(fs.readFileSync(path.join(from, 'app.json'), 'utf8'));
const current = JSON.parse(
  fs.readFileSync(path.join(root, 'app.json'), 'utf8'),
).htyf;
for (const key of [
  'appid',
  'version',
  'name',
  'type',
  'appUrlConfig',
  'zipUrl',
])
  if (config[key] !== current[key])
    throw new Error(`Build/config mismatch: ${key}`);
const url = `https://mp.dagouzhi.com/share?data=${encodeURIComponent(JSON.stringify(config))}`;
const qr = path.join(from, 'qrcode.png');
const png = PNG.sync.read(fs.readFileSync(qr));
const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
if (!decoded || decoded.data !== url)
  throw new Error('QR payload differs from current built share URL');
const assets = path.join(root, 'docs/assets');
fs.mkdirSync(assets, { recursive: true });
fs.copyFileSync(qr, path.join(assets, 'htyf-share-qr.png'));
fs.writeFileSync(path.join(assets, 'share-url.txt'), url + '\n');
const readme = path.join(root, 'README.md');
if (fs.existsSync(readme)) {
  let text = fs.readFileSync(readme, 'utf8');
  text = text.replace(/^\[htyf-share\]:.*$/m, `[htyf-share]: ${url}`);
  fs.writeFileSync(readme, text);
}
fs.writeFileSync(
  path.join(root, '.htyf-migration/evidence/qr-verification.json'),
  JSON.stringify(
    {
      verifiedAt: new Date().toISOString(),
      platform,
      decoder: 'jsQR 1.4.0 + pngjs 7.0.0',
      matchesShareUrl: true,
      config,
      qrSha256: crypto
        .createHash('sha256')
        .update(fs.readFileSync(qr))
        .digest('hex'),
    },
    null,
    2,
  ),
);
console.log(
  `Verified and copied ${platform} share QR: docs/assets/htyf-share-qr.png`,
);
