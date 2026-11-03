import { fetchJsonFromMirrors, fetchSourceSearchPage } from '@/services/bangumi-api';
import { SourceSearchSession } from '@/services/source-search-session';
import { useSettingsStore } from '@/stores/settings-store';
import { sourceSearchParse } from '@/utils/source-search';

jest.mock('@/services/logger', () => ({ log: jest.fn() }));
const originalFetch = globalThis.fetch;
const originalXhr = globalThis.XMLHttpRequest;
const { Buffer: nodeBuffer } = require('node:buffer') as {
  Buffer: { from(value: string, encoding: string): Uint8Array };
};
const mirrors = [
  { url: 'https://first.test', headers: {} },
  { url: 'https://second.test', headers: {} },
];
beforeEach(() => {
  jest.useFakeTimers();
  globalThis.XMLHttpRequest = undefined as never;
  useSettingsStore.getState().reset();
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.XMLHttpRequest = originalXhr;
  jest.useRealTimers();
});

it('uses RN XHR progress to keep a slowly arriving JSON response alive', async () => {
  const body = '{"data":[{"name":"番剧"}]}';
  const requests: any[] = [];
  class ProgressXHR {
    readyState = 0; status = 0; responseType = ''; timeout = 0; withCredentials = true;
    response = Uint8Array.from(nodeBuffer.from(body, 'utf8')).buffer;
    onreadystatechange?: () => void; onprogress?: (event: { loaded: number }) => void;
    onload?: () => void; onerror?: () => void; onabort?: () => void; ontimeout?: () => void;
    headers: Record<string, string> = {};
    constructor() { requests.push(this); }
    open() {}
    setRequestHeader(name: string, value: string) { this.headers[name] = value; }
    getAllResponseHeaders() { return ''; }
    abort() {}
    send() {
      setTimeout(() => { this.readyState = 2; this.status = 200; this.onreadystatechange?.(); }, 0);
      setTimeout(() => this.onprogress?.({ loaded: 4 }), 10000);
      setTimeout(() => this.onprogress?.({ loaded: 8 }), 20000);
      setTimeout(() => this.onload?.(), 25000);
    }
  }
  globalThis.XMLHttpRequest = ProgressXHR as never;
  const fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ data: [] }) });
  globalThis.fetch = fetch;
  const task = fetchJsonFromMirrors(mirrors, '/search', {
    method: 'POST', body: '{"keyword":"番剧"}', headers: { 'Content-Type': 'application/json' },
  });
  await jest.advanceTimersByTimeAsync(25000);
  await expect(task).resolves.toEqual({ data: [{ name: '番剧' }] });
  expect(fetch).not.toHaveBeenCalled();
  expect(requests).toHaveLength(1);
  expect(requests[0].headers['Content-Type']).toBe('application/json');
});

it('performs the default homepage search through the RN XHR path', async () => {
  const requests: any[] = [];
  class SearchXHR {
    readyState = 0; status = 0; responseType = ''; timeout = 0; withCredentials = true;
    response = Uint8Array.from(nodeBuffer.from('{"data":[{"id":42,"name":"番剧","images":{},"rating":{}}]}', 'utf8')).buffer;
    onreadystatechange?: () => void; onprogress?: (event: { loaded: number }) => void;
    onload?: () => void; onerror?: () => void; onabort?: () => void; ontimeout?: () => void;
    method = ''; url = ''; body = '';
    constructor() { requests.push(this); }
    open(method: string, url: string) { this.method = method; this.url = url; }
    setRequestHeader() {}
    getAllResponseHeaders() { return ''; }
    abort() {}
    send(body: string) {
      this.body = body;
      this.readyState = 2; this.status = 200; this.onreadystatechange?.();
      this.onload?.();
    }
  }
  globalThis.XMLHttpRequest = SearchXHR as never;
  globalThis.fetch = jest.fn();
  const page = await fetchSourceSearchPage(sourceSearchParse('番剧'));
  expect(page?.items.map(item => item.id)).toEqual([42]);
  expect(requests[0]).toMatchObject({
    method: 'POST', url: 'https://api.bgm.tv/v0/search/subjects?limit=20&offset=0',
  });
  expect(JSON.parse(requests[0].body).keyword).toBe('番剧');
  expect(globalThis.fetch).not.toHaveBeenCalled();
});

