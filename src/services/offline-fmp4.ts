import * as FS from '@dr.pogodin/react-native-fs';
import {
  encodeBase64Bytes as fromByteArray,
  decodeBase64Bytes as toByteArray,
} from '@/utils/base64';
import { HlsAes128Cbc, stripHlsPkcs7 } from '@/services/hls-aes128';
import type { LocalHlsKey, LocalHlsSegment } from '@/services/offline-hls';
import {
  fmp4DecodeTimes,
  fmp4Tracks,
  normalizeFmp4Fragment,
  type Fmp4Payload,
} from '@/services/fmp4-fragment';
import { Mp4FileDurations } from '@/services/mp4-duration';

const CHUNK = 256 * 1024;
const METADATA_LIMIT = 16 * 1024 * 1024;
function check(signal: AbortSignal) {
  if (signal.aborted)
    throw Object.assign(Error('播放已取消'), { name: 'AbortError' });
}
type Reader = {
  size: number;
  read: (offset: number, length: number) => Promise<Uint8Array>;
};
/** A bounded random reader also supports CBC without loading an entire segment:
 * the preceding cipher block is the IV for each aligned range. */
export async function reader(
  file: string,
  keySpec: LocalHlsKey | undefined,
  directory: string,
  keys: Map<string, Uint8Array>,
  signal: AbortSignal,
): Promise<Reader> {
  const stat = await FS.stat(file);
  check(signal);
  if (!Number.isSafeInteger(stat.size) || stat.size <= 0)
    throw Error('缓存分片内容不完整');
  const readRaw = async (offset: number, length: number) => {
    check(signal);
    const data = toByteArray(await FS.read(file, length, offset, 'base64'));
    check(signal);
    if (data.length !== length) throw Error('缓存分片读取不完整');
    return data;
  };
  if (!keySpec) return { size: stat.size, read: readRaw };
  if (stat.size % 16) throw Error('加密缓存分片内容不完整');
  let key = keys.get(keySpec.file);
  if (!key) {
    key = toByteArray(await FS.readFile(directory + keySpec.file, 'base64'));
    check(signal);
    if (key.length !== 16) throw Error('缓存 AES-128 密钥长度无效');
    keys.set(keySpec.file, key);
  }
  const decrypt = async (offset: number, length: number) => {
    const start = Math.floor(offset / 16) * 16,
      end = Math.ceil((offset + length) / 16) * 16;
    const iv = start ? await readRaw(start - 16, 16) : keySpec.iv;
    const clear = new HlsAes128Cbc(key!, iv).decrypt(
      await readRaw(start, end - start),
    );
    return clear.subarray(offset - start, offset - start + length);
  };
  const tail = await decrypt(stat.size - 16, 16),
    clearTail = stripHlsPkcs7(tail),
    size = stat.size - (16 - clearTail.length);
  return {
    size,
    read: async (offset, length) => {
      if (offset < 0 || length < 0 || offset + length > size)
        throw Error('加密缓存分片读取范围无效');
      return decrypt(offset, length);
    },
  };
}
type FileBox = { type: string; start: number; body: number; end: number };
export async function scan(input: Reader): Promise<FileBox[]> {
  const boxes: FileBox[] = [];
  for (let start = 0; start < input.size; ) {
    if (input.size - start < 8) throw Error('MP4 缓存 box 头不完整');
    const data = await input.read(start, 8),
      view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    let size = view.getUint32(0),
      head = 8;
    if (size === 1) {
      const ext = await input.read(start + 8, 8),
        value = new DataView(ext.buffer, ext.byteOffset, ext.byteLength);
      size = value.getUint32(0) * 0x100000000 + value.getUint32(4);
      head = 16;
    } else if (!size) size = input.size - start;
    if (!Number.isSafeInteger(size) || size < head || start + size > input.size)
      throw Error('MP4 缓存 box 长度无效');
    boxes.push({
      type: String.fromCharCode(...data.subarray(4, 8)),
      start,
      body: start + head,
      end: start + size,
    });
    start += size;
  }
  return boxes;
}
export function payloadHeader(length: number) {
  const total = length + 8,
    data = new Uint8Array(total <= 0xffffffff ? 8 : 16),
    view = new DataView(data.buffer);
  view.setUint32(0, data.length === 8 ? total : 1);
  data.set([109, 100, 97, 116], 4);
  if (data.length === 16) {
    const size = length + 16;
    view.setUint32(8, Math.floor(size / 0x100000000));
    view.setUint32(12, size >>> 0);
  }
  return data;
}
/** Write one initialized local MP4 from cached fMP4/MAP media, streaming sample
 * data in256KiB chunks. Returns the final same-length duration header for the
 * caller's atomic commit; originals are read-only and no network is used. */
