import {
  localHlsSegments,
  prepareOfflinePlaybackUri,
} from '@/services/offline-hls';
import { localFileUri } from '@/services/download-file';
import { planHls } from '@/services/hls';
import { resolveNestedHlsMedia } from '@/services/hls-ad-filter';
import * as FS from '@dr.pogodin/react-native-fs';
import { fmp4Tracks } from '@/services/fmp4-fragment';
// RN's tsconfig intentionally omits Node globals; this fixture harness runs in Jest.
const { Buffer } = require('node:buffer');
const { createCipheriv } = require('node:crypto');
const encryptCbc = (data: Uint8Array, key: Uint8Array, iv: Uint8Array) => {
  const cipher = createCipheriv('aes-128-cbc', key, iv);
  return Buffer.concat([cipher.update(data), cipher.final()]);
};
type FixtureBuffer = ReturnType<typeof Buffer.from>;
const nodeFs = require('node:fs'),
  path = require('node:path');
jest.mock('@dr.pogodin/react-native-fs', () => {
  const fs = require('node:fs'),
    dir = fs.mkdtempSync('/tmp/kazumi-offline-hls-');
  return {
    DocumentDirectoryPath: dir,
    readFile: jest.fn((p: string, e: string) => fs.promises.readFile(p, e)),
    writeFile: (p: string, v: string, e: string) =>
      fs.promises.writeFile(p, v, e),
    appendFile: (p: string, v: string, e: string) =>
      fs.promises.appendFile(p, v, e),
    write: async (p: string, v: string, position: number, encoding: string) => {
      const fd = await fs.promises.open(p, 'r+');
      try {
        await fd.write(
          require('node:buffer').Buffer.from(v, encoding),
          0,
          require('node:buffer').Buffer.from(v, encoding).length,
          position,
        );
      } finally {
        await fd.close();
      }
    },
    exists: async (p: string) => fs.existsSync(p),
    stat: async (p: string) => {
      const s = await fs.promises.stat(p);
      return { size: s.size, mtime: s.mtime };
    },
    read: jest.fn(
      async (p: string, length: number, offset: number, encoding: string) => {
        const fd = await fs.promises.open(p, 'r');
        try {
          const data = require('node:buffer').Buffer.alloc(length),
            { bytesRead } = await fd.read(data, 0, length, offset);
          return data.subarray(0, bytesRead).toString(encoding);
        } finally {
          await fd.close();
        }
      },
    ),
    moveFile: (p: string, q: string) => fs.promises.rename(p, q),
    unlink: (p: string) => fs.promises.unlink(p),
  };
});
const directory = `${FS.DocumentDirectoryPath}/kazumi-htyf/downloads/fixture`;
const file = `${directory}/index.m3u8`;
const source = (name: string) =>
  nodeFs.readFileSync(path.resolve('test-support/media/offline-hls', name));
const playlist =
  '#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:2\n#EXTINF:2,\na.ts\n#EXTINF:2,\nb.ts\n#EXT-X-ENDLIST\n';
beforeEach(() => {
  nodeFs.rmSync(directory, { recursive: true, force: true });
  nodeFs.mkdirSync(directory, { recursive: true });
  nodeFs.writeFileSync(file, playlist);
  nodeFs.writeFileSync(`${directory}/a.ts`, source('segment-00.ts.bin'));
  nodeFs.writeFileSync(`${directory}/b.ts`, source('segment-01.ts.bin'));
  jest.mocked(FS.read).mockClear();
  jest.mocked(FS.readFile).mockClear();
});
afterAll(() =>
  nodeFs.rmSync(FS.DocumentDirectoryPath, { recursive: true, force: true }),
);
const boxes = (data: Uint8Array) => {
  const found: string[] = [];
  let p = 0;
  while (p < data.length) {
    const view = new DataView(data.buffer, data.byteOffset + p);
    const length = view.getUint32(0);
    if (length < 8 || p + length > data.length) throw Error('invalid MP4 box');
    found.push(String.fromCharCode(...data.slice(p + 4, p + 8)));
    p += length;
  }
  return found;
};
it('plays a downloaded muxed HLS master by remuxing its selected local media playlist', async () => {
  nodeFs.writeFileSync(file, '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1000\nindex_asset_0.m3u8\n');
  nodeFs.writeFileSync(`${directory}/index_asset_0.m3u8`, playlist);
  const output = await prepareOfflinePlaybackUri(localFileUri(file));
  const data = nodeFs.readFileSync(decodeURIComponent(output.slice(7)));
  expect(boxes(data)).toEqual(['ftyp', 'moov', 'moof', 'mdat', 'moof', 'mdat']);
  expect(data.length).toBeGreaterThan(400000);
  expect(nodeFs.readFileSync(file, 'utf8')).toContain('index_asset_0.m3u8');
  expect(await prepareOfflinePlaybackUri(localFileUri(file))).toBe(output);
});

it('selects the highest bandwidth in-band master variant and shares its conversion with the child route', async () => {
  nodeFs.writeFileSync(file, [
    '#EXTM3U',
    '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="embedded",NAME="embedded",DEFAULT=YES',
    '#EXT-X-STREAM-INF:BANDWIDTH=100', 'absent-low.m3u8',
    '#EXT-X-STREAM-INF:BANDWIDTH=1000,AUDIO="embedded"', 'selected.m3u8',
  ].join('\n'));
  const child = `${directory}/selected.m3u8`;
  nodeFs.writeFileSync(child, playlist);
  const [masterResult, childResult] = await Promise.all([
    prepareOfflinePlaybackUri(localFileUri(file)),
    prepareOfflinePlaybackUri(localFileUri(child)),
  ]);
  expect(masterResult).toBe(childResult);
  expect(boxes(nodeFs.readFileSync(decodeURIComponent(masterResult.slice(7))))).toEqual([
    'ftyp', 'moov', 'moof', 'mdat', 'moof', 'mdat',
  ]);
  expect(FS.read).toHaveBeenCalledTimes(2);
});

