import { mergeHlsWebVtt } from '@/services/hls-webvtt';

it('maps segmented WebVTT to the media origin and deduplicates cues repeated across segments', () => {
  const result = mergeHlsWebVtt([
    { duration: 4, text: 'WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:900000\n\nfirst\n00:00:01.000 --> 00:00:05.000 line:80%\n你好\nworld\n' },
    { duration: 4, text: 'WEBVTT\nX-TIMESTAMP-MAP=MPEGTS:900000,LOCAL:00:00:00.000\n\nfirst\n00:00:01.000 --> 00:00:05.000 line:80%\n你好\nworld\n\n00:00:06.000 --> 00:00:07.000\n第二句\n' },
  ], 10);
  expect(result.cues).toEqual([
    { id: 'first', startMs: 1000, endMs: 5000, settings: 'line:80%', text: '你好\nworld' },
    { id: undefined, startMs: 6000, endMs: 7000, settings: '', text: '第二句' },
  ]);
});

it('unwraps 33-bit MPEGTS rollover and keeps a cue crossing the media start', () => {
  const rollover = 2 ** 33;
  const reference = (rollover - 90000) / 90000;
  const result = mergeHlsWebVtt([
    { duration: 2, text: `WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:${rollover - 90000}\n\n00:00:00.500 --> 00:00:02.000\none\n` },
    { duration: 2, text: 'WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:90000\n\n00:00:00.000 --> 00:00:01.000\ntwo\n' },
  ], reference);
  expect(result.cues.map(cue => [cue.startMs, cue.endMs])).toEqual([[500, 2000], [2000, 3000]]);
  const crossing = mergeHlsWebVtt([
    { duration: 3, text: 'WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:0\n\n00:00:00.500 --> 00:00:02.000\nstart\n' },
  ], 1);
  expect(crossing.cues[0]).toMatchObject({ startMs: 0, endMs: 1000, text: 'start' });
});

it('honors a shared header, preserves cue settings and style blocks, and skips notes', () => {
  const result = mergeHlsWebVtt([
    { duration: 3, init: 'WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:0\n',
      text: 'STYLE\n::cue { color: yellow; }\n\nNOTE not a cue\nignore\n\nid-1\n00:00:01.000 --> 00:00:02.500 align:start position:20%\n<b>Hi</b>\n' },
  ], 0);
  expect(result.styles).toEqual(['STYLE\n::cue { color: yellow; }']);
  expect(result.cues).toEqual([{ id: 'id-1', startMs: 1000, endMs: 2500, settings: 'align:start position:20%', text: '<b>Hi</b>' }]);
});

it('retains shared styles and mapping even when a segment has its own WebVTT header', () => {
  const result = mergeHlsWebVtt([{
    duration: 3,
    init: 'WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:900000\n\nSTYLE\n::cue { color: red; }\n',
    text: 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nHello\n',
  }], 10);
  expect(result.styles).toEqual(['STYLE\n::cue { color: red; }']);
  expect(result.cues[0]).toMatchObject({ startMs: 1000, endMs: 2000, text: 'Hello' });
});

it.each([
  'WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:8589934592\n\n',
  'WEBVTT\nX-TIMESTAMP-MAP=LOCAL:bad,MPEGTS:0\n\n',
  'WEBVTT\n\n00:00:02.000 --> 00:00:01.000\ninvalid\n',
  'not a WebVTT file',
])('rejects malformed subtitle timing instead of silently changing synchronization: %s', text => {
  expect(() => mergeHlsWebVtt([{ text, duration: 3 }], 0)).toThrow();
});
