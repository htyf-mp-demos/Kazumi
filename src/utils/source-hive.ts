// Copyright 2025 Aaron DeLory. Hive CE binary format adaptation (BSD-3-Clause).
// License and complete notice: docs/licenses/hive-ce.txt.
import {
  base64,
  encodeBase64Bytes as fromByteArray,
  decodeBase64Bytes as toByteArray,
} from '@/utils/base64';
import { sourceDavWellFormed } from '@/utils/source-webdav-auth';

/** Unencrypted Hive CE values used by the Source collectible/change adapters.
 * Integers remain bigint, doubles and typed lists retain their wire identity.
 * Custom IDs are the physical (registered ID +32) identifiers. */
export type SourceHiveValue =
  | null
  | boolean
  | string
  | bigint
  | Uint8Array
  | SourceHiveValue[]
  | Map<SourceHiveValue, SourceHiveValue>
  | { kind: 'double'; value: number }
  | { kind: 'bigint'; value: bigint }
  | { kind: 'duration'; millis: bigint }
  | { kind: 'date'; millis: bigint; utc: boolean; legacy?: boolean }
  | { kind: 'list'; type: number; values: SourceHiveValue[] }
  | { kind: 'object'; type: number; fields: Map<number, SourceHiveValue> };
export type SourceHiveFrame = {
  key: number | string;
  value?: SourceHiveValue;
  deleted?: boolean;
};
const intMax = 9223372036854775807n,
  intMin = -9223372036854775808n;
/** Dart double.toInt truncates, clamps to signed64 and rejects NaN/infinity. */
function integer(value: number) {
  if (!Number.isFinite(value)) throw Error('Invalid Hive integer');
  const v = BigInt(Math.trunc(value));
  return v > intMax ? intMax : v < intMin ? intMin : v;
}
const utf8 = (text: string) => toByteArray(base64(sourceDavWellFormed(text)));
const text = (bytes: Uint8Array) => {
  const decoded = decodeURIComponent(
    Array.from(bytes, n => '%' + n.toString(16).padStart(2, '0')).join(''),
  );
  return decoded.startsWith('\ufeff') ? decoded.slice(1) : decoded;
};
/** Hive's IEEE CRC32 covers the little-endian frame length, key and value. */
export function sourceHiveCrc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++)
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
class Reader {
  offset = 0;
  limit: number;
  readonly view: DataView;
  constructor(readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.limit = bytes.length;
  }
  require(n: number) {
    if (n < 0 || this.offset + n > this.limit)
      throw Error('Truncated Hive value');
  }
  byte() {
    this.require(1);
    return this.bytes[this.offset++];
  }
  word() {
    return this.byte() | (this.byte() << 8);
  }
  uint() {
    this.require(4);
    const n = this.view.getUint32(this.offset, true);
    this.offset += 4;
    return n;
  }
  double() {
    this.require(8);
    const n = this.view.getFloat64(this.offset, true);
    this.offset += 8;
    return n;
  }
  raw(n: number) {
    this.require(n);
    const b = this.bytes.slice(this.offset, this.offset + n);
    this.offset += n;
    return b;
  }
  string(n = this.uint()) {
    return text(this.raw(n));
  }
  key() {
    const type = this.byte();
    if (type === 0) return this.uint();
    if (type === 1) return this.string(this.byte());
    throw Error('Invalid Hive key');
  }
  value(): SourceHiveValue {
    let type = this.byte();
    if (type === 21) type = this.word();
    if (type === 0) return null;
    if (type === 1) return integer(this.double());
    if (type === 2) return { kind: 'double', value: this.double() };
    if (type === 3) return this.byte() > 0;
    if (type === 4) return this.string();
    if (type === 5) return this.raw(this.uint());
    if ([6, 7, 8, 9, 10, 13, 14, 15, 19].includes(type)) {
      const length = this.uint(),
        values: SourceHiveValue[] = [];
      // Every list entry consumes at least one byte; reject impossible lengths
      // before allocation, without imposing a smaller valid Source file limit.
      this.require(
        length *
          ([6, 7, 13, 14].includes(type)
            ? 8
            : type === 9 || type === 15
              ? 4
              : 1),
      );
      for (let i = 0; i < length; i++) {
        values.push(
          type === 6 || type === 13
            ? integer(this.double())
            : type === 7 || type === 14
              ? { kind: 'double', value: this.double() }
              : type === 8
                ? this.byte() > 0
                : type === 9 || type === 15
                  ? this.string()
                  : this.value(),
        );
      }
      return type === 10 ? values : { kind: 'list', type, values };
    }
    if (type === 11) {
      const length = this.uint(),
        map = new Map<SourceHiveValue, SourceHiveValue>();
      this.require(length * 2);
      for (let i = 0; i < length; i++) {
        const key = this.value();
        map.set(key, this.value());
      }
      return map;
    }
    if (type === 16 || type === 18) {
      const millis = integer(this.double()),
        utc = type === 18 && this.byte() > 0;
      if (millis < -8640000000000000n || millis > 8640000000000000n)
        throw Error('Invalid Hive date');
      return {
        kind: 'date',
        millis,
        utc,
        ...(type === 16 ? { legacy: true } : {}),
      };
    }
    if (type === 17)
      return { kind: 'bigint', value: BigInt(this.string(this.byte())) };
    if (type === 20)
      return { kind: 'duration', millis: integer(this.double()) };
    // Registered Source collection and legacy History/Progress adapters.
    if (![32, 33, 34, 35, 36, 37].includes(type))
      throw Error(`Unknown Hive type ${type}`);
    const count = this.byte(),
      fields = new Map<number, SourceHiveValue>();
    for (let i = 0; i < count; i++) {
      const key = this.byte();
      fields.set(key, this.value());
    }
    return { kind: 'object', type, fields };
  }
}
class Writer {
  bytes: number[] = [];
  byte(n: number) {
    this.bytes.push(n & 255);
  }
  uint(n: number) {
    for (let i = 0; i < 4; i++) this.byte(n >>> (i * 8));
  }
  double(n: number) {
    const b = new Uint8Array(8);
    new DataView(b.buffer).setFloat64(0, n, true);
    this.raw(b);
  }
  raw(bytes: Uint8Array) {
    for (const b of bytes) this.byte(b);
  }
  string(value: string) {
    const b = utf8(value);
    this.uint(b.length);
    this.raw(b);
  }
  value(value: SourceHiveValue) {
    if (value === null) this.byte(0);
    else if (typeof value === 'bigint') {
      this.byte(1);
      this.double(Number(value));
    } else if (typeof value === 'boolean') {
      this.byte(3);
      this.byte(value ? 1 : 0);
    } else if (typeof value === 'string') {
      this.byte(4);
      this.string(value);
    } else if (value instanceof Uint8Array) {
      this.byte(5);
      this.uint(value.length);
      this.raw(value);
    } else if (Array.isArray(value)) {
      this.byte(10);
      this.uint(value.length);
      for (const v of value) this.value(v);
    } else if (value instanceof Map) {
      this.byte(11);
      this.uint(value.size);
      for (const [k, v] of value) {
        this.value(k);
        this.value(v);
      }
    } else if (value.kind === 'double') {
      this.byte(2);
      this.double(value.value);
    } else if (value.kind === 'bigint') {
      const bytes = utf8(value.value.toString());
      this.byte(17);
      this.byte(bytes.length);
      this.raw(bytes);
    } else if (value.kind === 'duration') {
      this.byte(20);
      this.double(Number(value.millis));
    } else if (value.kind === 'date') {
      this.byte(value.legacy ? 16 : 18);
      this.double(Number(value.millis));
      if (!value.legacy) this.byte(value.utc ? 1 : 0);
    } else if (value.kind === 'object') {
      if (value.type < 256) this.byte(value.type);
      else {
        this.byte(21);
        this.byte(value.type);
        this.byte(value.type >> 8);
      }
      this.byte(value.fields.size);
      for (const [key, field] of value.fields) {
        this.byte(key);
        this.value(field);
      }
    } else {
      this.byte(value.type);
      this.uint(value.values.length);
      for (const v of value.values) {
        if (value.type === 6 || value.type === 13) {
          if (typeof v !== 'bigint') throw Error('Invalid Hive integer list');
          this.double(Number(v));
        } else if (value.type === 7 || value.type === 14) {
          if (
            !v ||
            typeof v !== 'object' ||
            !('kind' in v) ||
            v.kind !== 'double'
          )
            throw Error('Invalid Hive double list');
          this.double(v.value);
        } else if (value.type === 8) this.byte(v ? 1 : 0);
        else if (value.type === 9 || value.type === 15) {
          if (typeof v !== 'string') throw Error('Invalid Hive string list');
          this.string(v);
        } else this.value(v);
      }
    }
  }
}
/** Decode Source Hive's in-memory backup: all frames/checksums must be valid.
 * Last write/delete wins per key; values enumerate numeric keys then UTF16
 * string keys, as Hive's default keystore does. No encryption is used by Source.
 */
