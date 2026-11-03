/** Make one file fragment from the per-track moof/mdat pairs emitted for MSE.
 * This keeps all encoded samples unchanged while giving local players one
 * mfhd sequence and one shared data base per audio/video interval. */
type Box = { type: string; start: number; body: number; end: number };
function boxes(data: Uint8Array, start = 0, end = data.length): Box[] {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength),
    result: Box[] = [];
  for (let offset = start; offset < end; ) {
    if (offset + 8 > end) throw Error('MP4 分片 box 头不完整');
    const size = view.getUint32(offset);
    if (size < 8 || offset + size > end) throw Error('MP4 分片 box 长度无效');
    result.push({
      type: String.fromCharCode(...data.subarray(offset + 4, offset + 8)),
      start: offset,
      body: offset + 8,
      end: offset + size,
    });
    offset += size;
  }
  return result;
}
function box(type: string, parts: Uint8Array[]): Uint8Array {
  const size = 8 + parts.reduce((sum, part) => sum + part.length, 0);
  if (size > 0xffffffff) throw Error('MP4 分片过大');
  const data = new Uint8Array(size);
  new DataView(data.buffer).setUint32(0, size);
  data.set(
    Array.from(type, char => char.charCodeAt(0)),
    4,
  );
  let offset = 8;
  for (const part of parts) {
    data.set(part, offset);
    offset += part.length;
  }
  return data;
}
export function combineMp4Fragment(
  data: Uint8Array,
  sequence: number,
): Uint8Array {
  const sourceView = new DataView(
      data.buffer,
      data.byteOffset,
      data.byteLength,
    ),
    top = boxes(data),
    payloads = top.filter(item => item.type === 'mdat');
  if (!payloads.length) throw Error('MP4 分片缺少媒体数据');
  const tracks: {
    data: Uint8Array;
    runs: { offset: number; payload: number }[];
  }[] = [];
  let payloadSize = 0;
  const locations = payloads.map(item => {
    const result = { ...item, offset: payloadSize };
    payloadSize += item.end - item.body;
    return result;
  });
  for (const moof of top.filter(item => item.type === 'moof'))
    for (const traf of boxes(data, moof.body, moof.end).filter(
      item => item.type === 'traf',
    )) {
      const part = data.slice(traf.start, traf.end),
        view = new DataView(part.buffer),
        runs: { offset: number; payload: number }[] = [];
      for (const child of boxes(data, traf.body, traf.end)) {
        if (child.type === 'tfhd') {
          const flags = sourceView.getUint32(child.body) & 0xffffff;
          if (flags & 1) throw Error('MP4 分片使用了未处理的绝对数据位置');
          view.setUint32(
            child.body - traf.start,
            sourceView.getUint32(child.body) | 0x020000,
          );
        }
        if (child.type === 'trun') {
          if (!(sourceView.getUint32(child.body) & 1))
            throw Error('MP4 分片缺少采样数据位置');
          const position = moof.start + sourceView.getInt32(child.body + 8),
            payload = locations.find(
              item => position >= item.body && position < item.end,
            );
          if (!payload) throw Error('MP4 采样数据位置无效');
          runs.push({
            offset: child.body + 8 - traf.start,
            payload: payload.offset + position - payload.body,
          });
        }
      }
      tracks.push({ data: part, runs });
    }
  if (!tracks.length) throw Error('MP4 分片没有音视频轨道');
  const mfhd = new Uint8Array(8);
  new DataView(mfhd.buffer).setUint32(4, sequence);
  const fragmentHeader = box('mfhd', [mfhd]);
  const offset =
    8 +
    fragmentHeader.length +
    tracks.reduce((sum, track) => sum + track.data.length, 0) +
    8;
  for (const track of tracks) {
    const view = new DataView(track.data.buffer);
    for (const run of track.runs)
      view.setInt32(run.offset, offset + run.payload);
  }
  // Assemble after the copied traf offsets have been rewritten.
  const moof = box('moof', [
      fragmentHeader,
      ...tracks.map(track => track.data),
    ]),
    mdat = box(
      'mdat',
      payloads.map(item => data.subarray(item.body, item.end)),
    ),
    result = new Uint8Array(moof.length + mdat.length);
  result.set(moof);
  result.set(mdat, moof.length);
  return result;
}
