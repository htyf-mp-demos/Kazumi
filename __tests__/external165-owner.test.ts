import { SourceExternalVideoOwner } from '@/services/source-external-video';
const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
};
test('no mounted host cannot manufacture accepted presentation', async () => {
  const o = new SourceExternalVideoOwner();
  await expect(o.open('url', 'ref')).rejects.toThrow('unavailable');
  expect(o.getSnapshot()).toBe(null);
});
test('only actual will-present acknowledgement resolves,owner survives unrelated page changes and closes on Done', async () => {
  const o = new SourceExternalVideoOwner(),
    detach = o.attach(),
    done = jest.fn();
  const opened = o.open('one', 'ref').then(done),
    id = o.getSnapshot()!.id;
  await flush();
  expect(done).not.toHaveBeenCalled();
  o.willPresent(id);
  await opened;
  expect(done).toHaveBeenCalledTimes(1);
  expect(o.getSnapshot()).toMatchObject({ uri: 'one', referer: 'ref' });
  o.close(id);
  expect(o.getSnapshot()).toBe(null);
  detach();
});
test('host lease replay does not cancel current native ownership but real last unmount does', async () => {
  const o = new SourceExternalVideoOwner();
  const first = o.attach(),
    opened = o.open('one', 'ref');
  const result = opened.catch(e => e.message);
  first();
  const second = o.attach();
  await flush();
  expect(o.getSnapshot()).not.toBe(null);
  second();
  expect(await result).toBe('External video host disposed');
  expect(o.getSnapshot()).toBe(null);
});
test('failed pre-presentation rejects pending open; later callbacks cannot mutate next native request', async () => {
  const o = new SourceExternalVideoOwner();
  o.attach();
  const first = o.open('one', 'ref'),
    result = first.catch(e => e.message),
    old = o.getSnapshot()!.id;
  o.failed(old, new Error('failed'));
  expect(await result).toBe('failed');
  const next = o.open('two', 'ref'),
    id = o.getSnapshot()!.id;
  o.willPresent(old);
  o.failed(old, new Error('late'));
  o.close(old);
  expect(o.getSnapshot()!.id).toBe(id);
  o.willPresent(id);
  await next;
});
test('a later playback error leaves actual already-presented native player owned until Done', async () => {
  const o = new SourceExternalVideoOwner();
  o.attach();
  const opened = o.open('one', 'ref'),
    id = o.getSnapshot()!.id;
  o.willPresent(id);
  await opened;
  o.failed(id, new Error('decode'));
  expect(o.getSnapshot()!.id).toBe(id);
  o.close(id);
  expect(o.getSnapshot()).toBe(null);
});
test('busy presentation rejects second request instead of accepting an unshown new player', async () => {
  const o = new SourceExternalVideoOwner();
  o.attach();
  const opened = o.open('one', 'ref');
  await expect(o.open('two', 'other')).rejects.toThrow('already');
  expect(o.getSnapshot()!.uri).toBe('one');
  o.willPresent(o.getSnapshot()!.id);
  await opened;
});
