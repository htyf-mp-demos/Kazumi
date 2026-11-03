import { createDrpy3AssetLoader, type Drpy3AssetManifest } from '@/collector/script/drpy3-assets';
const { createHash } = require('node:crypto');

const files = { globals:'global fixture', core:'core fixture', peer:'peer fixture', engine:'engine fixture' };
const digest = async (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
const manifest = Object.fromEntries(Object.entries(files).map(([key, value]) => [key, {
  url:`https://fixture.test/${key}`, sha256:createHash('sha256').update(value).digest('hex'), maxChars:100,
}])) as Drpy3AssetManifest;
function setup() {
  let cached: string | undefined;
  const read = jest.fn(() => cached), write = jest.fn((value: string) => { cached = value; });
  const fetchText = jest.fn(async (url: string, _signal: AbortSignal) => files[url.split('/').at(-1) as keyof typeof files]);
  const loader = createDrpy3AssetLoader({ manifest, read, write, fetchText, digest });
  return { loader, read, write, fetchText, setCache:(value: string) => { cached = value; }, cache:() => cached };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

it('downloads and verifies all four assets before atomically caching them', async () => {
  const s = setup();
  await expect(s.loader.load()).resolves.toEqual({ distribution:files, source:'network', persisted:true });
  expect(s.fetchText).toHaveBeenCalledTimes(4);
  expect(s.write).toHaveBeenCalledTimes(1);
  await expect(s.loader.load()).resolves.toEqual({ distribution:files, source:'cache', persisted:true });
  expect(s.fetchText).toHaveBeenCalledTimes(4);
});

it('uses a verified mirror when direct access fails or returns tampered content', async () => {
  const seen:string[] = [], write = jest.fn();
  const loader = createDrpy3AssetLoader({manifest, read:() => undefined, write, digest,
    candidates:url => [url, 'https://bad.test/'+url.split('/').at(-1), 'https://good.test/'+url.split('/').at(-1)],
    fetchText:async url => {
      seen.push(url);
      if (url.includes('fixture.test')) throw Error('direct unavailable');
      if (url.includes('bad.test')) return 'tampered';
      return files[url.split('/').at(-1) as keyof typeof files];
    },
  });
  await expect(loader.load()).resolves.toEqual({distribution:files,source:'network',persisted:true});
  expect(seen.filter(url => url.includes('good.test'))).toHaveLength(4);
  expect(write).toHaveBeenCalledTimes(1);
  expect(write.mock.calls[0][0]).not.toContain('tampered');
});

it('does not wait for a stalled direct download and cancels it after a verified mirror wins', async () => {
  const directSignals:AbortSignal[] = [];
  const loader = createDrpy3AssetLoader({manifest, read:() => undefined, write:jest.fn(), digest,
    candidates:url => ['https://good.test/'+url.split('/').at(-1)],
    fetchText:(url, signal) => {
      if (url.includes('fixture.test')) {
        directSignals.push(signal);
        return new Promise<string>(() => {});
      }
      return Promise.resolve(files[url.split('/').at(-1) as keyof typeof files]);
    },
  });
  await expect(loader.load()).resolves.toMatchObject({distribution:files});
  expect(directSignals).toHaveLength(4);
  expect(directSignals.every(signal => signal.aborted)).toBe(true);
});

it('rejects and does not cache when every mirror provides incorrect data', async () => {
  const write = jest.fn();
  const loader = createDrpy3AssetLoader({manifest, read:() => undefined, write, digest,
    candidates:url => ['https://bad.test/'+url.split('/').at(-1)],
    fetchText:async () => 'tampered',
  });
  await expect(loader.load()).rejects.toThrow(/校验/);
  expect(write).not.toHaveBeenCalled();
});

it('refetches corrupted cache and never publishes or stores an incorrect download', async () => {
  const s = setup();
  s.setCache(JSON.stringify({ schema:1, files:{ ...files, core:'corrupt' } }));
  await expect(s.loader.load()).resolves.toMatchObject({ distribution:files, source:'network' });
  const before = s.cache();
  s.setCache('invalid cache');
  s.fetchText.mockImplementation(async url => url.endsWith('/core') ? 'tampered' : files[url.split('/').at(-1) as keyof typeof files]);
  await expect(s.loader.load()).rejects.toThrow(/校验/);
  expect(s.write).toHaveBeenCalledTimes(1);
  expect(before).toBeDefined();
  expect(s.cache()).toBe('invalid cache');
});

it('returns verified data even if writing the cache fails', async () => {
  const s = setup();
  s.write.mockImplementation(() => { throw Error('disk'); });
  await expect(s.loader.load()).resolves.toEqual({ distribution:files, source:'network', persisted:false });
});

it('cancels sibling transfers if one resource fails', async () => {
  const signals: AbortSignal[] = [];
  const fetchText = jest.fn((url: string, signal: AbortSignal) => {
    signals.push(signal);
    return url.endsWith('/core') ? Promise.reject(Error('offline')) : new Promise<string>(() => {});
  });
  const write = jest.fn(), loader = createDrpy3AssetLoader({ manifest, read:() => undefined, write, fetchText, digest });
  await expect(loader.load()).rejects.toThrow('offline');
  expect(signals).toHaveLength(4);
  expect(signals.every(signal => signal.aborted)).toBe(true);
  expect(write).not.toHaveBeenCalled();
});

it('shares one download while allowing a single waiting caller to cancel', async () => {
  const waits = new Map<string, ReturnType<typeof deferred<string>>>(), signals: AbortSignal[] = [];
  const fetchText = jest.fn((url: string, signal: AbortSignal) => {
    signals.push(signal); const wait = deferred<string>(); waits.set(url.split('/').at(-1)!, wait); return wait.promise;
  });
  const write = jest.fn(), loader = createDrpy3AssetLoader({ manifest, read:() => undefined, write, fetchText, digest });
  const control = new AbortController();
  const first = loader.load(control.signal), second = loader.load();
  const rejected = expect(first).rejects.toBe('cancelled');
  await Promise.resolve(); await Promise.resolve();
  control.abort('cancelled'); await rejected;
  expect(signals.every(signal => !signal.aborted)).toBe(true);
  for (const [key, value] of Object.entries(files)) waits.get(key)!.resolve(value);
  await expect(second).resolves.toMatchObject({ distribution:files });
  expect(fetchText).toHaveBeenCalledTimes(4);
  expect(write).toHaveBeenCalledTimes(1);
});

it('aborts the underlying transfer when every caller cancels and ignores late results', async () => {
  const waits: ReturnType<typeof deferred<string>>[] = [], signals: AbortSignal[] = [];
  const fetchText = jest.fn((_url: string, signal: AbortSignal) => {
    signals.push(signal); const wait = deferred<string>(); waits.push(wait); return wait.promise;
  });
  const write = jest.fn(), loader = createDrpy3AssetLoader({ manifest, read:() => undefined, write, fetchText, digest });
  const controller = new AbortController(), pending = loader.load(controller.signal);
  const rejected = expect(pending).rejects.toBe('cancelled');
  await Promise.resolve(); await Promise.resolve();
  controller.abort('cancelled'); await rejected;
  expect(signals).toHaveLength(4);
  expect(signals.every(signal => signal.aborted)).toBe(true);
  waits.forEach((wait, index) => wait.resolve(Object.values(files)[index]));
  await Promise.resolve(); await Promise.resolve();
  expect(write).not.toHaveBeenCalled();
});
