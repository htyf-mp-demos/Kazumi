import React from 'react';
import Renderer from 'react-test-renderer';
import { PlayerDanmakuCanvas } from '@/services/player-danmaku-canvas';
import { useSettingsStore } from '@/stores/settings-store';
import { DanmakuLayer } from '@/components/DanmakuLayer';
jest.mock('@shopify/react-native-skia', () => ({
  Canvas: require('react-native').View,
  Rect: 'SelfSendRect',
}));
jest.mock('@/services/flutter-font', () => ({
  getFlutterFont: () => undefined,
  measureFlutterTextWidth: () => 100,
  FLUTTER_FONT_FAMILY: 'MiSans',
}));
let tree: Renderer.ReactTestRenderer;
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  jest.useRealTimers();
  useSettingsStore.getState().reset();
});
test('canvas command paints a local echo immediately without the one-second dataset scheduler', async () => {
  jest.useFakeTimers();
  const canvas = new PlayerDanmakuCanvas(useSettingsStore.getState().settings);
  await Renderer.act(async () => {
    tree = Renderer.create(
      <DanmakuLayer
        entries={[]}
        time={0}
        width={400}
        height={300}
        useSystemFont={false}
        canvas={canvas}
      />,
    );
  });
  expect(
    typeof (canvas as unknown as { addDanmaku?: unknown }).addDanmaku,
  ).toBe('function');
  await Renderer.act(async () => {
    (canvas as unknown as { addDanmaku: (c: unknown) => void }).addDanmaku({
      text: '即时弹幕',
      selfSend: true,
    });
  });
  expect(JSON.stringify(tree.toJSON())).toContain('即时弹幕');
});
test('a paused canvas admission waits for resume or another original repaint instead of the movement poll', async () => {
  jest.useFakeTimers();
  const canvas = new PlayerDanmakuCanvas(useSettingsStore.getState().settings);
  const props = {
    entries: [],
    time: 0,
    width: 400,
    height: 300,
    useSystemFont: false,
    canvas,
  };
  await Renderer.act(async () => {
    tree = Renderer.create(<DanmakuLayer {...props} paused />);
  });
  await Renderer.act(async () => {
    canvas.addDanmaku({ text: 'paused-local', selfSend: true });
  });
  await Renderer.act(async () => jest.advanceTimersByTime(1200));
  expect(JSON.stringify(tree.toJSON())).not.toContain('paused-local');
  await Renderer.act(async () =>
    tree.update(<DanmakuLayer {...props} paused={false} />),
  );
  expect(JSON.stringify(tree.toJSON())).toContain('paused-local');
});
