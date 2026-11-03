import { buildModernOnLoadStartScript, buildModernOnLoadStopScript } from '@/collector/webview/sniffer-scripts';
const {
  runInNewContext,
}: {
  runInNewContext(source: string, sandbox: object): unknown;
} = require('vm');

it.each(['reader', 'iterator'] as const)(
  'recognizes an HLS response consumed through a text decoder using %s',
  async mode => {
    const { ReadableStream, TextDecoderStream } = require('node:stream/web');
    const messages: any[] = [], chunks = [
      Uint8Array.from([35, 69, 88]), Uint8Array.from([84, 77, 51, 85, 10]),
    ];
    class FixtureResponse {
      url = 'https://cdn.test/pipeline-manifest';
      private stream = new ReadableStream({
        pull(controller: any) {
          if (chunks.length) controller.enqueue(chunks.shift());
          else controller.close();
        },
      }, { highWaterMark: 0 });
      get body() { return this.stream; }
      async text() { return ''; }
      clone() { return this; }
    }
    const context: any = {
      Response: FixtureResponse, TextDecoderStream, XMLHttpRequest: class { setRequestHeader() {} open() {} },
      fetch: async () => new FixtureResponse(),
      location: { href: 'https://site.test/play' }, navigator: { userAgent: 'FixtureAgent' },
      ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
    };
    context.window = context;
    runInNewContext(buildModernOnLoadStartScript(), context);
    const response = await context.fetch('https://cdn.test/pipeline-manifest', { headers: { 'X-Test': 'fixture' } });
    const body = response.body;
    const decoder = new TextDecoderStream();
    const output = body.pipeThrough(decoder);
    expect(output).toBe(decoder.readable);
    expect(body.locked).toBe(true);
    const reader = mode === 'reader' ? output.getReader() : output.values();
    const read = () => mode === 'reader' ? reader.read() : reader.next();
    expect((await read()).value).toBe('#EX');
    expect(messages.filter(x => x.type === 'video')).toEqual([]);
    expect((await read()).value).toBe('TM3U\n');
    expect(messages.filter(x => x.type === 'video')).toEqual([expect.objectContaining({
      payload: 'https://cdn.test/pipeline-manifest', format: 'hls',
      headers: expect.objectContaining({ 'X-Test': 'fixture' }),
    })]);
    expect((await read()).done).toBe(true);
  },
);

it('does not report a generated HLS manifest as the original response URL', async () => {
  const { ReadableStream, TransformStream, TextDecoderStream } = require('node:stream/web');
  const messages: any[] = [];
  class FixtureResponse {
    url = 'https://cdn.test/encrypted-manifest';
    private stream = new ReadableStream({
      start(controller: any) { controller.enqueue(Uint8Array.from([1, 2, 3])); controller.close(); },
    });
    get body() { return this.stream; }
    async text() { return ''; }
    clone() { return this; }
  }
  const context: any = {
    Response: FixtureResponse, TextDecoderStream, XMLHttpRequest: class { setRequestHeader() {} open() {} },
    location: { href: 'https://site.test/play' }, navigator: { userAgent: 'FixtureAgent' },
    ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
  };
  context.window = context;
  runInNewContext(buildModernOnLoadStartScript(), context);
  const output = new context.Response().body
    .pipeThrough(new TransformStream({ transform(_chunk: unknown, controller: any) {
      controller.enqueue(Uint8Array.from([35, 69, 88, 84, 77, 51, 85]));
    } }))
    .pipeThrough(new TextDecoderStream());
  expect((await output.getReader().read()).value).toBe('#EXTM3U');
  expect(messages.filter(x => x.type === 'video')).toEqual([]);
});

