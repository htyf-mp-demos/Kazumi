import { createScriptHttpHost } from '@/collector/script/script-http-host';
import type { ScriptRedirectClient } from '@/collector/script/script-redirect-transport';
const { FixtureXhr, instances } = require('../test-support/idle166-xhr.cjs');

function setup(allow = true, maxBytes = 1024) {
  instances.length = 0;
  const authorize = jest.fn(async () => allow);
  const handler = createScriptHttpHost({ authorize, createXhr: () => new FixtureXhr(), maxBytes });
  return { handler, authorize };
}
const signal = () => new AbortController().signal;
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

it('passes binary request bytes to the native per-hop client without text conversion', async () => {
  const client: ScriptRedirectClient = {
    request: jest.fn().mockResolvedValue({ url:'https://fixture.test/', status:200, redirected:false, headers:[], bodyString:'' }),
    cancelRequest: jest.fn(),
  };
  const handler = createScriptHttpHost({ authorize:async () => true, redirectClient:client });
  await handler('request', { url:'https://fixture.test/', options:{ method:'POST', body:{ __kazumiBodyBytes:'AID/' } } }, signal());
  const body = jest.mocked(client.request).mock.calls[0][0].body;
  expect(body).toBeInstanceOf(ArrayBuffer);
  expect(Array.from(new Uint8Array(body as ArrayBuffer))).toEqual([0,128,255]);
});

it('preserves binary bytes over a 307 redirect and rejects invalid encoded bodies', async () => {
  const client: ScriptRedirectClient = {
    request: jest.fn().mockResolvedValueOnce({ url:'https://fixture.test/start', status:307, redirected:false,
      headers:[{ key:'Location', value:'/end' }] })
      .mockResolvedValueOnce({ url:'https://fixture.test/end', status:200, redirected:false, headers:[], bodyString:'' }),
    cancelRequest:jest.fn(),
  };
  const handler = createScriptHttpHost({ authorize:async () => true, redirectClient:client });
  await handler('request', { url:'https://fixture.test/start', options:{ method:'POST', body:{ __kazumiBodyBytes:'AID/' } } }, signal());
  const calls = jest.mocked(client.request).mock.calls;
  expect(calls.map(call => Array.from(new Uint8Array(call[0].body as ArrayBuffer)))).toEqual([[0,128,255],[0,128,255]]);
  await expect(handler('request', { url:'https://fixture.test/start', options:{ method:'POST', body:{ __kazumiBodyBytes:'bad=' } } }, signal()))
    .rejects.toThrow(/二进制|Base64/);
  expect(client.request).toHaveBeenCalledTimes(2);
});

it('preserves binary request bytes on the XHR adapter and rejects oversized input', async () => {
  const { handler } = setup();
  const pending = handler('request', { url:'https://fixture.test/', options:{ method:'POST', body:{ __kazumiBodyBytes:'AID/' } } }, signal());
  await flush();
  expect(Array.from(new Uint8Array(instances[0].body))).toEqual([0,128,255]);
  instances[0].headersArrived(); instances[0].complete([]); await pending;
  await expect(handler('request', { url:'https://fixture.test/', options:{ method:'POST', body:{ __kazumiBodyBytes:'A'.repeat(3 * 1024 * 1024) } } }, signal()))
    .rejects.toThrow(/过大/);
  expect(instances).toHaveLength(1);
});

it('cancels an in-flight binary request through the native client', async () => {
  const client: ScriptRedirectClient = {
    request:jest.fn(() => new Promise(() => {})), cancelRequest:jest.fn(),
  };
  const handler = createScriptHttpHost({ authorize:async () => true, redirectClient:client });
  const control = new AbortController();
  const pending = handler('request', { url:'https://fixture.test/', options:{ method:'POST', body:{ __kazumiBodyBytes:'AID/' } } }, control.signal);
  pending.catch(() => {});
  await flush();
  control.abort();
  await expect(pending).rejects.toThrow();
  expect(client.cancelRequest).toHaveBeenCalledTimes(1);
  expect(Array.from(new Uint8Array(jest.mocked(client.request).mock.calls[0][0].body as ArrayBuffer))).toEqual([0,128,255]);
});

