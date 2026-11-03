import React from 'react';
import Renderer from 'react-test-renderer';
import {
  PlayerIconButton,
  PlayerVideoControls,
} from '@/components/PlayerVideoControls';
import { MaterialMenu } from '@/components/MaterialMenu';
import { sourceTimedShutdown } from '@/services/source-timed-shutdown';
import { removeSourceToast } from '@/services/source-toast';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { useSettingsStore } from '@/stores/settings-store';
import { SourceDanmakuComposerField } from '@/components/SourceDanmakuComposerField';
import { FlutterText } from '@/components/FlutterText';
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
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
}));
let tree: Renderer.ReactTestRenderer;
beforeEach(() => {
  jest.useFakeTimers();
  useSettingsStore.getState().reset();
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  sourceTimedShutdown.cancel();
  removeSourceToast();
  for (const entry of sourceDialogRoutes.getSnapshot())
    sourceDialogRoutes.nativeDismissed(entry.id);
  jest.restoreAllMocks();
  jest.useRealTimers();
});
function installMeasurements(callback?: (done: Function) => void) {
  for (const node of tree.root.findAll(n =>
    jest.isMockFunction(n.instance?.measureInWindow),
  ))
    node.instance.measureInWindow.mockImplementation(
      callback ?? ((done: Function) => done(200, 100, 48, 48)),
    );
}
const base = {
  viewportWidth: 400,
  visible: true,
  time: 0,
  duration: 8,
  buffered: 8,
  paused: true,
  onSeek: () => {},
  onPlayPause: () => {},
};
test('long fullscreen titles stay within one ellipsized line', async () => {
  jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 900, height: 500, fontScale: 1, scale: 2 });
  const title = '很长的番剧标题'.repeat(12) + ' [第1集]';
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerVideoControls {...base} viewportWidth={900} fullscreen title={title} />);
  });
  const node = tree.root.findAllByType(FlutterText).find(item => item.props.children === title);
  expect(node?.props.numberOfLines).toBe(1);
  expect(node?.props.intrinsic).not.toBe(true);
});
async function clickMore() {
  await Renderer.act(async () =>
    tree.root
      .findAllByType(PlayerIconButton)
      .find(v => v.props.label === '更多选项')!
      .props.onPress(),
  );
}
test('more control opens original popup with a direct dedicated danmaku settings action', async () => {
  const legacy = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoControls
        viewportWidth={400}
        visible
        time={0}
        duration={8}
        buffered={8}
        paused
        onSeek={() => {}}
        onPlayPause={() => {}}
        onTools={legacy}
      />,
      {
        createNodeMock: () => ({
          measureInWindow: (done: Function) => done(200, 100, 48, 48),
        }),
      },
    );
  });
  installMeasurements();
  await Renderer.act(async () =>
    tree.root
      .findAllByType(PlayerIconButton)
      .find(v => v.props.label === '更多选项')!
      .props.onPress(),
  );
  const menus = tree.root.findAllByType(MaterialMenu);
  expect(menus.length).toBeGreaterThan(0);
  expect(menus[0].props.items.map((v: { label: string }) => v.label)).toEqual([
    '视频比例',
    '倍速',
    '超分辨率',
    '一起看',
    '弹幕切换',
    '弹幕设置',
    '视频详情',
    '远程投屏',
    '外部播放',
    '定时关闭',
  ]);
  expect(legacy).not.toHaveBeenCalled();
});

test('a new menu visibility listener does not revoke the mounted control owner', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoControls {...base} onMenuVisibleChange={() => {}} />,
    );
  });
  await Renderer.act(async () =>
    tree.update(
      <PlayerVideoControls {...base} onMenuVisibleChange={() => {}} />,
    ),
  );
  installMeasurements();
  await clickMore();
  expect(tree.root.findAllByType(MaterialMenu).length).toBeGreaterThan(0);
});

