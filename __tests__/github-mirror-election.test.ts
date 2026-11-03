import { getFastestURL } from '@/collector/utils';
import {
  resetGitHubMirrorPrefixMirrors,
  setGitHubMirrorPrefixMirrors,
} from '@/collector/utils/githubMirrorConfig';
import {
  fetchKazumiPluginList,
  fetchPluginRuleFromUrl,
} from '@/collector/plugins/fetch-plugin-rule';
import * as repository from '@/collector/http/source-rules-repo-client';

const original =
  'https://raw.githubusercontent.com/example/rules/main/site.json';
const first = `https://first.test/${original}`;
const second = `https://second.test/${original}`;
const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
  resetGitHubMirrorPrefixMirrors({ persist: false });
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('selects a later successful mirror even when the first probe fails, without duplicate probes', async () => {
  setGitHubMirrorPrefixMirrors(
    ['https://first.test/', 'https://second.test/'],
    { persist: false },
  );
  let succeed!: () => void;
  globalThis.fetch = jest.fn((input, options) => {
    if (String(input) === first)
      return Promise.resolve({ ok: false } as Response);
    return new Promise<Response>((resolve, reject) => {
      if (String(input) === second && !succeed)
        succeed = () => resolve({ ok: true } as Response);
      options?.signal?.addEventListener(
        'abort',
        () => reject(Error('aborted')),
        { once: true },
      );
    });
  }) as typeof fetch;
  const chosen = getFastestURL(original);
  for (let i = 0; i < 6; i++) await Promise.resolve();
  succeed();
  await expect(chosen).resolves.toBe(second);
  expect(globalThis.fetch).toHaveBeenCalledTimes(3);
});

it('does not probe GitHub mirrors or fetch rule data after an already cancelled import', async () => {
  globalThis.fetch = jest.fn(
    async () => ({ ok: false }) as Response,
  ) as typeof fetch;
  const controller = new AbortController();
  controller.abort('cancelled');
  await expect(
    fetchPluginRuleFromUrl(original, controller.signal),
  ).rejects.toMatchObject({ type: 'cancel' });
  expect(globalThis.fetch).not.toHaveBeenCalled();
});

it('cancels an in-flight import even if native mirror probes never settle', async () => {
  setGitHubMirrorPrefixMirrors(['https://first.test/'], { persist: false });
  globalThis.fetch = jest.fn(() => new Promise(() => {})) as typeof fetch;
  const load = jest.spyOn(repository, 'requestSourceRulesRepoText');
  const controller = new AbortController();
  const request = fetchPluginRuleFromUrl(original, controller.signal);
  await Promise.resolve();
  await Promise.resolve();
  controller.abort('stop');
  await expect(request).rejects.toMatchObject({ type: 'cancel' });
  expect(load).not.toHaveBeenCalled();
});

it('does not start deferred probes after immediate cancellation', async () => {
  setGitHubMirrorPrefixMirrors(['https://first.test/'], { persist: false });
  globalThis.fetch = jest.fn(() => new Promise(() => {})) as typeof fetch;
  const controller = new AbortController();
  const chosen = getFastestURL(original, controller.signal);
  controller.abort('stop');
  await expect(chosen).rejects.toMatchObject({ type: 'cancel' });
  expect(globalThis.fetch).not.toHaveBeenCalled();
});

it('falls back to the original URL when every mirror stalls', async () => {
  jest.useFakeTimers();
  setGitHubMirrorPrefixMirrors(['https://first.test/'], { persist: false });
  globalThis.fetch = jest.fn(() => new Promise(() => {})) as typeof fetch;
  const chosen = getFastestURL(original);
  await Promise.resolve();
  jest.advanceTimersByTime(5000);
  await expect(chosen).resolves.toBe(original);
});

it('loads the selected mirror into the real rule parser', async () => {
  setGitHubMirrorPrefixMirrors(['https://second.test/'], { persist: false });
  globalThis.fetch = jest.fn(
    async input => ({ ok: String(input) === second }) as Response,
  ) as typeof fetch;
  const load = jest
    .spyOn(repository, 'requestSourceRulesRepoText')
    .mockResolvedValue('{"name":"已导入","api":"9"}');
  const result = await fetchPluginRuleFromUrl(original);
  expect(load).toHaveBeenCalledWith(second, undefined);
  expect(result.name).toBe('已导入');
});