export async function writeFragmentedHls(
  segments: LocalHlsSegment[],
  directory: string,
  temporary: string,
  signal: AbortSignal,
): Promise<Uint8Array> {
  const keys = new Map<string, Uint8Array>();
  let initial: Uint8Array | undefined,
    previousMap = '',
    durations: Mp4FileDurations | undefined,
    tracks: ReturnType<typeof fmp4Tracks> | undefined;
  let elapsed = 0,
    periodStart = 0,
    origin = 0,
    sequence = 0;
  const append = async (data: Uint8Array) => {
    check(signal);
    await FS.appendFile(temporary, fromByteArray(data), 'base64');
    check(signal);
  };
  for (const segment of segments) {
    check(signal);
    if (!segment.map) throw Error('缓存中的媒体分片格式发生切换');
    const map = segment.map,
      mapIdentity = JSON.stringify([
        map.file,
        map.key?.file,
        map.key?.iv ? Array.from(map.key.iv) : null,
      ]);
    if (mapIdentity !== previousMap) {
      const initReader = await reader(
        directory + map.file,
        map.key,
        directory,
        keys,
        signal,
      );
      if (initReader.size > METADATA_LIMIT) throw Error('缓存初始化信息过大');
      const next = await initReader.read(0, initReader.size);
      if (
        initial &&
        (next.length !== initial.length ||
          next.some((v, i) => v !== initial![i]))
      )
        throw Error('缓存中的音视频编码参数变化，离线封装尚未完成');
      if (!initial) {
        initial = next;
        tracks = fmp4Tracks(initial);
        durations = new Mp4FileDurations(initial);
        await append(durations.initialHeader());
      }
      previousMap = mapIdentity;
    }
    const input = await reader(
        directory + segment.file,
        segment.key,
        directory,
        keys,
        signal,
      ),
      top = await scan(input);
    const fragments: {
      source: FileBox;
      data: Uint8Array;
      payloads: Fmp4Payload[];
    }[] = [];
    let current: (typeof fragments)[number] | undefined;
    for (const item of top) {
      if (item.type === 'moof') {
        if (
          item.end - item.start > METADATA_LIMIT ||
          item.body - item.start !== 8
        )
          throw Error('缓存媒体片段信息过大或格式无效');
        current = {
          source: item,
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
    if (!fragments.length || fragments.some(f => !f.payloads.length))
      throw Error('MP4 缓存片段没有媒体数据');
    if (!sequence || segment.discontinuity) {
      periodStart = elapsed;
      const times = fragments.flatMap(f => fmp4DecodeTimes(f.data, tracks!));
      if (!times.length) throw Error('MP4 缓存片段缺少解码时间');
      origin = Math.min(...times);
    }
    for (const fragment of fragments) {
      const data = normalizeFmp4Fragment(
        fragment.data,
        fragment.source.start,
        fragment.payloads,
        tracks!,
        ++sequence,
        origin,
        periodStart,
      );
      durations!.add(data);
      await append(data);
      for (const payload of fragment.payloads) {
        await append(payloadHeader(payload.end - payload.start));
        for (let offset = payload.start; offset < payload.end; offset += CHUNK)
          await append(
            await input.read(offset, Math.min(CHUNK, payload.end - offset)),
          );
      }
    }
    elapsed += segment.duration;
  }
  if (!durations) throw Error('缓存未生成有效的 MP4');
  return durations.finish();
}