it('does not report an incompatible text encoding as a directly playable HLS URL', async () => {
  const { ReadableStream, TextDecoderStream } = require('node:stream/web');
  const messages: any[] = [];
  class FixtureResponse {
    url = 'https://cdn.test/non-utf8-manifest';
    private stream = new ReadableStream({
      start(controller: any) {
        controller.enqueue(Uint8Array.from([35, 0, 69, 0, 88, 0, 84, 0, 77, 0, 51, 0, 85, 0]));
        controller.close();
      },
    });
    get body() { return this.stream; }
    async text() { return ''; }
    clone() { return this; }
  }
  const context: any = {
    Response: FixtureResponse, TextDecoderStream, XMLHttpRequest: class { setRequestHeader() {} open() {} },
    location: { href: 'https://site.test/play' }, navigator: { userAgent: 'FixtureAgent' },
    ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
  };
  context.window = context;
  runInNewContext(buildModernOnLoadStartScript(), context);
  const output = new context.Response().body.pipeThrough(new TextDecoderStream('utf-16le'));
  expect((await output.getReader().read()).value).toBe('#EXTM3U');
  expect(messages.filter(x => x.type === 'video')).toEqual([]);
});

it('preserves pipeline errors and does not report failed transforms as HLS', async () => {
  const { ReadableStream, TransformStream } = require('node:stream/web');
  const messages: any[] = [], failure = new Error('transform failed');
  class FixtureResponse {
    url = 'https://cdn.test/failing-pipeline';
    private stream = new ReadableStream({
      start(controller: any) { controller.enqueue(Uint8Array.from([35, 69, 88, 84, 77, 51, 85])); },
    });
    get body() { return this.stream; }
    async text() { return ''; }
    clone() { return this; }
  }
  const context: any = {
    Response: FixtureResponse, XMLHttpRequest: class { setRequestHeader() {} open() {} },
    location: { href: 'https://site.test/play' }, navigator: { userAgent: 'FixtureAgent' },
    ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
  };
  context.window = context;
  runInNewContext(buildModernOnLoadStartScript(), context);
  const body = new context.Response().body;
  const transform = new TransformStream({ transform() { throw failure; } });
  const output = body.pipeThrough(transform);
  expect(output).toBe(transform.readable);
  await expect(output.getReader().read()).rejects.toBe(failure);
  expect(messages.filter(x => x.type === 'video')).toEqual([]);
});

it.each(['iterator', 'values'] as const)(
  'recognizes HLS read through stream %s without reading ahead or changing cancellation',
  async mode => {
    const { ReadableStream } = require('node:stream/web');
    const messages: any[] = [], pulls = jest.fn(), cancel = jest.fn();
    const chunks = [Uint8Array.from([35, 69, 88]), Uint8Array.from([84, 77, 51, 85, 10])];
    class FixtureResponse {
      url = 'https://cdn.test/iterated-manifest';
      private stream = new ReadableStream({
        pull(controller: any) { pulls(); controller.enqueue(chunks.shift()); },
        cancel,
      }, { highWaterMark: 0 });
      get body() { return this.stream; }
      async text() { return ''; }
      clone() { return this; }
    }
    const context: any = {
      Response: FixtureResponse, XMLHttpRequest: class { setRequestHeader() {} open() {} },
      fetch: async () => new FixtureResponse(),
      location: { href: 'https://site.test/play' }, navigator: { userAgent: 'FixtureAgent' },
      ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
    };
    context.window = context;
    runInNewContext(buildModernOnLoadStartScript(), context);
    const response = await context.fetch('https://cdn.test/iterated-manifest', { headers: { 'X-Test': 'fixture' } });
    const body = response.body;
    expect(pulls).not.toHaveBeenCalled();
    const iterator = mode === 'iterator' ? body[Symbol.asyncIterator]() : body.values();
    const first = await iterator.next();
    expect([...first.value]).toEqual([35, 69, 88]);
    expect(pulls).toHaveBeenCalledTimes(1);
    expect(messages.filter(x => x.type === 'video')).toEqual([]);
    const second = await iterator.next();
    expect([...second.value]).toEqual([84, 77, 51, 85, 10]);
    expect(pulls).toHaveBeenCalledTimes(2);
    expect(messages.filter(x => x.type === 'video')).toEqual([expect.objectContaining({
      payload: 'https://cdn.test/iterated-manifest', format: 'hls',
      headers: expect.objectContaining({ 'X-Test': 'fixture' }),
    })]);
    await iterator.return('done');
    expect(cancel).toHaveBeenCalledWith('done');
    expect(body.locked).toBe(false);
  },
);

