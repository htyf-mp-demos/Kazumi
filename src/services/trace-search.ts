import { TurboModuleRegistry, type TurboModule } from 'react-native';
import * as FS from '@dr.pogodin/react-native-fs';
import { decodeBase64Bytes as toByteArray } from '@/utils/base64';
import { documentFilePath } from '@/services/document-picker';
import type { TraceResult, TraceTitle } from '@/utils/source-image-search';
import { decodeRuleJson } from '@/collector/parse/rule-json';
import { sourceUserAgents } from '@/content/source-user-agents';
let traceUserAgent: string | undefined;
export const TRACE_MAX_IMAGE_BYTES = 25 * 1024 * 1024;
export type TraceImage = {
  uri: string;
  path: string;
  name: string;
  size: number;
};
export type TraceResponse = { error: string | null; results: TraceResult[] };
export type TraceSource =
  | { kind: 'file'; image: TraceImage }
  | { kind: 'url'; url: string };

type NativePhotoResult = {
  didCancel?: boolean;
  errorCode?: string;
  assets?: { uri?: string; fileName?: string; fileSize?: number }[];
};
type NativePhotoPicker = TurboModule & {
  launchImageLibrary(options: object, callback: (result: NativePhotoResult) => void): void;
};

/** Match react-native-image-picker 8.2.1's native defaults without the host SDK. */
function pickNativePhoto(): Promise<NativePhotoResult> {
  const picker = TurboModuleRegistry.get<NativePhotoPicker>('ImagePicker');
  if (!picker?.launchImageLibrary) return Promise.reject(Error('当前环境不支持相册选择'));
  return new Promise((resolve, reject) => {
    try {
      picker.launchImageLibrary({
        mediaType:'photo', restrictMimeTypes:[], videoQuality:'high', quality:1,
        maxWidth:0, maxHeight:0, includeBase64:false, cameraType:'back',
        selectionLimit:1, saveToPhotos:false, durationLimit:0, includeExtra:false,
        presentationStyle:'pageSheet', assetRepresentationMode:'auto',
      }, result => result && typeof result === 'object' ? resolve(result) : reject(Error('image unavailable')));
    } catch (error) { reject(error); }
  });
}

/** Request full size and quality; the platform may still convert the asset's
 * representation. Cancel is null; the UI owns the 25 MB rejection and retains
 * the prior image/results on cancel or selection failure. */
export async function pickTraceImage(): Promise<TraceImage | null> {
  const selected = await pickNativePhoto();
  if (selected.didCancel) return null;
  const asset = selected.assets?.[0];
  if (!asset?.uri || selected.errorCode) throw Error('image unavailable');
  const path = documentFilePath(asset.uri);
  let size: number;
  try {
    size = Number((await FS.stat(path)).size);
  } catch {
    // Content providers may expose size only through the picker. If neither
    // bridge supplies it, measure actual bytes before accepting the selection.
    size =
      asset.fileSize ?? toByteArray(await FS.readFile(path, 'base64')).length;
  }
  if (!Number.isFinite(size) || size < 0) throw Error('image size unavailable');
  const name = /^(?:file:|\/)/i.test(asset.uri)
    ? path.split(/[\/\\]/).at(-1)
    : asset.fileName;
  return {
    uri: asset.uri,
    path,
    name: name || asset.fileName || 'image.jpg',
    size,
  };
}