it('aborts an idle XHR body and retries the next mirror', async () => {
  const requests: any[] = [];
  class IdleXHR {
    readyState = 0; status = 0; responseType = ''; timeout = 0; withCredentials = true;
    response = Uint8Array.from(nodeBuffer.from('{"ok":true}', 'utf8')).buffer;
    onreadystatechange?: () => void; onprogress?: (event: { loaded: number }) => void;
    onload?: () => void; onerror?: () => void; onabort?: () => void; ontimeout?: () => void;
    index = requests.push(this);
    abort = jest.fn();
    open() {}
    setRequestHeader() {}
    getAllResponseHeaders() { return ''; }
    send() {
      setTimeout(() => {
        this.readyState = 2; this.status = 200; this.onreadystatechange?.();
        if (this.index === 2) this.onload?.();
      }, 0);
    }
  }
  globalThis.XMLHttpRequest = IdleXHR as never;
  globalThis.fetch = jest.fn();
  const task = fetchJsonFromMirrors(mirrors, '/search');
  await jest.advanceTimersByTimeAsync(12001);
  await expect(task).resolves.toEqual({ ok: true });
  expect(requests).toHaveLength(2);
  expect(requests[0].abort).toHaveBeenCalledTimes(1);
  expect(globalThis.fetch).not.toHaveBeenCalled();
});

it('keeps fetch semantics for request options not supported by the XHR adapter', async () => {
  const xhr = jest.fn();
  globalThis.XMLHttpRequest = xhr as never;
  const fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true }) });
  globalThis.fetch = fetch;
  const task = fetchJsonFromMirrors(mirrors, '/search', { credentials: 'include' });
  await expect(task).resolves.toEqual({ ok: true });
  expect(xhr).not.toHaveBeenCalled();
  expect(fetch.mock.calls[0][1].credentials).toBe('include');
});

it('ends homepage loading when response headers arrive but the JSON body stalls', async () => {
  globalThis.fetch = jest.fn(async () => ({
    ok: true, json: () => new Promise(() => {}),
  }) as Response);
  const snapshots: any[] = [];
  const session = new SourceSearchSession({
    page: fetchSourceSearchPage, subject: async () => null,
    history: async () => {}, publish: value => snapshots.push(value),
  });
  const task = session.search('番剧', 'init');
  await jest.advanceTimersByTimeAsync(12000);
  await task;
  expect(snapshots.at(-1)).toMatchObject({ loading: false, failed: true, items: [] });
});

it('times out a stalled body and tries the next mirror without publishing the late body', async () => {
  let finishOld!: (value: unknown) => void;
  const firstBody = new Promise(resolve => { finishOld = resolve; });
  const request = jest.fn()
    .mockResolvedValueOnce({ ok: true, json: () => firstBody })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ data: ['current'] }) });
  globalThis.fetch = request;
  const task = fetchJsonFromMirrors(mirrors, '/search');
  await jest.advanceTimersByTimeAsync(12000);
  await expect(task).resolves.toEqual({ data: ['current'] });
  expect(request).toHaveBeenCalledTimes(2);
  expect(request.mock.calls[0][1].signal.aborted).toBe(true);
  finishOld({ data: ['stale'] });
  await Promise.resolve();
});

it('times out a fetch that ignores its abort signal and tries the next mirror', async () => {
  const request = jest.fn()
    .mockImplementationOnce(() => new Promise(() => {}))
    .mockResolvedValueOnce({ ok: true, json: async () => ({ value: 1 }) });
  globalThis.fetch = request;
  const task = fetchJsonFromMirrors(mirrors, '/search');
  await jest.advanceTimersByTimeAsync(12000);
  await expect(task).resolves.toEqual({ value: 1 });
  expect(request).toHaveBeenCalledTimes(2);
});

it('propagates caller cancellation promptly without trying another mirror', async () => {
  const request = jest.fn().mockImplementation(() => new Promise(() => {}));
  globalThis.fetch = request;
  const abort = new AbortController();
  const task = fetchJsonFromMirrors(mirrors, '/search', { signal: abort.signal });
  const outcome = expect(task).rejects.toBeDefined();
  abort.abort();
  await outcome;
  expect(request).toHaveBeenCalledTimes(1);
  expect(request.mock.calls[0][1].signal.aborted).toBe(true);
});

it('also cancels while reading a response body and does not try another mirror', async () => {
  const request = jest.fn().mockResolvedValue({
    ok: true, json: () => new Promise(() => {}),
  });
  globalThis.fetch = request;
  const abort = new AbortController();
  const task = fetchJsonFromMirrors(mirrors, '/search', { signal: abort.signal });
  const outcome = expect(task).rejects.toBeDefined();
  await jest.advanceTimersByTimeAsync(0);
  abort.abort();
  await outcome;
  expect(request).toHaveBeenCalledTimes(1);
  expect(request.mock.calls[0][1].signal.aborted).toBe(true);
});