it('preserves preventCancel and errors from async stream iteration', async () => {
  const { ReadableStream } = require('node:stream/web');
  const messages: any[] = [], cancel = jest.fn(), failure = new Error('iterator failed');
  const bytes = Uint8Array.from([1, 2, 3]);
  class FixtureResponse {
    url = 'https://cdn.test/iterated-binary';
    private stream = new ReadableStream({
      start(controller: any) { controller.enqueue(bytes); },
      pull(controller: any) { controller.error(failure); },
      cancel,
    }, { highWaterMark: 0 });
    get body() { return this.stream; }
    async text() { return ''; }
    clone() { return this; }
  }
  const context: any = {
    Response: FixtureResponse, XMLHttpRequest: class { setRequestHeader() {} open() {} },
    location: { href: 'https://site.test/play' }, navigator: { userAgent: 'FixtureAgent' },
    ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
  };
  context.window = context;
  runInNewContext(buildModernOnLoadStartScript(), context);
  const body = new context.Response().body;
  const iterator = body.values({ preventCancel: true });
  expect((await iterator.next()).value).toBe(bytes);
  await iterator.return();
  expect(cancel).not.toHaveBeenCalled();
  expect(body.locked).toBe(false);
  const next = body.values();
  await expect(next.next()).rejects.toBe(failure);
  expect(messages.filter(x => x.type === 'video')).toEqual([]);
});

it('detects an HLS manifest across streamed response chunks without reading ahead or changing data', async () => {
  const { ReadableStream } = require('node:stream/web');
  const messages: any[] = [], pulls = jest.fn();
  const chunks = [
    Uint8Array.from([0xef, 0xbb]),
    Uint8Array.from([0xbf, 32, 35, 69, 88]),
    Uint8Array.from([84, 77, 51, 85, 10]),
  ];
  class FixtureResponse {
    url = 'https://cdn.test/streamed-manifest';
    private stream = new ReadableStream({
      pull(controller: any) {
        pulls();
        if (chunks.length) controller.enqueue(chunks.shift());
        else controller.close();
      },
    }, { highWaterMark: 0 });
    get body() { return this.stream; }
    async text() { return ''; }
    clone() { return this; }
  }
  const context: any = {
    Response: FixtureResponse, XMLHttpRequest: class { setRequestHeader() {} open() {} },
    fetch: async () => new FixtureResponse(),
    location: { href: 'https://site.test/play' }, navigator: { userAgent: 'FixtureAgent' },
    ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
  };
  context.window = context;
  runInNewContext(buildModernOnLoadStartScript(), context);
  const response = await context.fetch('https://cdn.test/streamed-manifest', { headers: { 'X-Test': 'fixture' } });
  const body = response.body;
  expect(response.body).toBe(body);
  expect(body.locked).toBe(false);
  expect(pulls).not.toHaveBeenCalled();
  const reader = body.getReader();
  const first = await reader.read(), second = await reader.read();
  expect([...first.value]).toEqual([0xef, 0xbb]);
  expect([...second.value]).toEqual([0xbf, 32, 35, 69, 88]);
  expect(messages.filter(x => x.type === 'video')).toEqual([]);
  const third = await reader.read();
  expect([...third.value]).toEqual([84, 77, 51, 85, 10]);
  expect(messages.filter(x => x.type === 'video')).toEqual([expect.objectContaining({
    payload: 'https://cdn.test/streamed-manifest',
    format: 'hls',
    headers: expect.objectContaining({ 'X-Test': 'fixture' }),
  })]);
  expect(await reader.read()).toMatchObject({ done: true });
});

it('leaves non-HLS streamed chunks and read errors unchanged', async () => {
  const { ReadableStream } = require('node:stream/web');
  const messages: any[] = [], error = new Error('stream failed');
  const bytes = Uint8Array.from([1, 2, 3]);
  class FixtureResponse {
    url = 'https://cdn.test/binary';
    private stream = new ReadableStream({
      start(controller: any) { controller.enqueue(bytes); },
      pull(controller: any) { controller.error(error); },
    }, { highWaterMark: 0 });
    get body() { return this.stream; }
    async text() { return ''; }
    clone() { return this; }
  }
  const context: any = {
    Response: FixtureResponse, XMLHttpRequest: class { setRequestHeader() {} open() {} },
    location: { href: 'https://site.test/play' }, navigator: { userAgent: 'FixtureAgent' },
    ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
  };
  context.window = context;
  runInNewContext(buildModernOnLoadStartScript(), context);
  const reader = new context.Response().body.getReader();
  expect((await reader.read()).value).toBe(bytes);
  await expect(reader.read()).rejects.toBe(error);
  expect(messages.filter(x => x.type === 'video')).toEqual([]);
});

