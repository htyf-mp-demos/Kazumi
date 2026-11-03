import { base64 } from '@/utils/base64';

export type SourceDavAuthMode = 'none' | 'basic' | 'digest';
export type SourceDigestParts = Record<
  'nonce' | 'realm' | 'qop' | 'opaque' | 'algorithm' | 'entityBody',
  string
>;
export type SourceDavAuthPrimitives = {
  md5: (text: string) => Promise<string>;
  nonce: () => Promise<string>;
};

/** Dart UTF8Encoder replaces unpaired UTF16 surrogates. Normalize before
 * either platform's native digest implementation or the Basic UTF8 encoder. */
export function sourceDavWellFormed(text: string) {
  let output = '';
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        output += text[i] + text[++i];
      } else output += '\ufffd';
    } else output += c >= 0xdc00 && c <= 0xdfff ? '\ufffd' : text[i];
  }
  return output;
}
function trimQuotes(text: string) {
  let start = 0,
    end = text.length;
  while (start < end && text[start] === '"') start++;
  while (end > start && text[end - 1] === '"') end--;
  return text.slice(start, end);
}
/** Installed DigestParts parser, including its case-sensitive substring keys
 * and comma splitting. Do not silently replace it with an RFC normalizer. */
export function parseSourceDigestParts(
  header: string | null,
): SourceDigestParts {
  const parts: SourceDigestParts = {
    nonce: '',
    realm: '',
    qop: '',
    opaque: '',
    algorithm: '',
    entityBody: '',
  };
  if (header !== null)
    for (const segment of header.split(','))
      for (const key of Object.keys(parts) as (keyof SourceDigestParts)[]) {
        if (segment.includes(key)) {
          const index = segment.indexOf('=');
          if (segment.length - 1 > index)
            parts[key] = trimQuotes(segment.slice(index + 1));
        }
      }
  return parts;
}
export class SourceDavAuth {
  mode: SourceDavAuthMode = 'none';
  parts = parseSourceDigestParts(null);
  constructor(
    readonly user: string,
    readonly password: string,
    private readonly primitives: SourceDavAuthPrimitives,
  ) {}
  /** WdDio.req: prefer Digest at the first401; only a digest stale=true
   * challenge can replace an already selected authentication mechanism. */
  challenge(header: string | null) {
    const lower = header?.toLowerCase() ?? '';
    if (this.mode === 'none') {
      if (lower.includes('digest')) {
        this.mode = 'digest';
        this.parts = parseSourceDigestParts(header);
        return true;
      }
      if (lower.includes('basic')) {
        this.mode = 'basic';
        return true;
      }
    } else if (this.mode === 'digest' && lower.includes('stale=true')) {
      this.parts = parseSourceDigestParts(header);
      return true;
    }
    return false;
  }
  async authorize(method: string, path: string): Promise<string | null> {
    if (this.mode === 'none') return null;
    if (this.mode === 'basic')
      return (
        'Basic ' + base64(sourceDavWellFormed(this.user + ':' + this.password))
      );
    const uri = encodeURI(sourceDavWellFormed(path)),
      p = this.parts,
      cnonce = await this.primitives.nonce();
    const hash = (text: string) =>
      this.primitives.md5(sourceDavWellFormed(text));
    let ha1 = '',
      ha2 = '',
      response = '';
    if (p.algorithm === 'MD5' || p.algorithm === '')
      ha1 = await hash(`${this.user}:${p.realm}:${this.password}`);
    else if (p.algorithm === 'MD5-sess')
      ha1 = await hash(
        `${await hash(`${this.user}:${p.realm}:${this.password}`)}:1:${cnonce}`,
      );
    if (p.qop === 'auth' || p.qop === '') ha2 = await hash(`${method}:${uri}`);
    else if (p.qop === 'auth-int' && p.entityBody !== '')
      ha2 = await hash(`${method}:${uri}:${await hash(p.entityBody)}`);
    if (p.qop === '') response = await hash(`${ha1}:${p.nonce}:${ha2}`);
    else if (p.qop === 'auth' || p.qop === 'auth-int')
      response = await hash(`${ha1}:${p.nonce}:1:${cnonce}:${p.qop}:${ha2}`);
    let authorization = `Digest username="${this.user}", realm="${p.realm}", nonce="${p.nonce}", uri="${uri}", nc=1, cnonce="${cnonce}", response="${response}"`;
    if (p.qop !== '') authorization += ', qop=' + p.qop;
    if (p.opaque !== '') authorization += ', opaque=' + p.opaque;
    return authorization;
  }
}
