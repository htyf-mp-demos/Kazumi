import { HlsAes128Cbc, stripHlsPkcs7 } from '@/services/hls-aes128';

const { createCipheriv, randomBytes } = require('node:crypto');
const { Buffer } = require('node:buffer');

test('decrypts the NIST AES-128-CBC known answer', () => {
  const hex = (value: string) => new Uint8Array(Buffer.from(value, 'hex'));
  const cipher = new HlsAes128Cbc(
    hex('2b7e151628aed2a6abf7158809cf4f3c'),
    hex('000102030405060708090a0b0c0d0e0f'),
  );
  expect(
    Buffer.from(
      cipher.decrypt(
        hex('7649abac8119b246cee98e9b12e9197d5086cb9b507219ee95db113a917678b2'),
      ),
    ).toString('hex'),
  ).toBe('6bc1bee22e409f96e93d7e117393172aae2d8a571e03ac9c9eb76fac45af8e51');
});

test.each([0, 1, 15, 16, 17, 255, 4096, 262151])(
  'decrypts padded CBC data across chunk boundaries: %i bytes',
  length => {
    const key = randomBytes(16),
      iv = randomBytes(16),
      clear = randomBytes(length);
    const encoder = createCipheriv('aes-128-cbc', key, iv);
    const encrypted = Buffer.concat([encoder.update(clear), encoder.final()]);
    const decoder = new HlsAes128Cbc(key, iv),
      chunks = [];
    for (let offset = 0; offset < encrypted.length; offset += 256 * 1024)
      chunks.push(
        decoder.decrypt(encrypted.subarray(offset, offset + 256 * 1024)),
      );
    expect(
      Buffer.from(stripHlsPkcs7(Buffer.concat(chunks))).equals(clear),
    ).toBe(true);
  },
);

test('rejects invalid keys, IVs, ciphertext alignment and malformed padding', () => {
  expect(
    () => new HlsAes128Cbc(new Uint8Array(15), new Uint8Array(16)),
  ).toThrow();
  expect(
    () => new HlsAes128Cbc(new Uint8Array(16), new Uint8Array(15)),
  ).toThrow();
  const cipher = new HlsAes128Cbc(new Uint8Array(16), new Uint8Array(16));
  expect(() => cipher.decrypt(new Uint8Array(15))).toThrow();
  expect(() => stripHlsPkcs7(new Uint8Array(16))).toThrow();
  const invalid = new Uint8Array(16);
  invalid[15] = 2;
  expect(() => stripHlsPkcs7(invalid)).toThrow();
});