it('keeps mixed in-band and external audio and unsafe master references from becoming silent offline playback', async () => {
  const masters = [
    ['#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="one",URI="one.m3u8"\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="two"\n#EXT-X-STREAM-INF:BANDWIDTH=1000,AUDIO="a"\nindex_asset_0.m3u8\n', '多轨'],
    ['#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1000\n../outside.m3u8\n', '目录外'],
    ['#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1000\nindex.m3u8\n', '循环'],
  ];
  for (const [master, error] of masters) {
    nodeFs.writeFileSync(file, master);
    await expect(prepareOfflinePlaybackUri(localFileUri(file))).rejects.toThrow(error);
  }
});

it.each([
  ['#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="one",DEFAULT=YES,URI="one.m3u8"\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="two",DEFAULT=YES,URI="two.m3u8"', '默认设置'],
  ['#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="one",DEFAULT=YES,AUTOSELECT=NO,URI="one.m3u8"', '默认设置'],
  ['#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="one",LANGUAGE="bad_tag",URI="one.m3u8"', '语言标记'],
  ['#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="unterminated,URI="one.m3u8"', '属性无效'],
])('rejects invalid audio rendition metadata: %s', async (media, message) => {
  nodeFs.writeFileSync(file, `#EXTM3U\n${media}\n#EXT-X-STREAM-INF:BANDWIDTH=1000,AUDIO="a"\nvideo.m3u8\n`);
  await expect(prepareOfflinePlaybackUri(localFileUri(file))).rejects.toThrow(message);
});
it('remuxes real AVC/AAC transport streams into one initialized fragmented MP4, reuses verified cache and retains source files', async () => {
  const uri = await prepareOfflinePlaybackUri(localFileUri(file));
  const output = decodeURIComponent(uri.slice(7)),
    data = nodeFs.readFileSync(output);
  expect(boxes(data)).toEqual(['ftyp', 'moov', 'moof', 'mdat', 'moof', 'mdat']);
  expect(data.length).toBeGreaterThan(400000);
  const children = (start: number, end: number) => {
    const result: { type: string; body: number; end: number }[] = [];
    for (let offset = start; offset < end; ) {
      const length = data.readUInt32BE(offset);
      result.push({
        type: data.toString('ascii', offset + 4, offset + 8),
        body: offset + 8,
        end: offset + length,
      });
      offset += length;
    }
    return result;
  };
  const sequences = children(0, data.length)
    .filter(box => box.type === 'moof')
    .map(box => {
      const mfhd = children(box.body, box.end).find(
        item => item.type === 'mfhd',
      )!;
      return data.readUInt32BE(mfhd.body + 4);
    });
  expect(sequences).toEqual([1, 2]);
  const top = children(0, data.length);
  for (const moof of top.filter(box => box.type === 'moof')) {
    const payload = top.find(
      box => box.type === 'mdat' && box.body > moof.end,
    )!;
    const tracks = children(moof.body, moof.end).filter(
      box => box.type === 'traf',
    );
    expect(tracks).toHaveLength(2);
    for (const track of tracks) {
      const run = children(track.body, track.end).find(
        box => box.type === 'trun',
      )!;
      const offset = moof.body - 8 + data.readInt32BE(run.body + 8);
      expect(offset).toBeGreaterThanOrEqual(payload.body);
      expect(offset).toBeLessThan(payload.end);
    }
  }

  const moov = children(0, data.length).find(box => box.type === 'moov')!,
    movie = children(moov.body, moov.end).find(box => box.type === 'mvhd')!,
    scale = data.readUInt32BE(movie.body + 12);
  const durations = [data.readUInt32BE(movie.body + 16) / scale];
  for (const track of children(moov.body, moov.end).filter(
    box => box.type === 'trak',
  )) {
    const header = children(track.body, track.end).find(
        box => box.type === 'tkhd',
      )!,
      media = children(track.body, track.end).find(box => box.type === 'mdia')!,
      mdhd = children(media.body, media.end).find(box => box.type === 'mdhd')!;
    durations.push(
      data.readUInt32BE(header.body + 20) / scale,
      data.readUInt32BE(mdhd.body + 16) / data.readUInt32BE(mdhd.body + 12),
    );
  }
  expect(durations).toHaveLength(5);
  expect(durations.every(seconds => seconds === 0)).toBe(true);
  const mvex = children(moov.body, moov.end).find(box => box.type === 'mvex')!,
    mehd = children(mvex.body, mvex.end).find(box => box.type === 'mehd')!;
  const overall = Number(data.readBigUInt64BE(mehd.body + 4)) / scale;
  expect(overall).toBeGreaterThanOrEqual(4);
  expect(overall).toBeLessThan(4.2);

  expect(jest.mocked(FS.read)).toHaveBeenCalledTimes(2);
  expect(nodeFs.readFileSync(file, 'utf8')).toBe(playlist);
  await expect(prepareOfflinePlaybackUri(localFileUri(file))).resolves.toBe(
    uri,
  );
  expect(FS.read).toHaveBeenCalledTimes(2);
  nodeFs.writeFileSync(`${directory}/a.ts`, source('segment-00.ts.bin'));
  const future = new Date(Date.now() + 2000);
  nodeFs.utimesSync(`${directory}/a.ts`, future, future);
  await prepareOfflinePlaybackUri(localFileUri(file));
  expect(FS.read).toHaveBeenCalledTimes(4);
});
it('decrypts both implicit media-sequence IVs and an explicit IV, retaining the unencrypted sample bytes', async () => {
  const firstUri = await prepareOfflinePlaybackUri(localFileUri(file));
  const expected = nodeFs.readFileSync(decodeURIComponent(firstUri.slice(7)));
  const key = Uint8Array.from({ length: 16 }, (_, i) => i);
  nodeFs.writeFileSync(`${directory}/key.bin`, key);
  const iv = (n: number) => {
    const v = new Uint8Array(16);
    v[15] = n;
    return v;
  };
  nodeFs.writeFileSync(
    `${directory}/a.ts`,
    encryptCbc(source('segment-00.ts.bin'), key, iv(2)),
  );
  nodeFs.writeFileSync(
    `${directory}/b.ts`,
    encryptCbc(source('segment-01.ts.bin'), key, iv(37)),
  );
  nodeFs.writeFileSync(
    file,
    playlist
      .replace(
        '#EXTINF:2,',
        '#EXT-X-KEY:METHOD=AES-128,URI="key.bin"\n#EXTINF:2,',
      )
      .replace('b.ts', '#EXT-X-KEY:METHOD=AES-128,URI="key.bin",IV=0x25\nb.ts'),
  );
  const uri = await prepareOfflinePlaybackUri(localFileUri(file));
  expect(nodeFs.readFileSync(decodeURIComponent(uri.slice(7)))).toEqual(
    expected,
  );
});
it('joins concurrent opens without letting one caller cancel the other', async () => {
  const first = new AbortController(),
    a = prepareOfflinePlaybackUri(localFileUri(file), first.signal),
    b = prepareOfflinePlaybackUri(localFileUri(file));
  const cancelled = expect(a).rejects.toThrow('已取消');
  for (
    let attempt = 0;
    !jest.mocked(FS.read).mock.calls.length && attempt < 100;
    attempt++
  )
    await new Promise(resolve => setTimeout(resolve, 1));
  expect(FS.read).toHaveBeenCalled();
  first.abort();
  await cancelled;
  await expect(b).resolves.toMatch(/\.playback-[0-9a-f]+\.mp4$/);
  expect(FS.read).toHaveBeenCalledTimes(2);
});
it('cancels preparation without publishing partial media or marking unsupported/corrupt streams playable', async () => {
  const controller = new AbortController();
  controller.abort();
  await expect(
    prepareOfflinePlaybackUri(localFileUri(file), controller.signal),
  ).rejects.toThrow('已取消');
  expect(FS.read).not.toHaveBeenCalled();
  nodeFs.writeFileSync(`${directory}/a.ts`, 'corrupt');
  await expect(prepareOfflinePlaybackUri(localFileUri(file))).rejects.toThrow(
    '媒体编码',
  );
  expect(
    nodeFs
      .readdirSync(directory)
      .some((name: string) => name.endsWith('.ready.json')),
  ).toBe(false);
  expect(
    nodeFs
      .readdirSync(directory)
      .some((name: string) => name.endsWith('.part')),
  ).toBe(false);
  await expect(
    prepareOfflinePlaybackUri('file:///private/index.m3u8'),
  ).rejects.toThrow('不支持此本地缓存路径');
});
it('retains discontinuity positions, initialization mappings and rejects external references before playback', () => {
  const segments = localHlsSegments(
    playlist.replace(
      '#EXTINF:2,\nb.ts',
      '#EXT-X-DISCONTINUITY\n#EXTINF:2,\nb.ts',
    ),
  );
  expect(segments.map(s => s.discontinuity)).toEqual([false, true]);
  expect(() =>
    localHlsSegments(playlist.replace('a.ts', '../outside.ts')),
  ).toThrow('目录外');
  expect(() =>
    localHlsSegments(playlist.replace('a.ts', 'https://example.test/a.ts')),
  ).toThrow('目录外');
  expect(
    localHlsSegments('#EXTM3U\n#EXT-X-MAP:URI="init.mp4"\n#EXTINF:2,\na.m4s')[0]
      .map,
  ).toEqual({ file: 'init.mp4' });
});