export function decodeSourceHive(bytes: Uint8Array): SourceHiveFrame[] {
  const reader = new Reader(bytes),
    frames = new Map<number | string, SourceHiveFrame>();
  while (reader.offset < bytes.length) {
    const start = reader.offset,
      length = reader.uint();
    if (length < 8 || length > bytes.length - start)
      throw Error('Invalid Hive frame length');
    const end = start + length,
      expected = reader.view.getUint32(end - 4, true);
    if (sourceHiveCrc32(bytes.subarray(start, end - 4)) !== expected)
      throw Error('Invalid Hive checksum');
    reader.limit = end - 4;
    const key = reader.key();
    if (reader.offset === reader.limit) frames.delete(key);
    else frames.set(key, { key, value: reader.value() });
    reader.offset = end;
    reader.limit = bytes.length;
  }
  return [...frames.values()].sort((a, b) =>
    typeof a.key === 'number'
      ? typeof b.key === 'number'
        ? a.key - b.key
        : -1
      : typeof b.key === 'number'
        ? 1
        : a.key < b.key
          ? -1
          : a.key > b.key
            ? 1
            : 0,
  );
}
/** Emit ordinary compacted Hive frames accepted by the Source reader. */
export function encodeSourceHive(frames: SourceHiveFrame[]): Uint8Array {
  const output = new Writer();
  for (const frame of frames) {
    const body = new Writer();
    if (typeof frame.key === 'number') {
      if (
        !Number.isInteger(frame.key) ||
        frame.key < 0 ||
        frame.key > 0xffffffff
      )
        throw Error('Invalid Hive uint key');
      body.byte(0);
      body.uint(frame.key);
    } else {
      if (frame.key.length > 255) throw Error('Invalid Hive string key');
      const b = utf8(frame.key);
      body.byte(1);
      body.byte(b.length);
      body.raw(b);
    }
    if (!frame.deleted) body.value(frame.value ?? null);
    const content = new Writer();
    content.uint(body.bytes.length + 8);
    content.raw(Uint8Array.from(body.bytes));
    output.raw(Uint8Array.from(content.bytes));
    output.uint(sourceHiveCrc32(Uint8Array.from(content.bytes)));
  }
  return Uint8Array.from(output.bytes);
}
/** Lossless fixture/persistence representation, distinct from Hive wire bytes. */
export function sourceHiveBase64(bytes: Uint8Array) {
  return fromByteArray(bytes);
}
