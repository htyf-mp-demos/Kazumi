import { buildModernOnLoadStartScript } from '@/collector/webview/sniffer-scripts';
const { runInNewContext } = require('node:vm');
const { ReadableStream } = require('node:stream/web');
const manifest = '#EXTM3U\n#EXT-X-ENDLIST';
const bytes = Uint8Array.from([...manifest].map(char => char.charCodeAt(0)));

function setup() {
  const messages: any[] = [];
  class FixtureResponse {
    url = 'https://cdn.test/manifest';
    headers = { get: () => null };
    private stream = new ReadableStream({
      start(controller: any) { controller.enqueue(bytes); controller.close(); },
    });
    constructor(public status: number) {}
    get body() { return this.stream; }
    async text() { return manifest; }
    async arrayBuffer() { return bytes.slice().buffer; }
    async blob() { return new Blob([bytes]); }
    clone() { return new FixtureResponse(this.status); }
  }
  class FixtureXHR {
    responseURL = 'https://cdn.test/manifest';
    get responseText() {
      if (this.responseType && this.responseType !== 'text') throw new Error('InvalidStateError');
      return manifest;
    }
    response: any = bytes.slice().buffer;
    responseType = '';
    status = 200;
    listeners: Array<() => void> = [];
    addEventListener(_name: string, callback: () => void) { this.listeners.push(callback); }
    setRequestHeader() {}
    open(_method: string, _url: string) {}
    finish() { this.listeners.forEach(callback => callback.call(this)); }
  }
  let status = 200;
  const context: any = {
    URL, Response: FixtureResponse, XMLHttpRequest: FixtureXHR,
    fetch: async () => new FixtureResponse(status),
    location: { href: 'https://page.test/episode' }, navigator: { userAgent: 'FixtureAgent' },
    ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
  };
  context.window = context;
  runInNewContext(buildModernOnLoadStartScript(), context);
  return { context, messages, setStatus: (value: number) => { status = value; } };
}

test.each(['text', 'clone', 'arrayBuffer', 'blob', 'reader'] as const)(
  'fetch %s waits past a non-GET or failed response for a usable manifest',
  async mode => {
    const { context, messages, setStatus } = setup();
    async function consume(method: string, status: number) {
      setStatus(status);
      const response = await context.fetch('https://cdn.test/manifest', { method });
      if (mode === 'text') expect(await response.text()).toBe(manifest);
      if (mode === 'clone') expect(await response.clone().text()).toBe(manifest);
      if (mode === 'arrayBuffer') expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
      if (mode === 'blob') expect(await (await response.blob()).text()).toBe(manifest);
      if (mode === 'reader') expect((await response.body.getReader().read()).value).toBe(bytes);
      await new Promise<void>(resolve => setImmediate(resolve));
    }
    await consume('POST', 200);
    await consume('GET', 404);
    expect(messages.filter(item => item.type === 'video')).toEqual([]);
    expect(messages.filter(item => item.type === 'log' && item.payload.startsWith('M3U8 source found'))).toEqual([]);
    await consume('GET', 200);
    expect(messages.filter(item => item.type === 'video')).toEqual([
      expect.objectContaining({ payload: 'https://cdn.test/manifest', format: 'hls' }),
    ]);
  },
);

test.each(['text', 'arraybuffer', 'blob'] as const)(
  'XHR %s waits past a non-GET or failed response for a usable manifest',
  async mode => {
    const { context, messages } = setup();
    const xhr = new context.XMLHttpRequest();
    async function consume(method: string, status: number) {
      xhr.open(method, 'https://cdn.test/manifest');
      xhr.status = status;
      xhr.responseType = mode === 'text' ? '' : mode;
      xhr.response = mode === 'blob' ? new Blob([bytes]) : bytes.slice().buffer;
      xhr.finish();
      await new Promise<void>(resolve => setImmediate(resolve));
    }
    await consume('POST', 200);
    await consume('GET', 404);
    expect(messages.filter(item => item.type === 'video')).toEqual([]);
    expect(messages.filter(item => item.type === 'log' && item.payload.startsWith('M3U8 source found'))).toEqual([]);
    await consume('GET', 200);
    expect(messages.filter(item => item.type === 'video')).toEqual([
      expect.objectContaining({ payload: 'https://cdn.test/manifest', format: 'hls' }),
    ]);
  },
);
