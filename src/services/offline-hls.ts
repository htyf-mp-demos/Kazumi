import { combineMp4Fragment } from '@/services/mp4-fragment';
import * as FS from '@dr.pogodin/react-native-fs';
import { Platform } from 'react-native';
import {
  encodeBase64Bytes as fromByteArray,
  decodeBase64Bytes as toByteArray,
} from '@/utils/base64';
import { HlsAes128Cbc, stripHlsPkcs7 } from '@/services/hls-aes128';
import { mp4 } from 'mux.js';
import { localFileUri } from '@/services/download-file';
import { sha256 } from '@/utils/sha256';
import { assertAvcAacTransportStream } from '@/services/hls-transport-stream';
import { Mp4FileDurations } from '@/services/mp4-duration';
import { writeFragmentedHls, reader, scan } from '@/services/offline-fmp4';
import { selectBestVariant } from '@/services/hls';
import { writeSeparateFmp4 } from '@/services/offline-multitrack';
import {
  embedOfflineSubtitles,
  validateOfflineSubtitle,
} from '@/services/offline-subtitle-mp4';
import { fmp4DecodeTimes, fmp4Tracks } from '@/services/fmp4-fragment';
import { mergeHlsWebVtt } from '@/services/hls-webvtt';
import { decodeSourceHttpChunk } from '@/collector/http/source-http-utf8';
import { SourceHistoryUtf8Decoder } from '@/utils/source-history-utf8';

export type LocalHlsKey = { file: string; iv: Uint8Array };
export type LocalHlsSegment = {
  file: string;
  duration: number;
  discontinuity: boolean;
  key?: LocalHlsKey;
  map?: { file: string; key?: LocalHlsKey };
};
const VERSION = 6;
const CHUNK = 256 * 1024;
const root = `${FS.DocumentDirectoryPath}/kazumi-htyf/downloads/`;
const cancelled = () =>
  Object.assign(Error('播放已取消'), { name: 'AbortError' });
function check(signal?: AbortSignal) {
  if (signal?.aborted) throw cancelled();
}
function name(value: string) {
  if (!/^[A-Za-z0-9_.-]+$/.test(value) || value === '.' || value === '..')
    throw Error('缓存清单引用了目录外的文件');
  return value;
}
/** Download planning already flattens media playlists and resolves ranges. Keep
 * this reader local-only: opening a cache must never fetch its original URLs. */
