import * as FS from '@dr.pogodin/react-native-fs';
import { reader, scan } from '@/services/offline-fmp4';
import { fmp4Tracks } from '@/services/fmp4-fragment';
import { Mp4FileDurations } from '@/services/mp4-duration';
import {
  offlineMp4Box as box,
  offlineMp4Boxes as boxes,
  annotateOfflineTrack,
} from '@/services/offline-multitrack';
import {
  base64,
  decodeBase64Bytes as toByteArray,
  encodeBase64Bytes as fromByteArray,
} from '@/utils/base64';
import { sourceDavWellFormed } from '@/utils/source-webdav-auth';
import type { MergedHlsWebVtt } from '@/services/hls-webvtt';

// Self-generated empty tx3g initialization, derived from test-support's
// synthetic WebVTT fixture. Actual cue data is generated from the cache.
const TRAK =
  'AAABkHRyYWsAAABcdGtoZAAAAAMAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAwAAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAASxtZGlhAAAAIG1kaGQAAAAAAAAAAAAAAAAAD0JAAAAAABXHAAAAAAAwaGRscgAAAAAAAAAAc2J0bAAAAAAAAAAAAAAAAFN1YnRpdGxlSGFuZGxlcgAAAADUbWluZgAAAAxubWhkAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAJxzdGJsAAAAUHN0c2QAAAAAAAAAAQAAAEB0eDNnAAAAAAAAAAEAAAAAAf8AAAD/AAAAAAAAAAAAAAAAAAEAEP////8AAAASZnRhYgABAAEFQXJpYWwAAAAQc3R0cwAAAAAAAAAAAAAAEHN0c2MAAAAAAAAAAAAAABRzdHN6AAAAAAAAAAAAAAAAAAAAEHN0Y28AAAAAAAAAAA==';
const TREX = 'AAAAIHRyZXgAAAAAAAAAAQAAAAEAAAAAAAAAAAAAAAA=';
const CHUNK = 256 * 1024;
const LIMIT = 16 * 1024 * 1024;
export type OfflineSubtitle = {
  name: string;
  language: string;
  enabled: boolean;
  autoselect: boolean;
  data: MergedHlsWebVtt;
};
function check(signal: AbortSignal) {
  if (signal.aborted)
    throw Object.assign(Error('播放已取消'), { name: 'AbortError' });
}
function find(
  data: Uint8Array,
  parent: { body: number; end: number },
  type: string,
) {
  const item = boxes(data, parent.body, parent.end).find(
    child => child.type === type,
  );
  if (!item) throw Error(`MP4 缓存缺少 ${type}`);
  return item;
}
function u32(value: number) {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value);
  return bytes;
}
function bytes(text: string) {
  return text
    ? toByteArray(base64(sourceDavWellFormed(text)))
    : new Uint8Array();
}
function plainText(value: string) {
  if (/<\/?[A-Za-z0-9][^>]*>/.test(value))
    throw Error('此 WebVTT 标记样式的离线字幕尚未支持');
  const entities: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    nbsp: '\u00a0',
    lrm: '\u200e',
    rlm: '\u200f',
  };
  return value.replace(
    /&(amp|lt|gt|nbsp|lrm|rlm);/g,
    (_all, key: string) => entities[key],
  );
}
export function validateOfflineSubtitle(data: MergedHlsWebVtt) {
  if (
    data.styles.length ||
    data.regions.length ||
    data.cues.some(cue => cue.settings)
  )
    throw Error('此 WebVTT 样式或定位的离线字幕尚未支持');
  for (const cue of data.cues) plainText(cue.text);
}
/** Timed text uses non-overlapping samples. Concurrent plain cues are combined
 * in source order; no cue style or position is discarded silently. */
