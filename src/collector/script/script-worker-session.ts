import { encodeBase64Bytes } from '@/utils/base64';
import { strictUtf8Bytes } from './script-utf8';

export type ScriptWorkerPort = {
  send(value: string): void;
  terminate(): void;
};
export type ScriptHostRequest = (
  operation: string,
  args: unknown,
  signal: AbortSignal,
) => Promise<unknown>;
type Pending = {
  id: number;
  script: string;
  sent: boolean;
  timer?: ReturnType<typeof setTimeout>;
  signal?: AbortSignal;
  hostControl: AbortController;
  abort?: () => void;
  resolve(value: unknown): void;
  reject(error: Error): void;
};
type HostCall = { id:number; owner:Pending; op:string; args:unknown; size:number };
const MAX_HOST_CONCURRENT = 16;
const MAX_HOST_CALLS = 1024;
const MAX_HOST_CALL_BYTES = 4 * 1024 * 1024;

/** Coordinates one WebView Worker; terminating a session rejects every call.
 * This does not itself create a WebView or establish a security boundary. */
export class ScriptWorkerSession {
  private nextId = 0;
  private ready = false;
  private closed = false;
  private lastHostCallId = 0;
  private activeId?: number;
  private readonly hostCalls = new Map<number, HostCall>();
  private hostQueue: HostCall[] = [];
  private hostActive = 0;
  private hostBytes = 0;
  private readonly pending = new Map<number, Pending>();
  constructor(
    private readonly port: ScriptWorkerPort,
    private readonly timeoutMs = 10000,
    private readonly hostRequest?: ScriptHostRequest,
  ) {}

  get isClosed() { return this.closed; }