export function localHlsSegments(text: string): LocalHlsSegment[] {
  if (!text.trimStart().startsWith('#EXTM3U')) throw Error('本地 HLS 清单无效');
  if (/#EXT-X-(?:STREAM-INF|MEDIA):/.test(text))
    throw Error('当前播放器的多轨 HLS 离线封装尚未完成');
  if (/#EXT-X-BYTERANGE:/.test(text)) throw Error('缓存分片范围尚未完成处理');
  const segments: LocalHlsSegment[] = [];
  let duration = 0,
    discontinuity = false,
    keyFile: string | undefined,
    iv: Uint8Array | undefined;
  let map: LocalHlsSegment['map'];
  let sequence = BigInt(text.match(/#EXT-X-MEDIA-SEQUENCE:(\d+)/)?.[1] ?? 0);
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('#EXTINF:'))
      duration = Number(line.slice(8).split(',')[0]);
    else if (line === '#EXT-X-DISCONTINUITY') discontinuity = true;
    else if (line.startsWith('#EXT-X-KEY:')) {
      const method = line.match(/METHOD=([^,]+)/)?.[1];
      if (method === 'NONE') {
        keyFile = undefined;
        iv = undefined;
        continue;
      }
      if (method !== 'AES-128' || /KEYFORMAT="(?!identity")/.test(line))
        throw Error('此缓存的加密格式尚不支持离线封装');
      const uri = line.match(/URI="([^"]+)"/)?.[1];
      if (!uri) throw Error('缓存密钥地址缺失');
      keyFile = name(uri);
      const hex = line.match(/(?:[:,])IV=0x([0-9a-f]+)/i)?.[1];
      if (/(?:[:,])IV=/.test(line) && (!hex || hex.length > 32))
        throw Error('缓存 AES-128 IV 无效');
      iv = hex
        ? Uint8Array.from(hex.padStart(32, '0').match(/../g)!, pair =>
            parseInt(pair, 16),
          )
        : undefined;
    } else if (line.startsWith('#EXT-X-MAP:')) {
      if (/BYTERANGE=/.test(line)) throw Error('缓存初始化范围尚未完成处理');
      const uri = line.match(/URI="([^"]+)"/)?.[1];
      if (!uri) throw Error('缓存初始化地址缺失');
      if (keyFile && !iv) throw Error('加密缓存初始化信息缺少显式 IV');
      map = {
        file: name(uri),
        ...(keyFile ? { key: { file: keyFile, iv: iv! } } : {}),
      };
    } else if (line && !line.startsWith('#')) {
      if (!Number.isFinite(duration) || duration <= 0)
        throw Error('缓存分片时长无效');
      const implicit = new Uint8Array(16);
      let value = sequence;
      for (let i = 15; i >= 0; i--) {
        implicit[i] = Number(value & 255n);
        value >>= 8n;
      }
      segments.push({
        file: name(line),
        duration,
        discontinuity,
        ...(keyFile ? { key: { file: keyFile, iv: iv ?? implicit } } : {}),
        ...(map ? { map } : {}),
      });
      duration = 0;
      discontinuity = false;
      sequence++;
    }
  }
  if (!segments.length) throw Error('本地 HLS 清单没有可播放分片');
  return segments;
}
const digest = (text: string) =>
  Array.from(sha256(text), byte => byte.toString(16).padStart(2, '0')).join('');
