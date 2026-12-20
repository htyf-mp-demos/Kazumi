// 402 x 874pt simulator, portrait. Sample the label region of each row
// from the matching accessibility snapshot, excluding the watermarked edges.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PNG } from 'pngjs';

const args = process.argv.slice(2);
const dark = args[0] === '--dark';
const [snapshot, ...frames] = dark ? args.slice(1) : args;
const rows = JSON.parse(fs.readFileSync(snapshot, 'utf8'))
  .filter(row => /^\d+\.\d+x$/.test(row.AXLabel))
  .map(row => row.frame);
assert.equal(rows.length, 12);
assert.ok(frames.length);
const missing = [];
for (const file of frames) {
  const { width, height, data } = PNG.sync.read(fs.readFileSync(file));
  assert.equal(width, 1206);
  assert.equal(height, 2622);
  const counts = rows.map(row => {
    const center = Math.round(3 * (row.y + row.height / 2));
    let ink = 0;
    for (let y = center - 29; y < center + 29; y++) {
      for (let x = Math.round(3 * row.x) + 36; x < 3 * (row.x + 70); x++) {
        const offset = 4 * (y * width + x);
        const peak = Math.max(data[offset], data[offset + 1], data[offset + 2]);
        if (dark ? peak > 150 : peak < 165) ink++;
      }
    }
    return ink;
  });
  console.log(file, 'minimum contrasting pixels per label', Math.min(...counts));
  if (counts.some(count => count < 100)) missing.push(file);
}
assert.deepEqual(missing, [], 'Speed menu has blank labels');
