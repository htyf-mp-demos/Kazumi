/** UTF-8 only: reject unpaired surrogates instead of fabricating bytes. */
export function strictUtf8Bytes(text: string, limit: number): Uint8Array {
  let length = 0;
  for (const char of text) {
    const cp = char.codePointAt(0)!;
    if (cp >= 0xd800 && cp <= 0xdfff) throw Error('当前网络接口未保留响应原始字节');
    length += cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
    if (length > limit) throw Error('响应过大');
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const char of text) {
    const cp = char.codePointAt(0)!;
    if (cp < 0x80) bytes[offset++] = cp;
    else if (cp < 0x800) {
      bytes[offset++] = 0xc0 | (cp >> 6); bytes[offset++] = 0x80 | (cp & 63);
    } else if (cp < 0x10000) {
      bytes[offset++] = 0xe0 | (cp >> 12); bytes[offset++] = 0x80 | ((cp >> 6) & 63); bytes[offset++] = 0x80 | (cp & 63);
    } else {
      bytes[offset++] = 0xf0 | (cp >> 18); bytes[offset++] = 0x80 | ((cp >> 12) & 63);
      bytes[offset++] = 0x80 | ((cp >> 6) & 63); bytes[offset++] = 0x80 | (cp & 63);
    }
  }
  return bytes;
}