it.each([[4095, true], [4096, false]])(
  'bounds streamed leading whitespace at %i bytes', async (spaces, detected) => {
    const { ReadableStream } = require('node:stream/web');
    const messages: any[] = [];
    class FixtureResponse {
      url = 'https://cdn.test/stream';
      private stream = new ReadableStream({
        start(controller: any) {
          controller.enqueue(new Uint8Array(spaces).fill(32));
          controller.enqueue(Uint8Array.from([35, 69, 88, 84, 77, 51, 85]));
          controller.close();
        },
      });
      get body() { return this.stream; }
      async text() { return ''; }
      clone() { return this; }
    }
    const context: any = {
      Response: FixtureResponse, XMLHttpRequest: class { setRequestHeader() {} open() {} },
      location: { href: 'https://site.test/play' }, navigator: { userAgent: 'FixtureAgent' },
      ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
    };
    context.window = context;
    runInNewContext(buildModernOnLoadStartScript(), context);
    const stream = new context.Response().body;
    const first = stream.getReader();
    await first.read();
    first.releaseLock();
    const second = stream.getReader();
    await second.read();
    expect(messages.filter(x => x.type === 'video')).toHaveLength(detected ? 1 : 0);
    await second.read();
  },
);

it('recognizes a BYOB stream while returning the native read result', async () => {
  const { ReadableStream } = require('node:stream/web');
  const messages: any[] = [];
  class FixtureResponse {
    url = 'https://cdn.test/byob';
    private stream = new ReadableStream({
      type: 'bytes',
      pull(controller: any) {
        controller.enqueue(Uint8Array.from([35, 69, 88, 84, 77, 51, 85]));
        controller.close();
      },
    });
    get body() { return this.stream; }
    async text() { return ''; }
    clone() { return this; }
  }
  const context: any = {
    Response: FixtureResponse, XMLHttpRequest: class { setRequestHeader() {} open() {} },
    location: { href: 'https://site.test/play' }, navigator: { userAgent: 'FixtureAgent' },
    ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
  };
  context.window = context;
  runInNewContext(buildModernOnLoadStartScript(), context);
  const reader = new context.Response().body.getReader({ mode: 'byob' });
  const result = await reader.read(new Uint8Array(16));
  expect(result.done).toBe(false);
  expect([...result.value]).toEqual([35, 69, 88, 84, 77, 51, 85]);
  expect(messages.filter(x => x.type === 'video')).toEqual([
    expect.objectContaining({ payload: 'https://cdn.test/byob' }),
  ]);
});

it.each([
  ['', 'https://site.test/assets/playlist.m3u8'],
  ['https://cdn.test/redirected/playlist.m3u8', 'https://cdn.test/redirected/playlist.m3u8'],
])('resolves text XHR manifest URLs using the page base or final redirect: %s', (responseURL, expected) => {
  const messages: any[] = [];
  class FixtureResponse { async text() { return ''; } clone() { return this; } }
  class FixtureXHR {
    responseText = '#EXTM3U\n#EXT-X-ENDLIST';
    responseURL = responseURL;
    listeners: Array<() => void> = [];
    addEventListener(_event: string, fn: () => void) { this.listeners.push(fn); }
    setRequestHeader() {}
    open() {}
    finish() { this.listeners.forEach(fn => fn.call(this)); }
  }
  const context: any = {
    Response: FixtureResponse, XMLHttpRequest: FixtureXHR, URL,
    document: { baseURI: 'https://site.test/assets/' },
    location: { href: 'https://site.test/player/one' },
    navigator: { userAgent: 'FixtureAgent' },
    ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
  };
  context.window = context;
  runInNewContext(buildModernOnLoadStartScript(), context);
  runInNewContext('var xhr=new XMLHttpRequest();xhr.open("GET","playlist.m3u8");xhr.finish();', context);
  expect(messages.filter(x => x.type === 'video')).toEqual([
    expect.objectContaining({ payload: expected }),
  ]);
});

