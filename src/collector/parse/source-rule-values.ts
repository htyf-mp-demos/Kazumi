import { decodeRuleJson, RuleJsonFormatError } from './rule-json';
import { sourceTrim } from '@/utils/source-string';

/** Numeric lexemes from rule JSON keep the VM's int64/int-vs-double boundary. */
export class SourceRuleNumber {
  readonly integer: bigint | null;
  readonly value: number;
  constructor(readonly raw: string) {
    const n = /[.eE]/.test(raw) ? null : BigInt(raw);
    this.integer =
      n !== null && n >= -0x8000000000000000n && n <= 0x7fffffffffffffffn
        ? n
        : null;
    this.value = Number(raw);
  }
  toString() {
    return this.integer !== null
      ? String(this.integer)
      : sourceRuleDoubleText(this.value);
  }
  valueOf() {
    return this.value;
  }
  // Generic debugging remains JSON-compatible; rule IO uses encodeSourceRuleJson.
  toJSON() {
    return this.value;
  }
}
export function sourceRuleDoubleText(value: number): string {
  if (Object.is(value, -0)) return '-0.0';
  if (Number.isNaN(value)) return 'NaN';
  if (!Number.isFinite(value)) return String(value);
  const text = String(value),
    n = Math.abs(value);
  return (n >= 1e-6 && n < 1e21) || value === 0
    ? Number.isInteger(value)
      ? text + '.0'
      : text
    : value.toExponential();
}
export const decodeSourceRuleJson = (source: string): unknown =>
  decodeRuleJson(source, raw => {
    const number = new SourceRuleNumber(raw);
    return number.integer !== null &&
      Number.isSafeInteger(Number(number.integer))
      ? Number(number.integer)
      : number;
  });
export function sourceRuleValueText(value: unknown): string {
  if (value instanceof SourceRuleNumber) return value.toString();
  if (value == null) return 'null';
  if (Array.isArray(value))
    return `[${value.map(sourceRuleValueText).join(', ')}]`;
  if (typeof value === 'object')
    return `{${Object.entries(value)
      .map(([k, v]) => `${k}: ${sourceRuleValueText(v)}`)
      .join(', ')}}`;
  return String(value);
}
export class SourceRuleFormatError extends Error {
  constructor(
    message: string,
    readonly source?: string,
    readonly offset?: number,
  ) {
    super(message);
    this.name = 'FormatException';
  }
  toString() {
    if (this.source === undefined) return `FormatException: ${this.message}`;
    if (this.offset !== undefined)
      return new RuleJsonFormatError(
        this.message,
        this.source,
        this.offset,
      ).toString();
    return `FormatException: ${this.message}\n${this.source.length > 78 ? this.source.slice(0, 75) + '...' : this.source}`;
  }
}
/** Dart SDK3.13.7 vm_shared int.parse blocks; BSD-3-Clause, docs/licenses/dart-sdk.txt. */
export function sourceRuleInt(text: string): bigint {
  let value = sourceTrim(text),
    offset = value ? text.indexOf(value) : text.length,
    negative = false,
    hex = false;
  if (/^[+-]/.test(value)) {
    negative = value[0] === '-';
    value = value.slice(1);
    offset++;
  }
  if (!value) throw new SourceRuleFormatError('Invalid number', text, offset);
  if (value[0] === '0') {
    value = value.slice(1);
    offset++;
    if (!value) return 0n;
    if (/^[xX]/.test(value)) {
      hex = true;
      value = value.slice(1);
      offset++;
      if (!value)
        throw new SourceRuleFormatError('Invalid number', text, offset);
    }
  }
  while (value[0] === '0') {
    value = value.slice(1);
    offset++;
  }
  if (!value) return 0n;
  const size = hex ? 15 : 18,
    first = value.length % size || size;
  let result = 0n,
    index = 0;
  while (index < value.length) {
    const count = index === 0 ? first : size,
      block = value.slice(index, index + count);
    if (!(hex ? /^[\da-fA-F]+$/ : /^\d+$/).test(block))
      throw new SourceRuleFormatError(
        `Invalid radix-${hex ? 16 : 10} number`,
        text,
        offset + index,
      );
    const n = BigInt((hex ? '0x' : '') + block),
      next =
        result * BigInt(hex ? 16 : 10) ** BigInt(count) + (negative ? -n : n);
    if (next < -0x8000000000000000n)
      throw new SourceRuleFormatError(
        'Negative input exceeds the limit of integer',
        text,
      );
    if (next > 0x7fffffffffffffffn) {
      if (
        hex &&
        !negative &&
        index + count === value.length &&
        next <= 0xffffffffffffffffn
      )
        return BigInt.asIntN(64, next);
      throw new SourceRuleFormatError(
        'Positive input exceeds the limit of integer',
        text,
      );
    }
    result = next;
    index += count;
  }
  return result;
}

