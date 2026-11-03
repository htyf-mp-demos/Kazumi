import { RuleEngine, type SearchAllResult } from '@/collector/engine/rule-engine';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import type { PluginSearchResponse } from '@/collector/models/search-item';

const rule = (name: string) => ({ ...createEmptyPluginRule(), name });
const deferred = () => {
  let resolve!: (response: PluginSearchResponse) => void;
  const promise = new Promise<PluginSearchResponse>(done => { resolve = done; });
  return { promise, resolve };
};

it('does not publish a late result after cancellation, even for the last source', async () => {
  const engine = new RuleEngine(), gate = deferred(), controller = new AbortController();
  jest.spyOn(engine, 'search').mockReturnValue(gate.promise);
  const publish = jest.fn();
  const pending = engine.searchAll([rule('one')], 'old', publish, controller.signal);
  controller.abort(Error('cancelled search'));
  gate.resolve({ pluginName: 'one', data: [{ name: 'late', src: '/late' }] });
  await expect(pending).rejects.toThrow('cancelled search');
  expect(publish).not.toHaveBeenCalled();
});

it('keeps already published results but suppresses later sources when cancelled from a callback', async () => {
  const engine = new RuleEngine(), first = deferred(), second = deferred(), controller = new AbortController();
  jest.spyOn(engine, 'search').mockImplementation(source => source.name === 'one' ? first.promise : second.promise);
  const publish = jest.fn((_result: SearchAllResult) => controller.abort(Error('cancelled search')));
  const pending = engine.searchAll([rule('one'), rule('two')], 'word', publish, controller.signal);
  pending.catch(() => {});
  first.resolve({ pluginName: 'one', data: [{ name: 'first', src: '/first' }] });
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  second.resolve({ pluginName: 'two', data: [{ name: 'late', src: '/late' }] });
  await expect(pending).rejects.toThrow('cancelled search');
  expect(publish).toHaveBeenCalledTimes(1);
  expect(publish.mock.calls[0][0]).toMatchObject({ pluginName: 'one', status: 'success' });
});

it('rejects an already cancelled empty batch', async () => {
  const controller = new AbortController();
  controller.abort(Error('cancelled search'));
  await expect(new RuleEngine().searchAll([], 'word', undefined, controller.signal)).rejects.toThrow('cancelled search');
});

it('settles cancellation without waiting for a source that ignores its signal', async () => {
  const engine = new RuleEngine(), controller = new AbortController(), gate = deferred();
  jest.spyOn(engine, 'search').mockReturnValue(gate.promise);
  const publish = jest.fn(), pending = engine.searchAll([rule('one')], 'word', publish, controller.signal);
  controller.abort(Error('cancelled search'));
  await expect(pending).rejects.toThrow('cancelled search');
  gate.resolve({ pluginName: 'one', data: [{ name: 'late', src: '/late' }] });
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  expect(publish).not.toHaveBeenCalled();
});
