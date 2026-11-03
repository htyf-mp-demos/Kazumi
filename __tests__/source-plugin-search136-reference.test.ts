import sourceCases from '../test-support/source-search136/cases.json';
import sourceResults from '../test-support/source-search136/results.json';
import {
  SourceSearchSession,
  type SourceSearchGroup,
} from '@/services/source-search';
import { SourcePluginValidityTracker } from '@/services/source-plugin-validity';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import type { PluginSearchResponse } from '@/collector/models/search-item';
import {
  CaptchaRequiredError,
  NoResultError,
  SearchError,
} from '@/collector/models/errors';

type Action = {
  op: string;
  id?: string;
  name?: string;
  keyword?: string;
  data?: { name: string; src: string }[];
  kind?: string;
  html?: string;
  names?: string[];
};
type Scenario = { id: string; names: string[]; actions: Action[] };
const expected = new Map(sourceResults.map(c => [c.id, c.snapshots]));
const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

it.each([
  [new CaptchaRequiredError('r'), 'captcha'],
  [new NoResultError('r'), 'noResult'],
  [new SearchError('r'), 'error'],
  [new Error('network failed'), 'error'],
])('publishes %s even if the error reporter fails', async (error, status) => {
  const publish = jest.fn();
  const session = new SourceSearchSession(
    async () => { throw error; }, publish, new SourcePluginValidityTracker(),
    () => { throw Error('logger unavailable'); },
  );
  try {
    await session.query({ ...createEmptyPluginRule(), name: 'r' }, '番剧');
    expect(publish.mock.lastCall?.[0]).toMatchObject({ pluginName: 'r', status });
  } finally {
    session.dispose();
  }
});

it.each(sourceCases as Scenario[])(
  'matches actual unchanged Source service, validity tracker and sessions: $id',
  async c => {
    let names = [...c.names],
      seed = '';
    const validity = new SourcePluginValidityTracker();
    const logs: { message: string; level: string }[] = [];
    const state = new Map<
      string,
      | SourceSearchGroup
      | { status: 'pending'; keyword: string; pluginName: string }
    >();
    const requests = new Map<
      string,
      {
        keyword: string;
        signal: AbortSignal;
        resolve: (v: PluginSearchResponse) => void;
        reject: (e: unknown) => void;
      }
    >();
    const session = new SourceSearchSession(
      (rule, keyword, signal) =>
        new Promise((resolve, reject) => {
          requests.set(`${seed}:${rule.name}`, {
            keyword,
            signal,
            resolve,
            reject,
          });
        }),
      group => state.set(group.pluginName, group),
      validity,
      (message, level) => logs.push({ message, level }),
    );
    const rule = (name: string) => ({ ...createEmptyPluginRule(), name });
    const harvest: boolean[] = [],
      snapshots: unknown[] = [];
    for (const a of c.actions) {
      switch (a.op) {
        case 'start':
          seed = a.id!;
          if (names.includes(a.name!))
            void session.query(rule(a.name!), a.keyword!);
          break;
        case 'all':
          seed = a.id!;
          state.clear();
          void session.queryAll(names.map(rule), a.keyword!);
          break;
        case 'resolve':
          requests
            .get(a.id!)!
            .resolve({ pluginName: a.id!.split(':').at(-1)!, data: a.data! });
          break;
        case 'reject':
          requests
            .get(a.id!)!
            .reject(
              a.kind === 'captcha'
                ? new CaptchaRequiredError(a.name!)
                : a.kind === 'noResult'
                  ? new NoResultError(a.name!)
                  : a.kind === 'searchError'
                    ? new SearchError(a.name!)
                    : Error('fixture'),
            );
          break;
        case 'harvest':
          harvest.push(
            names.includes(a.name!)
              ? session.applyHarvested(
                  rule(a.name!),
                  'word',
                  a.html === 'bad'
                    ? null
                    : { pluginName: a.name!, data: JSON.parse(a.html!) },
                )
              : false,
          );
          break;
        case 'rules':
          names = a.names!;
          break;
        case 'cancel':
          session.dispose();
          break;
      }
      await flush();
      snapshots.push({
        logs: [...logs],
        groups: names.map(name => {
          const group = state.get(name);
          return {
            name,
            status: group?.status ?? 'pending',
            data:
              group && 'response' in group ? (group.response?.data ?? []) : [],
            valid: validity.isSearchValid(name),
          };
        }),
        requests: Object.fromEntries(
          [...requests].map(([id, v]) => [
            id,
            { keyword: v.keyword, cancelled: v.signal.aborted },
          ]),
        ),
        harvest: [...harvest],
      });
    }
    expect(snapshots).toEqual(expected.get(c.id));
    session.dispose();
  },
);

it('shares a service cancellation signal across replacement queries without aborting older transport', async () => {
  const calls: AbortSignal[] = [],
    published: unknown[] = [];
  const session = new SourceSearchSession(
    (_r, _k, signal) => {
      calls.push(signal);
      return new Promise(() => {});
    },
    group => published.push(group),
    new SourcePluginValidityTracker(),
  );
  const rule = { ...createEmptyPluginRule(), name: 'r' };
  void session.query(rule, 'old');
  void session.query(rule, 'new');
  expect(calls).toHaveLength(2);
  expect(calls[0]).toBe(calls[1]);
  expect(calls[0].aborted).toBe(false);
  session.dispose();
  expect(calls.every(s => s.aborted)).toBe(true);
  expect(published).toHaveLength(2);
});
it('keeps validity exact-name, monotonic and app-session-only', () => {
  const validity = new SourcePluginValidityTracker();
  validity.markSearchValid('a');
  validity.markSearchValid('a');
  expect(validity.isSearchValid('a')).toBe(true);
  expect(validity.isSearchValid('A')).toBe(false);
  expect(validity.isSearchValid(' a')).toBe(false);
  expect(new SourcePluginValidityTracker().isSearchValid('a')).toBe(false);
});