export function sourceRuleType(value: unknown): string {
  if (value instanceof SourceRuleNumber)
    return value.integer === null ? 'double' : 'int';
  if (value === null || value === undefined) return 'Null';
  if (typeof value === 'string') return 'String';
  if (typeof value === 'boolean') return 'bool';
  if (typeof value === 'number')
    return Number.isInteger(value) ? 'int' : 'double';
  if (typeof value === 'bigint') return 'int';
  return Array.isArray(value) ? 'List<dynamic>' : '_Map<String, dynamic>';
}
export function sourceRuleTypeError(
  value: unknown,
  expected: string,
  cast = false,
): never {
  const text = `type '${sourceRuleType(value)}' is not a subtype of type '${expected}'${cast ? ' in type cast' : ''}`;
  const error = new Error(text);
  error.toString = () => text;
  throw error;
}
export function sourceRuleString(
  value: unknown,
  fallback = '',
  cast = true,
): string {
  if (value == null) return fallback;
  return typeof value === 'string'
    ? value
    : sourceRuleTypeError(value, cast ? 'String?' : 'String', cast);
}
export function sourceRuleBool(
  value: unknown,
  fallback: boolean,
  cast = false,
): boolean {
  if (value == null) return fallback;
  return typeof value === 'boolean'
    ? value
    : sourceRuleTypeError(value, cast ? 'bool?' : 'bool', cast);
}
export const isSourceRuleMap = (v: unknown): v is Record<string, unknown> =>
  !!v &&
  typeof v === 'object' &&
  !Array.isArray(v) &&
  !(v instanceof SourceRuleNumber);
export function sourceRuleMap(value: unknown): Record<string, unknown> {
  return isSourceRuleMap(value) ? value : {};
}
export function sourceRuleOrderedMap(
  entries: [string, unknown][],
): Record<string, unknown> {
  const keys = entries.map(([k]) => k),
    raw = Object.fromEntries(entries);
  return new Proxy(raw, {
    ownKeys: target => [
      ...keys.filter(k => Object.prototype.hasOwnProperty.call(target, k)),
      ...Reflect.ownKeys(target).filter(
        k => typeof k !== 'string' || !keys.includes(k),
      ),
    ],
  });
}
const numericFields = Symbol('Source rule int64 fields');
type NumericFields = { [numericFields]?: Record<string, SourceRuleNumber> };
export function copySourceRuleNumericFields<T extends object>(
  source: object,
  target: T,
): T {
  const fields = (source as NumericFields)[numericFields];
  if (fields) Object.assign(target, { [numericFields]: fields });
  return target;
}
/** Known integer enums stay usable by existing controls; retain unsafe int64 IO. */
export function sourceRuleIntField(
  value: unknown,
  fallback: number,
  owner: object,
  key: string,
): number {
  if (value == null) return fallback;
  const integer =
    value instanceof SourceRuleNumber
      ? value.integer
      : typeof value === 'bigint'
        ? value
        : typeof value === 'number' && Number.isInteger(value)
          ? BigInt(value)
          : null;
  if (integer === null) return sourceRuleTypeError(value, 'int');
  const n = Number(integer);
  if (!Number.isSafeInteger(n)) {
    const target = owner as NumericFields;
    (target[numericFields] ??= {})[key] =
      value instanceof SourceRuleNumber
        ? value
        : new SourceRuleNumber(String(integer));
  }
  return n;
}
/** Read a retained int64 field without rounding before UI sorting/comparison. */
export function sourceRuleIntFieldValue<T extends object>(
  owner: T,
  key: keyof T,
): bigint {
  const value = owner[key],
    original = (owner as NumericFields)[numericFields]?.[String(key)];
  if (
    original?.integer !== null &&
    original?.integer !== undefined &&
    Number(original.integer) === value
  )
    return original.integer;
  return typeof value === 'number' && Number.isInteger(value)
    ? BigInt(value)
    : sourceRuleTypeError(value, 'int');
}
export function encodeSourceRuleJson(value: unknown, indent = ''): string {
  const unsupported = (v: unknown): never => {
    const message = `Converting object to an encodable object failed: ${v}`,
      error = new Error(message);
    error.toString = () => message;
    throw error;
  };
  const encode = (v: unknown, level: number): string => {
    if (v instanceof SourceRuleNumber) {
      if (!Number.isFinite(v.value) && v.integer === null) unsupported(v);
      return v.toString();
    }
    if (typeof v === 'bigint') return String(v);
    if (Array.isArray(v)) {
      if (!v.length) return '[]';
      const items = v.map(x => encode(x, level + 1));
      return indent
        ? `[\n${indent.repeat(level + 1)}${items.join(',\n' + indent.repeat(level + 1))}\n${indent.repeat(level)}]`
        : `[${items.join(',')}]`;
    }
    if (v && typeof v === 'object') {
      const overrides = (v as NumericFields)[numericFields];
      const items = Object.entries(v)
        .filter(([, x]) => x !== undefined)
        .map(([k, x]) => {
          const original = overrides?.[k];
          return (
            JSON.stringify(k) +
            (indent ? ': ' : ':') +
            encode(
              original && Number(original.integer) === x ? original : x,
              level + 1,
            )
          );
        });
      if (!items.length) return '{}';
      return indent
        ? `{\n${indent.repeat(level + 1)}${items.join(',\n' + indent.repeat(level + 1))}\n${indent.repeat(level)}}`
        : `{${items.join(',')}}`;
    }
    if (typeof v === 'number' && !Number.isFinite(v)) unsupported(v);
    return JSON.stringify(v) ?? 'null';
  };
  return encode(value, 0);
}
