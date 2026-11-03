import { scriptWorkerHtml } from '@/collector/script/script-worker-page';
const { runInNewContext, runInContext, createContext } = require('node:vm');
const { TextDecoder: NodeTextDecoder } = require('node:util');
const { Buffer: NodeBuffer } = require('node:buffer');

it('creates a worker, forwards requests and terminates it on demand', () => {
  const messages: unknown[] = [], requests: unknown[] = [];
  let terminated = false;
  const worker = {
    postMessage: (value: unknown) => requests.push(value),
    terminate: () => { terminated = true; },
    onmessage: (_event: unknown) => {},
    onerror: (_event: unknown) => {},
  };
  const context: Record<string, any> = {
    ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
    Blob: class {},
    URL: { createObjectURL: () => 'blob:fixture', revokeObjectURL: jest.fn() },
    Worker: jest.fn(() => worker),
  };
  context.window = context;
  const script = /<script>([\s\S]*)<\/script>/.exec(scriptWorkerHtml)?.[1];
  expect(script).toBeDefined();
  runInNewContext(script!, context);
  expect(messages).toEqual([{ type: 'ready' }]);
  context.__kazumiWorkerRequest({ id: 1, op: 'load', code: 'fixture' });
  expect(requests).toEqual([{ id: 1, op: 'load', code: 'fixture' }]);
  worker.onmessage({ data: { id: 1, ok: true, value: 'done' } });
  expect(messages[1]).toEqual({ type: 'result', id: 1, ok: true, value: 'done' });
  worker.onmessage({ data: { type: 'hostCall', requestId: 1, callId: 2, op: 'request', args: { url: 'https://fixture.test' } } });
  expect(messages[2]).toEqual({ type: 'hostCall', requestId: 1, callId: 2, op: 'request', args: { url: 'https://fixture.test' } });
  context.__kazumiWorkerReply({ requestId: 1, callId: 2, ok: true, value: 'response' });
  expect(requests[1]).toEqual({ type: 'hostReply', requestId: 1, callId: 2, ok: true, value: 'response' });
  context.__kazumiWorkerTerminate();
  expect(terminated).toBe(true);
});

it('restricts connections and reports worker startup failure', () => {
  expect(scriptWorkerHtml).toContain("connect-src 'none'");
  const messages: unknown[] = [];
  const context: Record<string, any> = {
    ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
    Blob: class {},
    URL: { createObjectURL: () => 'blob:fixture', revokeObjectURL: jest.fn() },
    Worker: jest.fn(() => { throw Error('unsupported'); }),
  };
  context.window = context;
  runInNewContext(/<script>([\s\S]*)<\/script>/.exec(scriptWorkerHtml)![1], context);
  expect(messages).toEqual([{ type: 'fatal' }]);
});

it('decodes GBK and falls back to UTF-8 for unknown encodings like the upstream Node host', async () => {
  let workerCode = '';
  const page: Record<string, any> = {
    ReactNativeWebView: { postMessage: () => {} },
    Blob: class { constructor(parts: string[]) { workerCode = parts.join(''); } },
    URL: { createObjectURL: () => 'blob:fixture', revokeObjectURL: () => {} },
    Worker: class {},
  };
  page.window = page;
  runInNewContext(/<script>([\s\S]*)<\/script>/.exec(scriptWorkerHtml)![1], page);
  const sent: any[] = [], self: Record<string, any> = { postMessage: (value: unknown) => sent.push(value) };
  const worker = createContext({ self, Uint8Array, TextDecoder: NodeTextDecoder, atob: (value: string) => NodeBuffer.from(value, 'base64').toString('binary') });
  runInContext(workerCode, worker);
  runInContext('activeRequest = 42', worker);
  const first = self.KazumiHost.request({ url: 'fixture' });
  self.onmessage({ data: { type: 'hostReply', requestId: 42, callId: sent[0].callId, ok: true,
    value: { content: 'xOO6ww==', headers: {}, __kazumiEncoding: 'gbk' } } });
  await expect(first).resolves.toEqual({ content: '你好', headers: {} });
  const second = self.KazumiHost.request({ url: 'fixture' });
  self.onmessage({ data: { type: 'hostReply', requestId: 42, callId: sent[1].callId, ok: true,
    value: { content: 'eA==', headers: {}, __kazumiEncoding: 'not-a-charset' } } });
  await expect(second).resolves.toEqual({content:'x',headers:{}});
  const third = self.KazumiHost.request({ url:'fixture' });
  const text = '\ufeff开头<😀\ud800';
  self.onmessage({ data:{ type:'hostReply', requestId:42, callId:sent[2].callId, ok:true, packed:true,
    value:NodeBuffer.from(JSON.stringify({nested:[text]}), 'utf8').toString('base64') } });
  await expect(third).resolves.toEqual({nested:[text]});
  const fourth = self.KazumiHost.request({ url:'fixture' });
  self.onmessage({ data:{ type:'hostReply', requestId:42, callId:sent[3].callId, ok:true, packed:true,
    value:NodeBuffer.from(JSON.stringify({content:'xOO6ww==',__kazumiEncoding:'gbk'}), 'utf8').toString('base64') } });
  await expect(fourth).resolves.toEqual({content:'你好'});
  const fifth = self.KazumiHost.request({ url:'fixture' });
  const bytes = NodeBuffer.from([0xef,0xbb,0xbf,0xe4,0xbd,0xa0,0xff]);
  self.onmessage({ data:{ type:'hostReply', requestId:42, callId:sent[4].callId, ok:true,
    value:{content:bytes.toString('base64'),headers:{},__kazumiEncoding:'unknown-charset'} } });
  await expect(fifth).resolves.toEqual({content:bytes.toString('utf8'),headers:{}});
});