function subtitleFragment(
  track: OfflineSubtitle,
  id: number,
  sequence: number,
) {
  const { cues } = track.data;
  validateOfflineSubtitle(track.data);
  const events = cues
    .flatMap((cue, index) => [
      { time: cue.startMs, index, start: true, text: plainText(cue.text) },
      { time: cue.endMs, index, start: false, text: '' },
    ])
    .sort((a, b) => a.time - b.time || Number(a.start) - Number(b.start));
  const samples: { duration: number; text: string }[] = [];
  const active = new Map<number, string>();
  let cursor = 0,
    previous = 0;
  while (cursor < events.length) {
    const time = events[cursor].time,
      duration = time - previous;
    if (duration > 0) {
      if (
        !Number.isSafeInteger(duration) ||
        duration <= 0 ||
        duration > 0xffffffff
      )
        throw Error('离线字幕时长无效');
      const text = [...active]
        .sort((a, b) => a[0] - b[0])
        .map(([, value]) => value)
        .join('\n');
      const last = samples[samples.length - 1];
      if (last?.text === text && last.duration + duration <= 0xffffffff)
        last.duration += duration;
      else samples.push({ duration, text });
    }
    while (cursor < events.length && events[cursor].time === time) {
      const event = events[cursor++];
      if (event.start) active.set(event.index, event.text);
      else active.delete(event.index);
    }
    previous = time;
  }
  if (!samples.length) samples.push({ duration: 1, text: '' });
  const payloads = samples.map(sample => {
    const text = bytes(sample.text);
    if (text.length > 0xffff) throw Error('单条离线字幕过长');
    const payload = new Uint8Array(text.length + 2);
    new DataView(payload.buffer).setUint16(0, text.length);
    payload.set(text, 2);
    return payload;
  });
  const payloadLength = payloads.reduce((sum, item) => sum + item.length, 0);
  if (payloadLength > LIMIT || samples.length > 100000)
    throw Error('离线字幕内容过大');
  const entries = new Uint8Array(samples.length * 8),
    view = new DataView(entries.buffer);
  samples.forEach((sample, index) => {
    view.setUint32(index * 8, sample.duration);
    view.setUint32(index * 8 + 4, payloads[index].length);
  });
  const build = (offset: number) =>
    box('moof', [
      box('mfhd', [u32(0), u32(sequence)]),
      box('traf', [
        box('tfhd', [u32(0x020000), u32(id)]),
        box('tfdt', [u32(0x01000000), u32(0), u32(0)]),
        box('trun', [u32(0x000301), u32(samples.length), u32(offset), entries]),
      ]),
    ]);
  const tentative = build(0),
    moof = build(tentative.length + 8),
    mdat = box('mdat', payloads);
  return { moof, mdat };
}
/** Add embedded subtitle tracks to a locally remuxed MP4 without rebuilding its
 * audio/video tracks. Its existing fragments must use moof-relative offsets. */
