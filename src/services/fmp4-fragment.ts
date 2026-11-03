/** Metadata-only fMP4 adaptation. Encoded samples stay in the original mdat
 * payloads; callers stream those separately. Byte offsets are local file bytes,
 * decode times are track ticks and period/origin arguments are seconds. */
type Box = { type: string; start: number; body: number; end: number };
type Track = { scale: number; sampleSize: number };
export type Fmp4Tracks = Map<number, Track>;
export type Fmp4Payload = { start: number; end: number; headerBytes: number };
function boxes(data: Uint8Array, start = 0, end = data.length): Box[] {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength),
    result: Box[] = [];
  for (let pos = start; pos < end; ) {
    if (pos + 8 > end) throw Error('MP4 缓存信息不完整');
    const size = view.getUint32(pos);
    if (size < 8 || pos + size > end) throw Error('MP4 缓存信息长度无效');
    result.push({
      type: String.fromCharCode(...data.subarray(pos + 4, pos + 8)),
      start: pos,
      body: pos + 8,
      end: pos + size,
    });
    pos += size;
  }
  return result;
}
function find(data: Uint8Array, parent: Box, type: string) {
  const result = boxes(data, parent.body, parent.end).find(
    b => b.type === type,
  );
  if (!result) throw Error(`MP4 缓存缺少 ${type}`);
  return result;
}
function box(type: string, parts: Uint8Array[]) {
  const size = 8 + parts.reduce((sum, p) => sum + p.length, 0);
  if (size > 0xffffffff) throw Error('MP4 缓存信息过大');
  const data = new Uint8Array(size);
  new DataView(data.buffer).setUint32(0, size);
  data.set(
    Array.from(type, c => c.charCodeAt(0)),
    4,
  );
  let pos = 8;
  for (const part of parts) {
    data.set(part, pos);
    pos += part.length;
  }
  return data;
}
function uint64(view: DataView, offset: number) {
  const value =
    view.getUint32(offset) * 0x100000000 + view.getUint32(offset + 4);
  if (!Number.isSafeInteger(value)) throw Error('MP4 时间戳超出可处理范围');
  return value;
}
/** Read track clocks/default sample sizes from the original initialization. */
export function fmp4Tracks(initial: Uint8Array): Fmp4Tracks {
  const moov = boxes(initial).find(b => b.type === 'moov');
  if (!moov) throw Error('MP4 缓存缺少初始化信息');
  const view = new DataView(
      initial.buffer,
      initial.byteOffset,
      initial.byteLength,
    ),
    tracks: Fmp4Tracks = new Map();
  for (const trak of boxes(initial, moov.body, moov.end).filter(
    b => b.type === 'trak',
  )) {
    const tkhd = find(initial, trak, 'tkhd'),
      mdhd = find(initial, find(initial, trak, 'mdia'), 'mdhd');
    const id = view.getUint32(
        tkhd.body + (view.getUint8(tkhd.body) === 1 ? 20 : 12),
      ),
      scale = view.getUint32(
        mdhd.body + (view.getUint8(mdhd.body) === 1 ? 20 : 12),
      );
    if (!scale || tracks.has(id)) throw Error('MP4 缓存轨道无效');
    tracks.set(id, { scale, sampleSize: 0 });
  }
  const mvex = find(initial, moov, 'mvex');
  for (const trex of boxes(initial, mvex.body, mvex.end).filter(
    b => b.type === 'trex',
  )) {
    const track = tracks.get(view.getUint32(trex.body + 4));
    if (track) track.sampleSize = view.getUint32(trex.body + 16);
  }
  if (!tracks.size) throw Error('MP4 缓存没有媒体轨道');
  return tracks;
}
function trafs(data: Uint8Array) {
  const moof = boxes(data).find(b => b.type === 'moof');
  if (!moof) throw Error('MP4 缓存缺少媒体片段');
  return {
    moof,
    tracks: boxes(data, moof.body, moof.end).filter(b => b.type === 'traf'),
  };
}
/** Decode origins let all tracks share a period origin, preserving A/V offsets. */
export function fmp4DecodeTimes(
  data: Uint8Array,
  tracks: Fmp4Tracks,
): number[] {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return trafs(data).tracks.map(traf => {
    const tfhd = find(data, traf, 'tfhd'),
      tfdt = find(data, traf, 'tfdt'),
      track = tracks.get(view.getUint32(tfhd.body + 4));
    if (!track) throw Error('MP4 缓存引用了未知轨道');
    const version = view.getUint8(tfdt.body);
    if (version > 1) throw Error('MP4 时间戳版本无效');
    return (
      (version === 1
        ? uint64(view, tfdt.body + 4)
        : view.getUint32(tfdt.body + 4)) / track.scale
    );
  });
}
/** Normalize one movie fragment to a local timeline and local mdat addresses.
 * Supports HLS movie-fragment-relative addressing (RFC8216 §3.3 / MSE §4).
 * Absolute external references and encrypted sample auxiliaries fail explicitly. */
