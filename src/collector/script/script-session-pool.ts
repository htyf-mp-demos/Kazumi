import { abortableRequest } from '../http/abortable-request';

export type ScriptPoolHandle = { readonly closed: boolean; dispose(): void };
type Entry<T extends ScriptPoolHandle> = {
  key: string;
  control: AbortController;
  ready: Promise<T>;
  handle?: T;
  users: number;
  used: number;
  removed: boolean;
};

/** Bounded, rule-keyed Worker ownership. Tasks must pass their own signal to
 * the underlying session so cancellation can stop the active Worker call. */
export class ScriptSessionPool<T extends ScriptPoolHandle> {
  private readonly entries = new Map<string, Entry<T>>();
  private readonly reservations = new Map<string, number>();
  private readonly waiters = new Set<() => void>();
  private clock = 0;
  private closed = false;

  constructor(
    private readonly start: (key: string, signal: AbortSignal) => Promise<T>,
    private readonly capacity = 4,
  ) {
    if (!Number.isSafeInteger(capacity) || capacity < 1) throw Error('无效的脚本会话上限');
  }

  private wake() {
    for (const waiter of [...this.waiters]) waiter();
  }
  /** Reserve an existing rule while its work waits outside the Worker. */
  retain(key: string): () => void {
    if (this.closed) throw Error('脚本会话池已关闭');
    this.reservations.set(key, (this.reservations.get(key) ?? 0) + 1);
    let retained = true;
    return () => {
      if (!retained) return;
      retained = false;
      const count = this.reservations.get(key) ?? 0;
      if (count <= 1) this.reservations.delete(key);
      else this.reservations.set(key, count - 1);
      this.wake();
    };
  }
  private discard(entry: Entry<T>) {
    if (entry.removed) return;
    entry.removed = true;
    if (this.entries.get(entry.key) === entry) this.entries.delete(entry.key);
    entry.control.abort();
    entry.handle?.dispose();
    this.wake();
  }
  private create(key: string) {
    const entry: Entry<T> = {
      key, control: new AbortController(), ready: undefined as unknown as Promise<T>,
      users: 0, used: ++this.clock, removed: false,
    };
    this.entries.set(key, entry);
    const source = Promise.resolve().then(() => this.start(key, entry.control.signal)).then(handle => {
      // A late host must be removed even if its creator ignored cancellation.
      if (entry.removed) handle.dispose();
      else entry.handle = handle;
      return handle;
    });
    entry.ready = abortableRequest(() => source, entry.control.signal).then(
      handle => handle,
      error => { this.discard(entry); throw error; },
    );
    return entry;
  }
  private async wait(signal?: AbortSignal) {
    if (this.closed) throw Error('脚本会话池已关闭');
    if (signal?.aborted) throw signal.reason ?? Error('脚本执行已取消');
    await new Promise<void>((resolve, reject) => {
      const cleanup = () => { this.waiters.delete(done); signal?.removeEventListener('abort', cancel); };
      const done = () => { cleanup(); resolve(); };
      const cancel = () => { cleanup(); reject(signal?.reason ?? Error('脚本执行已取消')); };
      this.waiters.add(done);
      signal?.addEventListener('abort', cancel, { once: true });
      if (signal?.aborted) cancel();
    });
  }
  async run<R>(key: string, task: (handle: T) => Promise<R>, signal?: AbortSignal): Promise<R> {
    let entry: Entry<T>;
    for (;;) {
      if (this.closed) throw Error('脚本会话池已关闭');
      if (signal?.aborted) throw signal.reason ?? Error('脚本执行已取消');
      const existing = this.entries.get(key);
      if (existing?.handle?.closed) this.discard(existing);
      const current = this.entries.get(key);
      if (current) { entry = current; break; }
      if (this.entries.size >= this.capacity) {
        const idle = [...this.entries.values()].filter(value => !value.users && !this.reservations.has(value.key))
          .sort((a, b) => a.used - b.used)[0];
        if (idle) this.discard(idle);
        else { await this.wait(signal); continue; }
      }
      entry = this.create(key);
      break;
    }
    entry.users++;
    try {
      const active = signal
        ? await abortableRequest(() => entry.ready, signal)
        : await entry.ready;
      if (this.closed) throw Error('脚本会话池已关闭');
      if (signal?.aborted) throw signal.reason ?? Error('脚本执行已取消');
      return await task(active);
    } finally {
      entry.users--;
      entry.used = ++this.clock;
      if (!entry.users && (!entry.handle || entry.handle.closed)) this.discard(entry);
      this.wake();
    }
  }
  dispose() {
    if (this.closed) return;
    this.closed = true;
    for (const entry of [...this.entries.values()]) this.discard(entry);
    this.reservations.clear();
    this.wake();
  }
}