it('resolves a relative video source against the document base in the originating frame', () => {
  const messages: any[] = [];
  const video = { getAttribute: () => '../video/episode.mp4', getElementsByTagName: () => [] };
  const context: any = {
    URL,
    document: {
      baseURI: 'https://frame.test/player/episode/', body: {},
      readyState: 'complete', querySelectorAll: (selector: string) => selector === 'video' ? [video] : [],
    },
    MutationObserver: class { observe() {} },
    location: { href: 'https://frame.test/index' },
    navigator: { userAgent: 'FixtureAgent' },
    ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
  };
  context.window = context;
  context.top = context;
  runInNewContext(buildModernOnLoadStopScript('ios'), context);
  expect(messages.filter(x => x.type === 'video')).toEqual([
    expect.objectContaining({ payload: 'https://frame.test/player/video/episode.mp4' }),
  ]);
});

it.each(['{ "X-Media-Key": "fixture" }', '[["X-Media-Key", "fixture"]]'])(
  'keeps request headers %s when an extensionless HLS response is cloned and inspected',
  async headers => {
    const messages: {
      type: string;
      payload: string;
      headers?: Record<string, string>;
    }[] = [];
    class FixtureResponse {
      url = 'https://cdn.test/stream?id=1';
      async text() {
        return '#EXTM3U\n#EXT-X-ENDLIST';
      }
      clone() {
        return new FixtureResponse();
      }
    }
    const context = {
      Response: FixtureResponse,
      XMLHttpRequest: class {
        setRequestHeader() {}
        open() {}
      },
      fetch: jest.fn(async () => new FixtureResponse()),
      location: { href: 'https://site.test/play/1' },
      navigator: { userAgent: 'FixtureAgent' },
      ReactNativeWebView: {
        postMessage: (raw: string) => messages.push(JSON.parse(raw)),
      },
      console: { log() {}, info() {}, warn() {}, error() {}, debug() {} },
      document: { readyState: 'loading', addEventListener() {} },
      setInterval() {},
    };
    const sandbox = { ...context };
    Object.assign(sandbox, { window: sandbox });
    runInNewContext(buildModernOnLoadStartScript(), sandbox);
    // Invoke the intercepted fetch in the page, including its request headers.
    await runInNewContext(
      `window.fetch("https://cdn.test/stream?id=1", {headers:${headers}}).then(r=>r.clone().text())`,
      sandbox,
    );
    expect(messages.filter(x => x.type === 'video')).toEqual([
      {
        type: 'video',
        format: 'hls',
        payload: 'https://cdn.test/stream?id=1',
        headers: {
          Referer: 'https://site.test/play/1',
          'User-Agent': 'FixtureAgent',
          'X-Media-Key': 'fixture',
        },
      },
    ]);
  },
);

it('detects an HLS manifest read as an array buffer without changing the page response', async () => {
  const messages: any[] = [];
  const bytes = Uint8Array.from([0xef, 0xbb, 0xbf, 32, 35, 69, 88, 84, 77, 51, 85, 10]);
  class FixtureResponse {
    url = 'https://cdn.test/manifest';
    async text() { return ''; }
    async arrayBuffer() { return bytes.buffer; }
    clone() { return new FixtureResponse(); }
  }
  const context: any = {
    Response: FixtureResponse,
    XMLHttpRequest: class { setRequestHeader() {} open() {} },
    fetch: async () => new FixtureResponse(),
    location: { href: 'https://site.test/play' },
    navigator: { userAgent: 'FixtureAgent' },
    ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
  };
  context.window = context;
  runInNewContext(buildModernOnLoadStartScript(), context);
  const result = await runInNewContext(
    'window.fetch("https://cdn.test/manifest", {headers:{"X-Media-Key":"fixture"}}).then(r=>r.clone().arrayBuffer())',
    context,
  );
  expect(result).toBe(bytes.buffer);
  expect(messages.filter(x => x.type === 'video')).toEqual([expect.objectContaining({
    payload: 'https://cdn.test/manifest',
    headers: expect.objectContaining({ 'X-Media-Key': 'fixture' }),
  })]);
});