export async function embedOfflineSubtitles(
  inputPath: string,
  outputPath: string,
  subtitles: OfflineSubtitle[],
  signal: AbortSignal,
): Promise<Uint8Array> {
  if (!subtitles.length || subtitles.filter(item => item.enabled).length !== 1)
    throw Error('缓存字幕默认设置无效');
  const input = await reader(inputPath, undefined, '', new Map(), signal),
    top = await scan(input);
  const moovFile = top.find(item => item.type === 'moov');
  if (
    !moovFile ||
    moovFile.end - moovFile.start > LIMIT ||
    moovFile.body - moovFile.start !== 8
  )
    throw Error('MP4 缓存初始化信息无效');
  const originalMoov = await input.read(
      moovFile.start,
      moovFile.end - moovFile.start,
    ),
    moov = boxes(originalMoov)[0],
    children = boxes(originalMoov, moov.body, moov.end),
    mvex = find(originalMoov, moov, 'mvex');
  const existingIds = [...fmp4Tracks(originalMoov).keys()],
    maxId = Math.max(...existingIds);
  if (maxId + subtitles.length >= 0xffffffff)
    throw Error('MP4 轨道编号超出范围');
  const usedGroups = new Set<number>();
  const originalView = new DataView(
    originalMoov.buffer,
    originalMoov.byteOffset,
    originalMoov.byteLength,
  );
  for (const trak of children.filter(item => item.type === 'trak')) {
    const tkhd = find(originalMoov, trak, 'tkhd');
    usedGroups.add(
      originalView.getUint16(
        tkhd.body + (originalView.getUint8(tkhd.body) === 1 ? 46 : 34),
      ),
    );
  }
  let group = 1;
  while (usedGroups.has(group) && group <= 0xffff) group++;
  if (group > 0xffff) throw Error('MP4 轨道组编号超出范围');
  const ids = subtitles.map((_item, index) => maxId + index + 1);
  const subtitleTracks = subtitles.map((subtitle, index) => {
    const template = toByteArray(TRAK),
      trak = boxes(template)[0];
    const annotated = annotateOfflineTrack(
      template,
      trak,
      ids[index],
      { ...subtitle, segments: [] },
      group,
      true,
    );
    const root = boxes(annotated)[0],
      mdia = find(annotated, root, 'mdia'),
      mdhd = find(annotated, mdia, 'mdhd'),
      hdlr = find(annotated, mdia, 'hdlr');
    const view = new DataView(
      annotated.buffer,
      annotated.byteOffset,
      annotated.byteLength,
    );
    view.setUint32(
      mdhd.body + (view.getUint8(mdhd.body) === 1 ? 20 : 12),
      1000,
    );
    // A text handler is legible in AVFoundation without fabricating an extra
    // forced-only selection for ordinary WebVTT subtitles.
    annotated.set([116, 101, 120, 116], hdlr.body + 8);
    return annotated;
  });
  const trexes = ids.map(id => {
    const data = toByteArray(TREX);
    new DataView(data.buffer).setUint32(12, id);
    return data;
  });
  const movieParts: Uint8Array[] = [];
  for (const item of children) {
    if (item.type === 'mvex') {
      movieParts.push(...subtitleTracks);
      movieParts.push(
        box('mvex', [
          ...boxes(originalMoov, mvex.body, mvex.end).map(part =>
            originalMoov.slice(part.start, part.end),
          ),
          ...trexes,
        ]),
      );
    } else {
      const copy = originalMoov.slice(item.start, item.end);
      if (item.type === 'mvhd')
        new DataView(copy.buffer).setUint32(
          copy.length - 4,
          maxId + subtitles.length + 1,
        );
      movieParts.push(copy);
    }
  }
  const prefix: Uint8Array[] = [];
  for (const item of top) {
    if (item.type === 'moof') break;
    if (item.type === 'moov') prefix.push(box('moov', movieParts));
    else {
      if (item.end - item.start > LIMIT) throw Error('MP4 缓存初始化信息过大');
      prefix.push(await input.read(item.start, item.end - item.start));
    }
  }
  const size = prefix.reduce((total, item) => total + item.length, 0),
    initial = new Uint8Array(size);
  let pos = 0;
  for (const item of prefix) {
    initial.set(item, pos);
    pos += item.length;
  }
  const durations = new Mp4FileDurations(initial);
  const append = async (data: Uint8Array) => {
    check(signal);
    await FS.appendFile(outputPath, fromByteArray(data), 'base64');
    check(signal);
  };
  const expectedFragments = top.filter(item => item.type === 'moof').length;
  if (!expectedFragments) throw Error('MP4 缓存没有媒体片段');
  const subtitleFragments = subtitles.map((subtitle, index) =>
    subtitleFragment(subtitle, ids[index], expectedFragments + index + 1),
  );
  await append(durations.initialHeader());
  let fragmentCount = 0,
    started = false;
  for (const item of top) {
    if (item.type === 'moof') {
      started = true;
      fragmentCount++;
      if (item.end - item.start > LIMIT || item.body - item.start !== 8)
        throw Error('MP4 缓存片段无效');
      const moof = await input.read(item.start, item.end - item.start),
        root = boxes(moof)[0];
      for (const traf of boxes(moof, root.body, root.end).filter(
        part => part.type === 'traf',
      )) {
        const tfhd = find(moof, traf, 'tfhd'),
          view = new DataView(moof.buffer, moof.byteOffset, moof.byteLength);
        if (
          !(view.getUint32(tfhd.body) & 0x020000) ||
          view.getUint32(tfhd.body) & 1
        )
          throw Error('此 MP4 缓存的数据寻址格式尚未支持');
      }
      durations.add(moof);
      await append(moof);
    } else if (started && item.type === 'mdat') {
      for (let offset = item.start; offset < item.end; offset += CHUNK)
        await append(
          await input.read(offset, Math.min(CHUNK, item.end - offset)),
        );
    } else if (started) throw Error('此 MP4 缓存的附加索引尚未支持');
  }
  if (!fragmentCount) throw Error('MP4 缓存没有媒体片段');
  for (let index = 0; index < subtitles.length; index++) {
    const fragment = subtitleFragments[index];
    durations.add(fragment.moof);
    await append(fragment.moof);
    await append(fragment.mdat);
  }
  return durations.finish();
}
