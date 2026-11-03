/** Inspect the first cached TS chunk before remuxing. mux.js intentionally
 * ignores unknown PMT streams; reject them here so HEVC/AC-3 never silently
 * becomes an audio-only/video-only offline file. PSI sections can span packets. */
export function assertAvcAacTransportStream(data: Uint8Array) {
  let pmtPid: number | undefined;
  const sections = new Map<number, number[]>();
  for (let position = 0; position + 188 <= data.length; position += 188) {
    const packet = data.subarray(position, position + 188);
    if (packet[0] !== 0x47) throw Error('缓存 TS 分片同步字节无效');
    const pid = ((packet[1] & 31) << 8) | packet[2],
      control = (packet[3] >> 4) & 3;
    if (!(control & 1) || (pid !== 0 && pid !== pmtPid)) continue;
    let offset = 4 + (control & 2 ? packet[4] + 1 : 0);
    if (offset >= 188) continue;
    if (packet[1] & 64) {
      offset += packet[offset] + 1;
      sections.set(pid, []);
    }
    const section = sections.get(pid);
    if (!section || offset >= 188) continue;
    for (let i = offset; i < 188; i++) section.push(packet[i]);
    if (section.length < 3) continue;
    const length = 3 + ((section[1] & 15) << 8) + section[2];
    if (section.length < length) continue;
    if (pid === 0 && section[0] === 0) {
      for (let i = 8; i + 4 <= length - 4; i += 4)
        if (section[i] || section[i + 1]) {
          pmtPid = ((section[i + 2] & 31) << 8) | section[i + 3];
          break;
        }
    } else if (pid === pmtPid && section[0] === 2 && section[5] & 1) {
      let i = 12 + ((section[10] & 15) << 8) + section[11],
        media = false;
      while (i + 5 <= length - 4) {
        const type = section[i];
        if (type !== 0x1b && type !== 0x0f && type !== 0x15)
          throw Error(`缓存轨道编码 0x${type.toString(16)} 的离线封装尚未完成`);
        media ||= type !== 0x15;
        i += 5 + ((section[i + 3] & 15) << 8) + section[i + 4];
      }
      if (!media) throw Error('缓存分片没有 AVC/AAC 音视频轨道');
      return;
    }
    sections.delete(pid);
  }
  throw Error('未找到缓存分片的音视频轨道信息');
}
