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

test('native position samples emit fractional timestamps once and skip across jumps', async () => {
  jest.useFakeTimers();
  let position = 0;
  const canvas = new PlayerDanmakuCanvas(
    useSettingsStore.getState().settings,
    () => true,
    () => ({ positionMs: position, playing: true, buffering: false }),
  );
  await Renderer.act(async () => {
    tree = Renderer.create(
      <DanmakuLayer
        entries={[
          {
            text: 'fresh tick',
            time: 0.25,
            type: 5,
            color: '#ffffff',
            source: 'BiliBili',
          },
        ]}
        time={0}
        width={400}
        height={300}
        canvas={canvas}
        useSystemFont={false}
        externalPeriodic
      />,
    );
  });
  await Renderer.act(async () => jest.advanceTimersByTime(1500));
  expect(JSON.stringify(tree.toJSON())).not.toContain('fresh tick');
  position = 250;
  await Renderer.act(async () => {
    canvas.updatePosition(position / 1000, 1, true);
  });
  expect(JSON.stringify(tree.toJSON())).not.toContain('fresh tick');
  await Renderer.act(async () => canvas.updatePosition(0.26, 1, true));
  expect(JSON.stringify(tree.toJSON())).toContain('fresh tick');
  await Renderer.act(async () => canvas.updatePosition(3, 1, true));
  expect(JSON.stringify(tree.toJSON())).not.toContain('fresh tick');
  await Renderer.act(async () => {
    canvas.updatePosition(0, 1, false, true);
    canvas.updatePosition(0.26, 1, false);
    canvas.updatePosition(0.5, 1, true);
  });
  expect(JSON.stringify(tree.toJSON())).not.toContain('fresh tick');
});
