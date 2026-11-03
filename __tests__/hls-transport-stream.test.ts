import { assertAvcAacTransportStream } from '@/services/hls-transport-stream';
const source = () =>
  new Uint8Array(
    require('node:fs').readFileSync(
      require('node:path').resolve(
        'test-support/media/offline-hls/segment-00.ts.bin',
      ),
    ),
  );
it('accepts actual multiplexed AVC/AAC transport streams', () =>
  expect(() => assertAvcAacTransportStream(source())).not.toThrow());
it('rejects an unsupported declared video stream instead of silently producing audio-only media', () => {
  const data = source();
  let changed = false;
  for (let p = 0; p + 188 <= data.length; p += 188) {
    const control = (data[p + 3] >> 4) & 3;
    if (!(control & 1) || !(data[p + 1] & 64)) continue;
    let start = p + 4 + (control & 2 ? data[p + 4] + 1 : 0);
    start += data[start] + 1;
    if (data[start] !== 2) continue;
    const stream =
      start + 12 + ((data[start + 10] & 15) << 8) + data[start + 11];
    if (data[stream] === 0x1b) {
      data[stream] = 0x24;
      changed = true;
      break;
    }
  }
  expect(changed).toBe(true);
  expect(() => assertAvcAacTransportStream(data)).toThrow('0x24');
});
