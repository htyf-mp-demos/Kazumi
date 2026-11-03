import { readHlsPlaylist, NotHlsPlaylistError } from '@/services/hls-playlist-request';

class FakeXhr {
  static instance: FakeXhr;
  readyState = 1;
  status = 200;
  responseURL = 'https://cdn.test/redirect/index.m3u8';
  responseType = '';
  response: ArrayBuffer = new ArrayBuffer(0);
  timeout = 0;
  withCredentials = true;
  onprogress: ((event: { loaded: number }) => void) | null = null;
  onreadystatechange: (() => void) | null = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  size: string | null = null;
  open = jest.fn();
  setRequestHeader = jest.fn();
  getResponseHeader = jest.fn(() => this.size);
  send = jest.fn();
  abort = jest.fn(() => this.onabort?.());
  constructor() { FakeXhr.instance = this; }
}
const create = () => new FakeXhr() as unknown as XMLHttpRequest;

it('aborts a body exceeding 2 MiB before receiving the complete response', async () => {
  const result = readHlsPlaylist('https://cdn.test/root.m3u8', { Referer: 'https://site.test/' }, undefined, create);
  const xhr = FakeXhr.instance;
  expect(xhr.setRequestHeader).toHaveBeenCalledWith('Referer', 'https://site.test/');
  xhr.onprogress?.({ loaded: 2 * 1024 * 1024 });
  expect(xhr.abort).not.toHaveBeenCalled();
  xhr.onprogress?.({ loaded: 2 * 1024 * 1024 + 1 });
  await expect(result).rejects.toBeInstanceOf(NotHlsPlaylistError);
  expect(xhr.abort).toHaveBeenCalledTimes(1);
});

it('returns decoded playlist text and the final redirected URL', async () => {
  const result = readHlsPlaylist('https://cdn.test/root.m3u8', {}, undefined, create);
  const xhr = FakeXhr.instance;
  xhr.response = new TextEncoder().encode('#EXTM3U\n#EXTINF:1,测试\na.ts').buffer;
  xhr.onload?.();
  await expect(result).resolves.toEqual({ text: '#EXTM3U\n#EXTINF:1,测试\na.ts', url: xhr.responseURL });
});

it('propagates user cancellation without converting it to a direct-file fallback', async () => {
  const abort = new AbortController();
  const result = readHlsPlaylist('https://cdn.test/root.m3u8', {}, abort.signal, create);
  const xhr = FakeXhr.instance;
  abort.abort();
  await expect(result).rejects.not.toBeInstanceOf(NotHlsPlaylistError);
  expect(xhr.abort).toHaveBeenCalledTimes(1);
});

it('does not classify an HTTP error as non-HLS media', async () => {
  const result = readHlsPlaylist('https://cdn.test/root.m3u8', {}, undefined, create);
  const xhr = FakeXhr.instance;
  xhr.readyState = 2;
  xhr.status = 403;
  xhr.onreadystatechange?.();
  await expect(result).rejects.toThrow('HTTP 403');
  expect(xhr.abort).toHaveBeenCalledTimes(1);
});

it('aborts from a declared oversized length before reading a response body', async () => {
  const result = readHlsPlaylist('https://cdn.test/root.m3u8', {}, undefined, create);
  const xhr = FakeXhr.instance;
  xhr.readyState = 2;
  xhr.size = String(2 * 1024 * 1024 + 1);
  xhr.onreadystatechange?.();
  await expect(result).rejects.toBeInstanceOf(NotHlsPlaylistError);
  expect(xhr.abort).toHaveBeenCalledTimes(1);
});

it('still enforces the byte limit if the native implementation omits progress events', async () => {
  const result = readHlsPlaylist('https://cdn.test/root.m3u8', {}, undefined, create);
  const xhr = FakeXhr.instance;
  xhr.response = new ArrayBuffer(2 * 1024 * 1024 + 1);
  xhr.onload?.();
  await expect(result).rejects.toBeInstanceOf(NotHlsPlaylistError);
});

it('allows a transfer longer than 15 seconds while actual bytes continue arriving', async () => {
  jest.useFakeTimers();
  try {
    const result = readHlsPlaylist('https://cdn.test/root.m3u8', {}, undefined, create);
    const xhr = FakeXhr.instance;
    expect(xhr.timeout).toBe(0);
    xhr.readyState = 2;
    xhr.onreadystatechange?.();
    for (const loaded of [1, 2, 3]) {
      await jest.advanceTimersByTimeAsync(10000);
      xhr.onprogress?.({ loaded });
    }
    expect(xhr.abort).not.toHaveBeenCalled();
    xhr.response = new TextEncoder().encode('#EXTM3U\n#EXT-X-ENDLIST').buffer;
    xhr.onload?.();
    await expect(result).resolves.toMatchObject({ text: '#EXTM3U\n#EXT-X-ENDLIST' });
    expect(jest.getTimerCount()).toBe(0);
  } finally {
    jest.useRealTimers();
  }
});

it('aborts after 15 seconds without new response bytes', async () => {
  jest.useFakeTimers();
  try {
    const result = readHlsPlaylist('https://cdn.test/root.m3u8', {}, undefined, create);
    const rejected = expect(result).rejects.toThrow('读取清单超时');
    const xhr = FakeXhr.instance;
    xhr.readyState = 2;
    xhr.onreadystatechange?.();
    xhr.onprogress?.({ loaded: 10 });
    await jest.advanceTimersByTimeAsync(10000);
    xhr.onprogress?.({ loaded: 10 });
    await jest.advanceTimersByTimeAsync(4999);
    expect(xhr.abort).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    await rejected;
    expect(xhr.abort).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  } finally {
    jest.useRealTimers();
  }
});

it('uses a bounded 30-second pre-header guard when native connection phases are unavailable', async () => {
  jest.useFakeTimers();
  try {
    const result = readHlsPlaylist('https://cdn.test/root.m3u8', {}, undefined, create);
    const rejected = expect(result).rejects.toThrow('读取清单超时');
    const xhr = FakeXhr.instance;
    await jest.advanceTimersByTimeAsync(29999);
    expect(xhr.abort).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    await rejected;
    expect(xhr.abort).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  } finally {
    jest.useRealTimers();
  }
});

it('clears the idle timer on cancellation and does not later abort a replacement request', async () => {
  jest.useFakeTimers();
  try {
    const abort = new AbortController();
    const first = readHlsPlaylist('https://cdn.test/old.m3u8', {}, abort.signal, create);
    const rejected = expect(first).rejects.toThrow('已暂停');
    const old = FakeXhr.instance;
    abort.abort();
    await rejected;
    const next = readHlsPlaylist('https://cdn.test/new.m3u8', {}, undefined, create);
    const current = FakeXhr.instance;
    current.readyState = 2;
    current.onreadystatechange?.();
    await jest.advanceTimersByTimeAsync(14000);
    current.onprogress?.({ loaded: 4 });
    await jest.advanceTimersByTimeAsync(14000);
    expect(current.abort).not.toHaveBeenCalled();
    current.response = new TextEncoder().encode('#EXTM3U').buffer;
    current.onload?.();
    await expect(next).resolves.toMatchObject({ text: '#EXTM3U' });
    expect(old.abort).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  } finally {
    jest.useRealTimers();
  }
});
