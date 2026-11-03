import {
  filterDanmaku,
  mergeDuplicateDanmaku,
  type DanmakuEntry,
} from '@/services/danmaku';
import {
  DanmakuRuntime,
  type DanmakuRuntimeOptions,
} from '@/utils/danmaku-runtime';
import { SourceDanmakuScheduler } from '@/utils/source-danmaku-scheduler';
import { defaultSettings, useSettingsStore } from '@/stores/settings-store';

const entry = (
  text: string,
  time = 1,
  type = 1,
  source = '[BiliBili]',
): DanmakuEntry => ({ text, time, type, source, color: '#ff0000' });
const options: DanmakuRuntimeOptions = {
  width: 400,
  rows: 1,
  duration: 8,
  rate: 2,
  followSpeed: true,
  massive: false,
};
function running(entries: DanmakuEntry[], configuration = options) {
  const engine = new DanmakuRuntime();
  engine.advance(1000, true, configuration);
  entries.forEach(item => engine.add(item, configuration, () => 100));
  return engine;
}
afterEach(() => useSettingsStore.getState().reset());
it('merges normalized content across adjacent five-second windows, retaining source and reporting count', () => {
  expect(
    mergeDuplicateDanmaku([
      entry(' ＡＡＡＡ！！ ', 1),
      entry('aaa', 5),
      entry('AAA...', 9),
      entry('aaa', 15),
    ]),
  ).toEqual([
    {
      ...entry(' ＡＡＡＡ！！ ', 1),
      text: ' ＡＡＡＡ！！  x3',
      type: 5,
      color: '#ffffff',
    },
    entry('aaa', 15),
  ]);
});
it('uses source-specific toggles and source case-sensitive shield regex semantics', () => {
  const entries = [
    entry('hello'),
    entry('Hello', 2, 1, '[Gamer]'),
    entry('Hello', 3, 1, 'local'),
  ];
  expect(
    filterDanmaku(entries, {
      ...defaultSettings,
      danmakuBiliBiliSource: false,
      danmakuDanDanSource: false,
    }),
  ).toEqual([entries[1]]);
  expect(
    filterDanmaku(entries, {
      ...defaultSettings,
      danmakuShield: ['', '//', '/hello/'],
    }),
  ).toEqual(entries.slice(1));
  expect(
    filterDanmaku(entries, {
      ...defaultSettings,
      danmakuShield: ['/[invalid/'],
    }),
  ).toHaveLength(3);
});
it('applies type filters after duplicate merging changes repeated comments to white top comments', () => {
  expect(
    filterDanmaku([entry('test'), entry('test', 2)], {
      ...defaultSettings,
      danmakuDeduplication: true,
      danmakuTop: false,
    }),
  ).toEqual([]);
});
it('separates scrolling speed from the five-second lifetime of fixed comments and freezes both on pause', () => {
  const scrolling = running([entry('scroll')]);
  scrolling.advance(1000, true, options);
  expect(scrolling.items[0].progress).toBe(0.25);
  scrolling.advance(10000, false, options);
  expect(scrolling.items[0].progress).toBe(0.25);
  const independent = running([entry('scroll')], {
    ...options,
    followSpeed: false,
  });
  independent.advance(1000, true, { ...options, followSpeed: false });
  expect(independent.items[0].progress).toBe(0.125);
  const fixed = running([entry('fixed', 1, 5)]);
  fixed.advance(4000, true, options);
  expect(fixed.items).toHaveLength(1);
  fixed.advance(1000, true, options);
  expect(fixed.items).toHaveLength(0);
});
it('stacks only scrolling comments in massive mode and clears the visible canvas', () => {
  for (const massive of [false, true]) {
    const configuration = { ...options, massive };
    const engine = running(
      [entry('first'), entry('second', 1.1)],
      configuration,
    );
    engine.advance(500, true, configuration);

    expect(engine.items).toHaveLength(massive ? 2 : 1);
    engine.clear();
    engine.advance(1000, true, configuration);

    expect(engine.items).toHaveLength(0);
  }
});
it('resets the complete danmaku category atomically while retaining shield rules and provider credentials', () => {
  const store = useSettingsStore.getState();
  store.set('danmakuShield', ['kept']);
  store.set('dandanAppKey', 'local-key');
  store.set('themeMode', 'dark');
  store.set('danmakuFontSize', 48);
  store.set('danmakuFontWeight', 9);
  store.set('danmakuGamerSource', false);
  store.set('danmakuMassive', true);
  const changed = jest.fn(),
    stop = useSettingsStore.subscribe(changed);
  store.resetDanmaku(false);
  stop();
  expect(changed).toHaveBeenCalledTimes(1);
  expect(useSettingsStore.getState().settings).toMatchObject({
    danmakuFontSize: 25,
    danmakuFontWeight: 4,
    danmakuGamerSource: true,
    danmakuMassive: false,
    danmakuShield: ['kept'],
    dandanAppKey: 'local-key',
    themeMode: 'dark',
  });
});

it('retains stagger indices of disabled sources and checks shields when delayed comments are emitted', () => {
  jest.useFakeTimers({ now: 0 });
  const engine = new DanmakuRuntime();
  let blocked = false;
  const batch = [entry('disabled'), entry('later', 1.1, 5, '[Gamer]')];
  const scheduler = new SourceDanmakuScheduler(
    () => ({
      positionMicroseconds: 1000000n,
      offsetSeconds: 0,
      playing: true,
      buffering: false,
      enabled: true,
      current: true,
      generation: 0,
      entriesAt: () => batch,
      sourceEnabled: item => item.source.includes('Gamer'),
      colorEnabled: true,
      blocked: () => blocked,
    }),
    item => engine.add(item, options, () => 100),
  );
  try {
    jest.advanceTimersByTime(1000);
    expect(engine.items).toHaveLength(0);
    jest.advanceTimersByTime(499);
    expect(engine.items).toHaveLength(0);
    blocked = true;
    jest.advanceTimersByTime(1);
    expect(engine.items).toHaveLength(0);
  } finally {
    scheduler.dispose();
    jest.useRealTimers();
  }
});
