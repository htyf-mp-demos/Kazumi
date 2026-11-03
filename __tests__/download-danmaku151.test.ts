import {
  cacheDownloadDanmaku,
  type DownloadDanmakuJob,
} from '@/services/download-danmaku';
import cases from '../test-support/source-download151/cases.json';
import reference from '../test-support/source-download151/results.json';
import { encodeDanmakuCache, parseSourceDanmaku } from '@/utils/source-danmaku';
import type { DanmakuEntry } from '@/utils/source-danmaku';

const entries: DanmakuEntry[] = [
  { time: -1.1, type: 9, color: '#000001', text: '', source: '0' },
  { time: -1.1, type: 9, color: '#000001', text: '', source: '0' },
];
const fixtures = () => {
  const writes: {
    directory: string;
    entries: DanmakuEntry[];
    id: number | string;
  }[] = [];
  const reads: number[] = [];
  let record: { state: string; directory: string } | undefined = {
    state: 'downloading',
    directory: '/original',
  };
  const deps: DownloadDanmakuJob = {
    fetch: async () => ({ bangumiId: '9007199254740993', entries }),
    read: () => {
      reads.push(Date.now());
      return record;
    },
    write: async (directory, raw, id) => {
      writes.push({ directory, entries: raw, id });
    },
  };
  return {
    deps,
    writes,
    reads,
    setRecord: (value: typeof record) => {
      record = value;
    },
  };
};
beforeEach(() => jest.useFakeTimers({ now: 0 }));
afterEach(() => jest.useRealTimers());
it.each(['downloading', 'complete', 'queued'])(
  'writes raw unmerged entries for a live %s record',
  async state => {
    const f = fixtures();
    f.setRecord({ state, directory: '/original' });
    await cacheDownloadDanmaku(f.deps);
    expect(f.writes).toEqual([
      { directory: '/original', entries, id: '9007199254740993' },
    ]);
    expect(f.reads).toEqual([0]);
  },
);
it.each(['paused', 'failed', 'removed'])(
  'does not create a cache for a %s record even with a directory',
  async state => {
    const f = fixtures();
    f.setRecord(
      state === 'removed' ? undefined : { state, directory: '/original' },
    );
    await cacheDownloadDanmaku(f.deps);
    expect(f.writes).toEqual([]);
    expect(f.reads).toEqual([0]);
  },
);
it('writes if the original directory becomes ready on the tenth check at 27000ms', async () => {
  const f = fixtures();
  f.setRecord({ state: 'downloading', directory: '' });
  const job = cacheDownloadDanmaku(f.deps);
  await jest.advanceTimersByTimeAsync(26999);
  expect(f.writes).toEqual([]);
  expect(f.reads).toEqual([
    0, 3000, 6000, 9000, 12000, 15000, 18000, 21000, 24000,
  ]);
  f.setRecord({ state: 'complete', directory: '/original' });
  await jest.advanceTimersByTimeAsync(1);
  await job;
  expect(f.reads).toHaveLength(10);
  expect(f.writes).toEqual([
    { directory: '/original', entries, id: '9007199254740993' },
  ]);
});
it('waits after the tenth empty check and never reads an eleventh directory at 30000ms', async () => {
  const f = fixtures();
  f.setRecord({ state: 'queued', directory: '' });
  let finished = false;
  const job = cacheDownloadDanmaku(f.deps).then(() => {
    finished = true;
  });
  await jest.advanceTimersByTimeAsync(29999);
  expect(finished).toBe(false);
  expect(f.reads).toHaveLength(10);
  f.setRecord({ state: 'complete', directory: '/too-late' });
  await jest.advanceTimersByTimeAsync(1);
  await job;
  expect(finished).toBe(true);
  expect(f.reads).toHaveLength(10);
  expect(f.writes).toEqual([]);
});
it.each(['paused', 'failed', 'removed'])(
  'checks live %s state again when a delayed directory check resumes',
  async state => {
    const f = fixtures();
    f.setRecord({ state: 'downloading', directory: '' });
    const job = cacheDownloadDanmaku(f.deps);
    await jest.advanceTimersByTimeAsync(2999);
    f.setRecord(
      state === 'removed' ? undefined : { state, directory: '/late' },
    );
    await jest.advanceTimersByTimeAsync(1);
    await job;
    expect(f.reads).toEqual([0, 3000]);
    expect(f.writes).toEqual([]);
  },
);
it.each(['zero-mapping', 'empty-comments', 'fetch-error'])(
  'does not consult a download record after %s',
  async condition => {
    const f = fixtures();
    f.deps.fetch = async () => {
      if (condition === 'fetch-error') throw Error('service failure');
      return {
        bangumiId: condition === 'zero-mapping' ? 0 : 77,
        entries: condition === 'empty-comments' ? [] : entries,
      };
    };
    await expect(cacheDownloadDanmaku(f.deps)).resolves.toBeUndefined();
    expect(f.reads).toEqual([]);
    expect(f.writes).toEqual([]);
  },
);
it('contains a cache file failure instead of rejecting the independent job', async () => {
  const f = fixtures();
  f.deps.write = async () => {
    throw Error('disk full');
  };
  await expect(cacheDownloadDanmaku(f.deps)).resolves.toBeUndefined();
  expect(f.reads).toEqual([0]);
});
it('uses the live record after a slow fetch and does not couple it to media completion', async () => {
  const f = fixtures();
  let release!: () => void;
  f.deps.fetch = async () => {
    await new Promise<void>(resolve => {
      release = resolve;
    });
    return { bangumiId: 77, entries };
  };
  const job = cacheDownloadDanmaku(f.deps);
  expect(f.reads).toEqual([]);
  f.setRecord({ state: 'complete', directory: '/finished' });
  release();
  await job;
  expect(f.writes).toEqual([{ directory: '/finished', entries, id: 77 }]);
});

// Execute the real job against original unmodified async-method outcomes.
it.each(cases.map((c, i) => [c.id, c, reference[i]] as const))(
  'matches original Dart download cache result and live-read times: %s',
  async (_id, scenario, want) => {
    const reads: number[] = [];
    let json: string | null = null;
    let index = 0;
    await expect(
      (async () => {
        const job = cacheDownloadDanmaku({
          fetch: async () => ({
            bangumiId: scenario.mapping ?? 77,
            entries:
              'empty' in scenario
                ? []
                : parseSourceDanmaku({
                    comments:
                      'malformed' in scenario
                        ? [{ m: 3, p: '1,1,1,0' }]
                        : [
                            { m: '', p: '-1.1,9,1,0' },
                            { m: '', p: '-1.1,9,1,0' },
                          ],
                  }),
          }),
          read: () => {
            reads.push(Date.now());
            const step =
              scenario.steps[Math.min(index++, scenario.steps.length - 1)];
            return step.state === 'removed'
              ? undefined
              : { state: step.state, directory: step.ready ? '/cache' : '' };
          },
          write: async (_d, raw, id) => {
            if ('writeError' in scenario) throw Error('missing directory');
            json = encodeDanmakuCache(raw, id);
          },
        });
        await jest.advanceTimersByTimeAsync(30000);
        await job;
      })(),
    ).resolves.toBeUndefined();
    expect(reads).toEqual(want.reads);
    expect(json).toBe(want.json);
  },
);
