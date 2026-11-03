import { resolveHlsUrl } from '@/services/hls-url';
/** Source M3u8AdFilter: keep longest discontinuity groups, remove short insertion groups. */
export function filterDiscontinuityGroups<
  T extends { duration: number; group: number },
>(segments: T[]): T[] {
  const durations = new Map<number, number>();
  for (const segment of segments)
    durations.set(
      segment.group,
      (durations.get(segment.group) ?? 0) + segment.duration,
    );
  if (durations.size <= 1) return segments;
  const max = [...durations.values()].reduce((a, b) => Math.max(a, b), 0),
    keys = [...durations.keys()].sort((a, b) => a - b),
    ads = new Set<number>();
  for (const group of keys) {
    const duration = durations.get(group)!;
    if (duration === max) continue;
    if (
      duration < max * 0.3 ||
      ((group === keys[0] || group === keys[keys.length - 1]) &&
        duration < 30) ||
      duration < 10
    )
      ads.add(group);
  }
  return ads.size
    ? segments.filter(segment => !ads.has(segment.group))
    : segments;
}
type Segment = {
  duration: number;
  group: number;
  uri: string;
  key?: string;
  map?: { line: string; key?: string };
  range?: string;
};
function parseSegments(text: string, baseUrl: string): Segment[] {
  const segments: Segment[] = [],
    lines = text
      .replace(/\r/g, '')
      .split('\n')
      .map(line => line.trim());
  let group = 0,
    duration = 0,
    key: string | undefined,
    map: Segment['map'],
    pendingRange: string | undefined,
    lastEnd = 0,
    lastUrl = '';
  const sequence = BigInt(text.match(/#EXT-X-MEDIA-SEQUENCE:(\d+)/)?.[1] ?? 0);
  for (const line of lines) {
    if (line === '#EXT-X-DISCONTINUITY') group++;
    else if (line.startsWith('#EXTINF:')) {
      duration = Number(line.slice(8).split(',')[0]);
      if (!Number.isFinite(duration) || duration < 0)
        throw Error('HLS 分片时长格式无效');
    } else if (line.startsWith('#EXT-X-KEY:'))
      key = /(?:[:,])METHOD=NONE(?:,|$)/.test(line)
        ? undefined
        : absoluteUris(line, baseUrl);
    else if (line.startsWith('#EXT-X-MAP:'))
      map = { line: absoluteUris(line, baseUrl), key };
    else if (line.startsWith('#EXT-X-BYTERANGE:'))
      pendingRange = line.slice(17);
    else if (line && !line.startsWith('#')) {
      const url = resolveHlsUrl(line, baseUrl);
      let range: string | undefined;
      if (pendingRange) {
        if (!/^[1-9]\d*(?:@\d+)?$/.test(pendingRange))
          throw Error('HLS byte-range 格式无效');
        const [length, offset] = pendingRange.split('@').map(Number),
          start = Number.isFinite(offset) ? offset : lastEnd;
        if (!Number.isFinite(offset) && lastUrl !== url)
          throw Error('HLS 隐式 byte-range 的前一资源不同');
        range = `${length}@${start}`;
        lastEnd = start + length;
        pendingRange = undefined;
      }
      lastUrl = range ? url : '';
      let segmentKey = key;
      // Original sequence indexes must survive filtering and nested playlist expansion.
      if (
        segmentKey &&
        /(?:[:,])METHOD=AES-128(?:,|$)/.test(segmentKey) &&
        !/(?:^|,)IV=/.test(segmentKey)
      )
        segmentKey += `,IV=0x${(sequence + BigInt(segments.length)).toString(16).padStart(32, '0')}`;
      segments.push({
        duration,
        group,
        uri: url,
        key: segmentKey,
        map,
        range,
      });
      duration = 0;
    }
  }
  return segments;
}
function absoluteUris(line: string, baseUrl: string) {
  return line.replace(
    /URI="([^"]+)"/g,
    (_match, uri: string) => `URI="${resolveHlsUrl(uri, baseUrl)}"`,
  );
}
function targetDuration(segments: Segment[]) {
  return Math.ceil(
    segments.reduce((max, segment) => Math.max(max, segment.duration), 0),
  );
}
/** Source expands nested media playlists before comparing discontinuity groups. */
export async function resolveNestedHlsMedia(
  text: string,
  baseUrl: string,
  load: (url: string) => Promise<{ text: string; url: string }>,
  depth = 3,
  parents = new Set<string>(),
): Promise<string> {
  if (/#EXT-X-(?:STREAM-INF|MEDIA):/.test(text)) return text;
  const segments = parseSegments(text, baseUrl);
  if (!segments.some(segment => /\.m3u8(?:\?|$)/i.test(segment.uri)))
    return text;
  if (depth <= 0 || parents.has(baseUrl))
    throw Error('HLS 子清单循环或嵌套过深');
  const ancestors = new Set(parents).add(baseUrl),
    expanded: Segment[] = [];
  let groupOffset = 0;
  for (const segment of segments) {
    if (!/\.m3u8(?:\?|$)/i.test(segment.uri)) {
      expanded.push({ ...segment, group: segment.group + groupOffset });
      continue;
    }
    if (ancestors.has(segment.uri)) throw Error('HLS 子清单循环或嵌套过深');
    const child = await load(segment.uri);
    if (/#EXT-X-(?:STREAM-INF|MEDIA):/.test(child.text))
      throw Error('HLS 媒体清单中嵌套了多码率主清单');
    if (!isHlsVod(child.text)) throw Error('直播 HLS 暂不支持离线下载');
    const nestedText = await resolveNestedHlsMedia(
        child.text,
        child.url,
        load,
        depth - 1,
        ancestors,
      ),
      nested = parseSegments(nestedText, child.url),
      base = segment.group + groupOffset;
    for (const item of nested)
      expanded.push({ ...item, group: item.group + base });
    groupOffset += nested.reduce((max, item) => Math.max(max, item.group), 0);
  }
  return serializeSegments(text, expanded);
}
/** Source also accepts finite third-party VODs that omit ENDLIST, except explicit EVENT streams. */
export function isHlsVod(text: string) {
  return (
    text.includes('#EXT-X-ENDLIST') ||
    text.includes('#EXT-X-PLAYLIST-TYPE:VOD') ||
    (!text.includes('#EXT-X-PLAYLIST-TYPE:EVENT') &&
      text
        .split(/\r?\n/)
        .some(line => line.trim() && !line.trim().startsWith('#')))
  );
}
/** Download leaf rewrite. Resolve inherited keys/init maps and implicit byte ranges before removing groups. */
export function filterHlsAds(text: string, baseUrl: string) {
  if (/#EXT-X-(?:STREAM-INF|MEDIA):/.test(text)) return text;
  const segments = parseSegments(text, baseUrl);
  if (!segments.length) return text;
  const kept = filterDiscontinuityGroups(segments),
    target = targetDuration(kept);
  if (kept.length === segments.length) {
    return /#EXT-X-TARGETDURATION:/.test(text)
      ? text.replace(
          /#EXT-X-TARGETDURATION:[^\r\n]*/,
          `#EXT-X-TARGETDURATION:${target}`,
        )
      : text;
  }
  return serializeSegments(text, kept);
}
function serializeSegments(text: string, kept: Segment[]) {
  const lines = text.replace(/\r/g, '').split('\n');
  const output = [
    '#EXTM3U',
    lines.find(line => line.startsWith('#EXT-X-VERSION:')) ??
      '#EXT-X-VERSION:3',
    `#EXT-X-TARGETDURATION:${targetDuration(kept)}`,
    '#EXT-X-MEDIA-SEQUENCE:0',
  ];
  let previousGroup: number | undefined,
    previousKey: string | undefined,
    previousMap: Segment['map'];
  const setKey = (key: string | undefined) => {
    if (key !== previousKey) {
      output.push(key ?? '#EXT-X-KEY:METHOD=NONE');
      previousKey = key;
    }
  };
  for (const segment of kept) {
    if (previousGroup !== undefined && previousGroup !== segment.group)
      output.push('#EXT-X-DISCONTINUITY');
    previousGroup = segment.group;
    if (segment.map &&
        (segment.map.line !== previousMap?.line || segment.map.key !== previousMap?.key)) {
      // EXT-X-KEY applies to the map at its declaration, which may differ
      // from the key active when the following media segment is declared.
      setKey(segment.map.key);
      output.push(segment.map.line);
      previousMap = segment.map;
    }
    setKey(segment.key);
    output.push(`#EXTINF:${segment.duration.toFixed(6)},`);
    if (segment.range) output.push(`#EXT-X-BYTERANGE:${segment.range}`);
    output.push(segment.uri);
  }
  output.push('#EXT-X-ENDLIST');
  return output.join('\n') + '\n';
}