it('tries remaining mirrors when the HEAD winner fails to download a rule', async () => {
  setGitHubMirrorPrefixMirrors(
    ['https://first.test/', 'https://second.test/'],
    { persist: false },
  );
  globalThis.fetch = jest.fn(
    async input => ({ ok: String(input) === first }) as Response,
  ) as typeof fetch;
  const load = jest
    .spyOn(repository, 'requestSourceRulesRepoText')
    .mockImplementation(async url => {
      if (url === second) return '{"name":"备用规则","api":"9"}';
      throw Error('download unavailable');
    });
  await expect(fetchPluginRuleFromUrl(original)).resolves.toMatchObject({
    name: '备用规则',
  });
  expect(load.mock.calls.map(call => call[0])).toContain(second);
});

it.each(['<html>mirror failure</html>', '{"error":"rate limited"}'])(
  'retries another mirror when the winner returns invalid rule data: %s',
  async invalid => {
    setGitHubMirrorPrefixMirrors(
      ['https://first.test/', 'https://second.test/'],
      { persist: false },
    );
    globalThis.fetch = jest.fn(
      async input => ({ ok: String(input) === first }) as Response,
    ) as typeof fetch;
    jest.spyOn(repository, 'requestSourceRulesRepoText').mockImplementation(
      async url => {
        if (url === first) return invalid;
        if (url === second) return '{"name":"备用规则","api":"9"}';
        throw Error('download unavailable');
      },
    );
    await expect(fetchPluginRuleFromUrl(original)).resolves.toMatchObject({
      name: '备用规则',
    });
  },
);

it('cancels fallback downloads and ignores their late completion', async () => {
  setGitHubMirrorPrefixMirrors(
    ['https://first.test/', 'https://second.test/'],
    { persist: false },
  );
  globalThis.fetch = jest.fn(
    async input => ({ ok: String(input) === first }) as Response,
  ) as typeof fetch;
  let finish!: (text: string) => void;
  let fallbackSignal: AbortSignal | undefined;
  jest.spyOn(repository, 'requestSourceRulesRepoText').mockImplementation(
    (url, signal) => {
      if (url === first) return Promise.reject(Error('download failed'));
      fallbackSignal = signal;
      return new Promise(resolve => { finish = resolve; });
    },
  );
  const control = new AbortController();
  const result = fetchPluginRuleFromUrl(original, control.signal);
  for (let i = 0; i < 30 && !fallbackSignal; i++) await Promise.resolve();
  expect(fallbackSignal).toBeDefined();
  control.abort('cancelled');
  await expect(result).rejects.toMatchObject({ type: 'cancel' });
  expect(fallbackSignal?.aborted).toBe(true);
  finish('{"name":"迟到结果"}');
});

it('returns the original failure when all candidates fail', async () => {
  setGitHubMirrorPrefixMirrors(['https://first.test/'], { persist: false });
  globalThis.fetch = jest.fn(
    async input => ({ ok: String(input) === first }) as Response,
  ) as typeof fetch;
  const primaryError = Error('primary failure');
  jest.spyOn(repository, 'requestSourceRulesRepoText').mockImplementation(
    async url => { throw url === first ? primaryError : Error('backup failure'); },
  );
  await expect(fetchPluginRuleFromUrl(original)).rejects.toBe(primaryError);
});

it('does not race additional mirrors for the official rules repository', async () => {
  setGitHubMirrorPrefixMirrors(['https://first.test/'], { persist: false });
  globalThis.fetch = jest.fn() as typeof fetch;
  const failure = Error('official request failed');
  const load = jest.spyOn(repository, 'requestSourceRulesRepoText')
    .mockRejectedValue(failure);
  await expect(fetchPluginRuleFromUrl(
    'https://raw.githubusercontent.com/Predidit/KazumiRules/main/AGE.json',
  )).rejects.toBe(failure);
  expect(load).toHaveBeenCalledTimes(1);
  expect(globalThis.fetch).not.toHaveBeenCalled();
});

it('uses the same fallback for an external GitHub rule catalog', async () => {
  setGitHubMirrorPrefixMirrors(
    ['https://first.test/', 'https://second.test/'],
    { persist: false },
  );
  globalThis.fetch = jest.fn(
    async input => ({ ok: String(input) === first }) as Response,
  ) as typeof fetch;
  jest.spyOn(repository, 'requestSourceRulesRepoText').mockImplementation(
    async url => {
      if (url === second)
        return '[{"name":"规则","version":"1","author":"A","useNativePlayer":true}]';
      throw Error('download unavailable');
    },
  );
  await expect(fetchKazumiPluginList(original)).resolves.toMatchObject([
    { name: '规则' },
  ]);
});