type ObjectMap = Record<string, unknown>;
class TraceNumber {
  readonly integer: bigint | null;
  readonly value: number;
  constructor(raw: string) {
    let integer: bigint | null = null;
    if (!/[.eE]/.test(raw)) {
      const n = BigInt(raw);
      if (n >= -9223372036854775808n && n <= 9223372036854775807n) integer = n;
    }
    this.integer = integer;
    this.value = raw === '-0' ? 0 : Number(raw);
  }
  episode() {
    return this.integer !== null &&
      (this.integer > BigInt(Number.MAX_SAFE_INTEGER) ||
        this.integer < BigInt(Number.MIN_SAFE_INTEGER))
      ? this.integer
      : this.value;
  }
}
function object(value: unknown): ObjectMap {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    value instanceof TraceNumber
  )
    throw Error('Invalid trace object');
  return value as ObjectMap;
}
function scalar<T extends 'string' | 'number' | 'boolean'>(
  value: unknown,
  type: T,
): any {
  if (value === undefined || value === null) return null;
  if (type === 'number' && value instanceof TraceNumber) return value.value;
  if (typeof value !== type) throw Error('Invalid trace field');
  return value;
}
function integer(value: unknown) {
  if (value instanceof TraceNumber) {
    if (value.integer === null) throw Error('Invalid trace integer');
    return value.integer;
  }
  const n = scalar(value, 'number');
  if (n !== null && !Number.isInteger(n)) throw Error('Invalid trace integer');
  return n;
}
function list(value: unknown, decode: (v: unknown) => unknown) {
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value)) throw Error('Invalid trace list');
  return value.map(decode);
}
function title(value: unknown): TraceTitle | null {
  if (value === null || value === undefined) return null;
  const row = object(value);
  return {
    chinese: scalar(row.chinese, 'string'),
    native: scalar(row.native, 'string'),
    romaji: scalar(row.romaji, 'string'),
    english: scalar(row.english, 'string'),
  };
}
function anilist(value: unknown) {
  if (value === undefined || value === null) return null;
  const row = object(value);
  for (const key of [
    'id',
    'idMal',
    'duration',
    'episodes',
    'seasonInt',
    'popularity',
    'seasonYear',
  ])
    integer(row[key]);
  for (const key of [
    'type',
    'format',
    'season',
    'source',
    'status',
    'siteUrl',
    'bannerImage',
    'countryOfOrigin',
  ])
    scalar(row[key], 'string');
  scalar(row.isAdult, 'boolean');
  for (const key of ['genres', 'synonyms', 'synonyms_chinese'])
    list(row[key], v => {
      if (typeof v !== 'string') throw Error('Invalid trace string list');
      return v;
    });
  for (const key of ['startDate', 'endDate'])
    if (row[key] !== undefined && row[key] !== null) {
      const date = object(row[key]);
      for (const part of ['day', 'month', 'year']) integer(date[part]);
    }
  if (row.coverImage !== undefined && row.coverImage !== null) {
    const cover = object(row.coverImage);
    for (const key of ['color', 'large', 'medium', 'extraLarge'])
      scalar(cover[key], 'string');
  }
  if (row.studios !== undefined && row.studios !== null)
    list(object(row.studios).edges, value => {
      const edge = object(value);
      scalar(edge.isMain, 'boolean');
      if (edge.node !== undefined && edge.node !== null) {
        const node = object(edge.node);
        integer(node.id);
        scalar(node.name, 'string');
        scalar(node.siteUrl, 'string');
      }
    });
  if (row.relations !== undefined && row.relations !== null)
    list(object(row.relations).edges, value => {
      const edge = object(value);
      scalar(edge.relationType, 'string');
      if (edge.node !== undefined && edge.node !== null) {
        const node = object(edge.node);
        integer(node.id);
        title(node.title);
      }
    });
  list(row.externalLinks, value => {
    const link = object(value);
    integer(link.id);
    scalar(link.url, 'string');
    scalar(link.site, 'string');
  });
  return { title: title(row.title) };
}
/** Validate the complete Source model surface before publishing any UI row.
 * Real HTTP decoding uses parseTraceResponseText to retain numeric lexemes. */
export function parseTraceResponse(value: unknown): TraceResponse {
  const row = object(value);
  integer(row.frameCount);
  const error = scalar(row.error, 'string');
  const results = list(row.result, value => {
    const r = object(value),
      number = (v: unknown): v is number | TraceNumber =>
        typeof v === 'number' || v instanceof TraceNumber,
      numeric = (v: number | TraceNumber) =>
        v instanceof TraceNumber ? v.episode() : v,
      episode = Array.isArray(r.episode)
        ? r.episode.filter(number).map(numeric)
        : number(r.episode)
          ? numeric(r.episode)
          : null;
    return {
      anilist: anilist(r.anilist),
      filename: scalar(r.filename, 'string'),
      episode,
      from: scalar(r.from, 'number'),
      at: scalar(r.at, 'number'),
      to: scalar(r.to, 'number'),
      duration: scalar(r.duration, 'number'),
      similarity: scalar(r.similarity, 'number'),
      video: scalar(r.video, 'string'),
      image: scalar(r.image, 'string'),
    };
  }) as TraceResult[] | null;
  return { error, results: results ?? [] };
}
/** Actual HTTP JSON retains signed64-bit ints and double lexical kinds, as
 * Dart jsonDecode does; a1.0 ID is not silently accepted as an int ID. */
export function parseTraceResponseText(text: string): TraceResponse {
  return parseTraceResponse(decodeRuleJson(text, raw => new TraceNumber(raw)));
}

/** Source TraceApi posts original file bytes as image/jpeg, or a bodyless URL
 * query. No multipart form, image proxy, resizing or credentials are added.
 * The12s total fetch budget approximates Source12s connect/receive timers;
 * transport/proxy/timeout equivalence remains recorded as an open adaptation. */
export async function searchTrace(source: TraceSource): Promise<TraceResponse> {
  traceUserAgent ??=
    sourceUserAgents[Math.floor(Math.random() * sourceUserAgents.length)];
  const query = `anilistInfo=2${source.kind === 'url' ? `&url=${encodeURIComponent(source.url)}` : ''}`;
  const body =
    source.kind === 'file'
      ? Uint8Array.from(
          toByteArray(await FS.readFile(source.image.path, 'base64')),
        ).buffer
      : undefined;
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(`https://api.trace.moe/search?${query}`, {
      method: 'POST',
      body,
      headers: {
        referer: '',
        'user-agent': traceUserAgent,
        ...(source.kind === 'file' ? { 'Content-Type': 'image/jpeg' } : {}),
      },
      signal: controller.signal,
    });
    if (!response.ok) throw Error('trace request failed');
    return parseTraceResponseText(await response.text());
  } finally {
    clearTimeout(timer);
  }
}
