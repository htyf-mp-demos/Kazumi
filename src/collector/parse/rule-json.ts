/** JSON values used by Flutter rules. Object keys retain input order (including
 * numeric keys), and syntax diagnostics use Dart's UTF-16 offsets/messages.
 * Parsing is iterative so a long API response does not consume the JS call stack.
 * Display rules follow Dart SDK3.13.7 FormatException; see docs/licenses/dart-sdk.txt. */
export class RuleJsonFormatError extends Error {
  constructor(
    message: string,
    readonly source: string,
    readonly offset: number,
  ) {
    super(message);
    this.name = 'FormatException';
  }
  toString() {
    let line = 1,
      start = 0;
    for (let i = 0; i < this.offset; i++) {
      if (this.source[i] === '\r') {
        line++;
        start = i + 1;
      } else if (this.source[i] === '\n') {
        if (i === 0 || this.source[i - 1] !== '\r') line++;
        start = i + 1;
      }
    }
    const location =
      line > 1
        ? `line ${line}, character ${this.offset - start + 1}`
        : `character ${this.offset + 1}`;
    const breakAt = this.source.slice(this.offset).search(/[\r\n]/);
    let end = breakAt < 0 ? this.source.length : this.offset + breakAt,
      prefix = '',
      suffix = '';
    if (end - start > 78) {
      if (this.offset - start < 75) {
        end = start + 75;
        suffix = '...';
      } else if (end - this.offset < 75) {
        start = end - 75;
        prefix = '...';
      } else {
        start = this.offset - 36;
        end = this.offset + 36;
        prefix = suffix = '...';
      }
    }
    return `FormatException: ${this.message} (at ${location})\n${prefix}${this.source.slice(start, end)}${suffix}\n${' '.repeat(this.offset - start + prefix.length)}^\n`;
  }
}
type Frame =
  | { type: 'array'; value: unknown[]; state: 'first' | 'value' | 'comma' }
  | {
      type: 'object';
      value: Record<string, unknown>;
      keys: string[];
      key?: string;
      state: 'first' | 'key' | 'colon' | 'value' | 'comma';
    };

/** Decode a local rule field or raw API response without executing any input.
 * By default returns JSON-compatible values; throws RuleJsonFormatError on invalid JSON.
 * Objects expose source insertion order through ownKeys, matching Dart Maps.
 * Optional number decoder receives a validated original JSON lexeme; typed
 * model adapters can retain Dart int64/int-vs-double without changing rules. */
