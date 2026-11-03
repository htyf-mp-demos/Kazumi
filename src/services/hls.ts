import { resolveHlsUrl, hlsResourceExtension } from '@/services/hls-url';
import { filterHlsAds, isHlsVod } from '@/services/hls-ad-filter';
/** 离线清单规划结果。byte range 的 end 为包含边界，文件名保持确定性便于恢复。 */
export type HlsResource = {
  url: string;
  file: string;
  playlist: boolean;
  range?: string;
  segment: boolean;
};
export type HlsPlan = { text: string; resources: HlsResource[] };

/** 保存最高带宽 VOD 分支及其音轨/字幕的全部引用（含 AES key、fMP4 init、外部音轨和字幕）。 */
export function planHls(
  text: string,
  baseUrl: string,
  options: { adBlocker?: boolean } = {},
): HlsPlan {
  if (!text.trimStart().startsWith('#EXTM3U')) {
    throw new Error('不是有效 HLS 清单');
  }
  text = selectBestVariant(
    text
      .replace(/\r/g, '')
      .split('\n')
      .map(line => line.trim())
      .join('\n'),
  );
  const master = /#EXT-X-(?:STREAM-INF|MEDIA):/.test(text);
  if (!master && !isHlsVod(text)) {
    throw new Error('直播 HLS 暂不支持离线下载');
  }
  if (/#EXT-X-KEY:.*METHOD=(?!NONE|AES-128)[A-Z0-9-]+/.test(text)) {
    throw new Error('此内容使用 DRM / SAMPLE-AES，无法离线缓存');
  }
  const sourceLines = text.split('\n');
  const hasMedia = master
    ? sourceLines.some((line, index) =>
        line.startsWith('#EXT-X-STREAM-INF:') &&
        Boolean(sourceLines[index + 1]) &&
        !sourceLines[index + 1].startsWith('#'),
      )
    : sourceLines.some(line => Boolean(line) && !line.startsWith('#'));
  if (!hasMedia) throw new Error('M3U8 中未找到可下载的分片');
  if (!master && options.adBlocker) text = filterHlsAds(text, baseUrl);
  if (!master && !text.includes('#EXT-X-ENDLIST')) text += '\n#EXT-X-ENDLIST\n';
  const resources: HlsResource[] = [];
  let nextRange: string | undefined;
  let lastEnd = 0;
  let previousUrl = '';
  function add(raw: string, playlist = false, range?: string, segment = false) {
    const url = resolveHlsUrl(raw, baseUrl);
    if (!/^https?:\/\//i.test(url)) {
      throw new Error('清单引用了不支持的资源协议');
    }
    const old = resources.find(r => r.url === url && r.range === range);
    if (old) {
      old.segment ||= segment;
      return old.file;
    }
    const ext = playlist ? '.m3u8' : hlsResourceExtension(url);
    const file = `asset_${resources.length}${ext}`;
    resources.push({ url, file, playlist, range, segment });
    return file;
  }
  const lines = text.replace(/\r/g, '').split('\n');
  const output = lines
    .map((line, index) => {
      if (line.startsWith('#EXT-X-BYTERANGE:')) {
        nextRange = line.slice(17);
        if (!/^[1-9]\d*(?:@\d+)?$/.test(nextRange))
          throw new Error('HLS byte-range 格式无效');
        return '';
      }
      if (line.startsWith('#')) {
        return line
          .replace(/URI="([^"]+)"/g, (_all, uri: string) => {
            const rangeMatch = line.match(/BYTERANGE="(\d+)(?:@(\d+))?"/);
            if (line.includes('BYTERANGE=') && !rangeMatch)
              throw new Error('HLS 初始化 byte-range 格式无效');
            const range = rangeMatch
              ? `bytes=${Number(rangeMatch[2] ?? 0)}-${Number(rangeMatch[2] ?? 0) + Number(rangeMatch[1]) - 1}`
              : undefined;
            return `URI="${add(uri, line.startsWith('#EXT-X-MEDIA:') || line.startsWith('#EXT-X-I-FRAME-STREAM-INF:'), range)}"`;
          })
          .replace(
            /([:,])BYTERANGE="[^"]+"(,?)/g,
            (_all, prefix: string, comma: string) =>
              prefix === ':' ? ':' : comma ? ',' : '',
          );
      }
      if (!line.trim()) {
        return line;
      }
      const url = resolveHlsUrl(line, baseUrl);
      let range: string | undefined;
      if (nextRange) {
        const [length, start] = nextRange.split('@').map(Number);
        const offset = Number.isFinite(start) ? start : lastEnd;
        if (!Number.isFinite(start) && previousUrl !== url) {
          throw new Error('HLS 隐式 byte-range 的前一资源不同');
        }
        range = `bytes=${offset}-${offset + length - 1}`;
        lastEnd = offset + length;
        nextRange = undefined;
      }
      previousUrl = range ? url : '';
      const playlist =
        lines[index - 1]?.startsWith('#EXT-X-STREAM-INF:') ||
        /\.m3u8(?:\?|$)/i.test(line);
      return add(line, playlist, range, !playlist);
    })
    .join('\n');
  return { text: output, resources };
}

/** 与源 M3u8MasterPlaylist.bestVariant 对齐，最高带宽相同则取最后一条。 */
export function selectBestVariant(text: string): string {
  const lines = text.replace(/\r/g, '').split('\n');
  const variants = lines.flatMap((line, index) =>
    line.startsWith('#EXT-X-STREAM-INF:') &&
    lines[index + 1] &&
    !lines[index + 1].startsWith('#')
      ? [
          {
            index,
            bandwidth: Number(
              line.match(/(?:^|,)BANDWIDTH=(\d+)/)?.[1] ??
                line.match(/BANDWIDTH=(\d+)/)?.[1] ??
                0,
            ),
          },
        ]
      : [],
  );
  if (!variants.length) {
    return text;
  }
  const best = variants.reduce((a, b) => (a.bandwidth > b.bandwidth ? a : b));
  const groups = [
    ...lines[best.index].matchAll(
      /(?:AUDIO|SUBTITLES|CLOSED-CAPTIONS)="([^"]+)"/g,
    ),
  ].map(match => match[1]);
  const excluded = new Set(
    variants.filter(v => v !== best).flatMap(v => [v.index, v.index + 1]),
  );
  return lines
    .filter(
      (line, index) =>
        !excluded.has(index) &&
        !line.startsWith('#EXT-X-I-FRAME-STREAM-INF:') &&
        (!line.startsWith('#EXT-X-MEDIA:') ||
          groups.includes(line.match(/GROUP-ID="([^"]+)"/)?.[1] ?? '')),
    )
    .join('\n');
}