it('detects an XHR array-buffer HLS manifest using its final response URL', () => {
  const messages: any[] = [];
  class FixtureResponse { async text() { return ''; } clone() { return this; } }
  class FixtureXHR {
    responseType = 'arraybuffer';
    response = Uint8Array.from([35, 69, 88, 84, 77, 51, 85, 10]).buffer;
    responseURL = 'https://cdn.test/final-manifest';
    listeners: Array<() => void> = [];
    get responseText(): string { throw new Error('responseText unavailable'); }
    addEventListener(_event: string, fn: () => void) { this.listeners.push(fn); }
    setRequestHeader(_name: string, _value: string) {}
    open(_method: string, _url: string) {}
    finish() { this.listeners.forEach(fn => fn.call(this)); }
  }
  const context: any = {
    Response: FixtureResponse, XMLHttpRequest: FixtureXHR,
    location: { href: 'https://site.test/play' }, navigator: { userAgent: 'FixtureAgent' },
    ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
  };
  context.window = context;
  runInNewContext(buildModernOnLoadStartScript(), context);
  runInNewContext('var xhr=new XMLHttpRequest();xhr.open("GET","/manifest");xhr.setRequestHeader("X-Media-Key","fixture");xhr.finish();', context);
  expect(messages.filter(x => x.type === 'video')).toEqual([expect.objectContaining({
    payload: 'https://cdn.test/final-manifest',
    format: 'hls',
    headers: expect.objectContaining({ 'X-Media-Key': 'fixture' }),
  })]);
});

it('preserves ordinary binary responses and the original rejection', async () => {
  const messages: any[] = [], failure = new Error('network failed');
  const bytes = Uint8Array.from([0, 0, 0, 24, 102, 116, 121, 112]);
  class FixtureResponse {
    url = 'https://cdn.test/video';
    async text() { return ''; }
    arrayBuffer() { return this.url.endsWith('fail') ? Promise.reject(failure) : Promise.resolve(bytes.buffer); }
    clone() { return this; }
  }
  const context: any = {
    Response: FixtureResponse, XMLHttpRequest: class { setRequestHeader() {} open() {} },
    location: { href: 'https://site.test/play' }, navigator: { userAgent: 'FixtureAgent' },
    ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
  };
  context.window = context;
  runInNewContext(buildModernOnLoadStartScript(), context);
  const first = new context.Response();
  await expect(first.arrayBuffer()).resolves.toBe(bytes.buffer);
  const second = new context.Response();
  second.url = 'https://cdn.test/fail';
  await expect(second.arrayBuffer()).rejects.toBe(failure);
  expect(messages.filter(x => x.type === 'video')).toEqual([]);
});

it('detects an HLS Blob from fetch while returning the original Blob to the page', async () => {
  const messages: any[] = [];
  const bytes = Uint8Array.from([35, 69, 88, 84, 77, 51, 85, 10]);
  const blob = { slice: jest.fn(() => ({ arrayBuffer: async () => bytes.buffer })) };
  class FixtureResponse {
    url = 'https://cdn.test/manifest-blob';
    async text() { return ''; }
    async blob() { return blob; }
    clone() { return new FixtureResponse(); }
  }
  const context: any = {
    Response: FixtureResponse, XMLHttpRequest: class { setRequestHeader() {} open() {} },
    fetch: async () => new FixtureResponse(),
    location: { href: 'https://site.test/play' }, navigator: { userAgent: 'FixtureAgent' },
    ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
  };
  context.window = context;
  runInNewContext(buildModernOnLoadStartScript(), context);
  const result = await runInNewContext(
    'window.fetch("https://cdn.test/manifest-blob").then(r=>r.blob())', context,
  );
  await Promise.resolve();
  expect(result).toBe(blob);
  expect(blob.slice).toHaveBeenCalledWith(0, 4103);
  expect(messages.filter(x => x.type === 'video')).toEqual([expect.objectContaining({
    payload: 'https://cdn.test/manifest-blob',
  })]);
});