it('aborts a running last-owner conversion and removes its partial output', async () => {
  const original = jest.mocked(FS.read).getMockImplementation()!;
  const controller = new AbortController();
  jest.mocked(FS.read).mockImplementationOnce(async (...args) => {
    const data = await original(...args);
    controller.abort();
    return data;
  });
  await expect(
    prepareOfflinePlaybackUri(localFileUri(file), controller.signal),
  ).rejects.toThrow('已取消');
  for (
    let attempt = 0;
    nodeFs
      .readdirSync(directory)
      .some((name: string) => name.endsWith('.part')) && attempt < 100;
    attempt++
  )
    await new Promise(resolve => setTimeout(resolve, 1));
  expect(
    nodeFs
      .readdirSync(directory)
      .some((name: string) => name.endsWith('.part')),
  ).toBe(false);
  expect(
    nodeFs
      .readdirSync(directory)
      .some((name: string) => name.endsWith('.ready.json')),
  ).toBe(false);
});

it('rebases a timestamp discontinuity without restarting the offline timeline', async () => {
  nodeFs.writeFileSync(`${directory}/b.ts`, source('segment-00.ts.bin'));
  nodeFs.writeFileSync(
    file,
    playlist.replace(
      '#EXTINF:2,\nb.ts',
      '#EXT-X-DISCONTINUITY\n#EXTINF:2,\nb.ts',
    ),
  );
  const uri = await prepareOfflinePlaybackUri(localFileUri(file)),
    data = nodeFs.readFileSync(decodeURIComponent(uri.slice(7))),
    times: number[] = [];
  const visit = (start: number, end: number) => {
    for (let offset = start; offset < end; ) {
      const length = data.readUInt32BE(offset),
        type = data.toString('ascii', offset + 4, offset + 8);
      if (type === 'moof' || type === 'traf')
        visit(offset + 8, offset + length);
      if (type === 'tfdt')
        times.push(
          data[offset + 8] === 1
            ? Number(data.readBigUInt64BE(offset + 12))
            : data.readUInt32BE(offset + 12),
        );
      offset += length;
    }
  };
  visit(0, data.length);
  expect(times).toHaveLength(4);
  expect(times.slice(2).every((time, index) => time > times[index])).toBe(true);
});

const fmp4Playlist =
  '#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-MAP:URI="init.mp4"\n#EXTINF:2,\na.m4s\n#EXTINF:2,\nb.m4s\n#EXT-X-ENDLIST\n';
