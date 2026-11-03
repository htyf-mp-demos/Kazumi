import React from 'react';
import Renderer from 'react-test-renderer';
import {
  PlayerIconButton,
  PlayerVideoControls,
} from '@/components/PlayerVideoControls';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { useSettingsStore } from '@/stores/settings-store';
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/catalog-action139-native-mock.cjs'),
  withSpring: () => 1,
  ReduceMotion: { Never: 'never' },
  runOnUI: (fn: Function) => fn,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/CapsuleRow', () => ({
  CapsuleRow: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/components/PageOverlay', () => ({
  PageOverlay: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 59, right: 0 }),
}));
let tree: Renderer.ReactTestRenderer;
const base = {
  visible: true,
  time: 30,
  duration: 120,
  buffered: 90,
  paused: false,
  viewportWidth: 900,
  fullscreen: true,
  onSeek: jest.fn(),
  onPlayPause: jest.fn(),
};
const buttons = () => tree.root.findAllByType(PlayerIconButton);
const labels = () => buttons().map(n => n.props.label);
async function render(overrides: Record<string, unknown> = {}) {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoControls {...{ ...base, ...overrides }} />,
    );
  });
}
beforeEach(() => {
  jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 1200, height: 800, scale: 1, fontScale: 1 });
  jest.useFakeTimers();
  useSettingsStore.getState().reset();
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  for (const e of sourceDialogRoutes.getSnapshot())
    sourceDialogRoutes.nativeDismissed(e.id);
  jest.restoreAllMocks();
  jest.useRealTimers();
});
test('original wide filled-window controls expose direct capture and panel lock', async () => {
  const onCapture = jest.fn(),
    onToggleLock = jest.fn();
  await render({ fillsWindow: true, locked: false, onCapture, onToggleLock });
  expect(labels()).toContain('截图');
  expect(labels()).toContain('锁定面板');
  await Renderer.act(async () =>
    buttons()
      .find(n => n.props.label === '截图')!
      .props.onPress(),
  );
  await Renderer.act(async () =>
    buttons()
      .find(n => n.props.label === '锁定面板')!
      .props.onPress(),
  );
  expect(onCapture).toHaveBeenCalledTimes(1);
  expect(onToggleLock).toHaveBeenCalledTimes(1);
});
test('a locked compact surface keeps only unlock while hiding ordinary controls', async () => {
  await render({
    fillsWindow: true,
    locked: true,
    viewportWidth: 400,
    onToggleLock: jest.fn(),
  });
  expect(labels()).toEqual(['解锁面板']);
});
test('forward control actually wires the advertised long press skip dialog', async () => {
  await render();
  const forward = buttons().find(n => n.props.label.includes('长按修改时间'))!;
  expect(typeof forward.props.onLongPress).toBe('function');
  await Renderer.act(async () => forward.props.onLongPress());
  expect(sourceDialogRoutes.getSnapshot()).toHaveLength(1);
});
test('wide current speed and original aspect/episode-panel controls are rendered', async () => {
  const onToggleSidePanel = jest.fn();
  await render({ rate: 1.75, onToggleSidePanel });
  expect(JSON.stringify(tree.toJSON())).toContain('1.75x');
  expect(buttons().find(n => n.props.label === '视频比例')?.props.icon).toBe(
    'aspectRatio',
  );
  expect(labels()).toContain('选集面板');
  await Renderer.act(async () =>
    buttons()
      .find(n => n.props.label === '选集面板')!
      .props.onPress(),
  );
  expect(onToggleSidePanel).toHaveBeenCalledTimes(1);
});
test('play pause button renders original animated vector geometry rather than a static glyph', async () => {
  await render();
  const button = buttons().find(n => n.props.label === '暂停')!;
  expect(
    button.findAllByType(
      require('@/components/SourcePlayPauseIcon').SourcePlayPauseIcon,
    ),
  ).toHaveLength(1);
});
test('original tablet transport uses side time labels while phone landscape uses above time label', async () => {
  await render();
  expect(
    tree.root.findAllByProps({ testID: 'source-player-side-time-total' })
      .length,
  ).toBeGreaterThan(0);
  await Renderer.act(async () => tree.unmount());
  jest
    .mocked(require('react-native').useWindowDimensions)
    .mockReturnValue({ width: 844, height: 390, scale: 1, fontScale: 1 });
  await render({ viewportWidth: 844 });
  expect(
    tree.root.findAllByProps({ testID: 'source-player-side-time-total' }),
  ).toHaveLength(0);
});
test('naturally filled mobile landscape hides fullscreen button; PiP keeps compact spacing', async () => {
  await render({ fullscreen: false, fillsWindow: true });
  expect(labels()).not.toContain('全屏');
  await Renderer.act(async () => tree.unmount());
  await render({ isPip: true, viewportWidth: 390 });
  expect(labels()).not.toContain('退出全屏');
});
const progressCases: {
  id: string;
  width: number;
  inset: number;
  current: number;
  buffered: number;
  dragging: boolean;
}[] = require('../test-support/source-panel160/progress-cases.json');
const progressResults: {
  id: string;
  paths: Record<string, unknown>[];
}[] = require('../test-support/source-panel160/progress-results.json');
// Exercise the actual component and its returned drag handler, including empty tracks.
test.each(progressCases)(
  'actual progress renderer matches original complete track painter: $id',
  async c => {
    if (c.dragging)
      jest
        .spyOn(require('react-native').PanResponder, 'create')
        .mockImplementation((config: unknown) => ({ panHandlers: config }));
    await render({
      time: c.current * 100,
      duration: 100,
      buffered: c.buffered * 100,
      viewportWidth: c.inset ? 900 : 390,
    });
    const root = () =>
      tree.root.findAll(
        n =>
          n.props.accessibilityLabel === '播放进度' &&
          typeof n.props.onLayout === 'function',
      )[0];
    await Renderer.act(async () =>
      root().props.onLayout({
        nativeEvent: { layout: { width: c.width, height: 16 } },
      }),
    );
    if (c.inset)
      await Renderer.act(async () =>
        tree.root
          .findAllByProps({ testID: 'source-player-side-time-total' })[0]
          .props.onTextLayout({
            nativeEvent: { lines: [{ width: 42, height: 16 }] },
          }),
      );
    if (c.dragging && c.width > 2 * c.inset + 5)
      await Renderer.act(async () =>
        root().props.onPanResponderGrant({
          nativeEvent: {
            locationX: c.inset + 2.5 + c.current * (c.width - 2 * c.inset - 5),
          },
        }),
      );
    const { Line, Circle } = require('react-native-svg');
    const actual = root()
      .findAll(n => n.type === Line || n.type === Circle)
      .map(n =>
        n.type === Line
          ? {
              op: 'line',
              from: [n.props.x1, n.props.y1],
              to: [n.props.x2, n.props.y2],
              alpha: n.props.strokeOpacity ?? 1,
              width: n.props.strokeWidth,
              cap: n.props.strokeLinecap,
            }
          : {
              op: 'circle',
              center: [n.props.cx, n.props.cy],
              radius: n.props.r,
              alpha: n.props.fillOpacity ?? 1,
            },
      );
    expect(actual).toEqual(progressResults.find(v => v.id === c.id)!.paths);
  },
);