  load(code: string, signal?: AbortSignal): Promise<unknown> {
    return this.request({ op: 'load', code }, signal);
  }
  call(method: string, args: unknown[], signal?: AbortSignal): Promise<unknown> {
    return this.request({ op: 'call', method, args }, signal);
  }
  private request(value: Record<string, unknown>, signal?: AbortSignal) {
    if (this.closed) return Promise.reject(Error('脚本执行器已关闭'));
    if (signal?.aborted) return Promise.reject(Error('脚本执行已取消'));
    const id = ++this.nextId;
    let json: string;
    try {
      json = JSON.stringify({ id, ...value })
        .replace(/</g, '\\u003c')
        .replace(/\u2028/g, '\\u2028')
        .replace(/\u2029/g, '\\u2029');
    } catch (error) {
      return Promise.reject(error);
    }
    return new Promise<unknown>((resolve, reject) => {
      const item: Pending = {
        id,
        script: `window.__kazumiWorkerRequest(${json}); true;`,
        sent: false,
        signal,
        hostControl: new AbortController(),
        resolve,
        reject,
      };
      item.abort = () => {
        if (this.pending.get(id) !== item) return;
        if (item.sent) this.close(Error('脚本执行已取消'));
        else {
          this.remove(item);
          item.reject(Error('脚本执行已取消'));
          this.pump();
        }
      };
      this.pending.set(id, item);
      signal?.addEventListener('abort', item.abort, { once: true });
      if (signal?.aborted) item.abort();
      else if (this.ready) this.pump();
      else this.armTimeout(item);
    });
  }
  private armTimeout(item: Pending) {
    if (item.timer) clearTimeout(item.timer);
    const timer = setTimeout(() => {
      if (this.pending.get(item.id) === item && item.timer === timer)
        this.close(Error('脚本执行超时'));
    }, this.timeoutMs);
    item.timer = timer;
  }
  /** The Worker executes one source call at a time. Keep the queue on this
   * side so waiting calls do not consume their execution time or cancel the
   * active call before they have actually been sent. */
  private pump() {
    if (this.closed || !this.ready || this.activeId !== undefined) return;
    const next = this.pending.values().next().value as Pending | undefined;
    if (next) this.send(next);
  }
  private send(item: Pending) {
    if (this.closed || item.sent || !this.pending.has(item.id)) return;
    item.sent = true;
    this.activeId = item.id;
    this.armTimeout(item);
    try {
      this.port.send(item.script);
    } catch {
      this.close(Error('脚本执行器连接失败'));
    }
  }
  private remove(item: Pending) {
    this.pending.delete(item.id);
    clearTimeout(item.timer);
    item.timer = undefined;
    if (this.activeId === item.id) this.activeId = undefined;
    if (item.abort) item.signal?.removeEventListener('abort', item.abort);
    item.hostControl.abort();
    for (const [callId, call] of this.hostCalls)
      if (call.owner === item) { this.hostCalls.delete(callId); this.hostBytes -= call.size; }
    this.hostQueue = this.hostQueue.filter(call => call.owner !== item);
  }
  private replyHost(callId: number, owner: Pending, ok: boolean, value: unknown) {
    if (this.closed || this.pending.get(owner.id) !== owner || !this.hostCalls.has(callId)) return;
    const call = this.hostCalls.get(callId)!;
    this.hostCalls.delete(callId);
    this.hostBytes -= call.size;
    let json: string;
    try {
      const serialize = (result: unknown) => JSON.stringify({ callId, requestId: owner.id, ok, ...(ok ? { value:result } : { error: String(result) }) })
        .replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
      json = serialize(value);
      if (json.length > 4 * 1024 * 1024 && ok) {
        // Encode the serialized value, not an individual content field: a
        // module graph or persisted snapshot can contain many nested strings.
        // JSON's own escaping preserves even isolated UTF-16 surrogates.
        const payload = JSON.stringify(value);
        if (typeof payload !== 'string') throw Error('host response invalid');
        const packed = encodeBase64Bytes(strictUtf8Bytes(payload, 3_000_000));
        json = JSON.stringify({callId, requestId:owner.id, ok:true, packed:true, value:packed});
      }
      if (json.length > 4 * 1024 * 1024) throw Error('host response too large');
    } catch {
      json = JSON.stringify({ callId, requestId: owner.id, ok: false, error: '宿主响应无法传递' });
    }
    try {
      this.port.send(`window.__kazumiWorkerReply(${json}); true;`);
    } catch {
      this.close(Error('脚本执行器连接失败'));
    }
  }
  private pumpHost() {
    while (!this.closed && this.hostActive < MAX_HOST_CONCURRENT && this.hostQueue.length) {
      const call = this.hostQueue.shift()!;
      if (this.hostCalls.get(call.id) !== call || this.pending.get(call.owner.id) !== call.owner) continue;
      this.hostActive++;
      const complete = (ok:boolean, value:unknown) => {
        this.hostActive--;
        this.replyHost(call.id, call.owner, ok, value);
        this.pumpHost();
      };
      try {
        const result = this.hostRequest!(call.op, call.args, call.owner.hostControl.signal);
        void Promise.resolve(result).then(
          value => complete(true, value),
          error => complete(false, error instanceof Error ? error.message : '宿主请求失败'),
        );
      } catch (error) {
        // Defer completion so synchronous failures cannot recursively exhaust
        // the stack when many queued requests fail in succession.
        void Promise.resolve().then(() => complete(false, error instanceof Error ? error.message : '宿主请求失败'));
      }
    }
  }
  private handleHostCall(message: Record<string, unknown>, size:number) {
    const { requestId, callId, op, args } = message;
    if (
      typeof requestId !== 'number' || !Number.isSafeInteger(requestId) ||
      typeof callId !== 'number' || !Number.isSafeInteger(callId) ||
      callId <= this.lastHostCallId || typeof op !== 'string' || !op
    ) return;
    const owner = this.pending.get(requestId);
    if (!owner || !owner.sent) return;
    this.lastHostCallId = callId;
    const accepted = Boolean(this.hostRequest) && this.hostCalls.size < MAX_HOST_CALLS &&
      this.hostBytes + size <= MAX_HOST_CALL_BYTES;
    const call:HostCall = {id:callId, owner, op, args, size:accepted ? size : 0};
    this.hostCalls.set(callId, call);
    this.hostBytes += call.size;
    if (!accepted) {
      this.replyHost(callId, owner, false, '宿主能力不可用或请求过多');
      return;
    }
    this.hostQueue.push(call);
    this.pumpHost();
  }
  receive(raw: string): void {
    if (this.closed) return;
    if (raw.length > 4 * 1024 * 1024) {
      this.close(Error('脚本响应过大'));
      return;
    }
    let message: Record<string, unknown>;
    try {
      const value: unknown = JSON.parse(raw);
      if (!value || typeof value !== 'object' || Array.isArray(value)) return;
      message = value as Record<string, unknown>;
    } catch {
      return;
    }
    if (message.type === 'ready') {
      if (this.ready) return;
      this.ready = true;
      for (const item of this.pending.values()) {
        clearTimeout(item.timer);
        item.timer = undefined;
      }
      this.pump();
      return;
    }
    if (message.type === 'fatal') {
      this.close(Error('脚本执行器异常'));
      return;
    }
    if (message.type === 'hostCall') {
      this.handleHostCall(message, raw.length);
      return;
    }
    if (
      message.type !== 'result' ||
      typeof message.id !== 'number' ||
      typeof message.ok !== 'boolean'
    )
      return;
    const item = this.pending.get(message.id);
    if (!item || !item.sent) return;
    this.remove(item);
    if (message.ok) item.resolve(message.value);
    else item.reject(Error(typeof message.error === 'string' ? message.error : '脚本执行失败'));
    this.pump();
  }
  private close(error: Error) {
    if (this.closed) return;
    this.closed = true;
    for (const item of [...this.pending.values()]) {
      this.remove(item);
      item.reject(error);
    }
    try { this.port.terminate(); } catch { /* already closed */ }
  }
  dispose() {
    this.close(Error('脚本执行器已关闭'));
  }
}