function mappedFixture() {
  nodeFs.writeFileSync(file, fmp4Playlist);
  nodeFs.writeFileSync(`${directory}/init.mp4`, source('fmp4-init.mp4.bin'));
  nodeFs.writeFileSync(`${directory}/a.m4s`, source('fmp4-00.m4s.bin'));
  nodeFs.writeFileSync(`${directory}/b.m4s`, source('fmp4-01.m4s.bin'));
}
function mp4Boxes(data: FixtureBuffer, start = 0, end = data.length) {
  const result: { type: string; start: number; body: number; end: number }[] =
    [];
  for (let offset = start; offset < end; ) {
    const length = data.readUInt32BE(offset);
    if (length < 8 || offset + length > end) throw Error('invalid MP4 box');
    result.push({
      type: data.toString('ascii', offset + 4, offset + 8),
      start: offset,
      body: offset + 8,
      end: offset + length,
    });
    offset += length;
  }
  return result;
}
const mediaPayloads = (data: FixtureBuffer) =>
  Buffer.concat(
    mp4Boxes(data)
      .filter(b => b.type === 'mdat')
      .map(b => data.subarray(b.body, b.end)),
  );

it('embeds segmented WebVTT without removing external audio from an offline fMP4 master', async () => {
  nodeFs.writeFileSync(file, [
    '#EXTM3U',
    '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="Audio",LANGUAGE="en",DEFAULT=YES,URI="audio.m3u8"',
    '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="Alternate",LANGUAGE="ja",DEFAULT=NO,URI="audio-alt.m3u8"',
    '#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="s",NAME="中文",LANGUAGE="zh-Hans",DEFAULT=NO,URI="subtitle.m3u8"',
    '#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="s",NAME="English",LANGUAGE="en",DEFAULT=YES,URI="subtitle-en.m3u8"',
    '#EXT-X-STREAM-INF:BANDWIDTH=1000,AUDIO="a",SUBTITLES="s"', 'video.m3u8',
  ].join('\n'));
  for (const [playlistName, init, ...segments] of [
    ['video.m3u8', 'init-0.mp4', 'out-0-00.m4s', 'out-0-01.m4s'],
    ['audio.m3u8', 'init-1.mp4', 'out-1-00.m4s', 'out-1-01.m4s'],
    ['audio-alt.m3u8', 'alt-init.mp4', 'alt-00.m4s', 'alt-01.m4s', 'alt-02.m4s'],
  ]) {
    nodeFs.writeFileSync(`${directory}/${playlistName}`, [
      '#EXTM3U', '#EXT-X-VERSION:7', `#EXT-X-MAP:URI="${init}"`,
      ...segments.flatMap(name => ['#EXTINF:2,', name]), '#EXT-X-ENDLIST',
    ].join('\n'));
    for (const name of [init, ...segments])
      nodeFs.writeFileSync(`${directory}/${name}`, source(`multitrack/${name}`));
  }
  nodeFs.writeFileSync(`${directory}/subtitle.m3u8`, '#EXTM3U\n#EXTINF:2,\ns0.vtt\n#EXTINF:2,\ns1.vtt\n#EXT-X-ENDLIST\n');
  nodeFs.writeFileSync(`${directory}/s0.vtt`, 'WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:0\n\n00:00:00.500 --> 00:00:02.500\n你好 &amp; world\n');
  nodeFs.writeFileSync(`${directory}/s1.vtt`, 'WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:0\n\n00:00:00.500 --> 00:00:02.500\n你好 &amp; world\n\n00:00:02.000 --> 00:00:03.500\n再见\n');
  nodeFs.writeFileSync(`${directory}/subtitle-en.m3u8`, '#EXTM3U\n#EXTINF:4,\nen.vtt\n#EXT-X-ENDLIST\n');
  nodeFs.writeFileSync(`${directory}/en.vtt`, 'WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:0\n\n00:00:01.000 --> 00:00:02.000\nHello\n');
  const uri = await prepareOfflinePlaybackUri(localFileUri(file));
  const output: FixtureBuffer = nodeFs.readFileSync(decodeURIComponent(uri.slice(7)));
  expect(fmp4Tracks(output).size).toBe(5);
  expect(output.includes(Buffer.from('你好 & world'))).toBe(true);
  expect(output.includes(Buffer.from('再见'))).toBe(true);
  expect(output.includes(Buffer.from('你好 & world\n再见'))).toBe(true);
  expect(output.includes(Buffer.from('Hello'))).toBe(true);
  const evidencePath = require('node:process').env.KAZUMI_SUBTITLE_OUTPUT;
  if (evidencePath) nodeFs.copyFileSync(decodeURIComponent(uri.slice(7)), evidencePath);
  expect(await prepareOfflinePlaybackUri(localFileUri(file))).toBe(uri);
  nodeFs.writeFileSync(`${directory}/en.vtt`, 'WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:0\n\n00:00:01.000 --> 00:00:02.000\nChanged subtitle\n');
  const changedUri = await prepareOfflinePlaybackUri(localFileUri(file));
  expect(changedUri).not.toBe(uri);
  expect(nodeFs.readFileSync(decodeURIComponent(changedUri.slice(7))).includes(Buffer.from('Changed subtitle'))).toBe(true);
  nodeFs.writeFileSync(`${directory}/en.vtt`, 'WEBVTT\n\nSTYLE\n::cue { color: red }\n\n00:00:01.000 --> 00:00:02.000\nStyled\n');
  await expect(prepareOfflinePlaybackUri(localFileUri(file))).rejects.toThrow('样式或定位');
  expect(nodeFs.readdirSync(directory).filter((name: string) => name.endsWith('.part'))).toEqual([]);
});

