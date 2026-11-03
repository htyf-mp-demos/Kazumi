import * as FS from '@dr.pogodin/react-native-fs';
import {
  fmp4DecodeTimes,
  fmp4Tracks,
  normalizeFmp4Fragment,
  type Fmp4Payload,
} from '@/services/fmp4-fragment';
import { Mp4FileDurations } from '@/services/mp4-duration';
import { reader, scan, payloadHeader } from '@/services/offline-fmp4';
import type { LocalHlsSegment } from '@/services/offline-hls';
import {
  base64,
  encodeBase64Bytes as fromByteArray,
  decodeBase64Bytes as toByteArray,
} from '@/utils/base64';
import { sourceDavWellFormed } from '@/utils/source-webdav-auth';

const LIMIT = 16 * 1024 * 1024;
const CHUNK = 256 * 1024;
type Box = { type: string; start: number; body: number; end: number };
function boxes(data: Uint8Array, start = 0, end = data.length): Box[] {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength),
    result: Box[] = [];
  for (let at = start; at < end; ) {
    if (at + 8 > end) throw Error('MP4 缓存信息不完整');
    const size = view.getUint32(at);
    if (size < 8 || at + size > end) throw Error('MP4 缓存信息长度无效');
    result.push({
      type: String.fromCharCode(...data.subarray(at + 4, at + 8)),
      start: at,
      body: at + 8,
      end: at + size,
    });
    at += size;
  }
  return result;
}
function find(data: Uint8Array, parent: Box, type: string) {
  const child = boxes(data, parent.body, parent.end).find(
    item => item.type === type,
  );
  if (!child) throw Error(`MP4 缓存缺少 ${type}`);
  return child;
}
function box(type: string, parts: Uint8Array[]) {
  const size = 8 + parts.reduce((sum, item) => sum + item.length, 0);
  if (size > 0xffffffff) throw Error('MP4 缓存信息过大');
  const output = new Uint8Array(size);
  new DataView(output.buffer).setUint32(0, size);
  output.set(
    Array.from(type, char => char.charCodeAt(0)),
    4,
  );
  let offset = 8;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}
