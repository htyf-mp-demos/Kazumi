import { createDefaultDrpy3Runtime, defaultDrpy3AssetLoader, DRPY3_ASSETS, DRPY3_CACHE_KEY } from '@/collector/script/drpy3-assets-default';
import { resetGitHubMirrorPrefixMirrors, setGitHubMirrorPrefixMirrors } from '@/collector/utils/githubMirrorConfig';
import * as repository from '@/collector/http/source-rules-repo-client';
import { storage } from '@/services/storage';
import * as crypto from 'expo-crypto';
const { spawnSync } = require('node:child_process');

afterEach(() => {
  jest.restoreAllMocks();
  resetGitHubMirrorPrefixMirrors({persist:false});
  storage.remove(DRPY3_CACHE_KEY);
});

it('uses the configured GitHub mirror in the default loader and verifies every file', async () => {
  storage.remove(DRPY3_CACHE_KEY);
  setGitHubMirrorPrefixMirrors(['https://mirror.test/'], {persist:false});
  const files = Object.values(DRPY3_ASSETS);
  const fetchText = jest.spyOn(repository, 'requestSourceRulesRepoText').mockImplementation(async url => {
    if (!url.startsWith('https://mirror.test/')) throw Error('direct offline');
    return url.slice('https://mirror.test/'.length);
  });
  const digest = jest.spyOn(crypto, 'digestStringAsync').mockImplementation(async (_algorithm, text) => {
    const match = files.find(file => file.url === text);
    if (!match) throw Error('unexpected fixture');
    return match.sha256;
  });
  const result = await defaultDrpy3AssetLoader.load();
  expect(result.source).toBe('network');
  expect(fetchText.mock.calls.filter(([url]) => url.startsWith('https://mirror.test/'))).toHaveLength(4);
  expect(digest).toHaveBeenCalledTimes(4);
  expect(result.persisted).toBe(true);
});

it('defers the pinned asset load until the runtime requests it and passes cancellation through', async () => {
  const distribution = { globals:'a', core:'b', peer:'c', engine:'d' };
  const load = jest.spyOn(defaultDrpy3AssetLoader, 'load').mockResolvedValue({ distribution, source:'cache', persisted:true });
  const request = jest.fn(() => jest.fn());
  const config = createDefaultDrpy3Runtime(request);
  expect(load).not.toHaveBeenCalled();
  expect(typeof config.distribution).toBe('function');
  if (typeof config.distribution !== 'function') throw Error('expected lazy loader');
  const signal = new AbortController().signal;
  const loaded = await config.distribution(signal);
  expect(loaded).toMatchObject(distribution);
  expect(typeof loaded.parser).toBe('string');
  expect(load).toHaveBeenCalledWith(signal);
  expect(config.requestForSource).toBe(request);
  expect(typeof config.storeForSource).toBe('function');
});

it('makes the real HTML parser available to the default runtime', async () => {
  const distribution = { globals:'a', core:'b', peer:'c', engine:'d' };
  jest.spyOn(defaultDrpy3AssetLoader, 'load').mockResolvedValue({ distribution, source:'cache', persisted:true });
  const config = createDefaultDrpy3Runtime(jest.fn());
  if (typeof config.distribution !== 'function') throw Error('expected lazy loader');
  const parser = (await config.distribution(new AbortController().signal)).parser;
  expect(parser).toBeTruthy();
  const script = `
    const {jsoup} = await import('data:text/javascript;base64,' + Buffer.from(${JSON.stringify(parser)}).toString('base64'));
    const p = new jsoup('https://fixture.test/detail');
    const html = '<div class="item"><a href="/play/1">第一集</a></div><div class="item"><a href="/play/2">第二集</a></div>';
    const items = p.pdfa(html, '.item');
    console.log(JSON.stringify({count:items.length, name:p.pdfh(items[0], 'a&&Text'), url:p.pd(items[1], 'a&&href', 'https://fixture.test/detail')}));
  `;
  const run = spawnSync(process.execPath, ['--input-type=module'], {input:script, encoding:'utf8', timeout:15000});
  expect(run.status).toBe(0);
  expect(JSON.parse(run.stdout)).toEqual({count:2, name:'第一集', url:'https://fixture.test/play/2'});
});