it('gets text and response headers, including unsuccessful HTTP responses', async () => {
  const { handler, authorize } = setup();
  const pending = handler('request', { url: 'https://fixture.test/search', options: { headers: { Referer: 'https://fixture.test/' } } }, signal());
  await flush();
  const xhr = instances[0];
  expect(xhr.method).toBe('GET');
  expect(xhr.withCredentials).toBe(false);
  expect(xhr.headers.Referer).toBe('https://fixture.test/');
  xhr.headersArrived(403, 'Content-Type: text/plain; charset=utf-8\r\nX-Test: value');
  xhr.complete([98, 97, 100]);
  await expect(pending).resolves.toEqual({ content: 'bad', headers: { status: 'HTTP 403', 'content-type': 'text/plain; charset=utf-8', 'x-test': 'value' } });
  expect(authorize).toHaveBeenCalled();
});

it('encodes GET data and form POST data without losing existing query and fragments', async () => {
  const { handler } = setup();
  const get = handler('request', { url: 'https://fixture.test/p?old=1&word=before#frag', options: { data: { word: '空 格', page: 2 } } }, signal());
  await flush();
  const first = instances[0];
  expect(first.url).toBe('https://fixture.test/p?old=1&word=%E7%A9%BA+%E6%A0%BC&page=2#frag');
  first.headersArrived(); first.complete([]); await get;
  const post = handler('request', { url: 'https://fixture.test/post', options: { method: 'POST', data: { q: '空 格', page: 2 } } }, signal());
  await flush();
  const second = instances[1];
  expect(second.body).toBe('q=%E7%A9%BA+%E6%A0%BC&page=2');
  expect(second.headers['Content-Type']).toBe('application/x-www-form-urlencoded');
  second.headersArrived(); second.complete([]); await post;
});

it('returns binary as base64 transport for the worker bridge', async () => {
  const { handler } = setup();
  const pending = handler('request', { url: 'https://fixture.test/file', options: { buffer: 1 } }, signal());
  await flush();
  const xhr = instances[0]; xhr.headersArrived(); xhr.complete([0, 128, 255]);
  await expect(pending).resolves.toMatchObject({ content: 'AID/', __kazumiBytes: true });
});

it('denies unauthorized destinations and unsupported redirect settings before opening XHR', async () => {
  const { handler } = setup(false);
  await expect(handler('request', { url: 'https://fixture.test/' }, signal())).rejects.toThrow();
  expect(instances).toHaveLength(0);
  const allowed = setup();
  await expect(allowed.handler('request', { url: 'https://fixture.test/', options: { redirect: 0 } }, signal())).rejects.toThrow(/重定向/);
  expect(instances).toHaveLength(0);
});

it('aborts oversized and cancelled responses', async () => {
  const { handler } = setup(true, 3);
  const first = handler('request', { url: 'https://fixture.test/file' }, signal());
  first.catch(() => {});
  await flush();
  instances[0].headersArrived(); instances[0].bytes(4);
  await expect(first).rejects.toThrow(/过大/);
  expect(instances[0].aborts).toBe(1);
  const controller = new AbortController();
  const second = handler('request', { url: 'https://fixture.test/file' }, controller.signal);
  second.catch(() => {});
  await flush();
  controller.abort();
  await expect(second).rejects.toThrow(/取消/);
  expect(instances[1].aborts).toBe(1);
});

it('sends JSON bodies, exposes final headers to policy, and returns base64 without byte conversion', async () => {
  const { handler, authorize } = setup();
  const pending = handler('request', { url: 'https://fixture.test/post', options: {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, data: { term: '动画' }, buffer: 2,
  } }, signal());
  await flush();
  expect(authorize).toHaveBeenCalledWith('https://fixture.test/post', 'POST', { 'Content-Type': 'application/json' });
  expect(instances[0].body).toBe('{"term":"动画"}');
  instances[0].headersArrived(); instances[0].complete([0, 128, 255]);
  const result = await pending as { content: string; __kazumiBytes?: boolean };
  expect(result.content).toBe('AID/');
  expect(result.__kazumiBytes).toBeUndefined();
});

it('transports non-UTF-8 text for Worker decoding and honors the response charset', async () => {
  const { handler } = setup();
  const encoded = handler('request', { url: 'https://fixture.test/', options: { encoding: 'utf-8' } }, signal());
  await flush();
  instances[0].headersArrived(200, 'Content-Type: text/html; charset=gbk');
  instances[0].complete([0xc4, 0xe3, 0xba, 0xc3]);
  await expect(encoded).resolves.toMatchObject({ content: 'xOO6ww==', __kazumiEncoding: 'gbk' });
  const configured = handler('request', { url: 'https://fixture.test/', options: { encoding: 'gb18030' } }, signal());
  await flush();
  instances[1].headersArrived(200, 'Content-Type: text/html');
  instances[1].complete([0xc4, 0xe3, 0xba, 0xc3]);
  await expect(configured).resolves.toMatchObject({ content: 'xOO6ww==', __kazumiEncoding: 'gb18030' });
});