it('combines downloaded video and external audio fMP4 renditions into a synchronized local MP4', async () => {
  const master = [
    '#EXTM3U',
    '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="Audio",DEFAULT=YES,URI="audio.m3u8"',
    '#EXT-X-STREAM-INF:BANDWIDTH=1000,AUDIO="a"', 'video.m3u8',
  ].join('\n');
  nodeFs.writeFileSync(file, master);
  for (const [playlistName, init, first, second] of [
    ['video.m3u8', 'init-0.mp4', 'out-0-00.m4s', 'out-0-01.m4s'],
    ['audio.m3u8', 'init-1.mp4', 'out-1-00.m4s', 'out-1-01.m4s'],
  ]) {
    nodeFs.writeFileSync(`${directory}/${playlistName}`, [
      '#EXTM3U', '#EXT-X-VERSION:7', `#EXT-X-MAP:URI="${init}"`,
      '#EXTINF:2,', first, '#EXTINF:2,', second, '#EXT-X-ENDLIST',
    ].join('\n'));
    for (const name of [init, first, second]) {
      const data = source(`multitrack/${name}`);
      nodeFs.writeFileSync(`${directory}/${name}`, data);
    }
  }
  const uri = await prepareOfflinePlaybackUri(localFileUri(file));
  const output: FixtureBuffer = nodeFs.readFileSync(decodeURIComponent(uri.slice(7)));
  expect(fmp4Tracks(output).size).toBe(2);
  const movie = mp4Boxes(output).find(box => box.type === 'moov')!;
  const audio = mp4Boxes(output, movie.body, movie.end).filter(box => box.type === 'trak')[1];
  const audioHeader = mp4Boxes(output, audio.body, audio.end).find(box => box.type === 'tkhd')!;
  expect(output.readUInt16BE(audioHeader.body + 34)).toBe(1);
  const starts = new Map<number, number>();
  for (const moof of mp4Boxes(output).filter(box => box.type === 'moof')) {
    const traf = mp4Boxes(output, moof.body, moof.end).find(box => box.type === 'traf')!;
    const contents = mp4Boxes(output, traf.body, traf.end);
    const id = output.readUInt32BE(contents.find(box => box.type === 'tfhd')!.body + 4);
    const tfdt = contents.find(box => box.type === 'tfdt')!;
    if (!starts.has(id)) starts.set(id, Number(output.readBigUInt64BE(tfdt.body + 4)));
  }
  const scales = fmp4Tracks(output);
  expect([...starts].map(([id, time]) => time / scales.get(id)!.scale).sort()).toEqual([0, 0]);
  const payloads = mp4Boxes(output).filter(box => box.type === 'mdat')
    .map(box => output.subarray(box.body, box.end));
  expect(payloads).toHaveLength(4);
  for (const name of ['out-0-00.m4s', 'out-0-01.m4s', 'out-1-00.m4s', 'out-1-01.m4s'])
    expect(payloads.some(payload => payload.equals(mediaPayloads(source(`multitrack/${name}`))))).toBe(true);
  expect(await prepareOfflinePlaybackUri(localFileUri(file))).toBe(uri);
  const evidencePath = require('node:process').env.KAZUMI_MULTITRACK_OUTPUT;
  if (evidencePath) nodeFs.copyFileSync(decodeURIComponent(uri.slice(7)), evidencePath);
  for (const name of ['out-1-00.m4s', 'out-1-01.m4s']) {
    const segmentPath = `${directory}/${name}`, data = nodeFs.readFileSync(segmentPath);
    const moof = mp4Boxes(data).find(box => box.type === 'moof')!;
    const traf = mp4Boxes(data, moof.body, moof.end).find(box => box.type === 'traf')!;
    const tfdt = mp4Boxes(data, traf.body, traf.end).find(box => box.type === 'tfdt')!;
    expect(data[tfdt.body]).toBe(1);
    data.writeBigUInt64BE(data.readBigUInt64BE(tfdt.body + 4) + 44100n, tfdt.body + 4);
    nodeFs.writeFileSync(segmentPath, data);
    const future = new Date(Date.now() + 2000);
    nodeFs.utimesSync(segmentPath, future, future);
  }
  await expect(prepareOfflinePlaybackUri(localFileUri(file))).rejects.toThrow('起始时间基准');
  expect(nodeFs.readdirSync(directory).filter((name: string) => name.endsWith('.part'))).toEqual([]);
});

it('opens a multiple-audio master using the exact filenames produced by the HLS download planner', async () => {
  const master = [
    '#EXTM3U',
    '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="English",LANGUAGE="en",DEFAULT=NO,URI="audio.m3u8"',
    '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="Japanese",LANGUAGE="ja",DEFAULT=YES,URI="audio-ja.m3u8"',
    '#EXT-X-STREAM-INF:BANDWIDTH=1000,AUDIO="a"', 'video.m3u8',
  ].join('\n');
  const plan = planHls(master, 'https://cdn.test/master.m3u8');
  let rootText = plan.text;
  for (const resource of plan.resources) {
    const localName = `index_${resource.file}`;
    rootText = rootText.split(resource.file).join(localName);
    const video = resource.url.endsWith('/video.m3u8');
    const names = video
      ? ['init-0.mp4', 'out-0-00.m4s', 'out-0-01.m4s']
      : resource.url.endsWith('/audio-ja.m3u8')
        ? ['alt-init.mp4', 'alt-00.m4s', 'alt-01.m4s', 'alt-02.m4s']
        : ['init-1.mp4', 'out-1-00.m4s', 'out-1-01.m4s'];
    const child = planHls([
      '#EXTM3U', '#EXT-X-VERSION:7', `#EXT-X-MAP:URI="${names[0]}"`,
      ...names.slice(1).flatMap(name => ['#EXTINF:2,', name]), '#EXT-X-ENDLIST',
    ].join('\n'), resource.url);
    const prefix = localName.replace('.m3u8', '');
    let childText = child.text;
    for (const asset of child.resources) {
      const localAsset = `${prefix}_${asset.file}`;
      childText = childText.split(asset.file).join(localAsset);
      nodeFs.writeFileSync(`${directory}/${localAsset}`, source(`multitrack/${asset.url.split('/').pop()}`));
    }
    nodeFs.writeFileSync(`${directory}/${localName}`, childText);
  }
  nodeFs.writeFileSync(file, rootText);
  const output = nodeFs.readFileSync(decodeURIComponent(
    (await prepareOfflinePlaybackUri(localFileUri(file))).slice(7),
  ));
  expect(fmp4Tracks(output).size).toBe(3);
  expect(mp4Boxes(output).filter(box => box.type === 'mdat')).toHaveLength(7);
});

