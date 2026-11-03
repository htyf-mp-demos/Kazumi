/** Dart Utf8Decoder-style strict/replacement decoding across file chunks. */
export class SourceHistoryUtf8Decoder {
  private tail: number[] = [];
  private first = true;
  constructor(private allowMalformed = false) {}
  convert(bytes: Uint8Array, final = false) {
    const input = this.tail.concat(Array.from(bytes));
    this.tail = [];
    let result = '',
      index = 0;
    const invalid = () => {
      if (!this.allowMalformed) throw Error('Malformed history UTF8');
      result += '\ufffd';
    };
    while (index < input.length) {
      const lead = input[index];
      if (lead < 0x80) {
        result += String.fromCharCode(lead);
        index++;
        continue;
      }
      const count =
        lead >= 0xc2 && lead <= 0xdf
          ? 2
          : lead >= 0xe0 && lead <= 0xef
            ? 3
            : lead >= 0xf0 && lead <= 0xf4
              ? 4
              : 0;
      if (!count) {
        invalid();
        index++;
        continue;
      }
      let cp = lead & (0x7f >> count),
        consumed = 1,
        malformed = false;
      while (consumed < count && index + consumed < input.length) {
        const byte = input[index + consumed];
        if (
          byte < 0x80 ||
          byte > 0xbf ||
          (consumed === 1 &&
            ((lead === 0xe0 && byte < 0xa0) ||
              (lead === 0xed && byte > 0x9f) ||
              (lead === 0xf0 && byte < 0x90) ||
              (lead === 0xf4 && byte > 0x8f)))
        ) {
          malformed = true;
          break;
        }
        cp = cp * 64 + (byte & 63);
        consumed++;
      }
      if (malformed) {
        invalid();
        index += consumed;
        continue;
      }
      if (consumed < count) {
        if (!final) {
          this.tail = input.slice(index);
          break;
        }
        invalid();
        index += consumed;
        continue;
      }
      result += String.fromCodePoint(cp);
      index += count;
    }
    if (this.first && result.length) {
      this.first = false;
      if (result.startsWith('\ufeff')) result = result.slice(1);
    }
    return result;
  }
}
