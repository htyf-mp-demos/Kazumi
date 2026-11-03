import { ScriptWorkerSession } from '@/collector/script/script-worker-session';
const { Buffer } = require('node:buffer');

function create() {
  const sent: string[] = [];
  const terminate = jest.fn();
  const session = new ScriptWorkerSession({ send: value => sent.push(value), terminate }, 1000);
  return { session, sent, terminate };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('queues loading until the WebView is ready and matches a returned value by request ID', async () => {
  const { session, sent } = create();
  const load = session.load('export default { search() { return "ok"; } }');
  expect(sent).toEqual([]);
  session.receive(JSON.stringify({ type: 'ready' }));
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain('window.__kazumiWorkerRequest');
  session.receive(JSON.stringify({ type: 'result', id: 1, ok: true, value: 42 }));
  await expect(load).resolves.toBe(42);
});

it('does not allow source code to escape the injected JavaScript argument', () => {
  const { session, sent } = create();
  session.receive(JSON.stringify({ type: 'ready' }));
  const pending = session.load('</script>\u2028\u2029');
  pending.catch(() => {});
  expect(sent[0]).not.toContain('</script>');
  expect(sent[0]).not.toContain('\u2028');
  expect(sent[0]).not.toContain('\u2029');
  session.dispose();
});

it('preserves a network response when HTML escaping would exceed the bridge limit', async () => {
  const sent:string[] = [];
  const content = '\ufeff' + '<'.repeat(700000) + '你好😀';
  const session = new ScriptWorkerSession({send:value => sent.push(value),terminate:jest.fn()}, 1000,
    async () => ({content,headers:{status:'HTTP 200'}}));
  session.receive('{"type":"ready"}');
  const pending = session.call('search', []); pending.catch(() => {});
  session.receive('{"type":"hostCall","requestId":1,"callId":1,"op":"request","args":{}}');
  for (let i=0;i<8;i++) await Promise.resolve();
  const reply = JSON.parse(sent[1].slice('window.__kazumiWorkerReply('.length, -8));
  expect(reply.ok).toBe(true);
  expect(reply.packed).toBe(true);
  expect(JSON.parse(Buffer.from(reply.value, 'base64').toString('utf8')).content).toBe(content);
  expect(sent[1].length).toBeLessThan(4 * 1024 * 1024);
  session.dispose();
});

it('preserves large module graphs and rule storage when escaping expands them', async () => {
  for (const op of ['module', 'store']) {
  const sent:string[] = [];
  const session = new ScriptWorkerSession({send:value => sent.push(value),terminate:jest.fn()}, 1000,
    async () => ({nested:[{content:'<'.repeat(700000) + '\ud800'}]}));
  session.receive('{"type":"ready"}');
  const pending = session.call('search', []); pending.catch(() => {});
  session.receive(JSON.stringify({type:'hostCall',requestId:1,callId:1,op,args:{}}));
  for (let i=0;i<8;i++) await Promise.resolve();
  const reply = JSON.parse(sent[1].slice('window.__kazumiWorkerReply('.length, -8));
  expect(reply.ok).toBe(true);
  expect(reply.packed).toBe(true);
  expect(JSON.parse(Buffer.from(reply.value, 'base64').toString('utf8')).nested[0].content).toBe('<'.repeat(700000) + '\ud800');
  session.dispose();
  }
});

it('does not bypass the response size limit', async () => {
  for (const content of ['<'.repeat(3_000_001)]) {
    const sent:string[] = [];
    const session = new ScriptWorkerSession({send:value => sent.push(value),terminate:jest.fn()}, 1000,
      async () => ({content}));
    session.receive('{"type":"ready"}');
    const pending = session.call('search', []); pending.catch(() => {});
    session.receive('{"type":"hostCall","requestId":1,"callId":1,"op":"request","args":{}}');
    for (let i=0;i<8;i++) await Promise.resolve();
    expect(sent[1]).toContain('宿主响应无法传递');
    session.dispose();
  }
});

it('cancelling one request terminates the worker and rejects all outstanding requests', async () => {
  const { session, terminate } = create(), controller = new AbortController();
  session.receive(JSON.stringify({ type: 'ready' }));
  const first = session.load('export default {}', controller.signal);
  const second = session.call('search', []);
  first.catch(() => {}); second.catch(() => {});
  controller.abort();
  await expect(first).rejects.toThrow();
  await expect(second).rejects.toThrow();
  expect(terminate).toHaveBeenCalledTimes(1);
  session.receive(JSON.stringify({ type: 'result', id: 1, ok: true, value: 'late' }));
  await expect(session.call('search', [])).rejects.toThrow();
});

it('starts each execution timeout only when its preceding call completes', async () => {
  const { session, sent, terminate } = create();
  session.receive('{"type":"ready"}');
  const first = session.call('search', []);
  jest.advanceTimersByTime(900);
  const second = session.call('detail', []);
  expect(sent).toHaveLength(1);
  jest.advanceTimersByTime(50);
  session.receive('{"type":"result","id":1,"ok":true,"value":"first"}');
  await expect(first).resolves.toBe('first');
  expect(sent).toHaveLength(2);
  jest.advanceTimersByTime(900);
  expect(terminate).not.toHaveBeenCalled();
  session.receive('{"type":"result","id":2,"ok":true,"value":"second"}');
  await expect(second).resolves.toBe('second');
  session.dispose();
});

it('cancelling a queued call leaves the active call and later work intact', async () => {
  const { session, sent, terminate } = create(), controller = new AbortController();
  session.receive('{"type":"ready"}');
  const first = session.call('search', []);
  first.catch(() => {});
  const second = session.call('detail', [], controller.signal);
  const rejected = expect(second).rejects.toThrow(/取消/);
  controller.abort();
  await rejected;
  expect(terminate).not.toHaveBeenCalled();
  expect(sent).toHaveLength(1);
  session.receive('{"type":"result","id":1,"ok":true,"value":"first"}');
  await expect(first).resolves.toBe('first');
  const third = session.call('play', []);
  expect(sent).toHaveLength(2);
  session.receive('{"type":"result","id":3,"ok":true,"value":"third"}');
  await expect(third).resolves.toBe('third');
  session.dispose();
});

it('can cancel a waiting call before the Worker is ready without losing the load', async () => {
  const { session, sent, terminate } = create(), controller = new AbortController();
  const load = session.load('export default {}');
  const waiting = session.call('search', [], controller.signal);
  const rejected = expect(waiting).rejects.toThrow(/取消/);
  controller.abort();
  await rejected;
  expect(terminate).not.toHaveBeenCalled();
  expect(sent).toHaveLength(0);
  session.receive('{"type":"ready"}');
  expect(sent).toHaveLength(1);
  session.receive('{"type":"result","id":1,"ok":true,"value":null}');
  await expect(load).resolves.toBeNull();
  jest.advanceTimersByTime(1000);
  expect(terminate).not.toHaveBeenCalled();
  session.dispose();
});

it('terminates a stalled worker on timeout, including before the page becomes ready', async () => {
  const { session, terminate } = create();
  const pending = session.load('export default {}');
  pending.catch(() => {});
  jest.advanceTimersByTime(1000);
  await expect(pending).rejects.toThrow(/超时/);
  expect(terminate).toHaveBeenCalledTimes(1);
});

it('terminates a stalled active call and rejects calls still waiting behind it', async () => {
  const { session, sent, terminate } = create();
  session.receive('{"type":"ready"}');
  const first = session.call('search', []);
  const second = session.call('detail', []);
  const firstRejected = expect(first).rejects.toThrow(/超时/);
  const secondRejected = expect(second).rejects.toThrow(/超时/);
  expect(sent).toHaveLength(1);
  jest.advanceTimersByTime(1000);
  await Promise.all([firstRejected, secondRejected]);
  expect(terminate).toHaveBeenCalledTimes(1);
});

it('returns a script error to its own request without resolving another request', async () => {
  const { session } = create();
  session.receive(JSON.stringify({ type: 'ready' }));
  const first = session.call('search', []), second = session.call('detail', []);
  first.catch(() => {});
  session.receive(JSON.stringify({ type: 'result', id: 1, ok: false, error: 'script error' }));
  session.receive(JSON.stringify({ type: 'result', id: 2, ok: true, value: { ok: true } }));
  await expect(first).rejects.toThrow('script error');
  await expect(second).resolves.toEqual({ ok: true });
  session.dispose();
});

it('ignores a stale timeout after its request has completed', async () => {
  const clock = jest.spyOn(globalThis, 'setTimeout');
  const { session, terminate } = create();
  session.receive(JSON.stringify({ type: 'ready' }));
  const first = session.call('search', []);
  const oldTimer = clock.mock.calls[0][0] as () => void;
  session.receive(JSON.stringify({ type: 'result', id: 1, ok: true, value: 'first' }));
  await expect(first).resolves.toBe('first');
  const second = session.call('detail', []);
  second.catch(() => {});
  oldTimer();
  expect(terminate).not.toHaveBeenCalled();
  session.receive(JSON.stringify({ type: 'result', id: 2, ok: true, value: 'second' }));
  await expect(second).resolves.toBe('second');
  session.dispose();
  clock.mockRestore();
});

it('ignores a late abort callback after its request has completed', async () => {
  const { session, terminate } = create(), controller = new AbortController();
  const listen = jest.spyOn(controller.signal, 'addEventListener');
  session.receive(JSON.stringify({ type: 'ready' }));
  const first = session.call('search', [], controller.signal);
  const oldAbort = listen.mock.calls[0][1] as () => void;
  session.receive(JSON.stringify({ type: 'result', id: 1, ok: true, value: 'first' }));
  await expect(first).resolves.toBe('first');
  const second = session.call('detail', []);
  second.catch(() => {});
  oldAbort();
  expect(terminate).not.toHaveBeenCalled();
  session.receive(JSON.stringify({ type: 'result', id: 2, ok: true, value: 'second' }));
  await expect(second).resolves.toBe('second');
  session.dispose();
  listen.mockRestore();
});

it('routes an asynchronous host request to its owning call and returns the result', async () => {
  const sent: string[] = [], handler = jest.fn(async (_op, _args, _signal) => ({ content: 'fixture' }));
  const session = new ScriptWorkerSession({ send: value => sent.push(value), terminate: jest.fn() }, 1000, handler);
  session.receive('{"type":"ready"}');
  const pending = session.call('search', ['测试']);
  session.receive(JSON.stringify({ type: 'hostCall', requestId: 1, callId: 9, op: 'request', args: { url: 'https://fixture.test' } }));
  for (let i = 0; i < 5; i++) await Promise.resolve();
  expect(handler).toHaveBeenCalledWith('request', { url: 'https://fixture.test' }, expect.any(AbortSignal));
  expect(sent[1]).toContain('__kazumiWorkerReply');
  expect(sent[1]).toContain('fixture');
  session.receive('{"type":"result","id":1,"ok":true,"value":"done"}');
  await expect(pending).resolves.toBe('done');
  session.dispose();
});

it('aborts a host request with its owning call and ignores a late response', async () => {
  const sent: string[] = [];
  let finish!: (value: unknown) => void, hostSignal!: AbortSignal;
  const handler = jest.fn((_op, _args, signal: AbortSignal) => {
    hostSignal = signal;
    return new Promise<unknown>(resolve => { finish = resolve; });
  });
  const session = new ScriptWorkerSession({ send: value => sent.push(value), terminate: jest.fn() }, 1000, handler);
  session.receive('{"type":"ready"}');
  const pending = session.call('search', []);
  session.receive('{"type":"hostCall","requestId":1,"callId":7,"op":"request","args":{}}');
  expect(handler).toHaveBeenCalledTimes(1);
  session.receive('{"type":"result","id":1,"ok":true,"value":"done"}');
  await expect(pending).resolves.toBe('done');
  expect(hostSignal.aborted).toBe(true);
  finish({ content: 'late' });
  for (let i = 0; i < 5; i++) await Promise.resolve();
  expect(sent).toHaveLength(1);
  session.dispose();
});

it('does not dispatch host calls for unknown requests or duplicate IDs', async () => {
  const sent: string[] = [], handler = jest.fn(() => new Promise(() => {}));
  const session = new ScriptWorkerSession({ send: value => sent.push(value), terminate: jest.fn() }, 1000, handler);
  session.receive('{"type":"ready"}');
  const pending = session.call('search', []);
  pending.catch(() => {});
  const call = '{"type":"hostCall","requestId":1,"callId":3,"op":"request","args":{}}';
  session.receive('{"type":"hostCall","requestId":99,"callId":2,"op":"request","args":{}}');
  session.receive(call);
  session.receive(call);
  expect(handler).toHaveBeenCalledTimes(1);
  session.dispose();
  await expect(pending).rejects.toThrow();
});

it('keeps concurrent host responses matched when they complete in reverse order', async () => {
  const sent: string[] = [], finish = new Map<string, (value: unknown) => void>();
  const handler = jest.fn((_op: string, args: unknown) => new Promise(resolve => {
    finish.set(String((args as { key: string }).key), resolve);
  }));
  const session = new ScriptWorkerSession({ send: value => sent.push(value), terminate: jest.fn() }, 1000, handler);
  session.receive('{"type":"ready"}');
  const pending = session.call('search', []);
  session.receive('{"type":"hostCall","requestId":1,"callId":1,"op":"request","args":{"key":"a"}}');
  session.receive('{"type":"hostCall","requestId":1,"callId":2,"op":"request","args":{"key":"b"}}');
  finish.get('b')!('second');
  for (let i = 0; i < 5; i++) await Promise.resolve();
  finish.get('a')!('first');
  for (let i = 0; i < 5; i++) await Promise.resolve();
  const decode = (script: string) => JSON.parse(script.slice(script.indexOf('(') + 1, script.lastIndexOf(');')));
  expect(sent.slice(1).map(decode)).toEqual([
    { requestId: 1, callId: 2, ok: true, value: 'second' },
    { requestId: 1, callId: 1, ok: true, value: 'first' },
  ]);
  session.receive('{"type":"result","id":1,"ok":true,"value":"done"}');
  await expect(pending).resolves.toBe('done');
  session.dispose();
});

it('returns a failure when no host capability has been supplied', async () => {
  const { session, sent } = create();
  session.receive('{"type":"ready"}');
  const pending = session.call('search', []);
  session.receive('{"type":"hostCall","requestId":1,"callId":1,"op":"request","args":{}}');
  expect(sent[1]).toContain('"ok":false');
  session.receive('{"type":"result","id":1,"ok":false,"error":"not available"}');
  await expect(pending).rejects.toThrow('not available');
  session.dispose();
});

it('limits simultaneous host requests and cancels them when the session closes', async () => {
  const signals: AbortSignal[] = [], sent: string[] = [];
  const handler = jest.fn((_op: string, _args: unknown, signal: AbortSignal) => {
    signals.push(signal);
    return new Promise(() => {});
  });
  const session = new ScriptWorkerSession({ send: value => sent.push(value), terminate: jest.fn() }, 1000, handler);
  session.receive('{"type":"ready"}');
  const pending = session.call('search', []);
  pending.catch(() => {});
  for (let id = 1; id <= 17; id++)
    session.receive(JSON.stringify({ type: 'hostCall', requestId: 1, callId: id, op: 'request', args: {} }));
  expect(handler).toHaveBeenCalledTimes(16);
  expect(sent).toHaveLength(1); // the seventeenth waits for a slot
  session.dispose();
  await expect(pending).rejects.toThrow();
  expect(signals.every(signal => signal.aborted)).toBe(true);
});

it('queues excess requests and matches all responses to their original call IDs', async () => {
  const sent:string[] = [], finish = new Map<number,(v:unknown)=>void>();
  let active=0, maxActive=0;
  const handler=jest.fn((_op:string,args:unknown) => new Promise(resolve => {
    const id=(args as {id:number}).id;
    active++; maxActive=Math.max(maxActive,active);
    finish.set(id,value => {active--; resolve(value);});
  }));
  const session=new ScriptWorkerSession({send:value => sent.push(value),terminate:jest.fn()},1000,handler);
  session.receive('{"type":"ready"}');
  const pending=session.call('detail',[]); pending.catch(() => {});
  for(let id=1;id<=36;id++) session.receive(JSON.stringify({type:'hostCall',requestId:1,callId:id,op:'request',args:{id}}));
  expect(handler).toHaveBeenCalledTimes(16);
  expect(sent).toHaveLength(1);
  for(let id=1;id<=36;id++) {
    expect(finish.has(id)).toBe(true);
    finish.get(id)!({content:`page-${id}`});
    for(let i=0;i<4;i++) await Promise.resolve();
  }
  expect(maxActive).toBe(16);
  const replies=sent.slice(1).map(script => JSON.parse(script.slice(script.indexOf('(')+1,script.lastIndexOf(');'))));
  expect(replies).toHaveLength(36);
  for(let id=1;id<=36;id++) expect(replies).toContainEqual({requestId:1,callId:id,ok:true,value:{content:`page-${id}`}});
  session.receive('{"type":"result","id":1,"ok":true,"value":"done"}');
  await expect(pending).resolves.toBe('done');
  session.dispose();
});

it('discards queued host calls when their source call ends and ignores late completions', async () => {
  const sent:string[] = [], finish:Array<(v:unknown)=>void> = [], signals:AbortSignal[] = [];
  const handler=jest.fn((_op:string,_args:unknown,signal:AbortSignal) => new Promise(resolve => {signals.push(signal);finish.push(resolve);}));
  const session=new ScriptWorkerSession({send:value => sent.push(value),terminate:jest.fn()},1000,handler);
  session.receive('{"type":"ready"}');
  const pending=session.call('detail',[]);
  for(let id=1;id<=40;id++) session.receive(JSON.stringify({type:'hostCall',requestId:1,callId:id,op:'request',args:{id}}));
  expect(handler).toHaveBeenCalledTimes(16);
  session.receive('{"type":"result","id":1,"ok":true,"value":"done"}');
  await expect(pending).resolves.toBe('done');
  finish.forEach(resolve => resolve('late'));
  for(let i=0;i<5;i++) await Promise.resolve();
  expect(signals.every(signal => signal.aborted)).toBe(true);
  expect(handler).toHaveBeenCalledTimes(16);
  expect(sent).toHaveLength(1);
  session.dispose();
});

it('waits for cancelled in-flight host work before starting calls from the next source operation', async () => {
  const finish:Array<(value:unknown)=>void> = [], seen:number[] = [];
  const session=new ScriptWorkerSession({send:jest.fn(),terminate:jest.fn()},1000,
    (_op,args) => new Promise(resolve => {seen.push((args as {id:number}).id); finish.push(resolve);}));
  session.receive('{"type":"ready"}');
  const first=session.call('detail',[]);
  for(let id=1;id<=16;id++) session.receive(JSON.stringify({type:'hostCall',requestId:1,callId:id,op:'request',args:{id}}));
  session.receive('{"type":"result","id":1,"ok":true,"value":"first"}');
  await first;
  const second=session.call('search',[]);
  session.receive('{"type":"hostCall","requestId":2,"callId":17,"op":"request","args":{"id":17}}');
  expect(seen).not.toContain(17);
  finish[0]('late');
  for(let i=0;i<4;i++) await Promise.resolve();
  expect(seen).toContain(17);
  finish.at(-1)!('new');
  for(let i=0;i<4;i++) await Promise.resolve();
  session.receive('{"type":"result","id":2,"ok":true,"value":"second"}');
  await expect(second).resolves.toBe('second');
  session.dispose();
});

it('bounds the pending host request queue and rejects only overflow', async () => {
  const sent:string[] = [], handler=jest.fn(() => new Promise(() => {}));
  const session=new ScriptWorkerSession({send:value => sent.push(value),terminate:jest.fn()},1000,handler);
  session.receive('{"type":"ready"}');
  const pending=session.call('detail',[]); pending.catch(() => {});
  for(let id=1;id<=1025;id++) session.receive(JSON.stringify({type:'hostCall',requestId:1,callId:id,op:'request',args:{id}}));
  expect(handler).toHaveBeenCalledTimes(16);
  expect(sent).toHaveLength(2);
  expect(sent[1]).toContain('"callId":1025');
  expect(sent[1]).toContain('"ok":false');
  session.dispose();
  await expect(pending).rejects.toThrow();
});