it('preserves multiple external audio options, language and default selection in the local MP4', async () => {
  nodeFs.writeFileSync(file, [
    '#EXTM3U',
    '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="English,DEFAULT=YES,commentary",LANGUAGE="en",DEFAULT=NO,AUTOSELECT=NO,URI="audio-en.m3u8"',
    '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="日语原声",LANGUAGE="ja",DEFAULT=YES,AUTOSELECT=YES,URI="audio-ja.m3u8"',
    '#EXT-X-STREAM-INF:BANDWIDTH=1000,AUDIO="a"', 'video.m3u8',
  ].join('\n'));
  const tracks = [
    ['video.m3u8', 'init-0.mp4', 'out-0-00.m4s', 'out-0-01.m4s'],
    ['audio-en.m3u8', 'init-1.mp4', 'out-1-00.m4s', 'out-1-01.m4s'],
    ['audio-ja.m3u8', 'alt-init.mp4', 'alt-00.m4s', 'alt-01.m4s', 'alt-02.m4s'],
  ];
  for (const [playlistName, init, ...segments] of tracks) {
    nodeFs.writeFileSync(`${directory}/${playlistName}`, [
      '#EXTM3U', '#EXT-X-VERSION:7', `#EXT-X-MAP:URI="${init}"`,
      ...segments.flatMap(name => ['#EXTINF:2,', name]), '#EXT-X-ENDLIST',
    ].join('\n'));
    for (const name of [init, ...segments]) {
      const data = source(`multitrack/${name}`);
      if (name === 'init-0.mp4') {
        const moov = mp4Boxes(data).find(box => box.type === 'moov')!;
        const trak = mp4Boxes(data, moov.body, moov.end).find(box => box.type === 'trak')!;
        const tkhd = mp4Boxes(data, trak.body, trak.end).find(box => box.type === 'tkhd')!;
        data.writeUInt16BE(1, tkhd.body + 34);
      }
      nodeFs.writeFileSync(`${directory}/${name}`, data);
    }
  }
  const uri = await prepareOfflinePlaybackUri(localFileUri(file));
  const output: FixtureBuffer = nodeFs.readFileSync(decodeURIComponent(uri.slice(7)));
  expect(fmp4Tracks(output).size).toBe(3);
  const moov = mp4Boxes(output).find(box => box.type === 'moov')!;
  const audioTracks = mp4Boxes(output, moov.body, moov.end).filter(box => box.type === 'trak').flatMap(trak => {
    const children = mp4Boxes(output, trak.body, trak.end),
      tkhd = children.find(box => box.type === 'tkhd')!,
      mdia = children.find(box => box.type === 'mdia')!,
      media = mp4Boxes(output, mdia.body, mdia.end),
      handler = media.find(box => box.type === 'hdlr')!;
    if (output.toString('ascii', handler.body + 8, handler.body + 12) !== 'soun') return [];
    const elng = media.find(box => box.type === 'elng')!,
      udta = children.find(box => box.type === 'udta')!,
      tnam = mp4Boxes(output, udta.body, udta.end).find(box => box.type === 'tnam')!;
    return [{
      group: output.readUInt16BE(tkhd.body + 34), enabled: !!(output.readUInt32BE(tkhd.body) & 1),
      language: output.toString('ascii', elng.body + 4, elng.end - 1),
      name: output.toString('utf8', tnam.body + 6, tnam.end - 1),
      excludedFromAuto: children.some(box => box.type === 'txas'),
    }];
  });
  expect(audioTracks).toEqual([
    { group: 2, enabled: false, language: 'en', name: 'English,DEFAULT=YES,commentary', excludedFromAuto: true },
    { group: 2, enabled: true, language: 'ja', name: '日语原声', excludedFromAuto: false },
  ]);
  expect(mp4Boxes(output).filter(box => box.type === 'mdat')).toHaveLength(7);
  const evidencePath = require('node:process').env.KAZUMI_MULTI_AUDIO_OUTPUT;
  if (evidencePath) nodeFs.copyFileSync(decodeURIComponent(uri.slice(7)), evidencePath);
  nodeFs.writeFileSync(file, nodeFs.readFileSync(file, 'utf8')
    .replace('DEFAULT=YES,AUTOSELECT=YES', 'DEFAULT=NO,AUTOSELECT=NO'));
  const fallback = await prepareOfflinePlaybackUri(localFileUri(file));
  expect(fallback).not.toBe(uri);
  const fallbackData = nodeFs.readFileSync(decodeURIComponent(fallback.slice(7)));
  expect(fmp4Tracks(fallbackData).size).toBe(3);
  const fallbackPath = require('node:process').env.KAZUMI_NO_DEFAULT_OUTPUT;
  if (fallbackPath) nodeFs.copyFileSync(decodeURIComponent(fallback.slice(7)), fallbackPath);
});

it('streams real fMP4/MAP cache into a self-contained MP4 with unchanged encoded samples and valid local data offsets', async () => {
  mappedFixture();
  const output = await prepareOfflinePlaybackUri(localFileUri(file)),
    data: FixtureBuffer = nodeFs.readFileSync(decodeURIComponent(output.slice(7)));
  expect(boxes(data)).toEqual(['ftyp', 'moov', 'moof', 'mdat', 'moof', 'mdat']);
  const expected = Buffer.concat([
    mediaPayloads(source('fmp4-00.m4s.bin')),
    mediaPayloads(source('fmp4-01.m4s.bin')),
  ]);
  expect(mediaPayloads(data)).toEqual(expected);
  for (const moof of mp4Boxes(data).filter(b => b.type === 'moof')) {
    const mdat = mp4Boxes(data).find(
      b => b.type === 'mdat' && b.start >= moof.end,
    )!;
    for (const traf of mp4Boxes(data, moof.body, moof.end).filter(
      b => b.type === 'traf',
    ))
      for (const run of mp4Boxes(data, traf.body, traf.end).filter(
        b => b.type === 'trun',
      )) {
        const position = moof.start + data.readInt32BE(run.body + 8);
        expect(position).toBeGreaterThanOrEqual(mdat.body);
        expect(position).toBeLessThan(mdat.end);
      }
  }
  expect(nodeFs.readFileSync(`${directory}/init.mp4`)).toEqual(
    source('fmp4-init.mp4.bin'),
  );
  const reads = jest.mocked(FS.read).mock.calls.length;
  expect(await prepareOfflinePlaybackUri(localFileUri(file))).toBe(output);
  expect(FS.read).toHaveBeenCalledTimes(reads);
  expect(
    jest.mocked(FS.read).mock.calls.every(call => (call[1] ?? 0) <= 256 * 1024),
  ).toBe(true);
  // Optional explicit decode probe; ordinary runs keep files in their tempdir.
  if (process.env.KAZUMI_FMP4_EVIDENCE_PATH)
    nodeFs.writeFileSync(process.env.KAZUMI_FMP4_EVIDENCE_PATH, data);
});

