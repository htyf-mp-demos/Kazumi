import { ScriptSessionPool } from '@/collector/script/script-session-pool';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
function handle() {
  let closed = false;
  return { get closed() { return closed; }, dispose: jest.fn(() => { closed = true; }) };
}

it('reuses the same live session for one rule and recreates a closed session', async () => {
  const first = handle(), second = handle();
  const start = jest.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second);
  const pool = new ScriptSessionPool(start, 2);
  expect(await pool.run('one', async value => value)).toBe(first);
  expect(await pool.run('one', async value => value)).toBe(first);
  expect(start).toHaveBeenCalledTimes(1);
  first.dispose();
  expect(await pool.run('one', async value => value)).toBe(second);
  expect(start).toHaveBeenCalledTimes(2);
  pool.dispose();
  expect(second.dispose).toHaveBeenCalledTimes(1);
});

it('does not cancel shared initialization when only one waiter aborts', async () => {
  const pending = deferred<ReturnType<typeof handle>>(), control = new AbortController();
  const start = jest.fn((_key: string, _signal: AbortSignal) => pending.promise), pool = new ScriptSessionPool(start, 1);
  const first = pool.run('one', async () => 'first', control.signal);
  const second = pool.run('one', async () => 'second');
  const rejection = expect(first).rejects.toBe('cancelled');
  control.abort('cancelled');
  await rejection;
  expect(start.mock.calls[0][1].aborted).toBe(false);
  const active = handle(); pending.resolve(active);
  await expect(second).resolves.toBe('second');
  expect(start).toHaveBeenCalledTimes(1);
  pool.dispose();
});

it('cancels abandoned initialization and disposes an instance that arrives late', async () => {
  const pending = deferred<ReturnType<typeof handle>>(), control = new AbortController();
  const start = jest.fn((_key: string, _signal: AbortSignal) => pending.promise), pool = new ScriptSessionPool(start, 1);
  const first = pool.run('one', async () => 'unused', control.signal);
  await Promise.resolve();
  const rejection = expect(first).rejects.toBe('cancelled');
  control.abort('cancelled');
  await rejection;
  expect(start.mock.calls[0][1].aborted).toBe(true);
  const late = handle(); pending.resolve(late);
  await Promise.resolve(); await Promise.resolve();
  expect(late.dispose).toHaveBeenCalledTimes(1);
  pool.dispose();
});

it('waits for capacity while another rule is busy, then evicts its idle session', async () => {
  const first = handle(), second = handle(), work = deferred<void>();
  const start = jest.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second);
  const pool = new ScriptSessionPool(start, 1);
  const running = pool.run('one', () => work.promise);
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  const next = pool.run('two', async value => value);
  await Promise.resolve();
  expect(start).toHaveBeenCalledTimes(1);
  work.resolve(); await running;
  await expect(next).resolves.toBe(second);
  expect(first.dispose).toHaveBeenCalledTimes(1);
  pool.dispose();
});

it('does not evict a reserved idle session until its reservation is released', async () => {
  const first = handle(), second = handle();
  const start = jest.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second);
  const pool = new ScriptSessionPool(start, 1), release = pool.retain('one');
  expect(await pool.run('one', async value => value)).toBe(first);
  const next = pool.run('two', async value => value);
  await Promise.resolve(); await Promise.resolve();
  expect(start).toHaveBeenCalledTimes(1);
  release(); release();
  await expect(next).resolves.toBe(second);
  expect(first.dispose).toHaveBeenCalledTimes(1);
  pool.dispose();
});

it('rejects a queued acquisition on cancellation or pool disposal', async () => {
  const first = handle(), work = deferred<void>(), started = deferred<void>(), control = new AbortController();
  const pool = new ScriptSessionPool(jest.fn(async () => first), 1);
  const running = pool.run('one', () => { started.resolve(); return work.promise; });
  await started.promise;
  const cancelled = pool.run('two', async () => 1, control.signal);
  const waiting = pool.run('three', async () => 2);
  const cancelledResult = expect(cancelled).rejects.toBe('cancelled');
  const waitingResult = expect(waiting).rejects.toThrow(/关闭/);
  control.abort('cancelled');
  pool.dispose();
  await cancelledResult; await waitingResult;
  expect(first.dispose).toHaveBeenCalledTimes(1);
  work.resolve(); await running;
});
