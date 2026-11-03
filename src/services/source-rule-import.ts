import { PLUGIN_API_LEVEL } from '@/collector/constants';
import {
  parsePluginRule,
  pluginRuleToJson,
  type PluginRule,
} from '@/collector/models/plugin-rule';
import { validateScriptSource } from '@/collector/script/script-source';
import {
  decodeSourceRuleJson,
  encodeSourceRuleJson,
  isSourceRuleMap,
  SourceRuleFormatError,
  sourceRuleInt,
} from '@/collector/parse/source-rule-values';
import { RuleJsonFormatError } from '@/collector/parse/rule-json';
import { SourceHistoryUtf8Decoder } from '@/utils/source-history-utf8';
import { bytesBase64 } from '@/utils/sha256';
import { sourceTrim } from '@/utils/source-string';
import { sourcePluginNameKey } from '@/content/source-plugin-lowercase';

export function jsonToKazumiRuleLink(text: string): string {
  const bytes: number[] = [];
  for (const character of text) {
    let cp = character.codePointAt(0)!;
    if (cp >= 0xd800 && cp <= 0xdfff) cp = 0xfffd;
    if (cp < 0x80) bytes.push(cp);
    else if (cp < 0x800) bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
    else if (cp < 0x10000)
      bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    else
      bytes.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 63),
        0x80 | ((cp >> 6) & 63),
        0x80 | (cp & 63),
      );
  }
  return 'kazumi://' + bytesBase64(Uint8Array.from(bytes));
}
function sourceUriDecode(payload: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < payload.length; i++) {
    const n = payload.charCodeAt(i);
    if (n === 37) {
      const hex = payload.slice(i + 1, i + 3);
      if (!/^[\da-fA-F]{2}$/.test(hex)) throw Error('encoding');
      bytes.push(parseInt(hex, 16));
      i += 2;
    } else {
      if (n > 255) throw Error('encoding');
      bytes.push(n);
    }
  }
  return new SourceHistoryUtf8Decoder().convert(Uint8Array.from(bytes), true);
}
/** Installed Base64Codec.normalize, including escaped padding and source offsets. */
export function normalizeSourceBase64(source: string): string {
  const alphabet =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let output = '',
    first = -1,
    firstSource = -1,
    padding = 0;
  for (let i = 0; i < source.length; ) {
    const at = i;
    let char = source[i++];
    if (char === '%') {
      const hex = source.slice(i, i + 2);
      if (!/^[\da-fA-F]{2}$/.test(hex) || hex.toLowerCase() === '25')
        throw new SourceRuleFormatError('Invalid base64 data', source, at);
      char = String.fromCharCode(parseInt(hex, 16));
      i += 2;
    }
    if (char === '-') char = '+';
    else if (char === '_') char = '/';
    if (char === '=') {
      if (first < 0) {
        first = output.length;
        firstSource = at;
      }
      padding++;
    } else if (!alphabet.includes(char))
      throw new SourceRuleFormatError('Invalid base64 data', source, at);
    output += char;
  }
  if (first >= 0) {
    if (output.length % 4)
      throw new SourceRuleFormatError(
        `Invalid base64 padding, padded length must be multiple of four, is ${output.length}`,
        source,
        source.length,
      );
    if (first + padding !== output.length)
      throw new SourceRuleFormatError(
        "Invalid base64 padding, '=' not at the end",
        source,
        firstSource,
      );
    if (padding > 2)
      throw new SourceRuleFormatError(
        "Invalid base64 padding, more than two '=' characters",
        source,
        firstSource,
      );
  } else {
    if (output.length % 4 === 1)
      throw new SourceRuleFormatError(
        'Invalid base64 encoding length ',
        source,
        source.length,
      );
    output += '='.repeat((4 - (output.length % 4)) % 4);
  }
  return output;
}
export function kazumiRuleLinkToJson(input: string): string {
  const value = sourceTrim(input),
    scheme = /^kazumi:(?:\/\/)?/i.exec(value);
  if (!scheme) throw new SourceRuleFormatError('Invalid Kazumi rule link');
  let payload: string;
  try {
    payload = sourceUriDecode(value.slice(scheme[0].length));
  } catch {
    throw new SourceRuleFormatError('Invalid encoding in Kazumi rule link');
  }
  payload = payload.replace(/\s/g, '');
  if (!payload) throw new SourceRuleFormatError('Kazumi rule link is empty');
  const normalized = normalizeSourceBase64(
    payload.replace(/-/g, '+').replace(/_/g, '/'),
  );
  try {
    const alphabet =
        'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',
      body = normalized.replace(/=+$/, ''),
      pad = normalized.length - body.length;
    const tail = alphabet.indexOf(body.at(-1) ?? 'A');
    if ((pad === 2 && (tail & 15) !== 0) || (pad === 1 && (tail & 3) !== 0))
      throw Error('padding bits');
    const bytes: number[] = [];
    let buffer = 0,
      bits = 0;
    for (const c of body) {
      buffer = (buffer << 6) | alphabet.indexOf(c);
      bits += 6;
      if (bits >= 8) {
        bits -= 8;
        bytes.push((buffer >> bits) & 255);
      }
    }
    return new SourceHistoryUtf8Decoder().convert(Uint8Array.from(bytes), true);
  } catch {
    throw new SourceRuleFormatError('Invalid Kazumi rule link payload');
  }
}
const isFormatError = (error: unknown) =>
  error instanceof SourceRuleFormatError ||
  error instanceof RuleJsonFormatError;