it('rejects invalid encodings and oversized completed responses', async () => {
  const { handler } = setup(true, 3);
  await expect(handler('request', { url: 'https://fixture.test/', options: { encoding: '' } }, signal())).rejects.toThrow(/编码/);
  const large = handler('request', { url: 'https://fixture.test/' }, signal());
  large.catch(() => {});
  await flush();
  instances[0].headersArrived(); instances[0].complete([1, 2, 3, 4]);
  await expect(large).rejects.toThrow(/过大/);
});

it('times out and aborts the underlying request', async () => {
  jest.useFakeTimers();
  try {
    const { handler } = setup();
    const pending = handler('request', { url: 'https://fixture.test/', options: { timeout: 10 } }, signal());
    await flush();
    jest.advanceTimersByTime(10);
    await expect(pending).resolves.toEqual({ content: '', headers: { error: '请求超时' } });
    expect(instances[0].aborts).toBe(1);
  } finally { jest.useRealTimers(); }
});

it('cancels while authorization is pending without sending a request', async () => {
  instances.length = 0;
  let approve!: (allowed: boolean) => void;
  const handler = createScriptHttpHost({
    authorize: () => new Promise<boolean>(resolve => { approve = resolve; }),
    createXhr: () => new FixtureXhr(),
  });
  const controller = new AbortController();
  const pending = handler('request', { url: 'https://fixture.test/' }, controller.signal);
  pending.catch(() => {});
  controller.abort('test cancellation');
  await expect(pending).rejects.toThrow(/取消/);
  approve(true);
  await flush();
  expect(instances).toHaveLength(0);
});

it('routes source requests through an explicitly injected per-hop client', async () => {
  const client: ScriptRedirectClient = {
    request: jest.fn().mockResolvedValueOnce({ url: 'https://fixture.test/start', status: 302, redirected: false,
      headers: [{ key: 'Location', value: '/final' }] })
      .mockResolvedValueOnce({ url: 'https://fixture.test/final', status: 200, redirected: false,
        headers: [{ key: 'Content-Type', value: 'application/json; charset=utf-8' }], bodyString: '{"list":[]}' }),
    cancelRequest: jest.fn(),
  };
  const authorize = jest.fn(async (_url: string, _method: string, _headers: Readonly<Record<string, string>>) => true);
  const handler = createScriptHttpHost({ authorize, redirectClient: client });
  await expect(handler('request', { url: 'https://fixture.test/start' }, signal())).resolves.toEqual({
    content: '{"list":[]}', headers: { status: 'HTTP 200', 'content-type': 'application/json; charset=utf-8' },
  });
  expect(authorize.mock.calls.map(call => call[0])).toEqual(['https://fixture.test/start', 'https://fixture.test/final']);
  expect(client.request).toHaveBeenCalledTimes(2);
});

it('supports no-follow with the per-hop client and rejects loss of binary bytes', async () => {
  const client: ScriptRedirectClient = {
    request: jest.fn().mockResolvedValueOnce({ url: 'https://fixture.test/start', status: 302, redirected: false,
      headers: [{ key: 'Location', value: '/final' }], bodyString: '' })
      .mockResolvedValueOnce({ url: 'https://fixture.test/start', status: 200, redirected: false,
        headers: [], bodyString: 'binary-looking-text' }),
    cancelRequest: jest.fn(),
  };
  const handler = createScriptHttpHost({ authorize: async () => true, redirectClient: client });
  await expect(handler('request', { url: 'https://fixture.test/start', options: { redirect: 0 } }, signal()))
    .resolves.toMatchObject({ headers: { status: 'HTTP 302', location: '/final' } });
  expect(client.request).toHaveBeenCalledTimes(1);
  await expect(handler('request', { url: 'https://fixture.test/start', options: { buffer: 1 } }, signal()))
    .rejects.toThrow(/原始字节/);
});

it('recovers binary UTF-8 only when the client guarantees strict decoding and the wire length agrees', async () => {
  const client: ScriptRedirectClient = {
    request:jest.fn().mockResolvedValue({ url:'https://fixture.test/', status:200, redirected:false,
      headers:[{ key:'Content-Type', value:'application/octet-stream' }, { key:'Content-Length', value:'7' }],
      bodyString:'你😀', strictUtf8Text:true }),
    cancelRequest:jest.fn(),
  };
  const handler = createScriptHttpHost({ authorize:async () => true, redirectClient:client });
  await expect(handler('request', { url:'https://fixture.test/', options:{buffer:1} }, signal()))
    .resolves.toMatchObject({ content:'5L2g8J+YgA==', __kazumiBytes:true });
  await expect(handler('request', { url:'https://fixture.test/', options:{buffer:2} }, signal()))
    .resolves.toMatchObject({ content:'5L2g8J+YgA==' });
});

