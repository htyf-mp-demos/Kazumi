import React from 'react';
import Renderer from 'react-test-renderer';
import { PlayerVideoControls } from '@/components/PlayerVideoControls';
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
const mockDestination = jest.fn();
let mockTicks = 0;
jest.mock('@/components/DanmakuDestinationSheet', () => ({
  showDanmakuDestinationSheet: () => mockDestination(),
}));
jest.mock('@/services/source-timed-shutdown', () => ({
  sourceTimedShutdown: { getSnapshot: () => ({ ticks: mockTicks }) },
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
  Object.defineProperty(require('react-native').AppState, 'currentState', {
    value: 'active',
    writable: true,
    configurable: true,
  });
  mockDestination.mockReset();
  mockTicks = 0;
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  for (const e of sourceDialogRoutes.getSnapshot())
    sourceDialogRoutes.nativeDismissed(e.id);
  jest.restoreAllMocks();
  jest.useRealTimers();
});
test('wide mobile controls render the original inline composer and IME submit surface', async () => {
  await render({ danmakuEnabled: true });
  expect(
    tree.root.findAllByProps({ placeholder: '发个友善的弹幕见证当下' }).length,
  ).toBeGreaterThan(0);
});

const input = () =>
  tree.root.findAllByProps({ placeholder: '发个友善的弹幕见证当下' })[0];
function playback() {
  let playing = true;
  const pause = jest.fn(() => {
      playing = false;
    }),
    play = jest.fn(() => {
      playing = true;
    }),
    addCanvas = jest.fn();
  return {
    playing: () => playing,
    pause,
    play,
    hasData: () => true,
    routeCurrent: () => true,
    hasSession: () => false,
    room: () => '',
    username: () => undefined,
    sendChat: jest.fn(),
    addCanvas,
  };
}
test('actual input submit holds its edit pause through destination and echoes untrimmed text before clearing', async () => {
  let choose!: (v: string) => void;
  mockDestination.mockImplementation(
    () =>
      new Promise(resolve => {
        choose = resolve;
      }),
  );
  const media = playback();
  await render({ danmakuEnabled: true, composerPlayback: media });
  await Renderer.act(async () => {
    input().props.onChangeText('  hi  ');
    input().props.onFocus();
  });
  expect(media.pause).toHaveBeenCalledTimes(1);
  await Renderer.act(async () =>
    input().props.onSubmitEditing({ nativeEvent: { text: '  hi  ' } }),
  );
  expect(media.play).not.toHaveBeenCalled();
  expect(mockDestination).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => choose('remoteDanmaku'));
  expect(media.play).toHaveBeenCalledTimes(1);
  expect(media.addCanvas).toHaveBeenCalledWith({
    text: '  hi  ',
    selfSend: true,
  });
  expect(input().props.value).toBe('');
});
test('sleep expiry during destination revokes resume and a disposed panel cannot emit', async () => {
  let choose!: (v: string) => void;
  mockDestination.mockImplementation(
    () =>
      new Promise(resolve => {
        choose = resolve;
      }),
  );
  const media = playback();
  await render({ danmakuEnabled: true, composerPlayback: media });
  await Renderer.act(async () => input().props.onFocus());
  await Renderer.act(async () =>
    input().props.onSubmitEditing({ nativeEvent: { text: 'hi' } }),
  );
  mockTicks++;
  await Renderer.act(async () => choose('remoteDanmaku'));
  expect(media.play).not.toHaveBeenCalled();
  expect(media.addCanvas).toHaveBeenCalledTimes(1);
  await Renderer.act(async () =>
    input().props.onSubmitEditing({ nativeEvent: { text: 'old' } }),
  );
  await Renderer.act(async () => tree.unmount());
  await Renderer.act(async () => choose('remoteDanmaku'));
  expect(media.addCanvas).toHaveBeenCalledTimes(1);
});
test('compact removal releases focus and its panel hold while retaining the original draft', async () => {
  const media = playback(),
    hold = jest.fn();
  await render({
    danmakuEnabled: true,
    composerPlayback: media,
    onMenuVisibleChange: hold,
  });
  await Renderer.act(async () => {
    input().props.onChangeText('draft');
    input().props.onFocus();
  });
  expect(hold).toHaveBeenLastCalledWith(true);
  await Renderer.act(async () =>
    tree.update(
      <PlayerVideoControls
        {...base}
        danmakuEnabled
        composerPlayback={media}
        onMenuVisibleChange={hold}
        viewportWidth={390}
      />,
    ),
  );
  expect(
    tree.root.findAllByProps({ placeholder: '发个友善的弹幕见证当下' }),
  ).toHaveLength(0);
  expect(hold).toHaveBeenLastCalledWith(false);
  expect(media.play).toHaveBeenCalledTimes(1);
  await Renderer.act(async () =>
    tree.update(
      <PlayerVideoControls
        {...base}
        danmakuEnabled
        composerPlayback={media}
        onMenuVisibleChange={hold}
      />,
    ),
  );
  expect(input().props.value).toBe('draft');
});
test('the real measured composer group keeps send/input taps and consumes only an owned outside tap', async () => {
  const media = playback();
  let pointer: ((event: unknown) => boolean) | undefined;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoControls
        {...base}
        danmakuEnabled
        composerPlayback={media}
        registerComposerPointer={handler => {
          pointer = handler as (event: unknown) => boolean;
          return () => {
            pointer = undefined;
          };
        }}
      />,
      {
        createNodeMock: () => ({
          measureInWindow: (callback: Function) => callback(10, 100, 300, 33),
          blur: jest.fn(),
        }),
      },
    );
  });
  for (const node of tree.root.findAll(n =>
    jest.isMockFunction(n.instance?.measureInWindow),
  ))
    node.instance.measureInWindow.mockImplementation((callback: Function) =>
      callback(10, 100, 300, 33),
    );
  await Renderer.act(async () => input().props.onFocus());
  expect(pointer!({ nativeEvent: { pageX: 50, pageY: 110 } })).toBe(false);
  expect(media.play).not.toHaveBeenCalled();
  let consumed = false;
  await Renderer.act(async () => {
    consumed = pointer!({ nativeEvent: { pageX: 390, pageY: 200 } });
  });
  expect(consumed).toBe(true);
  expect(media.play).toHaveBeenCalledTimes(1);
});
test('removed native input callbacks cannot pause the compact player or overwrite its retained draft', async () => {
  const media = playback();
  await render({ danmakuEnabled: true, composerPlayback: media });
  await Renderer.act(async () => input().props.onChangeText('draft'));
  const old = input().props;
  await Renderer.act(async () =>
    tree.update(
      <PlayerVideoControls
        {...base}
        danmakuEnabled
        composerPlayback={media}
        viewportWidth={390}
      />,
    ),
  );
  await Renderer.act(async () => {
    old.onFocus();
    old.onChangeText('late');
  });
  expect(media.pause).not.toHaveBeenCalled();
  await Renderer.act(async () =>
    tree.update(
      <PlayerVideoControls {...base} danmakuEnabled composerPlayback={media} />,
    ),
  );
  expect(input().props.value).toBe('draft');
});