it('decrypts a MAP with its explicit IV while media switches to implicit sequence IV and then clear data', async () => {
  mappedFixture();
  const expected = nodeFs.readFileSync(
    decodeURIComponent(
      (await prepareOfflinePlaybackUri(localFileUri(file))).slice(7),
    ),
  );
  const key = Uint8Array.from({ length: 16 }, (_, i) => 15 - i),
    iv = (n: number) => {
      const a = new Uint8Array(16);
      a[15] = n;
      return a;
    };
  nodeFs.writeFileSync(`${directory}/key.bin`, key);
  nodeFs.writeFileSync(
    `${directory}/init.mp4`,
    encryptCbc(source('fmp4-init.mp4.bin'), key, iv(55)),
  );
  nodeFs.writeFileSync(
    `${directory}/a.m4s`,
    encryptCbc(source('fmp4-00.m4s.bin'), key, iv(42)),
  );
  nodeFs.writeFileSync(
    file,
    fmp4Playlist
      .replace(
        '#EXT-X-MAP:',
        '#EXT-X-MEDIA-SEQUENCE:42\n#EXT-X-KEY:METHOD=AES-128,URI="key.bin",IV=0x37\n#EXT-X-MAP:',
      )
      .replace(
        '#EXTINF:2,',
        '#EXT-X-KEY:METHOD=AES-128,URI="key.bin"\n#EXTINF:2,',
      )
      .replace('b.m4s', '#EXT-X-KEY:METHOD=NONE\nb.m4s'),
  );
  const output = nodeFs.readFileSync(
    decodeURIComponent(
      (await prepareOfflinePlaybackUri(localFileUri(file))).slice(7),
    ),
  );
  expect(output).toEqual(expected);
  expect(() =>
    localHlsSegments(
      fmp4Playlist.replace(
        '#EXT-X-MAP:',
        '#EXT-X-KEY:METHOD=AES-128,URI="key.bin"\n#EXT-X-MAP:',
      ),
    ),
  ).toThrow('显式 IV');
});

it('removes a large initial decode origin and rebases a timestamp reset at discontinuity without altering sample bytes', async () => {
  mappedFixture();
  const baseline = nodeFs.readFileSync(
    decodeURIComponent(
      (await prepareOfflinePlaybackUri(localFileUri(file))).slice(7),
    ),
  );
  const tracks = fmp4Tracks(source('fmp4-init.mp4.bin'));
  for (const name of ['a.m4s', 'b.m4s']) {
    const data: FixtureBuffer = nodeFs.readFileSync(`${directory}/${name}`);
    for (const moof of mp4Boxes(data).filter(b => b.type === 'moof'))
      for (const traf of mp4Boxes(data, moof.body, moof.end).filter(
        b => b.type === 'traf',
      )) {
        const children = mp4Boxes(data, traf.body, traf.end),
          header = children.find(b => b.type === 'tfhd')!,
          time = children.find(b => b.type === 'tfdt')!;
        expect(data[time.body]).toBe(1);
        const ticks = BigInt(
          tracks.get(data.readUInt32BE(header.body + 4))!.scale * 1000,
        );
        data.writeBigUInt64BE(
          data.readBigUInt64BE(time.body + 4) + ticks,
          time.body + 4,
        );
      }
    nodeFs.writeFileSync(`${directory}/${name}`, data);
  }
  const shifted = nodeFs.readFileSync(
    decodeURIComponent(
      (await prepareOfflinePlaybackUri(localFileUri(file))).slice(7),
    ),
  );
  expect(shifted).toEqual(baseline);
  nodeFs.writeFileSync(`${directory}/a.m4s`, source('fmp4-00.m4s.bin'));
  nodeFs.writeFileSync(`${directory}/b.m4s`, source('fmp4-00.m4s.bin'));
  nodeFs.writeFileSync(
    file,
    fmp4Playlist.replace(
      '#EXTINF:2,\nb.m4s',
      '#EXT-X-DISCONTINUITY\n#EXTINF:2,\nb.m4s',
    ),
  );
  const restarted = nodeFs.readFileSync(
    decodeURIComponent(
      (await prepareOfflinePlaybackUri(localFileUri(file))).slice(7),
    ),
  );
  const starts = mp4Boxes(restarted)
    .filter(b => b.type === 'moof')
    .map(moof =>
      mp4Boxes(restarted, moof.body, moof.end)
        .filter(b => b.type === 'traf')
        .map(traf => {
          const time = mp4Boxes(restarted, traf.body, traf.end).find(
            b => b.type === 'tfdt',
          )!;
          return restarted.readBigUInt64BE(time.body + 4);
        }),
    );
  expect(starts[1].every((v, i) => v > starts[0][i])).toBe(true);
  expect(mediaPayloads(restarted)).toEqual(
    Buffer.concat([
      mediaPayloads(source('fmp4-00.m4s.bin')),
      mediaPayloads(source('fmp4-00.m4s.bin')),
    ]),
  );
});