type Job = {
  controller: AbortController;
  users: number;
  settled: boolean;
  promise: Promise<string>;
};
const jobs = new Map<string, Job>();
let sequence = 0;
async function commit(
  temporary: string,
  output: string,
  marker: string,
  identity: string,
  signal: AbortSignal,
) {
  const stat = await FS.stat(temporary);
  check(signal);
  if (await FS.exists(output)) {
    check(signal);
    await FS.unlink(output);
  }
  await FS.moveFile(temporary, output);
  check(signal);
  await FS.writeFile(
    marker,
    JSON.stringify({ identity, bytes: stat.size }),
    'utf8',
  );
  check(signal);
  return localFileUri(output);
}
async function convert(path: string, signal: AbortSignal): Promise<string> {
  check(signal);
  const directory = path.slice(0, path.lastIndexOf('/') + 1);
  const manifest = await FS.readFile(path, 'utf8');
  check(signal);
  const segments = localHlsSegments(manifest);
  const identities: unknown[] = [];
  for (const file of new Set(
    segments.flatMap(segment => [
      segment.file,
      ...(segment.key ? [segment.key.file] : []),
      ...(segment.map
        ? [segment.map.file, ...(segment.map.key ? [segment.map.key.file] : [])]
        : []),
    ]),
  )) {
    const stat = await FS.stat(directory + file);
    check(signal);
    identities.push([file, stat.size, stat.mtime?.getTime() ?? 0]);
  }
  const identity = digest(JSON.stringify([VERSION, manifest, identities]));
  // A new content identity needs a new URL too: native players may retain
  // an AVAsset for an older file after an atomic replacement at the same path.
  const output = `${path}.playback-${identity}.mp4`,
    marker = `${output}.ready.json`;
  try {
    const ready = JSON.parse(await FS.readFile(marker, 'utf8'));
    if (
      ready.identity === identity &&
      (await FS.stat(output)).size === ready.bytes
    ) {
      check(signal);
      return localFileUri(output);
    }
  } catch {
    check(signal);
  }
  const temporary = `${output}.${++sequence}.part`;
  if (segments.some(segment => segment.map)) {
    try {
      await FS.writeFile(temporary, '', 'base64');
      check(signal);
      const header = await writeFragmentedHls(
        segments,
        directory,
        temporary,
        signal,
      );
      await FS.write(temporary, fromByteArray(header), 0, 'base64');
      check(signal);
      return await commit(temporary, output, marker, identity, signal);
    } finally {
      if (await FS.exists(temporary)) await FS.unlink(temporary);
    }
  }
  let initialized = false,
    emitted = 0,
    elapsed = 0,
    fragmentSequence = 0;
  let pending: Uint8Array[] = [];
  let initialization: Uint8Array | undefined;
  let durations: Mp4FileDurations | undefined;
  const keys = new Map<string, Uint8Array>();
  const createTransmuxer = (baseMediaDecodeTime = 0) => {
    const next = new mp4.Transmuxer({
      remux: true,
      keepOriginalTimestamps: false,
      baseMediaDecodeTime,
    });
    next.on('data', segment => {
      if (
        initialization &&
        (initialization.length !== segment.initSegment.length ||
          initialization.some(
            (value, index) => value !== segment.initSegment[index],
          ))
      )
        throw Error('缓存中的音视频编码参数变化，离线封装尚未完成');
      initialization ??= segment.initSegment;
      durations ??= new Mp4FileDurations(segment.initSegment);
      const media = combineMp4Fragment(segment.data, ++fragmentSequence);
      durations.add(media);
      if (!initialized) {
        pending.push(durations.initialHeader());
        initialized = true;
      }
      pending.push(media);
      emitted++;
    });
    return next;
  };
  let transmuxer = createTransmuxer();
  try {
    await FS.writeFile(temporary, '', 'base64');
    check(signal);
    for (const segment of segments) {
      check(signal);
      if (segment.discontinuity) {
        // Recreate the period with the next timeline origin. The public setter
        // resets DTS but retains the old track origin in mux.js 6.3.0.
        transmuxer.dispose();
        transmuxer = createTransmuxer(Math.round(elapsed * 90000));
      }
      let cipher: HlsAes128Cbc | undefined;
      if (segment.key) {
        let key = keys.get(segment.key.file);
        if (!key) {
          key = toByteArray(
            await FS.readFile(directory + segment.key.file, 'base64'),
          );
          check(signal);
          if (key.length !== 16) throw Error('缓存 AES-128 密钥长度无效');
          keys.set(segment.key.file, key);
        }
        cipher = new HlsAes128Cbc(key, segment.key.iv);
      }
      const file = directory + segment.file,
        stat = await FS.stat(file),
        size = stat.size;
      if (size <= 0 || (cipher && size % 16 !== 0))
        throw Error('缓存分片内容不完整');
      const before = emitted;
      for (let offset = 0; offset < size; offset += CHUNK) {
        check(signal);
        let data = toByteArray(
          await FS.read(file, Math.min(CHUNK, size - offset), offset, 'base64'),
        );
        check(signal);
        if (cipher) {
          data = cipher.decrypt(data);
          if (offset + CHUNK >= size) data = stripHlsPkcs7(data);
        }
        if (
          offset === 0 &&
          data[0] !== 0x47 &&
          !(data[0] === 0xff && (data[1] & 0xf6) === 0xf0)
        )
          throw Error('当前缓存的媒体编码尚不支持离线封装');
        if (offset === 0 && data[0] === 0x47) assertAvcAacTransportStream(data);
        transmuxer.push(data);
      }
      transmuxer.flush();
      check(signal);
      if (emitted === before) throw Error('缓存分片未解析到可播放的音视频');
      for (const data of pending) {
        await FS.appendFile(temporary, fromByteArray(data), 'base64');
        check(signal);
      }
      pending = [];
      elapsed += segment.duration;
    }
    if (!durations) throw Error('缓存未生成有效的 MP4');
    await FS.write(temporary, fromByteArray(durations.finish()), 0, 'base64');
    // Keep originals intact. Only a complete derived file gets a ready marker.
    return await commit(temporary, output, marker, identity, signal);
  } finally {
    transmuxer.dispose();
    if (await FS.exists(temporary)) await FS.unlink(temporary);
  }
}
type CachedAudio = {
  path: string;
  name: string;
  language: string;
  enabled: boolean;
  autoselect: boolean;
};
/** Commas within HLS quoted strings belong to the value, not another field. */
function hlsAttributes(line: string): Map<string, string> {
  const attributes = new Map<string, string>();
  let index = line.indexOf(':') + 1;
  if (!index) throw Error('缓存 HLS 属性无效');
  while (index < line.length) {
    const key = /^[A-Z0-9-]+/.exec(line.slice(index))?.[0];
    if (!key || attributes.has(key)) throw Error('缓存 HLS 属性无效');
    index += key.length;
    if (line[index++] !== '=') throw Error('缓存 HLS 属性无效');
    let value: string;
    if (line[index] === '"') {
      const end = line.indexOf('"', ++index);
      if (end < 0) throw Error('缓存 HLS 属性无效');
      value = line.slice(index, end);
      index = end + 1;
    } else {
      const end = line.indexOf(',', index);
      value = line.slice(index, end < 0 ? line.length : end);
      index = end < 0 ? line.length : end;
    }
    attributes.set(key, value);
    if (index < line.length && (line[index++] !== ',' || index === line.length))
      throw Error('缓存 HLS 属性无效');
  }
  return attributes;
}
async function convertSeparate(
  videoPath: string,
  audioTracks: CachedAudio[],
  signal: AbortSignal,
) {
  const directory = videoPath.slice(0, videoPath.lastIndexOf('/') + 1);
  if (
    audioTracks.some(
      audio =>
        !audio.path.startsWith(directory) ||
        audio.path.slice(directory.length).includes('/'),
    )
  )
    throw Error('缓存音轨路径无效');
  const manifests = await Promise.all(
    [videoPath, ...audioTracks.map(audio => audio.path)].map(path =>
      FS.readFile(path, 'utf8'),
    ),
  );
  check(signal);
  const [video, ...audio] = manifests.map(localHlsSegments);
  const identities: unknown[] = [];
  for (const file of new Set(
    [video, ...audio].flatMap(segments =>
      segments.flatMap(segment => [
        segment.file,
        ...(segment.key ? [segment.key.file] : []),
        ...(segment.map
          ? [
              segment.map.file,
              ...(segment.map.key ? [segment.map.key.file] : []),
            ]
          : []),
      ]),
    ),
  )) {
    const stat = await FS.stat(directory + file);
    check(signal);
    identities.push([file, stat.size, stat.mtime?.getTime() ?? 0]);
  }
  const identity = digest(
    JSON.stringify([
      VERSION,
      'multi-fmp4-v1',
      audioTracks,
      manifests,
      identities,
    ]),
  );
  const output = `${videoPath}.playback-${identity}.mp4`,
    marker = `${output}.ready.json`;
  try {
    const ready = JSON.parse(await FS.readFile(marker, 'utf8'));
    if (
      ready.identity === identity &&
      (await FS.stat(output)).size === ready.bytes
    ) {
      check(signal);
      return localFileUri(output);
    }
  } catch {
    check(signal);
  }
  const temporary = `${output}.${++sequence}.part`;
  try {
    await FS.writeFile(temporary, '', 'base64');
    check(signal);
    const header = await writeSeparateFmp4(
      video,
      audioTracks.map((track, index) => ({ ...track, segments: audio[index] })),
      directory,
      temporary,
      signal,
    );
    await FS.write(temporary, fromByteArray(header), 0, 'base64');
    check(signal);
    return await commit(temporary, output, marker, identity, signal);
  } finally {
    if (await FS.exists(temporary)) await FS.unlink(temporary);
  }
}
async function firstFmp4Origin(path: string, signal: AbortSignal) {
  const directory = path.slice(0, path.lastIndexOf('/') + 1);
  const segments = localHlsSegments(await FS.readFile(path, 'utf8'));
  check(signal);
  if (segments.some(segment => segment.discontinuity) || !segments[0]?.map)
    throw Error('字幕同步目前仅支持无时间线切换的 fMP4 缓存');
  const keys = new Map<string, Uint8Array>(),
    map = segments[0].map;
  const init = await reader(
    directory + map.file,
    map.key,
    directory,
    keys,
    signal,
  );
  if (init.size > 16 * 1024 * 1024) throw Error('缓存初始化信息过大');
  const tracks = fmp4Tracks(await init.read(0, init.size));
  const first = await reader(
    directory + segments[0].file,
    segments[0].key,
    directory,
    keys,
    signal,
  );
  const moof = (await scan(first)).find(box => box.type === 'moof');
  if (!moof || moof.end - moof.start > 16 * 1024 * 1024)
    throw Error('缓存媒体片段信息无效');
  const times = fmp4DecodeTimes(
    await first.read(moof.start, moof.end - moof.start),
    tracks,
  );
  if (!times.length) throw Error('MP4 缓存片段缺少解码时间');
  return Math.min(...times);
}
async function convertWithSubtitles(
  videoPath: string,
  audioTracks: CachedAudio[],
  subtitleTracks: CachedAudio[],
  signal: AbortSignal,
) {
  const directory = videoPath.slice(0, videoPath.lastIndexOf('/') + 1);
  const origins = await Promise.all(
    [videoPath, ...audioTracks.map(track => track.path)].map(path =>
      firstFmp4Origin(path, signal),
    ),
  );
  check(signal);
  const origin = Math.min(...origins);
  const keys = new Map<string, Uint8Array>(),
    identities: unknown[] = [];
  const readText = async (file: string, key?: LocalHlsKey) => {
    const stat = await FS.stat(directory + file);
    check(signal);
    identities.push([file, stat.size, stat.mtime?.getTime() ?? 0]);
    if (stat.size === 0 && !key) return '';
    const input = await reader(directory + file, key, directory, keys, signal);
    if (input.size > 16 * 1024 * 1024) throw Error('缓存字幕分片过大');
    return decodeSourceHttpChunk(
      new SourceHistoryUtf8Decoder(),
      await input.read(0, input.size),
      true,
    );
  };
  const subtitles = [];
  for (const track of subtitleTracks) {
    if (
      !track.path.startsWith(directory) ||
      track.path.slice(directory.length).includes('/')
    )
      throw Error('缓存字幕路径无效');
    const manifest = await FS.readFile(track.path, 'utf8');
    check(signal);
    const segments = localHlsSegments(manifest);
    if (segments.some(segment => segment.discontinuity))
      throw Error('字幕时间线切换尚未支持');
    const input = [];
    for (const segment of segments) {
      const init = segment.map
        ? await readText(segment.map.file, segment.map.key)
        : undefined;
      const text = await readText(segment.file, segment.key);
      input.push({ text, init, duration: segment.duration });
    }
    const data = mergeHlsWebVtt(input, origin);
    validateOfflineSubtitle(data);
    subtitles.push({ ...track, data });
    identities.push([track.path, manifest]);
  }
  const baseUri = audioTracks.length
    ? await convertSeparate(videoPath, audioTracks, signal)
    : await convert(videoPath, signal);
  check(signal);
  const basePath = decodeURIComponent(baseUri.slice(7));
  const baseStat = await FS.stat(basePath);
  identities.push([basePath, baseStat.size, baseStat.mtime?.getTime() ?? 0]);
  const identity = digest(
    JSON.stringify([VERSION, 'embedded-vtt-v1', subtitleTracks, identities]),
  );
  const output = `${videoPath}.subtitles-${identity}.mp4`,
    marker = `${output}.ready.json`;
  try {
    const ready = JSON.parse(await FS.readFile(marker, 'utf8'));
    if (
      ready.identity === identity &&
      (await FS.stat(output)).size === ready.bytes
    ) {
      check(signal);
      return localFileUri(output);
    }
  } catch {
    check(signal);
  }
  const temporary = `${output}.${++sequence}.part`;
  try {
    await FS.writeFile(temporary, '', 'base64');
    check(signal);
    const header = await embedOfflineSubtitles(
      basePath,
      temporary,
      subtitles,
      signal,
    );
    await FS.write(temporary, fromByteArray(header), 0, 'base64');
    check(signal);
    return await commit(temporary, output, marker, identity, signal);
  } finally {
    if (await FS.exists(temporary)) await FS.unlink(temporary);
  }
}
/** Downloaded master and child playlists are flattened into one cache directory. */
async function resolveMuxedPlaylist(path: string, signal?: AbortSignal) {
  const seen = new Set<string>();
  let audioTracks: CachedAudio[] = [];
  let subtitleTracks: CachedAudio[] = [];
  for (let depth = 0; depth <= 8; depth++) {
    check(signal);
    if (seen.has(path)) throw Error('缓存 HLS 子清单循环');
    seen.add(path);
    const manifest = await FS.readFile(path, 'utf8');
    check(signal);
    if (!manifest.trimStart().startsWith('#EXTM3U'))
      throw Error('本地 HLS 清单无效');
    if (!/#EXT-X-(?:STREAM-INF|MEDIA):/.test(manifest))
      return { videoPath: path, audioTracks, subtitleTracks };
    const lines = manifest
      .replace(/\r/g, '')
      .split('\n')
      .map(line => line.trim());
    const selected = selectBestVariant(lines.join('\n')).split('\n');
    const index = selected.findIndex(line =>
      line.startsWith('#EXT-X-STREAM-INF:'),
    );
    if (
      index < 0 ||
      !selected[index + 1] ||
      selected[index + 1].startsWith('#')
    )
      throw Error('本地 HLS 主清单缺少可播放线路');
    const selectedAttributes = hlsAttributes(selected[index]);
    const mediaAttributes = lines
      .filter(line => line.startsWith('#EXT-X-MEDIA:'))
      .map(hlsAttributes);
    for (const type of ['AUDIO', 'VIDEO', 'SUBTITLES']) {
      const group = selectedAttributes.get(type);
      if (!group) continue;
      const renditions = mediaAttributes.filter(
        attributes =>
          attributes.get('TYPE') === type &&
          attributes.get('GROUP-ID') === group,
      );
      if (!renditions.length)
        throw Error('当前播放器的多轨 HLS 离线封装尚未完成');
      const external = renditions.filter(attributes => attributes.has('URI'));
      if (external.length) {
        if (
          type === 'VIDEO' ||
          renditions.length !== external.length ||
          (type === 'AUDIO' && audioTracks.length) ||
          (type === 'SUBTITLES' && subtitleTracks.length)
        )
          throw Error('当前播放器的多轨 HLS 离线封装尚未完成');
        const defaults = external.filter(
          attributes => attributes.get('DEFAULT') === 'YES',
        );
        if (defaults.length > 1) throw Error('缓存音轨默认设置无效');
        const defaultIndex = defaults.length
          ? external.indexOf(defaults[0])
          : 0;
        const tracks = external.map((attributes, index) => {
          const uri = attributes.get('URI');
          if (!uri) throw Error('缓存音轨地址缺失');
          if (type === 'SUBTITLES' && attributes.get('FORCED') === 'YES')
            throw Error('强制字幕的离线封装尚未支持');
          const tag = attributes.get('LANGUAGE') ?? 'und';
          if (!/^[A-Za-z0-9]{1,8}(?:-[A-Za-z0-9]{1,8})*$/.test(tag))
            throw Error('缓存音轨语言标记无效');
          const auto = attributes.get('AUTOSELECT');
          const defaultSetting = attributes.get('DEFAULT');
          if (
            defaultSetting &&
            defaultSetting !== 'YES' &&
            defaultSetting !== 'NO'
          )
            throw Error('缓存音轨默认设置无效');
          if (auto && auto !== 'YES' && auto !== 'NO')
            throw Error('缓存音轨自动选择设置无效');
          if (defaultSetting === 'YES' && auto === 'NO')
            throw Error('缓存音轨默认设置无效');
          return {
            path: path.slice(0, path.lastIndexOf('/') + 1) + name(uri),
            name:
              attributes.get('NAME') ||
              `${type === 'AUDIO' ? '音轨' : '字幕'} ${index + 1}`,
            language: tag,
            enabled: index === defaultIndex,
            autoselect: defaultSetting === 'YES' || auto === 'YES',
          };
        });
        if (type === 'AUDIO') audioTracks = tracks;
        else subtitleTracks = tracks;
      }
    }
    path = path.slice(0, path.lastIndexOf('/') + 1) + name(selected[index + 1]);
  }
  throw Error('缓存 HLS 子清单嵌套过深');
}
/** iOS's current loose-playlist route has no decoded native frame. Remux the
 * cached transport streams or fMP4/MAP media to a local MP4 without re-encoding.
 * Original playlist/resources remain the cache identity and export source. */
export async function prepareOfflinePlaybackUri(
  uri: string,
  signal?: AbortSignal,
): Promise<string> {
  check(signal);
  if (
    Platform.OS !== 'ios' ||
    !uri.startsWith('file://') ||
    !uri.endsWith('.m3u8')
  )
    return uri;
  const raw = uri.slice(7);
  let path = decodeURIComponent(raw);
  if (
    !path.startsWith(root) ||
    path
      .slice(root.length)
      .split('/')
      .some(part => part === '..')
  )
    throw Error('不支持此本地缓存路径');
  if (!(await FS.exists(path)) && (await FS.exists(raw))) path = raw;
  check(signal);
  const playable = await resolveMuxedPlaylist(path, signal);
  check(signal);
  path = playable.videoPath;
  const jobKey =
    playable.audioTracks.length || playable.subtitleTracks.length
      ? JSON.stringify([path, playable.audioTracks, playable.subtitleTracks])
      : path;
  if (
    [...playable.audioTracks, ...playable.subtitleTracks].some(
      track => track.path === path,
    )
  )
    throw Error('缓存音视频线路不能相同');
  let job = jobs.get(jobKey);
  if (!job || job.controller.signal.aborted) {
    const controller = new AbortController();
    job = {
      controller,
      users: 0,
      settled: false,
      promise: Promise.resolve(''),
    };
    const owner = job;
    job.promise = (
      playable.subtitleTracks.length
        ? convertWithSubtitles(
            path,
            playable.audioTracks,
            playable.subtitleTracks,
            controller.signal,
          )
        : playable.audioTracks.length
          ? convertSeparate(path, playable.audioTracks, controller.signal)
          : convert(path, controller.signal)
    ).finally(() => {
      owner.settled = true;
      if (jobs.get(jobKey) === owner) jobs.delete(jobKey);
    });
    jobs.set(jobKey, job);
  }
  const owner = job;
  owner.users++;
  return new Promise<string>((resolve, reject) => {
    let finished = false;
    const finish = (error: unknown, result?: string) => {
      if (finished) return;
      finished = true;
      signal?.removeEventListener('abort', abort);
      owner.users--;
      if (!owner.users && !owner.settled) owner.controller.abort();
      if (error) reject(error);
      else resolve(result!);
    };
    const abort = () => finish(cancelled());
    signal?.addEventListener('abort', abort, { once: true });
    owner.promise.then(
      result => finish(null, result),
      error => finish(error),
    );
    if (signal?.aborted) abort();
  });
}
