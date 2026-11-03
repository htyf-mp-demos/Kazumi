/** AES-128-CBC decoding for HLS AES-128 segments. Each decoder owns its CBC
 * chaining state so aligned reads may be streamed without changing the IV. */
function multiply(a: number, b: number): number {
  let result = 0;
  while (b) {
    if (b & 1) result ^= a;
    a = ((a << 1) ^ (a & 0x80 ? 0x11b : 0)) & 0xff;
    b >>>= 1;
  }
  return result;
}

const sbox = new Uint8Array(256),
  inverseSbox = new Uint8Array(256);
const mix9 = new Uint8Array(256),
  mix11 = new Uint8Array(256);
const mix13 = new Uint8Array(256),
  mix14 = new Uint8Array(256);
for (let value = 0; value < 256; value++) {
  let inverse = value ? 1 : 0,
    power = value,
    exponent = 254;
  while (exponent) {
    if (exponent & 1) inverse = multiply(inverse, power);
    power = multiply(power, power);
    exponent >>>= 1;
  }
  const rotate = (bits: number) =>
    ((inverse << bits) | (inverse >>> (8 - bits))) & 0xff;
  const substituted =
    inverse ^ rotate(1) ^ rotate(2) ^ rotate(3) ^ rotate(4) ^ 0x63;
  sbox[value] = substituted;
  inverseSbox[substituted] = value;
  mix9[value] = multiply(value, 9);
  mix11[value] = multiply(value, 11);
  mix13[value] = multiply(value, 13);
  mix14[value] = multiply(value, 14);
}

/** Streaming CBC state for 16-byte aligned ciphertext with a 16-byte key/IV. */
export class HlsAes128Cbc {
  private readonly keys = new Uint8Array(176);
  private readonly previous: Uint8Array;

  constructor(key: Uint8Array, iv: Uint8Array) {
    if (key.length !== 16 || iv.length !== 16)
      throw Error('AES-128 密钥或 IV 长度无效');
    this.keys.set(key);
    this.previous = Uint8Array.from(iv);
    const word = new Uint8Array(4);
    let produced = 16,
      round = 1;
    while (produced < this.keys.length) {
      word.set(this.keys.subarray(produced - 4, produced));
      if (produced % 16 === 0) {
        const first = word[0];
        word[0] = sbox[word[1]] ^ round;
        word[1] = sbox[word[2]];
        word[2] = sbox[word[3]];
        word[3] = sbox[first];
        round = multiply(round, 2);
      }
      for (let i = 0; i < 4; i++, produced++)
        this.keys[produced] = this.keys[produced - 16] ^ word[i];
    }
  }

  decrypt(data: Uint8Array): Uint8Array {
    if (data.length % 16) throw Error('AES-128 密文长度无效');
    const result = new Uint8Array(data.length),
      state = new Uint8Array(16),
      shifted = new Uint8Array(16);
    const addKey = (round: number) => {
      for (let i = 0; i < 16; i++) state[i] ^= this.keys[round * 16 + i];
    };
    for (let offset = 0; offset < data.length; offset += 16) {
      state.set(data.subarray(offset, offset + 16));
      addKey(10);
      for (let round = 9; round >= 0; round--) {
        shifted.set(state);
        for (let col = 0; col < 4; col++)
          for (let row = 0; row < 4; row++)
            state[col * 4 + row] =
              inverseSbox[shifted[((col - row + 4) % 4) * 4 + row]];
        addKey(round);
        if (round)
          for (let col = 0; col < 4; col++) {
            const i = col * 4,
              a = state[i],
              b = state[i + 1],
              c = state[i + 2],
              d = state[i + 3];
            state[i] = mix14[a] ^ mix11[b] ^ mix13[c] ^ mix9[d];
            state[i + 1] = mix9[a] ^ mix14[b] ^ mix11[c] ^ mix13[d];
            state[i + 2] = mix13[a] ^ mix9[b] ^ mix14[c] ^ mix11[d];
            state[i + 3] = mix11[a] ^ mix13[b] ^ mix9[c] ^ mix14[d];
          }
      }
      for (let i = 0; i < 16; i++)
        result[offset + i] = state[i] ^ this.previous[i];
      this.previous.set(data.subarray(offset, offset + 16));
    }
    return result;
  }
}

/** Validate and remove PKCS#7 padding from the final decrypted block(s). */
export function stripHlsPkcs7(data: Uint8Array): Uint8Array {
  if (data.length < 16 || data.length % 16)
    throw Error('PKCS#7 invalid length');
  const count = data[data.length - 1];
  if (!count || count > 16) throw Error('PKCS#7 padding byte out of range');
  for (let i = data.length - count; i < data.length; i++)
    if (data[i] !== count) throw Error('PKCS#7 invalid padding byte');
  return data.subarray(0, data.length - count);
}
