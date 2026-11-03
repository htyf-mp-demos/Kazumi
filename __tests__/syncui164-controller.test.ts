import {
  SourceSyncplayUiController,
  type SourceSyncplayTransport,
  type SourceSyncplayConnection,
} from '@/services/source-syncplay-ui-controller';
import { useSettingsStore } from '@/stores/settings-store';
import { showSourceToast } from '@/services/source-toast';
jest.mock('@/services/source-toast', () => ({ showSourceToast: jest.fn() }));
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
};
const connection = (): SourceSyncplayConnection => ({
  disconnect: jest.fn(async () => {}),
  sendChatMessage: jest.fn(async () => {}),
});
const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
};
beforeEach(() => {
  jest.clearAllMocks();
  useSettingsStore.getState().reset();
});
test('production attempt exposes connecting then genuine unavailable failure, never a connected room', async () => {
  const c = new SourceSyncplayUiController(),
    observed: unknown[] = [];
  c.subscribe(() => observed.push(c.getSnapshot()));
  await c.createRoom('12345678', 'Bacada');
  expect(observed).toContainEqual({ hasSession: true, room: '', rtt: 0 });
  expect(c.getSnapshot()).toEqual({ hasSession: false, room: '', rtt: 0 });
  expect(showSourceToast).toHaveBeenLastCalledWith({
    message: 'SyncPlay: 连接失败 宿主尚未开放 Syncplay TCP / STARTTLS 传输',
    duration: 5000,
  });
  await expect(c.sendChatMessage('hello')).rejects.toThrow('unavailable');
});
test('invalid endpoint does not call transport and retains raw address in source toast', async () => {
  useSettingsStore.getState().set('syncPlayEndPoint', ' BAD ');
  const transport = jest.fn();
  const c = new SourceSyncplayUiController(transport);
  await c.createRoom('123456', 'Name');
  expect(transport).not.toHaveBeenCalled();
  expect(showSourceToast).toHaveBeenCalledWith({
    message: 'SyncPlay: 服务器地址不合法  BAD ',
  });
});
test('only parsed official addresses request TLS; endpoint snapshot and room/name reach real boundary', async () => {
  useSettingsStore.getState().set('syncPlayEndPoint', ' SYNCPLAY.PL:+8996 ');
  const conn = connection(),
    transport = jest.fn(async () => conn),
    c = new SourceSyncplayUiController(transport);
  await c.createRoom('00123456', 'Name');
  expect(transport.mock.calls[0]).toEqual([
    expect.objectContaining({
      host: 'SYNCPLAY.PL',
      port: 8996,
      tls: true,
      room: '00123456',
      username: 'Name',
    }),
  ]);
  await c.sendChatMessage('hello');
  expect(conn.sendChatMessage).toHaveBeenCalledWith('hello');
  await c.dispose();
  expect(conn.disconnect).toHaveBeenCalledTimes(1);
});
test('cancel clears synchronously and a late successful transport is disconnected instead of reviving room', async () => {
  const pending = deferred<SourceSyncplayConnection>(),
    transport = jest.fn<
      ReturnType<SourceSyncplayTransport>,
      Parameters<SourceSyncplayTransport>
    >(() => pending.promise),
    c = new SourceSyncplayUiController(transport),
    conn = connection();
  const work = c.createRoom('123456', 'Name');
  await flush();
  expect(c.getSnapshot().hasSession).toBe(true);
  const opts = transport.mock.calls[0][0];
  await c.exitRoom();
  expect(opts.signal.aborted).toBe(true);
  expect(c.getSnapshot().room).toBe('');
  opts.onRtt(99);
  pending.resolve(conn);
  await work;
  expect(conn.disconnect).toHaveBeenCalledTimes(1);
  expect(c.getSnapshot()).toEqual({ hasSession: false, room: '', rtt: 0 });
  expect(showSourceToast).not.toHaveBeenCalled();
});
test('late rejected attempt cannot erase newer room or show obsolete failure', async () => {
  const first = deferred<SourceSyncplayConnection>(),
    conn = connection(),
    transport = jest
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(conn),
    c = new SourceSyncplayUiController(transport);
  const old = c.createRoom('111111', 'First');
  await flush();
  await c.createRoom('222222', 'Second');
  first.reject(new Error('obsolete'));
  await old;
  expect(c.getSnapshot().room).toBe('222222');
  expect(showSourceToast).not.toHaveBeenCalled();
  transport.mock.calls[0][0].onRtt(80);
  expect(c.getSnapshot().rtt).toBe(0);
  transport.mock.calls[1][0].onRtt(21);
  expect(c.getSnapshot().rtt).toBe(21);
});
test('replacement waits for previous disconnect and exit during await prevents subsequent connect', async () => {
  const gate = deferred<void>(),
    conn = connection();
  conn.disconnect = jest.fn(() => gate.promise);
  const transport = jest.fn(async () => conn),
    c = new SourceSyncplayUiController(transport);
  await c.createRoom('111111', 'First');
  const replacement = c.createRoom('222222', 'Second');
  expect(c.getSnapshot().hasSession).toBe(false);
  await c.exitRoom();
  gate.resolve();
  await replacement;
  expect(transport).toHaveBeenCalledTimes(1);
});
test('dispose rejects stale callbacks and all future attempts', async () => {
  const pending = deferred<SourceSyncplayConnection>(),
    transport = jest.fn(() => pending.promise),
    c = new SourceSyncplayUiController(transport);
  const work = c.createRoom('123456', 'Name');
  await flush();
  await c.dispose();
  pending.reject(new Error('late'));
  await work;
  await c.createRoom('222222', 'Name');
  expect(c.isDisposed).toBe(true);
  expect(transport).toHaveBeenCalledTimes(1);
  expect(showSourceToast).not.toHaveBeenCalled();
});
