import { sourceTrim } from './source-string';
import { sourceRuleInt } from '@/collector/parse/source-rule-values';
export const SOURCE_SYNCPLAY_DEFAULT_ENDPOINT = 'syncplay.pl:8996';
export const SOURCE_SYNCPLAY_OFFICIAL_ENDPOINTS = [
  'syncplay.pl:8995',
  SOURCE_SYNCPLAY_DEFAULT_ENDPOINT,
  'syncplay.pl:8997',
  'syncplay.pl:8998',
  'syncplay.pl:8999',
] as const;
export const SOURCE_SYNCPLAY_CUSTOM_ENDPOINT = '自定义服务器';
/** Exact Source parser deliberately does not add hostname/IPv6 normalization. */
export function parseSourceSyncplayEndpoint(endpoint: string) {
  const input = sourceTrim(endpoint);
  if (!input) return null;
  let host = '',
    portString = '';
  if (input.startsWith('[')) {
    const close = input.indexOf(']');
    if (close === -1) return null;
    host = input.substring(1, close);
    const rest = input.substring(close + 1);
    if (!rest.startsWith(':')) return null;
    portString = rest.substring(1);
  } else {
    const colon = input.lastIndexOf(':');
    if (colon === -1) return null;
    host = input.substring(0, colon);
    portString = input.substring(colon + 1);
  }
  host = sourceTrim(host);
  portString = sourceTrim(portString);
  if (!host || !portString) return null;
  let value: bigint;
  try {
    value = sourceRuleInt(portString);
  } catch {
    return null;
  }
  if (value <= 0n || value > 65535n) return null;
  const port = Number(value),
    official = (
      SOURCE_SYNCPLAY_OFFICIAL_ENDPOINTS as readonly string[]
    ).includes(`${host.toLowerCase()}:${port}`);
  return { host, port, official };
}
export function sourceSyncplayRoomError(value: string | null) {
  const text = sourceTrim(value ?? '');
  return text === ''
    ? '请输入房间号'
    : /^[0-9]{6,10}$/.test(text)
      ? null
      : '房间号为 6-10 位数字';
}
export function sourceSyncplayUsernameError(value: string | null) {
  const text = sourceTrim(value ?? '');
  return text === ''
    ? '请输入昵称'
    : /^[a-zA-Z]{4,12}$/.test(text)
      ? null
      : '昵称为 4-12 位英文字母';
}
const randomInt = (max: number) => Math.floor(Math.random() * max);
export function generateSourceSyncplayRoom(
  nextInt: (max: number) => number = randomInt,
) {
  return Array.from({ length: 8 }, () => String(nextInt(10))).join('');
}
export function generateSourceSyncplayUsername(
  nextInt: (max: number) => number = randomInt,
) {
  const consonants = 'bcdfghjklmnpqrstvwxyz',
    vowels = 'aeiou',
    syllables = 3 + nextInt(2);
  let name = '';
  for (let i = 0; i < syllables; i++)
    name +=
      consonants[nextInt(consonants.length)] + vowels[nextInt(vowels.length)];
  return name[0].toUpperCase() + name.substring(1);
}
/** Each press keeps its own2s future. Updating value resets the icon but does
 * not cancel older callbacks,matching didUpdateWidget and _copy in Source. */
export class SourceSyncplayCopy {
  copied = false;
  private mounted = true;
  constructor(
    private value: string,
    private clipboard: (text: string) => unknown,
    private changed: () => void,
  ) {}
  get isDisposed() {
    return !this.mounted;
  }
  update(value: string) {
    if (this.value !== value) this.copied = false;
    this.value = value;
  }
  copy() {
    if (!this.mounted) return;
    void this.clipboard(this.value);
    this.copied = true;
    this.changed();
    setTimeout(() => {
      if (this.mounted) {
        this.copied = false;
        this.changed();
      }
    }, 2000);
  }
  dispose() {
    this.mounted = false;
  }
}
