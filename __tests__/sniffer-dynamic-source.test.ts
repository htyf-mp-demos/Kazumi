import * as builders from '@/collector/webview/sniffer-scripts';

const { run } = require('../test-support/source-sniffer181/runtime.cjs');

test.each(['ios', 'android'])('%s detects a source added to an existing video', async platform => {
  const result = await run({
    id: `${platform}-source-added`, platform, legacy: false,
    steps: [
      { action: 'html', html: '<video id="player"></video>' },
      { action: 'phase', phase: platform === 'ios' ? 'end' : 'start' },
      { action: 'mutation', parent: '#player', html: '<source src="https://cdn.test/video.m3u8">' },
    ],
  }, builders);
  expect(result.selected.videos).toEqual(['https://cdn.test/video.m3u8']);
});

test.each(['ios', 'android'])('%s detects a source URL assigned after insertion', async platform => {
  const result = await run({
    id: `${platform}-source-changed`, platform, legacy: false,
    steps: [
      { action: 'html', html: '<video><source id="track"></video>' },
      { action: 'phase', phase: platform === 'ios' ? 'end' : 'start' },
      { action: 'mutation', kind: 'attributes', target: '#track', src: 'https://cdn.test/video.mp4' },
    ],
  }, builders);
  expect(result.selected.videos).toEqual(['https://cdn.test/video.mp4']);
});

test.each(['ios', 'android'])('%s resolves a dynamically added relative source', async platform => {
  const result = await run({
    id: `${platform}-relative-source`, platform, legacy: false, resolveUrls: true,
    steps: [
      { action: 'html', html: '<video id="player"></video>' },
      { action: 'phase', phase: platform === 'ios' ? 'end' : 'start' },
      { action: 'mutation', parent: '#player', html: '<source src="../media/episode.mp4">' },
    ],
  }, builders);
  expect(result.rawBridge.filter((event: { type: string }) => event.type === 'video')).toEqual([{
    type: 'video',
    payload: 'https://site.test/media/episode.mp4',
    headers: { Referer: 'https://site.test/play/1', 'User-Agent': 'FixtureAgent' },
  }]);
});

test.each(['ios', 'android'])('%s ignores audio and blob sources', async platform => {
  const result = await run({
    id: `${platform}-non-video`, platform, legacy: false,
    steps: [
      { action: 'html', html: '<audio id="audio"></audio><video id="video"></video>' },
      { action: 'phase', phase: platform === 'ios' ? 'end' : 'start' },
      { action: 'mutation', parent: '#audio', html: '<source src="https://cdn.test/audio.mp3">' },
      { action: 'mutation', parent: '#video', html: '<source src="blob:https://site.test/123">' },
    ],
  }, builders);
  expect(result.selected.videos).toEqual([]);
});