test('closing a submenu retains the root hold until the root menu closes', async () => {
  const held = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoControls {...base} onMenuVisibleChange={held} />,
    );
  });
  installMeasurements();
  await clickMore();
  installMeasurements();
  const speed = tree.root.findAll(
    n =>
      n.props.accessibilityRole === 'menuitem' &&
      n.props.accessibilityLabel === '倍速' &&
      typeof n.props.onPress === 'function',
  )[0];
  await Renderer.act(async () => speed.props.onPress());
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(2);
  expect(held).toHaveBeenLastCalledWith(true);
  await Renderer.act(async () =>
    tree.root.findAllByType(MaterialMenu)[1].props.onClose(),
  );
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(1);
  expect(held).toHaveBeenLastCalledWith(true);
  await Renderer.act(async () =>
    tree.root.findByType(MaterialMenu).props.onClose(),
  );
  expect(held).toHaveBeenLastCalledWith(false);
});
test('late measurements cannot reopen a menu after resizing', async () => {
  const measurements: Function[] = [];
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerVideoControls {...base} />);
  });
  installMeasurements(done => measurements.push(done));
  await clickMore();
  expect(measurements).toHaveLength(1);
  await Renderer.act(async () =>
    tree.update(<PlayerVideoControls {...base} viewportWidth={800} />),
  );
  await Renderer.act(async () => measurements[0](200, 100, 48, 48));
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(0);
});
test('dedicated danmaku settings selection closes the popup before requesting the destination', async () => {
  const received: string[] = [],
    held = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoControls
        {...base}
        onMenuVisibleChange={held}
        onMoreAction={action => received.push(action)}
      />,
    );
  });
  installMeasurements();
  await clickMore();
  const entry = tree.root.findAll(
    n =>
      n.props.accessibilityRole === 'menuitem' &&
      n.props.accessibilityLabel === '弹幕设置' &&
      typeof n.props.onPress === 'function',
  )[0];
  await Renderer.act(async () => entry.props.onPress());
  expect(received).toEqual(['settings']);
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(0);
  expect(held).toHaveBeenLastCalledWith(false);
});

test('an old selected popup callback cannot request the same destination again after close', async () => {
  const received: string[] = [];
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoControls
        {...base}
        onMoreAction={action => received.push(action)}
      />,
    );
  });
  installMeasurements();
  await clickMore();
  const select = tree.root.findAll(
    n =>
      n.props.accessibilityRole === 'menuitem' &&
      n.props.accessibilityLabel === '弹幕设置' &&
      typeof n.props.onPress === 'function',
  )[0].props.onPress;
  await Renderer.act(async () => select());
  await Renderer.act(async () => select());
  expect(received).toEqual(['settings']);
});

test('preset countdown is live when reopening the original timer submenu', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerVideoControls {...base} />);
  });
  installMeasurements();
  await clickMore();
  installMeasurements();
  const press = (label: string) =>
    tree.root
      .findAll(
        n =>
          n.props.accessibilityRole === 'menuitem' &&
          n.props.accessibilityLabel === label &&
          typeof n.props.onPress === 'function',
      )[0]
      .props.onPress();
  await Renderer.act(async () => press('定时关闭'));
  await Renderer.act(async () => press('15 分钟'));
  expect(sourceTimedShutdown.getSnapshot().minutes).toBe(15);
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(0);
  await Renderer.act(async () => jest.advanceTimersByTime(1000));
  installMeasurements();
  await clickMore();
  expect(tree.root.findByType(MaterialMenu).props.items.at(-1).label).toBe(
    '定时关闭 (14:59)',
  );
});
test('custom timer owner is the page rather than the closed popup or replaced native item', async () => {
  let nativeCurrent = true,
    pageCurrent = true;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoControls
        {...base}
        isCurrent={() => nativeCurrent}
        isTimerOwnerCurrent={() => pageCurrent}
      />,
    );
  });
  installMeasurements();
  await clickMore();
  installMeasurements();
  const press = (label: string) =>
    tree.root
      .findAll(
        n =>
          n.props.accessibilityRole === 'menuitem' &&
          n.props.accessibilityLabel === label &&
          typeof n.props.onPress === 'function',
      )[0]
      .props.onPress();
  await Renderer.act(async () => press('定时关闭'));
  await Renderer.act(async () => press('自定义'));
  const entry = sourceDialogRoutes.getSnapshot().at(-1)!;
  nativeCurrent = false;
  await Renderer.act(async () => tree.unmount());
  const isCurrent = (
    entry.content as React.ReactElement<{ isCurrent: () => boolean }>
  ).props.isCurrent;
  expect(isCurrent()).toBe(true);
  pageCurrent = false;
  expect(isCurrent()).toBe(false);
});

