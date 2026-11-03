/** Reconcile WebVTT segment cue times with the shared MPEG-TS media clock.
 * No filesystem/network side effects; callers retain the original cache. */
export type HlsWebVttSegment = {
  text: string;
  duration: number;
  init?: string;
};
export type HlsWebVttCue = {
  id?: string;
  startMs: number;
  endMs: number;
  settings: string;
  text: string;
};
export type MergedHlsWebVtt = {
  cues: HlsWebVttCue[];
  styles: string[];
  regions: string[];
};
const WRAP = 2 ** 33;
const timePattern = '(?:\\d{2,}:)?[0-5]\\d:[0-5]\\d\\.\\d{3}';
const cueLine = new RegExp(
  `^(${timePattern})[ \\t]+-->[ \\t]+(${timePattern})(?:[ \\t]+(.*))?$`,
);
function timestamp(value: string): number {
  const match = /^(?:(\d{2,}):)?([0-5]\d):([0-5]\d)\.(\d{3})$/.exec(value);
  if (!match) throw Error('WebVTT 时间格式无效');
  const ms =
    ((Number(match[1] ?? 0) * 60 + Number(match[2])) * 60 + Number(match[3])) *
      1000 +
    Number(match[4]);
  if (!Number.isSafeInteger(ms)) throw Error('WebVTT 时间超出范围');
  return ms;
}
function mapping(header: string[], expectedTicks: number): number {
  const maps = header.filter(line => line.startsWith('X-TIMESTAMP-MAP='));
  if (maps.length > 1) throw Error('WebVTT 时间映射重复');
  let local = 0,
    mpegts = 0;
  if (maps.length) {
    const parts = maps[0].slice('X-TIMESTAMP-MAP='.length).split(',');
    const entries = new Map<string, string>();
    for (const part of parts) {
      const colon = part.indexOf(':');
      if (colon <= 0) throw Error('WebVTT 时间映射无效');
      const key = part.slice(0, colon).trim(),
        value = part.slice(colon + 1).trim();
      if (entries.has(key) || !['LOCAL', 'MPEGTS'].includes(key))
        throw Error('WebVTT 时间映射无效');
      entries.set(key, value);
    }
    const text = entries.get('MPEGTS'),
      localText = entries.get('LOCAL');
    if (!text || !/^\d+$/.test(text) || localText === undefined)
      throw Error('WebVTT 时间映射无效');
    mpegts = Number(text);
    if (!Number.isSafeInteger(mpegts) || mpegts < 0 || mpegts >= WRAP)
      throw Error('WebVTT MPEGTS 超出范围');
    local = timestamp(localText);
  }
  const unwrapped = mpegts + Math.round((expectedTicks - mpegts) / WRAP) * WRAP;
  if (!Number.isSafeInteger(unwrapped)) throw Error('WebVTT 时间映射超出范围');
  return unwrapped / 90 - local;
}
export function mergeHlsWebVtt(
  segments: HlsWebVttSegment[],
  mediaOriginSeconds: number,
): MergedHlsWebVtt {
  if (!Number.isFinite(mediaOriginSeconds) || mediaOriginSeconds < 0)
    throw Error('媒体时间基准无效');
  const result: MergedHlsWebVtt = { cues: [], styles: [], regions: [] };
  const seen = new Set<string>();
  let elapsed = 0;
  for (const segment of segments) {
    if (!Number.isFinite(segment.duration) || segment.duration <= 0)
      throw Error('字幕分片时长无效');
    let text = segment.text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
    const ownHeader = /^WEBVTT(?:[ \t].*)?(?:\n|$)/.test(text);
    if (segment.init) {
      const init = segment.init
        .replace(/^\ufeff/, '')
        .replace(/\r\n?/g, '\n')
        .trimEnd();
      if (!ownHeader) text = init + '\n\n' + text;
      else {
        const initBlocks = init.split(/\n[ \t]*\n+/),
          initHeader = (initBlocks.shift() ?? '').split('\n');
        if (!/^WEBVTT(?:[ \t].*)?$/.test(initHeader[0]))
          throw Error('WebVTT 文件头无效');
        const initMaps = initHeader
          .slice(1)
          .filter(line => line.startsWith('X-TIMESTAMP-MAP='));
        if (initMaps.length > 1) throw Error('WebVTT 时间映射重复');
        for (const block of initBlocks) {
          const first = block.split('\n')[0];
          if (/^NOTE(?:[ \t]|$)/.test(first)) continue;
          const list =
            first === 'STYLE'
              ? result.styles
              : first === 'REGION'
                ? result.regions
                : undefined;
          if (!list) throw Error('WebVTT 初始化信息无效');
          if (!list.includes(block)) list.push(block);
        }
        const headerEnd = text.search(/\n[ \t]*\n/);
        const header = headerEnd < 0 ? text : text.slice(0, headerEnd);
        if (
          initMaps.length &&
          !header.split('\n').some(line => line.startsWith('X-TIMESTAMP-MAP='))
        )
          text =
            header +
            '\n' +
            initMaps[0] +
            (headerEnd < 0 ? '' : text.slice(headerEnd));
      }
    }
    const blocks = text.replace(/\n+$/, '').split(/\n[ \t]*\n+/),
      header = (blocks.shift() ?? '').split('\n');
    if (!/^WEBVTT(?:[ \t].*)?$/.test(header[0]))
      throw Error('WebVTT 文件头无效');
    const deltaMs =
      mapping(header.slice(1), (mediaOriginSeconds + elapsed) * 90000) -
      mediaOriginSeconds * 1000;
    elapsed += segment.duration;
    for (const block of blocks) {
      if (!block.trim()) continue;
      const lines = block.split('\n'),
        first = lines[0];
      if (/^NOTE(?:[ \t]|$)/.test(first)) continue;
      if (first === 'STYLE' || first === 'REGION') {
        const list = first === 'STYLE' ? result.styles : result.regions;
        if (!list.includes(block)) list.push(block);
        continue;
      }
      const hasIdentifier = !first.includes('-->');
      const id = hasIdentifier ? lines.shift() : undefined;
      const parsed = cueLine.exec(lines.shift() ?? '');
      if (!parsed) throw Error('WebVTT 字幕时间无效');
      const start = timestamp(parsed[1]),
        end = timestamp(parsed[2]);
      if (end <= start) throw Error('WebVTT 字幕时间无效');
      const startMs = Math.round(start + deltaMs),
        endMs = Math.round(end + deltaMs);
      if (!Number.isSafeInteger(startMs) || !Number.isSafeInteger(endMs))
        throw Error('WebVTT 时间超出范围');
      if (endMs <= 0) continue;
      const cue: HlsWebVttCue = {
        id,
        startMs: Math.max(0, startMs),
        endMs,
        settings: parsed[3] ?? '',
        text: lines.join('\n'),
      };
      const key = JSON.stringify(cue);
      if (!seen.has(key)) {
        seen.add(key);
        result.cues.push(cue);
      }
    }
  }
  result.cues.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
  return result;
}
