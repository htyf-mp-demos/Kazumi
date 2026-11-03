import React from 'react';
import Renderer from 'react-test-renderer';
import { Text, StyleSheet } from 'react-native';
import { DanmakuLayer } from '@/components/DanmakuLayer';
import { PlayerDanmakuCanvas } from '@/services/player-danmaku-canvas';
import { useSettingsStore } from '@/stores/settings-store';

const entry = {
  text: 'source',
  time: 2,
  type: 5,
  color: '#ff0000',
  source: 'BiliBili',
};
let tree: Renderer.ReactTestRenderer;
async function render(canvas?: PlayerDanmakuCanvas, paused = false) {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <DanmakuLayer
        entries={[entry]}
        time={2}
        width={400}
        height={300}
        useSystemFont
        canvas={canvas}
        paused={paused}
      />,
    );
  });
}
async function advance(ms: number) {
  await Renderer.act(async () => {
    jest.advanceTimersByTime(ms);
  });
}
async function set<
  K extends keyof ReturnType<typeof useSettingsStore.getState>['settings'],
>(key: K, value: ReturnType<typeof useSettingsStore.getState>['settings'][K]) {
  await Renderer.act(async () => useSettingsStore.getState().set(key, value));
}
function opacity() {
  let node = tree.root.findByType(Text).parent;
  while (node) {
    const style = StyleSheet.flatten(node.props.style);
    if (style && style.opacity !== undefined) return style.opacity;
    node = node.parent;
  }
  return 1;
}
beforeEach(() => {
  jest.useFakeTimers({ now: 0 });
  useSettingsStore.getState().reset();
  useSettingsStore.getState().set('danmakuBorder', false);
  useSettingsStore.getState().set('danmakuFontSize', 20);
  useSettingsStore.getState().set('danmakuArea', 1);
  useSettingsStore.getState().set('danmakuOpacity', 1);
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = undefined as unknown as Renderer.ReactTestRenderer;
  useSettingsStore.getState().reset();
  jest.useRealTimers();
});
test('global fontsize changes do not replace the current canvas option or active glyph', async () => {
  await render();
  await advance(1100);
  await set('danmakuFontSize', 40);
  expect(tree.root.findByType(Text).props.style.fontSize).toBe(20);
});
test('global opacity changes are defaults and do not change the active canvas opacity', async () => {
  await render();
  await advance(1100);
  await set('danmakuOpacity', 0.3);
  expect(opacity()).toBe(1);
});
test('global source toggles do not replace the PlayerItem cached source flags', async () => {
  await render();
  await advance(1100);
  await set('danmakuBiliBiliSource', false);
  await advance(901);
  expect(tree.root.findAllByType(Text)).toHaveLength(2);
});
test('global type visibility changes do not replace current canvas options', async () => {
  await render();
  await advance(1100);
  await set('danmakuTop', false);
  await advance(901);
  expect(tree.root.findAllByType(Text)).toHaveLength(2);
});
test('global color preference changes do not replace the PlayerItem cached color flag for future batches', async () => {
  await render();
  await advance(1100);
  await set('danmakuColor', false);
  await advance(901);
  expect(
    tree.root.findAllByType(Text).map(node => node.props.style.color),
  ).toEqual(['#ff0000', '#ff0000']);
});

test('explicit canvas hide clears active matching type even while paused', async () => {
  const canvas = new PlayerDanmakuCanvas(useSettingsStore.getState().settings);
  await render(canvas);
  await advance(1100);
  expect(tree.root.findAllByType(Text)).toHaveLength(1);
  await Renderer.act(async () =>
    tree.update(
      <DanmakuLayer
        entries={[entry]}
        time={2}
        width={400}
        height={300}
        useSystemFont
        canvas={canvas}
        paused
      />,
    ),
  );
  await Renderer.act(async () => {
    canvas.updateOption({ hideTop: true });
  });
  expect(tree.root.findAllByType(Text)).toHaveLength(0);
});
test('explicit opacity applies raw canvas value without changing default implicitly', async () => {
  const canvas = new PlayerDanmakuCanvas(useSettingsStore.getState().settings);
  await render(canvas);
  await advance(1100);
  await Renderer.act(async () => {
    canvas.updateOption({ opacity: 0.554 });
  });
  expect(opacity()).toBe(0.554);
  expect(useSettingsStore.getState().settings.danmakuOpacity).toBe(1);
});