it('passes recovered bytes to the Worker when the rule requests a different text encoding', async () => {
  const client: ScriptRedirectClient = {
    request:jest.fn().mockResolvedValue({ url:'https://fixture.test/', status:200, redirected:false,
      headers:[{key:'Content-Length',value:'3'}], bodyString:'abc', strictUtf8Text:true }),
    cancelRequest:jest.fn(),
  };
  const handler = createScriptHttpHost({ authorize:async () => true, redirectClient:client });
  await expect(handler('request', { url:'https://fixture.test/', options:{encoding:'gbk'} }, signal()))
    .resolves.toMatchObject({ content:'YWJj', __kazumiEncoding:'gbk' });
});

it('does not recover text as binary when byte identity is uncertain', async () => {
  const base = { url:'https://fixture.test/', status:200, redirected:false, bodyString:'abc', strictUtf8Text:true };
  const client: ScriptRedirectClient = {
    request:jest.fn()
      .mockResolvedValueOnce({ ...base, headers:[{key:'Content-Length',value:'6'}] })
      .mockResolvedValueOnce({ ...base, headers:[] })
      .mockResolvedValueOnce({ ...base, headers:[{key:'Content-Length',value:'3'}, {key:'Content-Type',value:'text/plain; charset=gbk'}] })
      .mockResolvedValueOnce({ ...base, headers:[{key:'Content-Length',value:'3'}, {key:'Content-Encoding',value:'gzip'}] })
      .mockResolvedValueOnce({ ...base, headers:[{key:'Content-Length',value:'3'}, {key:'Transfer-Encoding',value:'chunked'}] })
      .mockResolvedValueOnce({ ...base, headers:[{key:'Content-Length',value:'3'}, {key:'Content-Type',value:'text/plain; charset=gbk; charset=utf-8'}] })
      .mockResolvedValueOnce({ ...base, strictUtf8Text:false, headers:[{key:'Content-Length',value:'3'}] })
      .mockResolvedValueOnce({ ...base, bodyString:'\ud800', headers:[{key:'Content-Length',value:'3'}] })
      .mockResolvedValueOnce({ ...base, bodyString:'', headers:[{key:'Content-Length',value:'3'}] }),
    cancelRequest:jest.fn(),
  };
  const handler = createScriptHttpHost({ authorize:async () => true, redirectClient:client });
  for (let i = 0; i < 9; i++)
    await expect(handler('request', { url:'https://fixture.test/', options:{buffer:1} }, signal())).rejects.toThrow(/原始字节/);
});

it('preserves actual raw bytes and rejects native text decoded with a non-UTF-8 charset', async () => {
  const client: ScriptRedirectClient = {
    request: jest.fn().mockResolvedValueOnce({ url: 'https://fixture.test/', status: 200, redirected: false,
      headers: [], bodyBytes: Uint8Array.from([0, 128, 255]).buffer })
      .mockResolvedValueOnce({ url: 'https://fixture.test/', status: 200, redirected: false,
        headers: [{ key: 'Content-Type', value: 'text/html; charset=gbk' }], bodyString: '你好' }),
    cancelRequest: jest.fn(),
  };
  const handler = createScriptHttpHost({ authorize: async () => true, redirectClient: client });
  await expect(handler('request', { url: 'https://fixture.test/', options: { buffer: 1 } }, signal()))
    .resolves.toMatchObject({ content: 'AID/', __kazumiBytes: true });
  await expect(handler('request', { url: 'https://fixture.test/' }, signal()))
    .rejects.toThrow(/原始字节/);
});

it('uses an identified iOS GBK text response while retaining the raw-byte requirement for binary', async () => {
  const response = {url:'https://fixture.test/', status:200, redirected:false,
    headers:[{key:'Content-Type',value:'text/html; charset=gbk'}], bodyString:'你好', nativeTextCharset:'gbk' as const};
  const client: ScriptRedirectClient = {request:jest.fn().mockResolvedValue(response), cancelRequest:jest.fn()};
  const handler = createScriptHttpHost({authorize:async () => true, redirectClient:client});
  await expect(handler('request', {url:response.url, options:{}}, signal()))
    .resolves.toMatchObject({content:'你好'});
  await expect(handler('request', {url:response.url, options:{encoding:'utf-8'}}, signal()))
    .resolves.toMatchObject({content:'你好'});
  await expect(handler('request', {url:response.url, options:{buffer:1}}, signal()))
    .rejects.toThrow(/原始字节/);
  await expect(handler('request', {url:response.url, options:{buffer:2}}, signal()))
    .rejects.toThrow(/原始字节/);
});