function info(initial: Uint8Array, kind: string) {
  const moov = boxes(initial).find(item => item.type === 'moov');
  if (!moov) throw Error('MP4 缓存缺少初始化信息');
  const children = boxes(initial, moov.body, moov.end);
  const tracks = children.filter(item => item.type === 'trak');
  if (tracks.length !== 1) throw Error('独立音视频清单必须各包含一条轨道');
  const trak = tracks[0],
    media = find(initial, trak, 'mdia'),
    handler = find(initial, media, 'hdlr');
  if (
    String.fromCharCode(
      ...initial.subarray(handler.body + 8, handler.body + 12),
    ) !== kind
  )
    throw Error('独立音视频清单的轨道类型不匹配');
  if (boxes(initial, trak.body, trak.end).some(item => item.type === 'tref'))
    throw Error('关联轨道的离线封装尚未完成');
  const trackMap = fmp4Tracks(initial),
    id = [...trackMap.keys()][0];
  if (trackMap.size !== 1 || !id) throw Error('MP4 缓存轨道无效');
  const mvex = find(initial, moov, 'mvex');
  const mvhd = find(initial, moov, 'mvhd'),
    view = new DataView(initial.buffer, initial.byteOffset, initial.byteLength);
  const movieScale = view.getUint32(
    mvhd.body + (view.getUint8(mvhd.body) === 1 ? 20 : 12),
  );
  const trex = boxes(initial, mvex.body, mvex.end).filter(
    item => item.type === 'trex',
  );
  if (trex.length !== 1) throw Error('MP4 缓存轨道默认参数无效');
  return {
    moov,
    children,
    trak,
    mvex,
    trex: trex[0],
    id,
    tracks: trackMap,
    movieScale,
  };
}
export type SeparateAudio = {
  segments: LocalHlsSegment[];
  name: string;
  language: string;
  enabled: boolean;
  autoselect: boolean;
};
function audioTrack(
  data: Uint8Array,
  trak: Box,
  id: number,
  description: SeparateAudio,
  group: number,
  hasAlternatives: boolean,
) {
  const parts: Uint8Array[] = [],
    children = boxes(data, trak.body, trak.end);
  const text = sourceDavWellFormed(
    description.name.replace(/\u0000/g, '\ufffd'),
  );
  const nameBytes = text ? toByteArray(base64(text)) : new Uint8Array();
  const nameHeader = new Uint8Array(6);
  new DataView(nameHeader.buffer).setUint16(4, 0x55c4); // ISO 639 "und"
  const trackName = box('tnam', [nameHeader, nameBytes, new Uint8Array(1)]);
  let hasUserData = false;
  for (const item of children) {
    if (item.type === 'tkhd') {
      const copy = data.slice(item.start, item.end),
        view = new DataView(copy.buffer),
        version = view.getUint8(8),
        body = 8;
      view.setUint32(
        body,
        description.enabled
          ? view.getUint32(body) | 1
          : view.getUint32(body) & ~1,
      );
      view.setUint32(body + (version === 1 ? 20 : 12), id);
      view.setUint16(body + (version === 1 ? 46 : 34), group);
      parts.push(copy);
      if (hasAlternatives && !description.autoselect)
        parts.push(box('txas', []));
    } else if (item.type === 'mdia') {
      const media = boxes(data, item.body, item.end)
        .filter(child => child.type !== 'elng')
        .map(child => {
          const copy = data.slice(child.start, child.end);
          if (child.type === 'mdhd') {
            const view = new DataView(copy.buffer),
              version = view.getUint8(8);
            view.setUint16(8 + (version === 1 ? 32 : 20), 0x55c4);
          }
          return copy;
        });
      const tag = Uint8Array.from(description.language, char =>
        char.charCodeAt(0),
      );
      media.push(box('elng', [new Uint8Array(4), tag, new Uint8Array(1)]));
      parts.push(box('mdia', media));
    } else if (item.type === 'txas') {
      // Recreate it from the HLS AUTOSELECT property next to tkhd.
    } else if (item.type === 'udta') {
      hasUserData = true;
      parts.push(
        box('udta', [
          ...boxes(data, item.body, item.end)
            .filter(child => child.type !== 'tnam')
            .map(child => data.slice(child.start, child.end)),
          trackName,
        ]),
      );
    } else parts.push(data.slice(item.start, item.end));
  }
  if (!hasUserData) parts.push(box('udta', [trackName]));
  return box('trak', parts);
}
function mergedInitialization(
  video: Uint8Array,
  audio: Uint8Array[],
  descriptions: SeparateAudio[],
) {
  const v = info(video, 'vide'),
    a = audio.map(item => info(item, 'soun'));
  if (!v.movieScale || a.some(item => v.movieScale !== item.movieScale))
    throw Error('独立音视频的电影时间基准不一致');
  const audioIds = a.map((_item, index) => v.id + index + 1);
  if (audioIds.some(id => id >= 0xffffffff))
    throw Error('MP4 轨道编号超出范围');
  const videoHeader = find(video, v.trak, 'tkhd'),
    videoView = new DataView(video.buffer, video.byteOffset, video.byteLength),
    videoGroup = videoView.getUint16(
      videoHeader.body + (videoView.getUint8(videoHeader.body) === 1 ? 46 : 34),
    ),
    audioGroup = videoGroup === 1 ? 2 : 1;
  const audioTracks = a.map((item, index) =>
    audioTrack(
      audio[index],
      item.trak,
      audioIds[index],
      descriptions[index],
      audioGroup,
      a.length > 1,
    ),
  );
  const audioTrexes = a.map((item, index) => {
    const copy = audio[index].slice(item.trex.start, item.trex.end);
    new DataView(copy.buffer).setUint32(12, audioIds[index]);
    return copy;
  });
  const movieParts: Uint8Array[] = [];
  for (const item of v.children) {
    if (item.type === 'mvex') {
      movieParts.push(...audioTracks);
      movieParts.push(
        box('mvex', [
          ...boxes(video, v.mvex.body, v.mvex.end).map(child =>
            video.slice(child.start, child.end),
          ),
          ...audioTrexes,
        ]),
      );
    } else {
      const copy = video.slice(item.start, item.end);
      if (item.type === 'mvhd')
        new DataView(copy.buffer).setUint32(
          copy.length - 4,
          audioIds[audioIds.length - 1] + 1,
        );
      movieParts.push(copy);
    }
  }
  const combined = box('moov', movieParts);
  const initial = boxes(video).flatMap(item =>
    item.type === 'moov' ? [combined] : [video.slice(item.start, item.end)],
  );
  const length = initial.reduce((sum, item) => sum + item.length, 0),
    output = new Uint8Array(length);
  let at = 0;
  for (const item of initial) {
    output.set(item, at);
    at += item.length;
  }
  return { initial: output, video: v, audio: a, audioIds };
}
function check(signal: AbortSignal) {
  if (signal.aborted)
    throw Object.assign(Error('播放已取消'), { name: 'AbortError' });
}
function mapIdentity(segment: LocalHlsSegment) {
  if (!segment.map) throw Error('独立音视频目前仅支持 fMP4 初始化清单');
  return JSON.stringify([
    segment.map.file,
    segment.map.key?.file,
    segment.map.key?.iv ? Array.from(segment.map.key.iv) : null,
  ]);
}
function remapTrack(fragment: Uint8Array, oldId: number, newId: number) {
  const view = new DataView(
    fragment.buffer,
    fragment.byteOffset,
    fragment.byteLength,
  );
  for (const moof of boxes(fragment).filter(item => item.type === 'moof'))
    for (const traf of boxes(fragment, moof.body, moof.end).filter(
      item => item.type === 'traf',
    )) {
      const tfhd = find(fragment, traf, 'tfhd');
      if (view.getUint32(tfhd.body + 4) !== oldId)
        throw Error('MP4 分片引用了未知轨道');
      view.setUint32(tfhd.body + 4, newId);
    }
}
export {
  boxes as offlineMp4Boxes,
  box as offlineMp4Box,
  audioTrack as annotateOfflineTrack,
};

