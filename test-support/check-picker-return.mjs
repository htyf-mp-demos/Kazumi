// Pass a baseline and one or more settled return screenshots on the 402pt iPhone.
// The clock on the left changes during testing. Compare the entire right 30%
// above the sheet, including the capsule and the colored outer border.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PNG } from 'pngjs';

const files = process.argv.slice(2);
assert.ok(files.length >= 2, 'Expected a baseline and at least one return screenshot');
const read = file => {
  const { width, height, data } = PNG.sync.read(fs.readFileSync(file));
  assert.equal(width, 1206);
  assert.equal(height, 2622);
  // The reported block starts at 70% of the width. Sample below the status
  // icons and above the capsule, even when both screenshots look identical.
  let black = 0;
  let total = 0;
  for (let y = 140; y < 200; y++) {
    for (let x = 870; x < 1170; x++) {
      const i = (width * y + x) * 4;
      if (Math.max(data[i], data[i + 1], data[i + 2]) <= 5) black++;
      total++;
    }
  }
  assert.ok(black / total < 0.95, `${file}: black region above the capsule`);
  const rows = [];
  for (let y = 0; y < 310; y++) {
    rows.push(
      data.subarray(
        (width * y + Math.floor(width * 0.7)) * 4,
        width * (y + 1) * 4,
      ),
    );
  }
  return Buffer.concat(rows);
};
const before = read(files[0]);
for (const file of files.slice(1)) {
  const after = read(file);
  let changed = 0;
  for (let i = 0; i < before.length; i += 4) {
    if (!before.subarray(i, i + 3).equals(after.subarray(i, i + 3))) changed++;
  }
  console.log(file, changed, 'of', before.length / 4, 'pixels changed');
  assert.equal(changed, 0);
}
