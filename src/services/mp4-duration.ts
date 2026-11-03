/** Empty initialization tracks keep zero duration (RFC 8216 §3.3). The
 * finite overall duration belongs in mvex/mehd; assigning it to mvhd/tkhd
 * makes AVPlayer add an unfragmented prefix before the actual fragments. */
type Box = { type: string; body: number; end: number };
function boxes(data: Uint8Array, start = 0, end = data.length): Box[] {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength),
    result: Box[] = [];
  for (let offset = start; offset < end; ) {
    if (offset + 8 > end) throw Error('MP4 box 头不完整');
    const length = view.getUint32(offset);
    if (length < 8 || offset + length > end) throw Error('MP4 box 长度无效');
    result.push({
      type: String.fromCharCode(...data.subarray(offset + 4, offset + 8)),
      body: offset + 8,
      end: offset + length,
    });
    offset += length;
  }
  return result;
}
function child(data: Uint8Array, parent: Box, type: string): Box {
  const found = boxes(data, parent.body, parent.end).find(
    box => box.type === type,
  );
  if (!found) throw Error(`MP4 缺少 ${type}`);
  return found;
}
function number64(view: DataView, offset: number) {
  const value =
    view.getUint32(offset) * 0x100000000 + view.getUint32(offset + 4);
  if (!Number.isSafeInteger(value)) throw Error('MP4 时间戳超出可处理范围');
  return value;
}
function duration(
  view: DataView,
  box: Box,
  scale: number,
  ticks: number,
  track = false,
) {
  const version = view.getUint8(box.body),
    offset =
      box.body + (track ? (version === 1 ? 28 : 20) : version === 1 ? 24 : 16);
  if (!Number.isFinite(ticks) || ticks < 0 || !scale)
    throw Error('MP4 时长无效');
  if (version === 1) {
    view.setUint32(offset, Math.floor(ticks / 0x100000000));
    view.setUint32(offset + 4, ticks >>> 0);
  } else {
    if (ticks > 0xffffffff) throw Error('当前 MP4 时间头无法容纳此缓存时长');
    view.setUint32(offset, Math.ceil(ticks));
  }
}
function reserveDurationHint(initial: Uint8Array): Uint8Array {
  const moov = boxes(initial).find(box => box.type === 'moov');
  if (!moov) throw Error('MP4 缺少初始化信息');
  const mvex = child(initial, moov, 'mvex'),
    existing = boxes(initial, mvex.body, mvex.end).find(
      box => box.type === 'mehd',
    );
  const start = existing ? existing.body - 8 : mvex.body,
    removed = existing ? existing.end - start : 0,
    delta = 20 - removed;
  const data = new Uint8Array(initial.length + delta);
  data.set(initial.subarray(0, start));
  data.set(initial.subarray(start + removed), start + 20);
  const view = new DataView(data.buffer);
  view.setUint32(start, 20);
  data.set([109, 101, 104, 100], start + 4);
  data[start + 8] = 1;
  view.setUint32(moov.body - 8, moov.end - (moov.body - 8) + delta);
  view.setUint32(mvex.body - 8, mvex.end - (mvex.body - 8) + delta);
  return data;
}
export class Mp4FileDurations {
  private readonly initial: Uint8Array;
  private readonly movie: Box;
  private readonly durationHint: Box;
  private readonly movieScale: number;
  private readonly tracks = new Map<
    number,
    {
      scale: number;
      header: Box;
      media: Box;
      end: number;
      defaultDuration: number;
    }
  >();
  constructor(initial: Uint8Array) {
    this.initial = reserveDurationHint(initial);
    const view = new DataView(this.initial.buffer),
      moov = boxes(this.initial).find(box => box.type === 'moov');
    if (!moov) throw Error('MP4 缺少初始化信息');
    this.movie = child(this.initial, moov, 'mvhd');
    this.movieScale = view.getUint32(
      this.movie.body + (view.getUint8(this.movie.body) === 1 ? 20 : 12),
    );
    for (const trak of boxes(this.initial, moov.body, moov.end).filter(
      box => box.type === 'trak',
    )) {
      const header = child(this.initial, trak, 'tkhd'),
        media = child(this.initial, child(this.initial, trak, 'mdia'), 'mdhd');
      const id = view.getUint32(
          header.body + (view.getUint8(header.body) === 1 ? 20 : 12),
        ),
        scale = view.getUint32(
          media.body + (view.getUint8(media.body) === 1 ? 20 : 12),
        );
      this.tracks.set(id, { scale, header, media, end: 0, defaultDuration: 0 });
    }
    const mvex = child(this.initial, moov, 'mvex');
    this.durationHint = child(this.initial, mvex, 'mehd');
    duration(view, this.movie, this.movieScale, 0);
    for (const track of this.tracks.values()) {
      duration(view, track.header, this.movieScale, 0, true);
      duration(view, track.media, track.scale, 0);
    }
    if (mvex)
      for (const box of boxes(this.initial, mvex.body, mvex.end).filter(
        item => item.type === 'trex',
      )) {
        const track = this.tracks.get(view.getUint32(box.body + 4));
        if (track) track.defaultDuration = view.getUint32(box.body + 12);
      }
  }
  add(fragment: Uint8Array) {
    const view = new DataView(
      fragment.buffer,
      fragment.byteOffset,
      fragment.byteLength,
    );
    for (const moof of boxes(fragment).filter(box => box.type === 'moof')) {
      for (const traf of boxes(fragment, moof.body, moof.end).filter(
        box => box.type === 'traf',
      )) {
        const header = child(fragment, traf, 'tfhd'),
          flags = view.getUint32(header.body) & 0xffffff,
          track = this.tracks.get(view.getUint32(header.body + 4));
        if (!track) throw Error('MP4 分片引用了未知轨道');
        let pointer = header.body + 8;
        if (flags & 1) pointer += 8;
        if (flags & 2) pointer += 4;
        const defaultDuration =
          flags & 8 ? view.getUint32(pointer) : track.defaultDuration;
        const time = child(fragment, traf, 'tfdt');
        let decodeTime =
          view.getUint8(time.body) === 1
            ? number64(view, time.body + 4)
            : view.getUint32(time.body + 4);
        for (const run of boxes(fragment, traf.body, traf.end).filter(
          box => box.type === 'trun',
        )) {
          const options = view.getUint32(run.body) & 0xffffff,
            count = view.getUint32(run.body + 4);
          let cursor =
            run.body + 8 + (options & 1 ? 4 : 0) + (options & 4 ? 4 : 0);
          for (let index = 0; index < count; index++) {
            const length =
              options & 0x100 ? view.getUint32(cursor) : defaultDuration;
            if (options & 0x100) cursor += 4;
            if (options & 0x200) cursor += 4;
            if (options & 0x400) cursor += 4;
            let composition = 0;
            if (options & 0x800) {
              composition =
                view.getUint8(run.body) === 1
                  ? view.getInt32(cursor)
                  : view.getUint32(cursor);
              cursor += 4;
            }
            if (!length || cursor > run.end) throw Error('MP4 采样时长无效');
            track.end = Math.max(track.end, decodeTime + composition + length);
            decodeTime += length;
          }
        }
      }
    }
  }
  initialHeader(): Uint8Array {
    return this.initial;
  }
  finish(): Uint8Array {
    const view = new DataView(this.initial.buffer);
    let seconds = 0;
    for (const track of this.tracks.values()) {
      if (!track.end) throw Error('MP4 音视频轨道没有有效采样');
      seconds = Math.max(seconds, track.end / track.scale);
    }
    const ticks = Math.ceil(seconds * this.movieScale);
    if (!Number.isSafeInteger(ticks) || ticks <= 0) throw Error('MP4 时长无效');
    view.setUint32(this.durationHint.body + 4, Math.floor(ticks / 0x100000000));
    view.setUint32(this.durationHint.body + 8, ticks >>> 0);
    return this.initial;
  }
}