it('detects an XHR Blob using FileReader when Blob.arrayBuffer is unavailable', async () => {
  const messages: any[] = [];
  const bytes = Uint8Array.from([35, 69, 88, 84, 77, 51, 85, 10]);
  const blob = { slice: jest.fn(() => ({ bytes: bytes.buffer })) };
  class FixtureResponse { async text() { return ''; } clone() { return this; } }
  class FixtureXHR {
    responseType = 'blob'; response = blob; responseURL = 'https://cdn.test/manifest';
    listeners: Array<() => void> = [];
    get responseText(): string { throw new Error('responseText unavailable'); }
    addEventListener(_event: string, fn: () => void) { this.listeners.push(fn); }
    setRequestHeader(_name: string, _value: string) {}
    open(_method: string, _url: string) {}
    finish() { this.listeners.forEach(fn => fn.call(this)); }
  }
  class FixtureReader {
    result?: ArrayBuffer; onload?: () => void; onerror?: () => void;
    readAsArrayBuffer(value: { bytes: ArrayBuffer }) { this.result = value.bytes; this.onload?.(); }
  }
  const context: any = {
    Response: FixtureResponse, XMLHttpRequest: FixtureXHR, FileReader: FixtureReader,
    location: { href: 'https://site.test/play' }, navigator: { userAgent: 'FixtureAgent' },
    ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
  };
  context.window = context;
  runInNewContext(buildModernOnLoadStartScript(), context);
  runInNewContext('var xhr=new XMLHttpRequest();xhr.open("GET","/manifest");xhr.finish();', context);
  await Promise.resolve();
  expect(blob.slice).toHaveBeenCalledWith(0, 4103);
  expect(messages.filter(x => x.type === 'video')).toEqual([expect.objectContaining({
    payload: 'https://cdn.test/manifest',
  })]);
});

it('ignores a delayed Blob read after the XHR has been reused', async () => {
  const messages: any[] = [];
  let finishRead!: (value: ArrayBuffer) => void;
  const pending = new Promise<ArrayBuffer>(resolve => { finishRead = resolve; });
  class FixtureResponse { async text() { return ''; } clone() { return this; } }
  class FixtureXHR {
    responseType = 'blob';
    response = { slice: () => ({ arrayBuffer: () => pending }) };
    responseURL = 'https://cdn.test/old';
    listeners: Array<() => void> = [];
    get responseText(): string { throw new Error('responseText unavailable'); }
    addEventListener(_event: string, fn: () => void) { this.listeners.push(fn); }
    setRequestHeader(_name: string, _value: string) {}
    open(_method: string, _url: string) {}
    finish() { this.listeners.forEach(fn => fn.call(this)); }
  }
  const context: any = {
    Response: FixtureResponse, XMLHttpRequest: FixtureXHR,
    location: { href: 'https://site.test/play' }, navigator: { userAgent: 'FixtureAgent' },
    ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
  };
  context.window = context;
  runInNewContext(buildModernOnLoadStartScript(), context);
  runInNewContext('var xhr=new XMLHttpRequest();xhr.open("GET","/old");xhr.finish();xhr.open("GET","/new");', context);
  finishRead(Uint8Array.from([35, 69, 88, 84, 77, 51, 85, 10]).buffer);
  await Promise.resolve();
  await Promise.resolve();
  expect(messages.filter(x => x.type === 'video')).toEqual([]);
});

it('does not fail a page Blob read when inspection cannot read its prefix', async () => {
  const messages: any[] = [];
  const blob = { slice: () => ({ arrayBuffer: () => Promise.reject(new Error('inspection failed')) }) };
  class FixtureResponse {
    url = 'https://cdn.test/stream';
    async text() { return ''; }
    async blob() { return blob; }
    clone() { return this; }
  }
  const context: any = {
    Response: FixtureResponse, XMLHttpRequest: class { setRequestHeader() {} open() {} },
    location: { href: 'https://site.test/play' }, navigator: { userAgent: 'FixtureAgent' },
    ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
  };
  context.window = context;
  runInNewContext(buildModernOnLoadStartScript(), context);
  const result = await new context.Response().blob();
  await Promise.resolve();
  expect(result).toBe(blob);
  expect(messages.filter(x => x.type === 'video')).toEqual([]);
});
