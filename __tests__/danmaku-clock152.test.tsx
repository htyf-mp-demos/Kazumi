import React from 'react';
import Renderer from 'react-test-renderer';
import { Text } from 'react-native';
import { DanmakuLayer } from '@/components/DanmakuLayer';
import { useSettingsStore } from '@/stores/settings-store';
import type { DanmakuEntry } from '@/services/danmaku';

const entries: DanmakuEntry[] = ['first', 'second', 'third'].map(text => ({
  text,
  time: 2,
  type: 5,
  color: '#ff0000',
  source: 'BiliBili',
}));
type Props = React.ComponentProps<typeof DanmakuLayer> & {
  buffering?: boolean;
  isCurrent?: () => boolean;
};
let tree: Renderer.ReactTestRenderer;
let props: Props;
async function render(next: Partial<Props> = {}) {
  props = { ...props, ...next };
  await Renderer.act(async () => {
    if (tree) tree.update(<DanmakuLayer {...props} />);
    else tree = Renderer.create(<DanmakuLayer {...props} />);
  });
}
const texts = () =>
  tree.root.findAllByType(Text).map(node => node.props.children);
const advance = async (ms: number) => {
  await Renderer.act(async () => {
    jest.advanceTimersByTime(ms);
  });
};
const setting = async <
  K extends keyof ReturnType<typeof useSettingsStore.getState>['settings'],
>(
  key: K,
  value: ReturnType<typeof useSettingsStore.getState>['settings'][K],
) => {
  await Renderer.act(async () => useSettingsStore.getState().set(key, value));
};
beforeEach(() => {
  jest.useFakeTimers({ now: 0 });
  useSettingsStore.getState().reset();
  useSettingsStore.getState().set('danmakuBorder', false);
  useSettingsStore.getState().set('danmakuArea', 1);
  useSettingsStore.getState().set('danmakuFontSize', 20);
  props = { entries, time: 2, width: 400, height: 300, useSystemFont: true };
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = undefined as unknown as Renderer.ReactTestRenderer;
  useSettingsStore.getState().reset();
  jest.useRealTimers();
});
test('delivers the second of three comments at333ms instead of the next100ms canvas poll', async () => {
  await render();
  await advance(1332);
  expect(texts()).toEqual(['first']);
  await advance(1);
  expect(texts()).toEqual(['first', 'second']);
  await advance(333);
  expect(texts()).toEqual(['first', 'second', 'third']);
});
test('a buffer at the periodic tick skips its first delivery but still schedules later comments', async () => {
  await render({ buffering: true });
  await advance(1100);
  expect(texts()).toEqual([]);
  await render({ buffering: false });
  await advance(233);
  expect(texts()).toEqual(['second']);
});
test('rounds a tiny positive offset to milliseconds before selecting the source second', async () => {
  await setting('danmakuTimeOffset', 0.00049);
  await render({ time: 2.00049 });
  await advance(1001);
  expect(texts()).toEqual(['first']);
});
test('keeps delayed callbacks through a fullscreen-size canvas clear', async () => {
  await render();
  await advance(1100);
  await render({ width: 600, height: 400 });
  await advance(233);
  expect(texts()).toContain('second');
});
test('invalidates delayed callbacks on seek without moving the periodic timer phase', async () => {
  await render();
  await advance(1100);
  await render({ seekGeneration: 1 });
  await advance(899);
  expect(texts()).toEqual([]);
  await advance(2);
  expect(texts()).toEqual(['first']);
});
test('a source accepted at scheduling is not filtered a second time when its timer fires', async () => {
  await render();
  await advance(1100);
  await setting('danmakuBiliBiliSource', false);
  await advance(233);
  expect(texts()).toEqual(['first', 'second']);
});
test('captures painted color when scheduling instead of recoloring active or pending comments', async () => {
  await render();
  await advance(1100);
  await setting('danmakuColor', false);
  expect(tree.root.findByType(Text).props.style.color).toBe('#ff0000');
  await advance(233);
  expect(tree.root.findAllByType(Text).map(t => t.props.style.color)).toEqual([
    '#ff0000',
    '#ff0000',
  ]);
});
test('checks a live shield at the exact delayed deadline', async () => {
  await render();
  await advance(1320);
  await setting('danmakuShield', ['second']);
  await advance(346);
  expect(texts()).toEqual(['first', 'third']);
});
test('rejects an obsolete owner even before its tree receives an update', async () => {
  let current = true;
  await render({ isCurrent: () => current });
  await advance(1100);
  current = false;
  await advance(600);
  expect(texts()).toEqual(['first']);
});
test('HUD off/on preserves pending timers while clearing only visible comments', async () => {
  await render();
  await advance(1100);
  await render({ enabled: false, canvasClearGeneration: 1 });
  expect(texts()).toEqual([]);
  await advance(100);
  await render({ enabled: true });
  await advance(133);
  expect(texts()).toEqual(['second']);
});

test('zero stagger is asynchronous after the periodic event', async () => {
  await render();
  await advance(1000);
  expect(texts()).toEqual([]);
  // Jest nested zero-delay timers advance by one virtual millisecond.
  await advance(1);
  expect(texts()).toEqual(['first']);
});