export function normalizeFmp4Fragment(
  data: Uint8Array,
  originalStart: number,
  payloads: Fmp4Payload[],
  tracks: Fmp4Tracks,
  sequence: number,
  origin: number,
  periodStart: number,
) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength),
    { moof, tracks: fragments } = trafs(data);
  if (!fragments.length) throw Error('MP4 缓存片段没有媒体轨道');
  const references: { part: Uint8Array; position: number; bytes: number }[] =
    [];
  const content: { type: string; data?: Uint8Array; parts?: Uint8Array[] }[] =
    [];
  for (const child of boxes(data, moof.body, moof.end)) {
    if (child.type !== 'traf') {
      const copy = data.slice(child.start, child.end);
      if (child.type === 'mfhd')
        new DataView(copy.buffer).setUint32(12, sequence);
      content.push({ type: child.type, data: copy });
      continue;
    }
    const tfhd = find(data, child, 'tfhd'),
      flags = view.getUint32(tfhd.body) & 0xffffff,
      track = tracks.get(view.getUint32(tfhd.body + 4));
    if (!track) throw Error('MP4 缓存引用了未知轨道');
    if (flags & 1 || (!(flags & 0x020000) && fragments.length !== 1))
      throw Error('此 MP4 缓存的数据寻址格式尚未支持');
    let pointer = tfhd.body + 8;
    if (flags & 2) pointer += 4;
    if (flags & 8) pointer += 4;
    const sampleSize = flags & 16 ? view.getUint32(pointer) : track.sampleSize;
    let previousEnd: number | undefined;
    const parts: Uint8Array[] = [];
    for (const item of boxes(data, child.body, child.end)) {
      if (['senc', 'saiz', 'saio'].includes(item.type))
        throw Error('此 MP4 缓存的采样加密尚未支持');
      if (item.type === 'tfdt') {
        const version = view.getUint8(item.body),
          raw =
            version === 1
              ? uint64(view, item.body + 4)
              : view.getUint32(item.body + 4);
        if (version > 1) throw Error('MP4 时间戳版本无效');
        const time =
          raw -
          Math.round(origin * track.scale) +
          Math.round(periodStart * track.scale);
        if (!Number.isSafeInteger(time) || time < 0)
          throw Error('MP4 缓存时间线无效');
        const body = new Uint8Array(12),
          out = new DataView(body.buffer);
        body[0] = 1;
        out.setUint32(4, Math.floor(time / 0x100000000));
        out.setUint32(8, time >>> 0);
        parts.push(box('tfdt', [body]));
        continue;
      }
      if (item.type === 'trun') {
        const options = view.getUint32(item.body) & 0xffffff,
          count = view.getUint32(item.body + 4);
        let cursor =
            item.body + 8 + (options & 1 ? 4 : 0) + (options & 4 ? 4 : 0),
          bytes = 0;
        const stride =
          [0x100, 0x200, 0x400, 0x800].filter(bit => options & bit).length * 4;
        if (cursor + stride * count > item.end)
          throw Error('MP4 缓存采样信息不完整');
        if (options & 0x200) {
          for (let n = 0; n < count; n++)
            bytes += view.getUint32(
              cursor + n * stride + (options & 0x100 ? 4 : 0),
            );
        } else {
          if (count && !sampleSize) throw Error('MP4 缓存缺少采样长度');
          bytes = count * sampleSize;
        }
        if (!Number.isSafeInteger(bytes)) throw Error('MP4 采样长度无效');
        const position =
          options & 1
            ? originalStart + view.getInt32(item.body + 8)
            : previousEnd;
        if (position === undefined) throw Error('MP4 缓存缺少采样数据位置');
        previousEnd = position + bytes;
        const head = data.slice(item.body, item.body + 8),
          newFlags = new DataView(head.buffer);
        newFlags.setUint32(0, view.getUint32(item.body) | 1);
        const part = box('trun', [
          head,
          new Uint8Array(4),
          data.subarray(item.body + 8 + (options & 1 ? 4 : 0), item.end),
        ]);
        references.push({ part, position, bytes });
        parts.push(part);
        continue;
      }
      const part = data.slice(item.start, item.end);
      if (item.type === 'tfhd')
        new DataView(part.buffer).setUint32(
          8,
          view.getUint32(item.body) | 0x020000,
        );
      parts.push(part);
    }
    content.push({ type: 'traf', parts });
  }
  const length =
    8 +
    content.reduce(
      (sum, c) =>
        sum +
        (c.data?.length ?? 8 + c.parts!.reduce((n, p) => n + p.length, 0)),
      0,
    );
  for (const ref of references) {
    let offset = length;
    let found = false;
    for (const payload of payloads) {
      if (
        ref.position >= payload.start &&
        ref.position + ref.bytes <= payload.end
      ) {
        offset += payload.headerBytes + ref.position - payload.start;
        found = true;
        break;
      }
      offset += payload.headerBytes + payload.end - payload.start;
    }
    if (!found || offset > 0x7fffffff) throw Error('MP4 缓存采样数据位置无效');
    new DataView(ref.part.buffer).setInt32(16, offset);
  }
  return box(
    'moof',
    content.map(c => c.data ?? box('traf', c.parts!)),
  );
}
