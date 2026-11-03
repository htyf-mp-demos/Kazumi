import type { Road } from '../models/road';
import type { PluginSearchResponse } from '../models/search-item';

/** Output mapping for drpy3's documented TVBox result objects. This module does
 * not execute scripts or turn opaque source IDs into network URLs. */
export type DrpyRoad = Road & { playFlag: string };
export type DrpyPlayPlan = {
  parse: 0 | 1;
  jx: 0 | 1;
  candidates: { name: string; url: string }[];
  headers: Record<string, string>;
};
export class DrpyResultError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DrpyResultError';
  }
}
/** drpy sources may return either the TVBox value or its JSON serialization. */
export function decodeDrpyResult(value:unknown, stage:string):unknown {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); }
  catch { throw new DrpyResultError(`${stage}: invalid JSON`); }
}
function object(value: unknown, stage: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new DrpyResultError(`${stage}: expected an object`);
  return value as Record<string, unknown>;
}

export function adaptDrpySearch(
  pluginName: string,
  payload: unknown,
): PluginSearchResponse {
  const result = object(decodeDrpyResult(payload, 'search'), 'search');
  if (result.list === undefined) return { pluginName, data: [] };
  if (!Array.isArray(result.list))
    throw new DrpyResultError('search: expected a list');
  const data: PluginSearchResponse['data'] = [];
  for (const value of result.list) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const item = value as Record<string, unknown>;
    // Some source APIs return numeric IDs. The application's search and
    // detail boundary is string-based; only convert integers whose identity
    // has not already been lost to JavaScript number rounding.
    const id = typeof item.vod_id === 'string'
      ? item.vod_id
      : typeof item.vod_id === 'number' && Number.isSafeInteger(item.vod_id)
        ? String(item.vod_id)
        : '';
    if (
      typeof item.vod_name !== 'string' ||
      !item.vod_name.trim() ||
      !id.trim()
    )
      continue;
    data.push({ name: item.vod_name, src: id });
  }
  return { pluginName, data };
}

export function adaptDrpyDetail(payload: unknown): DrpyRoad[] {
  const result = object(decodeDrpyResult(payload, 'detail'), 'detail');
  if (!Array.isArray(result.list))
    throw new DrpyResultError('detail: expected a list');
  if (!result.list.length) return [];
  const vod = object(result.list[0], 'detail item');
  if (vod.vod_play_url == null || vod.vod_play_url === '') return [];
  if (typeof vod.vod_play_url !== 'string')
    throw new DrpyResultError('detail: expected episode lines');
  if (vod.vod_play_from != null && typeof vod.vod_play_from !== 'string')
    throw new DrpyResultError('detail: expected playback flags');
  const flags = (vod.vod_play_from ?? '').split('$$$');
  const roads: DrpyRoad[] = [];
  vod.vod_play_url.split('$$$').forEach((group, index) => {
    const playFlag = flags[index] ?? '';
    const data: string[] = [], identifier: string[] = [];
    for (const part of group.split('#')) {
      if (!part.trim()) continue;
      const delimiter = part.indexOf('$');
      const id = delimiter < 0 ? part : part.slice(delimiter + 1);
      if (!id.trim()) continue;
      const label = delimiter < 0 ? '' : part.slice(0, delimiter);
      data.push(id);
      identifier.push(label.trim() ? label : `第${data.length}集`);
    }
    if (data.length)
      roads.push({
        name: playFlag.trim() ? playFlag : `播放线路${index + 1}`,
        playFlag,
        data,
        identifier,
      });
  });
  return roads;
}

export function adaptDrpyPlay(payload: unknown): DrpyPlayPlan {
  const result = object(decodeDrpyResult(payload, 'play'), 'play');
  if (result.parse !== 0 && result.parse !== 1)
    throw new DrpyResultError('play: expected parse 0 or 1');
  if (result.jx != null && result.jx !== 0 && result.jx !== 1)
    throw new DrpyResultError('play: expected jx 0 or 1');
  const candidates: DrpyPlayPlan['candidates'] = [];
  if (result.urls !== undefined) {
    if (!Array.isArray(result.urls) || result.urls.length % 2 !== 0)
      throw new DrpyResultError('play: expected name and URL pairs');
    for (let i = 0; i < result.urls.length; i += 2) {
      const name: unknown = result.urls[i], url: unknown = result.urls[i + 1];
      // Keep empty entries in place so a bad candidate cannot hide later
      // candidates or change an explicitly selected index.
      if (typeof name !== 'string' || typeof url !== 'string')
        throw new DrpyResultError('play: invalid name or URL');
      candidates.push({ name, url });
    }
  } else if (typeof result.url === 'string' && result.url.trim()) {
    candidates.push({ name: '', url: result.url });
  }
  if (!candidates.length) throw new DrpyResultError('play: no URL');
  const headers: Record<string, string> = {};
  if (result.header != null) {
    const raw = object(result.header, 'play headers');
    for (const [key, value] of Object.entries(raw)) {
      if (typeof value !== 'string')
        throw new DrpyResultError('play: invalid header value');
      Object.defineProperty(headers, key, {
        value, enumerable: true, configurable: true, writable: true,
      });
    }
  }
  return { parse: result.parse, jx: result.jx ?? 0, candidates, headers };
}
