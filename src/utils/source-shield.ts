import { decodeRuleJson } from '@/collector/parse/rule-json';

/** Source DanmakuShieldSyncState. Timestamps are Dart VM int64 values, kept
 * as bigint so wire decoding, ordering and clock overflow never round. */
export type SourceShieldEntry = {
  rule: string;
  updatedAt: bigint;
  deviceId: string;
  deleted: boolean;
};
export type SourceShieldState = Map<string, SourceShieldEntry>;
export class SourceShieldFormatError extends Error {
  name = 'FormatException';
}
class JsonNumber {
  readonly integer: bigint | null;
  readonly value: number;
  constructor(raw: string) {
    const integer = /[.eE]/.test(raw) ? null : BigInt(raw);
    this.integer =
      integer !== null &&
      integer >= -9223372036854775808n &&
      integer <= 9223372036854775807n
        ? integer
        : null;
    this.value = Number(raw);
  }
}
function record(value: unknown): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    !(value instanceof JsonNumber)
  );
}
export function validSourceShieldRule(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 64;
}
/** Dart's non-multiline end anchor does not admit JS's final-newline match. */
export function isSourceShieldDeviceFile(name: string) {
  return name.length === 37 && /^[0-9a-f]{32}\.json$/.test(name);
}
export function decodeSourceShield(source: string): SourceShieldState {
  const value = decodeRuleJson(source, raw => new JsonNumber(raw));
  if (
    !record(value) ||
    !(value.version instanceof JsonNumber) ||
    value.version.value !== 1 ||
    !Array.isArray(value.entries)
  )
    throw new SourceShieldFormatError('Invalid danmaku shield sync document');
  const entries = value.entries.map((raw): SourceShieldEntry => {
    if (
      !record(raw) ||
      !validSourceShieldRule(raw.rule) ||
      !(raw.updatedAt instanceof JsonNumber) ||
      raw.updatedAt.integer === null ||
      raw.updatedAt.integer < 0n ||
      typeof raw.deviceId !== 'string' ||
      raw.deviceId.length === 0 ||
      typeof raw.deleted !== 'boolean'
    )
      throw new SourceShieldFormatError('Invalid danmaku shield entry');
    return {
      rule: raw.rule,
      updatedAt: raw.updatedAt.integer,
      deviceId: raw.deviceId,
      deleted: raw.deleted,
    };
  });
  return mergeSourceShield(entries);
}
function compare(a: SourceShieldEntry, b: SourceShieldEntry) {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? 1 : -1;
  if (a.deviceId !== b.deviceId) return a.deviceId > b.deviceId ? 1 : -1;
  return Number(a.deleted) - Number(b.deleted);
}
/** Dart insertion-ordered Map retains each first key's position on replacement. */
export function mergeSourceShield(
  ...groups: Iterable<SourceShieldEntry>[]
): SourceShieldState {
  const merged: SourceShieldState = new Map();
  for (const entries of groups)
    for (const entry of entries) {
      const previous = merged.get(entry.rule);
      if (!previous || compare(entry, previous) > 0)
        merged.set(entry.rule, entry);
    }
  return merged;
}
export function sourceShieldRules(state: SourceShieldState) {
  return [...state.values()]
    .filter(entry => !entry.deleted)
    .map(entry => entry.rule);
}
export function sourceShieldLatestTimestamp(state: SourceShieldState) {
  let latest = 0n;
  for (const entry of state.values())
    if (entry.updatedAt > latest) latest = entry.updatedAt;
  return latest;
}
export function encodeSourceShield(state: SourceShieldState) {
  const entries = [...state.values()].sort((a, b) =>
    a.rule < b.rule ? -1 : a.rule > b.rule ? 1 : 0,
  );
  return (
    '{"version":1,"entries":[' +
    entries
      .map(
        e =>
          `{"rule":${JSON.stringify(e.rule)},"updatedAt":${e.updatedAt},"deviceId":${JSON.stringify(e.deviceId)},"deleted":${e.deleted}}`,
      )
      .join(',') +
    ']}'
  );
}
export function editSourceShield(
  state: SourceShieldState,
  rule: string,
  deleted: boolean,
  deviceId: string,
  now: bigint,
) {
  if (!validSourceShieldRule(rule)) throw new Error('Invalid shield rule');
  if ((state.get(rule)?.deleted ?? true) === deleted)
    return { state, changed: false };
  // Source native int arithmetic wraps before max(now, latest+1).
  const next = BigInt.asIntN(64, sourceShieldLatestTimestamp(state) + 1n);
  const change = {
    rule,
    updatedAt: now > next ? now : next,
    deviceId,
    deleted,
  };
  return { state: mergeSourceShield(state.values(), [change]), changed: true };
}