/** Merge separately cached, single-track fMP4 renditions without re-encoding.
 * The first decode times use one common origin. Discontinuities and changing
 * initialization metadata fail rather than independently resetting tracks. */
export async function writeSeparateFmp4(
  videoSegments: LocalHlsSegment[],
  audioTracks: SeparateAudio[],
  directory: string,
  temporary: string,
  signal: AbortSignal,
) {
  if (
    !audioTracks.length ||
    audioTracks.filter(track => track.enabled).length !== 1
  )
    throw Error('缓存音轨默认设置无效');
  const keys = new Map<string, Uint8Array>();
  const arrays = [videoSegments, ...audioTracks.map(track => track.segments)];
  const inits: Uint8Array[] = [];
  for (const segments of arrays) {
    if (!segments.length) throw Error('独立音视频清单没有分片');
    const expected = mapIdentity(segments[0]);
    if (
      segments.some(
        segment => segment.discontinuity || mapIdentity(segment) !== expected,
      )
    )
      throw Error('独立音视频清单切换编码或时间线暂不支持');
    const map = segments[0].map!;
    const input = await reader(
      directory + map.file,
      map.key,
      directory,
      keys,
      signal,
    );
    if (input.size > LIMIT) throw Error('缓存初始化信息过大');
    inits.push(await input.read(0, input.size));
  }
  const merged = mergedInitialization(inits[0], inits.slice(1), audioTracks);
  const durations = new Mp4FileDurations(merged.initial);
  type Fragment = { start: number; data: Uint8Array; payloads: Fmp4Payload[] };
  async function openSegment(segment: LocalHlsSegment) {
    const input = await reader(
      directory + segment.file,
      segment.key,
      directory,
      keys,
      signal,
    );
    const top = await scan(input),
      fragments: Fragment[] = [];
    let current: Fragment | undefined;
    for (const item of top) {
      if (item.type === 'moof') {
        if (item.end - item.start > LIMIT || item.body - item.start !== 8)
          throw Error('缓存媒体片段信息过大或格式无效');
        current = {
          start: item.start,
          data: await input.read(item.start, item.end - item.start),
          payloads: [],
        };
        fragments.push(current);
      } else if (item.type === 'mdat') {
        if (!current) throw Error('MP4 缓存媒体数据缺少片段头');
        current.payloads.push({
          start: item.body,
          end: item.end,
          headerBytes: payloadHeader(item.end - item.body).length,
        });
      }
    }
    if (
      !fragments.length ||
      fragments.some(fragment => !fragment.payloads.length)
    )
      throw Error('MP4 缓存片段没有媒体数据');
    return { input, fragments };
  }
  const first = await Promise.all(
    arrays.map(segments => openSegment(segments[0])),
  );
  const firstTimes = first.map((segment, index) =>
    segment.fragments.flatMap(fragment =>
      fmp4DecodeTimes(
        fragment.data,
        index ? merged.audio[index - 1].tracks : merged.video.tracks,
      ),
    ),
  );
  if (firstTimes.some(times => !times.length))
    throw Error('MP4 缓存片段缺少解码时间');
  const starts = firstTimes.map(times => Math.min(...times));
  // A large per-track starting offset needs a correct edit-list/duration
  // mapping, not just a shifted tfdt. Do not produce a misleading timeline.
  if (Math.max(...starts) - Math.min(...starts) > 0.001)
    throw Error('独立音视频的起始时间基准暂不支持');
  const origin = Math.min(...starts);
  const ordered = arrays
    .flatMap((segments, track) => {
      let elapsed = 0;
      return segments.map((segment, index) => {
        const time = elapsed;
        elapsed += segment.duration;
        return { segment, track, index, time };
      });
    })
    .sort((a, b) => a.time - b.time || a.track - b.track);
  const append = async (data: Uint8Array) => {
    check(signal);
    await FS.appendFile(temporary, fromByteArray(data), 'base64');
    check(signal);
  };
  await append(durations.initialHeader());
  let sequence = 0;
  for (const item of ordered) {
    check(signal);
    const { input, fragments } = item.index
      ? await openSegment(item.segment)
      : first[item.track];
    const track = item.track ? merged.audio[item.track - 1] : merged.video;
    for (const fragment of fragments) {
      const data = normalizeFmp4Fragment(
        fragment.data,
        fragment.start,
        fragment.payloads,
        track.tracks,
        ++sequence,
        origin,
        0,
      );
      if (item.track)
        remapTrack(data, track.id, merged.audioIds[item.track - 1]);
      durations.add(data);
      await append(data);
      for (const payload of fragment.payloads) {
        await append(payloadHeader(payload.end - payload.start));
        for (let offset = payload.start; offset < payload.end; offset += CHUNK)
          await append(
            await input.read(offset, Math.min(CHUNK, payload.end - offset)),
          );
      }
    }
  }
  return durations.finish();
}
