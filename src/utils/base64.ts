/** UTF-8 Basic Auth 编码，不依赖 Node Buffer 或浏览器 btoa。 */
export function base64(text: string): string {
  const bytes = encodeURIComponent(text).replace(/%([0-9A-F]{2})/g, (_, n) =>
    String.fromCharCode(parseInt(n, 16)),
  );
  const alphabet =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes.charCodeAt(i);
    const b = bytes.charCodeAt(i + 1);
    const c = bytes.charCodeAt(i + 2);
    out +=
      alphabet[a >> 2] +
      alphabet[((a & 3) << 4) | ((b || 0) >> 4)] +
      (Number.isNaN(b) ? '=' : alphabet[((b & 15) << 2) | ((c || 0) >> 6)]) +
      (Number.isNaN(c) ? '=' : alphabet[c & 63]);
  }
  return out;
}
/** 接受标准或 URL-safe Base64，返回严格 UTF-8 文本。 */
export function decodeBase64(input: string): string {
  const value = decodeURIComponent(input)
    .replace(/\s/g, '')
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .replace(/=+$/, '');
  if (!value || /[^A-Za-z0-9+/]/.test(value) || value.length % 4 === 1) {
    throw new Error('无效 Base64 规则链接');
  }
  const alphabet =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const bytes: number[] = [];
  let bits = 0,
    buffer = 0;
  for (const char of value) {
    buffer = (buffer << 6) | alphabet.indexOf(char);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 255);
    }
  }
  return decodeURIComponent(
    bytes.map(b => `%${b.toString(16).padStart(2, '0')}`).join(''),
  );
}

/** Binary Base64 conversion for mini-program code without a separate package. */
export function encodeBase64Bytes(bytes: Uint8Array): string {
  const alphabet =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const parts: string[] = [];
  let part = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i],
      b = bytes[i + 1],
      c = bytes[i + 2];
    part += alphabet[a >> 2] + alphabet[((a & 3) << 4) | ((b ?? 0) >> 4)];
    part += b === undefined ? '=' : alphabet[((b & 15) << 2) | ((c ?? 0) >> 6)];
    part += c === undefined ? '=' : alphabet[c & 63];
    if (part.length >= 16384) {
      parts.push(part);
      part = '';
    }
  }
  parts.push(part);
  return parts.join('');
}

export function decodeBase64Bytes(input: string): Uint8Array {
  const padding = input.endsWith('==') ? 2 : input.endsWith('=') ? 1 : 0;
  if (
    input.length % 4 !== 0 ||
    (padding > 0 && input.length < 4) ||
    /[^A-Za-z0-9+/]/.test(input.slice(0, input.length - padding))
  )
    throw Error('无效 Base64 数据');
  const alphabet =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const output = new Uint8Array((input.length / 4) * 3 - padding);
  let offset = 0;
  for (let i = 0; i < input.length; i += 4) {
    const a = alphabet.indexOf(input[i]),
      b = alphabet.indexOf(input[i + 1]);
    const c = alphabet.indexOf(input[i + 2]),
      d = alphabet.indexOf(input[i + 3]);
    if (offset < output.length) output[offset++] = (a << 2) | (b >> 4);
    if (offset < output.length) output[offset++] = (b << 4) | (c >> 2);
    if (offset < output.length) output[offset++] = (c << 6) | d;
  }
  return output;
}