test('healthy wide controls expose the original dedicated current-canvas settings button', async () => {
  jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 900, height: 500, fontScale: 1, scale: 2 });
  const requested: string[] = [];
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoControls
        {...base}
        viewportWidth={900}
        fullscreen
        danmakuEnabled
        onMoreAction={action => requested.push(action)}
      />,
    );
  });
  const settings = tree.root
    .findAllByType(PlayerIconButton)
    .find(n => n.props.label === '弹幕设置');
  expect(settings).toBeDefined();
  await Renderer.act(async () => settings!.props.onPress());
  expect(requested).toEqual(['settings']);
});
test('height-only window changes revoke an outstanding menu measurement', async () => {
  const dimensions = jest.spyOn(require('react-native'), 'useWindowDimensions');
  dimensions.mockReturnValue({
    width: 400,
    height: 900,
    fontScale: 1,
    scale: 2,
  });
  const measurements: Function[] = [];
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerVideoControls {...base} />);
  });
  installMeasurements(done => measurements.push(done));
  await clickMore();
  dimensions.mockReturnValue({
    width: 400,
    height: 700,
    fontScale: 1,
    scale: 2,
  });
  await Renderer.act(async () =>
    tree.update(<PlayerVideoControls {...base} />),
  );
  await Renderer.act(async () => measurements[0](200, 100, 48, 48));
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(0);
});
test('replacing the active progress widget on compact-wide transition releases its hold', async () => {
  jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 900, height: 500, fontScale: 1, scale: 2 });
  const held = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoControls {...base} onMenuVisibleChange={held} />,
    );
  });
  const progress = tree.root.findAll(
    n =>
      n.props.accessibilityLabel === '播放进度' &&
      typeof n.props.onResponderGrant === 'function',
  )[0];
  const event = {
    nativeEvent: { locationX: 20 },
    touchHistory: {
      numberActiveTouches: 1,
      indexOfSingleActiveTouch: 0,
      mostRecentTimeStamp: 1,
      touchBank: [{ touchActive: true, currentPageX: 20, currentPageY: 10 }],
    },
  };
  await Renderer.act(async () => progress.props.onResponderGrant(event));
  expect(held).toHaveBeenLastCalledWith(true);
  await Renderer.act(async () =>
    tree.update(
      <PlayerVideoControls
        {...base}
        viewportWidth={900}
        fullscreen
        onMenuVisibleChange={held}
      />,
    ),
  );
  expect(held).toHaveBeenLastCalledWith(false);
});

test('fullscreen releases the existing editor hold without discarding focus and a later focus reacquires it', async () => {
  jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 900, height: 500, fontScale: 1, scale: 2 });
  const held = jest.fn();
  const view = (fullscreen: boolean) => (
    <PlayerVideoControls {...base} viewportWidth={900} fullscreen={fullscreen}
      danmakuEnabled onMenuVisibleChange={held} />
  );
  await Renderer.act(async () => { tree = Renderer.create(view(false)); });
  const field = () => tree.root.findByType(SourceDanmakuComposerField);
  await Renderer.act(async () => field().props.onFocus());
  expect(held).toHaveBeenLastCalledWith(true);
  await Renderer.act(async () => tree.update(view(true)));
  expect(held).toHaveBeenLastCalledWith(false);
  expect(field()).toBeDefined();
  await Renderer.act(async () => field().props.onBlur());
  await Renderer.act(async () => field().props.onFocus());
  expect(held).toHaveBeenLastCalledWith(true);
});

test('fullscreen releases an active drag hold without ending the drag; a later drag can hold again', async () => {
  jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 900, height: 500, fontScale: 1, scale: 2 });
  const held = jest.fn(), finish = jest.fn();
  const view = (fullscreen: boolean) => (
    <PlayerVideoControls {...base} viewportWidth={900} fullscreen={fullscreen}
      onSeekStart={() => 7} onSeekEnd={finish} onMenuVisibleChange={held} />
  );
  await Renderer.act(async () => { tree = Renderer.create(view(false)); });
  const progress = () => tree.root.findAll(n =>
    n.props.accessibilityLabel === '播放进度' && typeof n.props.onResponderGrant === 'function',
  )[0];
  const event = {
    nativeEvent: { locationX: 20 },
    touchHistory: {
      numberActiveTouches: 1, indexOfSingleActiveTouch: 0, mostRecentTimeStamp: 1,
      touchBank: [{ touchActive: true, currentPageX: 20, currentPageY: 10 }],
    },
  };
  await Renderer.act(async () => progress().props.onResponderGrant(event));
  expect(held).toHaveBeenLastCalledWith(true);
  await Renderer.act(async () => tree.update(view(true)));
  expect(held).toHaveBeenLastCalledWith(false);
  expect(finish).not.toHaveBeenCalled();
  await Renderer.act(async () => progress().props.onResponderRelease(event));
  expect(finish).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => progress().props.onResponderGrant(event));
  expect(held).toHaveBeenLastCalledWith(true);
});