it('checks the UTF-8 size of text returned by the per-hop client', async () => {
  const client: ScriptRedirectClient = {
    request: jest.fn(async () => ({ url: 'https://fixture.test/', status: 200, redirected: false,
      headers: [], bodyString: '动画' })), cancelRequest: jest.fn(),
  };
  const handler = createScriptHttpHost({ authorize: async () => true, redirectClient: client, maxBytes: 5 });
  await expect(handler('request', { url: 'https://fixture.test/' }, signal())).rejects.toThrow(/过大/);
});

it('sends JSON arrays and does not inspect unused data when an explicit body wins', async () => {
  const client: ScriptRedirectClient = {
    request: jest.fn().mockImplementation(async ({url}) => ({url, status:200, redirected:false, headers:[], bodyString:''})),
    cancelRequest: jest.fn(),
  };
  const handler = createScriptHttpHost({authorize:async () => true, redirectClient:client});
  await handler('request', {url:'https://fixture.test/', options:{method:'POST', headers:{'content-type':'application/json'}, data:[{id:1},{id:2}]}}, signal());
  await handler('request', {url:'https://fixture.test/', options:{method:'POST', body:'raw', data:'ignored'}}, signal());
  expect(jest.mocked(client.request).mock.calls.map(call => call[0].body)).toEqual(['[{"id":1},{"id":2}]', 'raw']);
});

it('matches drpy3 URLSearchParams for form strings and ordered repeated pairs', async () => {
  const client: ScriptRedirectClient = {
    request: jest.fn().mockImplementation(async ({url}) => ({url, status:200, redirected:false, headers:[], bodyString:''})),
    cancelRequest:jest.fn(),
  };
  const handler = createScriptHttpHost({authorize:async () => true, redirectClient:client});
  const values = ['?q=%FF%EF%BB%BF&x=a=b&&flag', 'name=a+b&name=二', [['a',1],['b',2],['a',3]], {text:'a b~!'}];
  for (const data of values) {
    await handler('request', {url:'https://fixture.test/', options:{method:'POST', data}}, signal());
    const request = jest.mocked(client.request).mock.lastCall![0];
    expect(request.body).toBe(new URLSearchParams(data as never).toString());
    expect(request.headers['Content-Type']).toBe('application/x-www-form-urlencoded');
  }
  await expect(handler('request', {url:'https://fixture.test/', options:{method:'POST', data:[['missing-value']]}}, signal())).rejects.toThrow();
});

it('updates query values at their first position and applies WHATWG form serialization', async () => {
  const client: ScriptRedirectClient = {
    request:jest.fn().mockImplementation(async ({url}) => ({url, status:200, redirected:false, headers:[], bodyString:''})),
    cancelRequest:jest.fn(),
  };
  const handler = createScriptHttpHost({authorize:async () => true, redirectClient:client});
  const cases = [
    {url:'https://fixture.test/?q=old&token=%7e&q=duplicate&x#frag', data:{q:'new value'}},
    {url:'https://fixture.test/?q=%FF&%EF%BB%BF=old&blank&literal=%&x=a%20b', data:{'\ufeff':'new', other:'!~'}},
    {url:'https://fixture.test/?z=1', data:['one','two']},
    {url:'https://fixture.test/??q=old&other=ok', data:{'?q':'new'}},
  ];
  for (const item of cases) {
    const expected = new URL(item.url);
    for (const [key,value] of Object.entries(item.data)) expected.searchParams.set(key, String(value));
    await handler('request', {url:item.url, options:{data:item.data}}, signal());
    expect(jest.mocked(client.request).mock.lastCall![0].url).toBe(expected.href);
  }
});

it('does not create a form body or content type for falsy data, matching the drpy3 host', async () => {
  const client: ScriptRedirectClient = {
    request:jest.fn().mockImplementation(async ({url}) => ({url, status:200, redirected:false, headers:[], bodyString:''})),
    cancelRequest:jest.fn(),
  };
  const handler = createScriptHttpHost({authorize:async () => true, redirectClient:client});
  for (const data of [false, 0, '', null]) {
    await handler('request', {url:'https://fixture.test/', options:{method:'POST', data}}, signal());
    const request = jest.mocked(client.request).mock.lastCall![0];
    expect(request.body).toBeUndefined();
    expect(request.headers['Content-Type']).toBeUndefined();
  }
});