function decodeSegment(scheme: string, raw: string): Record<string, unknown> {
  const match = /^[A-Za-z0-9+/_=%\-\s]+/.exec(raw),
    payload = match?.[0].replace(/[\s\u0085]+$/g, '');
  if (!payload)
    throw new SourceRuleFormatError('Missing payload in Kazumi rule link');
  const candidates = [payload];
  for (const space of [...payload.matchAll(/\s+/g)].reverse()) {
    const candidate = payload
      .slice(0, space.index)
      .replace(/[\s\u0085]+$/g, '');
    if (candidate && candidate !== candidates.at(-1))
      candidates.push(candidate);
  }
  let firstError: unknown;
  for (const candidate of candidates)
    try {
      const entry = decodeSourceRuleJson(
        kazumiRuleLinkToJson(scheme + candidate),
      );
      if (isSourceRuleMap(entry)) return entry;
      firstError ??= new SourceRuleFormatError(
        '规则链接内容必须是 JSON object',
      );
    } catch (error) {
      if (!isFormatError(error)) throw error;
      firstError ??= error;
    }
  throw firstError ?? new SourceRuleFormatError('Invalid Kazumi rule link');
}
export function parseSourceRuleInput(input: string): {
  rules: PluginRule[];
  failures: string[];
  duplicates: number;
} {
  const value = sourceTrim(input);
  if (!value) return { rules: [], failures: ['导入内容为空'], duplicates: 0 };
  const parsed: PluginRule[] = [],
    failures: string[] = [];
  const parseEntry = (entry: unknown, index: number) => {
    try {
      let json: Record<string, unknown>;
      if (isSourceRuleMap(entry)) json = entry;
      else if (typeof entry === 'string') {
        const decoded = decodeSourceRuleJson(kazumiRuleLinkToJson(entry));
        if (!isSourceRuleMap(decoded))
          throw new SourceRuleFormatError('规则链接内容必须是 JSON object');
        json = decoded;
      } else
        throw new SourceRuleFormatError(
          '规则必须是 JSON object 或 kazumi:// 链接',
        );
      const rule = parsePluginRule(json);
      if (Object.prototype.hasOwnProperty.call(json, 'htyfScriptSource'))
        rule.scriptSource = validateScriptSource(json.htyfScriptSource);
      if (!sourceTrim(rule.name))
        throw new SourceRuleFormatError('规则名称不能为空');
      if (sourceRuleInt(rule.api) > BigInt(PLUGIN_API_LEVEL))
        throw new SourceRuleFormatError('规则需要更高版本客户端');
      parsed.push(rule);
    } catch (error) {
      failures.push(`第 ${index} 条：${String(error)}`);
    }
  };
  let decoded: unknown,
    validJson = false;
  try {
    decoded = decodeSourceRuleJson(value);
    validJson = true;
  } catch (error) {
    if (!isFormatError(error)) throw error;
  }
  if (validJson) {
    if (Array.isArray(decoded))
      decoded.forEach((entry, index) => parseEntry(entry, index + 1));
    else parseEntry(decoded, 1);
  } else {
    const matches = [...value.matchAll(/kazumi:(?:\/\/)?/gi)];
    if (!matches.length)
      failures.push('未找到有效的 JSON 或 kazumi:// 规则链接');
    else
      matches.forEach((match, index) => {
        const end = matches[index + 1]?.index ?? value.length;
        try {
          parseEntry(
            decodeSegment(
              match[0],
              value.slice(match.index! + match[0].length, end),
            ),
            index + 1,
          );
        } catch (error) {
          failures.push(`第 ${index + 1} 条：${String(error)}`);
        }
      });
  }
  const unique = new Map<string, PluginRule>();
  let duplicates = 0;
  for (const rule of parsed) {
    const key = sourcePluginNameKey(rule.name);
    if (unique.has(key)) duplicates++;
    unique.set(key, rule);
  }
  return { rules: [...unique.values()], failures, duplicates };
}
export const serializeRuleShare = (json: Record<string, unknown>): string =>
  jsonToKazumiRuleLink(encodeSourceRuleJson(json));
/** Extension for target script rules; ordinary Source JSON remains unchanged. */
export function sourceRuleShareJson(rule: PluginRule): Record<string, unknown> {
  const json = pluginRuleToJson(rule);
  if (rule.scriptSource) json.htyfScriptSource = validateScriptSource(rule.scriptSource);
  return json;
}