export function decodeRuleJson(
  source: string,
  numberDecoder?: (lexeme: string) => unknown,
): unknown {
  let offset = 0,
    root: unknown,
    ready = false;
  const stack: Frame[] = [];
  const fail = (message?: string, at = offset): never => {
    throw new RuleJsonFormatError(
      message ??
        (at === source.length
          ? 'Unexpected end of input'
          : 'Unexpected character'),
      source,
      at,
    );
  };
  const space = () => {
    while (/[\x20\t\r\n]/.test(source[offset] ?? '') && offset < source.length)
      offset++;
  };
  const string = () => {
    const start = offset++;
    while (offset < source.length) {
      const char = source[offset++];
      if (char === '"')
        return JSON.parse(source.slice(start, offset)) as string;
      if (char.charCodeAt(0) < 32)
        fail('Control character in string', offset - 1);
      if (char !== '\\') continue;
      if (offset === source.length) fail('Unterminated string');
      const escape = source[offset++];
      if (escape === 'u') {
        const unicodeAt = offset - 1;
        if (!/^[0-9a-fA-F]{4}$/.test(source.slice(offset, offset + 4)))
          fail('Invalid unicode escape', unicodeAt);
        offset += 4;
      } else if (!'"\\/bfnrt'.includes(escape))
        fail('Unrecognized string escape');
    }
    return fail('Unterminated string');
  };
  const add = (value: unknown) => {
    const frame = stack[stack.length - 1];
    if (!frame) {
      root = value;
      ready = true;
    } else if (frame.type === 'array') {
      frame.value.push(value);
      frame.state = 'comma';
    } else {
      const key = frame.key!;
      if (!Object.prototype.hasOwnProperty.call(frame.value, key))
        frame.keys.push(key);
      // Defining a data property keeps '__proto__' an ordinary JSON field.
      Object.defineProperty(frame.value, key, {
        value,
        enumerable: true,
        configurable: true,
        writable: true,
      });
      frame.state = 'comma';
    }
  };
  const value = () => {
    const char = source[offset];
    if (char === '{') {
      offset++;
      const keys: string[] = [],
        raw: Record<string, unknown> = {};
      const object = new Proxy(raw, {
        ownKeys: target => {
          const ordered = new Set(keys);
          return [
            ...keys.filter(key =>
              Object.prototype.hasOwnProperty.call(target, key),
            ),
            ...Reflect.ownKeys(target).filter(
              key => typeof key !== 'string' || !ordered.has(key),
            ),
          ];
        },
      });
      add(object);
      stack.push({ type: 'object', value: object, keys, state: 'first' });
    } else if (char === '[') {
      offset++;
      const array: unknown[] = [];
      add(array);
      stack.push({ type: 'array', value: array, state: 'first' });
    } else if (char === '"') add(string());
    else if (char === '-' || /[0-9]/.test(char ?? '')) {
      const start = offset;
      if (source[offset] === '-') offset++;
      if (offset === source.length) fail('Unterminated number literal');
      if (!/[0-9]/.test(source[offset])) fail('Missing expected digit');
      if (source[offset++] !== '0')
        while (/[0-9]/.test(source[offset] ?? '')) offset++;
      if (source[offset] === '.') {
        offset++;
        if (offset === source.length) fail('Unterminated number literal');
        if (!/[0-9]/.test(source[offset])) fail();
        while (/[0-9]/.test(source[offset] ?? '')) offset++;
      }
      if (source[offset] === 'e' || source[offset] === 'E') {
        offset++;
        if (source[offset] === '+' || source[offset] === '-') offset++;
        if (offset === source.length) fail('Unterminated number literal');
        if (!/[0-9]/.test(source[offset])) fail('Missing expected digit');
        while (/[0-9]/.test(source[offset] ?? '')) offset++;
      }
      const raw = source.slice(start, offset);
      add(numberDecoder ? numberDecoder(raw) : raw === '-0' ? 0 : Number(raw));
    } else {
      const literal =
        char === 't'
          ? 'true'
          : char === 'f'
            ? 'false'
            : char === 'n'
              ? 'null'
              : '';
      if (!literal) fail();
      const rest = source.slice(offset, offset + literal.length);
      if (rest !== literal) {
        if (rest.length < literal.length && literal.startsWith(rest))
          fail(undefined, source.length);
        fail();
      }
      offset += literal.length;
      add(literal === 'true' ? true : literal === 'false' ? false : null);
    }
  };
  while (true) {
    space();
    const frame = stack[stack.length - 1];
    if (!frame) {
      if (ready) {
        if (offset !== source.length) fail();
        return root;
      }
      value();
    } else if (frame.type === 'array') {
      if (
        (frame.state === 'first' || frame.state === 'comma') &&
        source[offset] === ']'
      ) {
        offset++;
        stack.pop();
      } else if (frame.state === 'comma') {
        if (source[offset++] !== ',') fail(undefined, offset - 1);
        frame.state = 'value';
      } else value();
    } else if (
      (frame.state === 'first' || frame.state === 'comma') &&
      source[offset] === '}'
    ) {
      offset++;
      stack.pop();
    } else if (frame.state === 'first' || frame.state === 'key') {
      if (source[offset] !== '"') fail();
      frame.key = string();
      frame.state = 'colon';
    } else if (frame.state === 'colon') {
      if (source[offset++] !== ':') fail(undefined, offset - 1);
      frame.state = 'value';
    } else if (frame.state === 'comma') {
      if (source[offset++] !== ',') fail(undefined, offset - 1);
      frame.state = 'key';
    } else value();
  }
}

/** Dart Object.toString for JSON-representable values. Strings inside lists or
 * maps keep whitespace; only the caller's top-level string may be trimmed. */
export function ruleValueText(value: unknown): string {
  if (value == null) return 'null';
  if (Array.isArray(value)) return `[${value.map(ruleValueText).join(', ')}]`;
  if (typeof value === 'object')
    return `{${Object.entries(value)
      .map(([key, item]) => `${key}: ${ruleValueText(item)}`)
      .join(', ')}}`;
  return String(value);
}