it('preserves a typed-array slice when a rule sends a binary request body', async () => {
  let workerCode = '';
  const page: Record<string, any> = {
    ReactNativeWebView: { postMessage: () => {} },
    Blob: class { constructor(parts: string[]) { workerCode = parts.join(''); } },
    URL: { createObjectURL: () => 'blob:fixture', revokeObjectURL: () => {} },
    Worker: class {},
  };
  page.window = page;
  runInNewContext(/<script>([\s\S]*)<\/script>/.exec(scriptWorkerHtml)![1], page);
  const sent: any[] = [], self: Record<string, any> = { postMessage: (value: unknown) => sent.push(value) };
  const worker = createContext({ self, Uint8Array, ArrayBuffer });
  runInContext(workerCode, worker);
  runInContext('activeRequest = 42', worker);
  const bytes = new Uint8Array([9, 0, 128, 255, 10]);
  const request = self.KazumiHost.request({ url:'https://fixture.test', options:{ method:'POST', body:bytes.subarray(1, 4) } });
  expect(sent[0].args.options.body).toEqual({ __kazumiBodyBytes:'AID/' });
  self.onmessage({ data:{ type:'hostReply', requestId:42, callId:sent[0].callId, ok:true, value:{ content:'' } } });
  await request;
});

it('forwards rule storage operations through a separate host capability', async () => {
  let workerCode = '';
  const page: Record<string, any> = {
    ReactNativeWebView: {postMessage: () => {}},
    Blob: class { constructor(parts:string[]) {workerCode = parts.join('');} },
    URL: {createObjectURL:() => 'blob:fixture', revokeObjectURL:() => {}}, Worker:class {},
  };
  page.window = page;
  runInNewContext(/<script>([\s\S]*)<\/script>/.exec(scriptWorkerHtml)![1], page);
  const sent:any[] = [], self:Record<string, any> = {postMessage:(value:unknown) => sent.push(value)};
  const worker = createContext({self, Uint8Array, ArrayBuffer});
  runInContext(workerCode, worker);
  runInContext('activeRequest = 42', worker);
  const pending = self.KazumiHost.storage({action:'load'});
  expect(sent[0]).toMatchObject({type:'hostCall',requestId:42,op:'store',args:{action:'load'}});
  self.onmessage({data:{type:'hostReply',requestId:42,callId:sent[0].callId,ok:true,value:[['key','1']]}});
  await expect(pending).resolves.toEqual([['key','1']]);
});

it('forwards dynamic module loading as its own host operation', async () => {
  let workerCode = '';
  const page:Record<string, any> = {
    ReactNativeWebView:{postMessage:() => {}}, Blob:class {constructor(parts:string[]){workerCode=parts.join('');}},
    URL:{createObjectURL:() => 'blob:fixture',revokeObjectURL:() => {}}, Worker:class {},
  };
  page.window=page;
  runInNewContext(/<script>([\s\S]*)<\/script>/.exec(scriptWorkerHtml)![1],page);
  const sent:any[]=[], self:Record<string,any>={postMessage:(value:unknown)=>sent.push(value)};
  const worker=createContext({self,Uint8Array,ArrayBuffer});
  runInContext(workerCode,worker); runInContext('activeRequest = 42',worker);
  const pending=self.KazumiHost.module({specifier:'./lazy.js',parent:'https://rules.test/main.js'});
  expect(sent[0]).toMatchObject({type:'hostCall',requestId:42,op:'module',args:{specifier:'./lazy.js'}});
  self.onmessage({data:{type:'hostReply',requestId:42,callId:sent[0].callId,ok:true,value:{modules:[],root:[]}}});
  await expect(pending).resolves.toEqual({modules:[],root:[]});
});
