import { decodeBase64Bytes, encodeBase64Bytes } from '@/utils/base64';
const { Buffer } = require('node:buffer');

test('binary Base64 round trips media-like data and handles padding', () => {
  for (const length of [0, 1, 2, 3, 257, 256 * 1024]) {
    const bytes = Uint8Array.from({ length }, (_, i) => (i * 113 + 251) % 256);
    const encoded = encodeBase64Bytes(bytes);
    expect(encoded).toBe(Buffer.from(bytes).toString('base64'));
    expect(decodeBase64Bytes(encoded)).toEqual(bytes);
  }
});

test('decodes a large file without exhausting the regular-expression stack', () => {
  const encoded = 'A'.repeat(8 * 1024 * 1024);
  const decoded = decodeBase64Bytes(encoded);
  expect(decoded.length).toBe(6 * 1024 * 1024);
  expect(decoded[decoded.length - 1]).toBe(0);
});

test.each(['A', 'AA=A', 'AA==AA==', 'ab-_', '!!!!'])(
  'rejects malformed binary Base64 %s',
  input => {
    expect(() => decodeBase64Bytes(input)).toThrow('无效 Base64 数据');
  },
);