it('rejects a corrupted fMP4 data reference and removes partial output without a ready marker', async () => {
  mappedFixture();
  const data = source('fmp4-00.m4s.bin');
  const moof = mp4Boxes(data).find(b => b.type === 'moof')!,
    traf = mp4Boxes(data, moof.body, moof.end).find(b => b.type === 'traf')!,
    run = mp4Boxes(data, traf.body, traf.end).find(b => b.type === 'trun')!;
  data.writeInt32BE(0x7fffffff, run.body + 8);
  nodeFs.writeFileSync(`${directory}/a.m4s`, data);
  await expect(prepareOfflinePlaybackUri(localFileUri(file))).rejects.toThrow(
    '采样数据位置无效',
  );
  expect(
    nodeFs
      .readdirSync(directory)
      .some(
        (name: string) =>
          name.endsWith('.ready.json') || name.endsWith('.part'),
      ),
  ).toBe(false);
});

it('cancels during a streamed fMP4 payload and removes the incomplete derived file', async () => {
  mappedFixture();
  const original = jest.mocked(FS.read).getMockImplementation()!,
    control = new AbortController();
  jest.mocked(FS.read).mockImplementation(async (...args) => {
    const data = await original(...args);
    if ((args[1] ?? 0) > 100000) control.abort();
    return data;
  });
  try {
    await expect(
      prepareOfflinePlaybackUri(localFileUri(file), control.signal),
    ).rejects.toThrow('已取消');
    for (
      let n = 0;
      n < 100 &&
      nodeFs
        .readdirSync(directory)
        .some((name: string) => name.endsWith('.part'));
      n++
    )
      await new Promise(resolve => setTimeout(resolve, 1));
    expect(
      nodeFs
        .readdirSync(directory)
        .some(
          (name: string) =>
            name.endsWith('.ready.json') || name.endsWith('.part'),
        ),
    ).toBe(false);
  } finally {
    jest.mocked(FS.read).mockImplementation(original);
  }
});


test.each(['filtered', 'nested'] as const)(
  '%s HLS rewriting keeps each initialization section under its original key',
  async mode => {
    const base = 'https://cdn.test/path/index.m3u8';
    const leaf = [
      '#EXTM3U',
      '#EXT-X-KEY:METHOD=AES-128,URI="init-a.key",IV=0x01',
      '#EXT-X-MAP:URI="init.mp4"',
      '#EXT-X-KEY:METHOD=AES-128,URI="segment.key",IV=0x02',
      '#EXTINF:50,', 'a.m4s',
      '#EXT-X-KEY:METHOD=AES-128,URI="init-b.key",IV=0x03',
      '#EXT-X-MAP:URI="init.mp4"',
      '#EXT-X-KEY:METHOD=NONE',
      '#EXTINF:50,', 'b.m4s',
      '#EXT-X-DISCONTINUITY', '#EXTINF:5,', 'ad.m4s', '#EXT-X-ENDLIST',
    ].join('\n');
    const text = mode === 'nested'
      ? await resolveNestedHlsMedia(
          '#EXTM3U\n#EXTINF:105,\nchild.m3u8\n#EXT-X-ENDLIST', base,
          async () => ({ url: 'https://cdn.test/path/child.m3u8', text: leaf }),
        )
      : leaf;
    const plan = planHls(text, base, { adBlocker: true });
    const segments = localHlsSegments(plan.text);
    const byUrl = (path: string) => plan.resources.find(r => r.url.endsWith('/' + path))!.file;
    expect(segments).toHaveLength(2);
    expect(segments[0].map?.key).toEqual({ file: byUrl('init-a.key'), iv: Uint8Array.from([...Array(15).fill(0), 1]) });
    expect(segments[0].key).toEqual({ file: byUrl('segment.key'), iv: Uint8Array.from([...Array(15).fill(0), 2]) });
    expect(segments[1].map?.key).toEqual({ file: byUrl('init-b.key'), iv: Uint8Array.from([...Array(15).fill(0), 3]) });
    expect(segments[1].key).toBeUndefined();
  },
);

it('plays filtered encrypted fMP4 with distinct initialization and media keys', async () => {
  const base = 'https://cdn.test/index.m3u8';
  const manifest = [
    '#EXTM3U', '#EXT-X-VERSION:7', '#EXT-X-MEDIA-SEQUENCE:42',
    '#EXT-X-KEY:METHOD=AES-128,URI="init.key",IV=0x37',
    '#EXT-X-MAP:URI="init.mp4"',
    '#EXT-X-KEY:METHOD=AES-128,URI="media.key"',
    '#EXTINF:2,', 'a.m4s',
    '#EXT-X-KEY:METHOD=NONE', '#EXTINF:2,', 'b.m4s',
    '#EXT-X-DISCONTINUITY', '#EXTINF:0.1,', 'ad.m4s', '#EXT-X-ENDLIST',
  ].join('\n');
  const plan = planHls(manifest, base, { adBlocker: true });
  const initKey = Uint8Array.from({ length: 16 }, (_, i) => i),
    mediaKey = Uint8Array.from({ length: 16 }, (_, i) => 15 - i);
  const encrypt = (filename: string, key: Uint8Array, lastByte: number) => {
    const iv = new Uint8Array(16);
    iv[15] = lastByte;
    return encryptCbc(source(filename), key, iv);
  };
  const files: Record<string, Uint8Array> = {
    'init.key': initKey,
    'media.key': mediaKey,
    'init.mp4': encrypt('fmp4-init.mp4.bin', initKey, 55),
    'a.m4s': encrypt('fmp4-00.m4s.bin', mediaKey, 42),
    'b.m4s': source('fmp4-01.m4s.bin'),
  };
  for (const resource of plan.resources) {
    const basename = resource.url.slice(resource.url.lastIndexOf('/') + 1);
    expect(files[basename]).toBeDefined();
    nodeFs.writeFileSync(`${directory}/${resource.file}`, files[basename]);
  }
  nodeFs.writeFileSync(file, plan.text);
  const output = nodeFs.readFileSync(decodeURIComponent(
    (await prepareOfflinePlaybackUri(localFileUri(file))).slice(7),
  ));
  expect(mediaPayloads(output)).toEqual(Buffer.concat([
    mediaPayloads(source('fmp4-00.m4s.bin')),
    mediaPayloads(source('fmp4-01.m4s.bin')),
  ]));
});
