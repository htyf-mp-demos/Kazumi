// Behavior follows the installed iregexp0.2.0 grammar (MIT).
// License/provenance: docs/licenses/iregexp.txt and Source API contract fixtures.
const cache = new Map<string, RegExp | null>();

/** Apply Source's IRegexp matching, including its dot conversion and anchor
 * behavior. Invalid IRegexp/ECMAScript patterns return false, as in Flutter.
 * Only regular expressions are compiled; query text never becomes JS code. */
export function sourceIRegexpMatches(
  value: string,
  pattern: string,
  substring: boolean,
): boolean {
  const identity = JSON.stringify([pattern, substring]);
  if (!cache.has(identity)) {
    let index = 0,
      depth = 0,
      atom = false,
      converted = '';
    const invalid = () => {
      throw Error('invalid IRegexp');
    };
    const escape = () => {
      const start = index++;
      const char = pattern[index++];
      if (char === 'p' || char === 'P') {
        const property =
          /^\{(L[lmotu]?|M[cen]?|N[dlo]?|P[c-fios]?|Z[lps]?|S[ckmo]?|C[cfno]?)\}/.exec(
            pattern.slice(index),
          );
        if (!property) invalid();
        index += property![0].length;
      } else if (!char || !'()*+-.?[\\]^nrt{|}'.includes(char)) invalid();
      return pattern.slice(start, index);
    };
    try {
      while (index < pattern.length) {
        const char = pattern[index];
        if (char === '\\') {
          converted += escape();
          atom = true;
        } else if (char === '[') {
          const start = index++;
          while (index < pattern.length && pattern[index] !== ']') {
            if (pattern[index] === '\\') escape();
            else if (pattern[index] === '[') invalid();
            else index++;
          }
          if (pattern[index++] !== ']') invalid();
          converted += pattern.slice(start, index);
          atom = true;
        } else if (char === '.') {
          converted += '([^\\r\\n])';
          index++;
          atom = true;
        } else if (char === '(') {
          converted += char;
          index++;
          depth++;
          atom = false;
        } else if (char === ')') {
          if (!depth) invalid();
          converted += char;
          index++;
          depth--;
          atom = true;
        } else if (char === '|') {
          converted += char;
          index++;
          atom = false;
        } else if ('*+?'.includes(char) || char === '{') {
          if (!atom) invalid();
          if (char === '{') {
            const quantity = /^\{[0-9]+(?:,[0-9]*)?\}/.exec(
              pattern.slice(index),
            );
            if (!quantity) invalid();
            converted += quantity![0];
            index += quantity![0].length;
          } else {
            converted += char;
            index++;
          }
          atom = false;
        } else {
          const code = char.charCodeAt(0);
          if (
            !(
              code <= 0x27 ||
              (code >= 0x2c && code <= 0x2d) ||
              (code >= 0x2f && code <= 0x3e) ||
              (code >= 0x40 && code <= 0x5a) ||
              (code >= 0x5e && code <= 0x7a) ||
              code >= 0x7e
            )
          )
            invalid();
          converted += char;
          index++;
          atom = true;
        }
      }
      if (depth) invalid();
      cache.set(
        identity,
        new RegExp(substring ? converted : `^${converted}$`, 'u'),
      );
    } catch {
      cache.set(identity, null);
    }
    if (cache.size > 64) cache.delete(cache.keys().next().value!);
  }
  return cache.get(identity)?.test(value) ?? false;
}
