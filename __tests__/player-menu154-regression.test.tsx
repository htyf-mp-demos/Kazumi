import React from 'react';
import { I18nManager } from 'react-native';
import jssdk from '@htyf-mp/js-sdk';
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
import { AppText } from '@/components/AppText';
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
test.each([{ viewportWidth: 800 }, { visible: false }])('late measurements cannot reopen a menu after controls change (%p)', async props => {
  const measurements: Function[] = [];
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerVideoControls {...base} />);
  });
  installMeasurements(done => measurements.push(done));
  await clickMore();
  expect(measurements).toHaveLength(1);
  await Renderer.act(async () =>
    tree.update(<PlayerVideoControls {...base} {...props} />),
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
  installMeasurements();
  await Renderer.act(async () => press('定时关闭 (14:59)'));
  await Renderer.act(async () => jest.advanceTimersByTime(1000));
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(2);
  await Renderer.act(async () => press('不开启'));
  expect(sourceTimedShutdown.getSnapshot().active).toBe(false);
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
  await Renderer.act(async () => {
    progress.props.onLayout({ nativeEvent: { layout: { width: 205 } } });
  });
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
  await Renderer.act(async () => {
    progress().props.onLayout({ nativeEvent: { layout: { width: 205 } } });
  });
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

test('a dialog interrupts a progress drag even if it closes before the finger lifts', async () => {
  const finish = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerVideoControls {...base}
      isCurrent={() => !sourceDialogRoutes.current}
      onSeekStart={() => 7} onSeekEnd={finish} />);
  });
  const progress = tree.root.findAll(n =>
    n.props.accessibilityLabel === '播放进度' && typeof n.props.onResponderGrant === 'function',
  )[0];
  const event = {
    nativeEvent: { locationX: 20 },
    touchHistory: {
      numberActiveTouches: 1, indexOfSingleActiveTouch: 0, mostRecentTimeStamp: 1,
      touchBank: [{ touchActive: true, currentPageX: 20, currentPageY: 10 }],
    },
  };
  await Renderer.act(async () => {
    progress.props.onLayout({ nativeEvent: { layout: { width: 205 } } });
  });
  await Renderer.act(async () => progress.props.onResponderGrant(event));
  await Renderer.act(async () => {
    void sourceDialogRoutes.show(() => null);
    sourceDialogRoutes.nativeDismissed(sourceDialogRoutes.current!.id);
  });
  expect(finish.mock.calls).toEqual([[true, 7]]);
  await Renderer.act(async () => progress.props.onResponderRelease(event));
  expect(finish.mock.calls).toEqual([[true, 7]]);
});

test('late submenu measurements cannot replace a newer request or reopen a toggled row', async () => {
  let current = true;
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerVideoControls {...base} isCurrent={() => current} />);
  });
  installMeasurements();
  await clickMore();
  const measure: Function[] = [];
  installMeasurements(done => measure.push(done));
  const press = (label: string) => tree.root.findAll(
    n => n.props.accessibilityRole === 'menuitem' &&
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function',
  )[0].props.onPress();

  await Renderer.act(async () => {
    press('倍速');
    press('视频比例');
    measure[1](200, 100, 144, 48);
    measure[0](200, 50, 144, 48);
  });
  const menus = () => tree.root.findAllByType(MaterialMenu);
  expect(menus()[1].props.items.map((item: { label: string }) => item.label))
    .toEqual(['自动', '裁切填充', '拉伸填充', '4:3']);
  await Renderer.act(async () => {
    press('倍速');
    press('倍速');
    measure[2](200, 50, 144, 48);
  });
  expect(menus()).toHaveLength(1);
  await Renderer.act(async () => {
    press('倍速');
    const row = tree.root.findAllByProps({ accessibilityLabel: '倍速' })
      .find(node => typeof node.props.onAccessibilityEscape === 'function')!;
    row.props.onAccessibilityEscape();
    measure[3](200, 50, 144, 48);
  });
  expect(menus()).toHaveLength(1);
  await Renderer.act(async () => {
    press('倍速');
    current = false;
    measure[4](200, 50, 144, 48);
  });
  expect(menus()).toHaveLength(1);
  await Renderer.act(async () => {
    current = true;
    press('倍速');
    measure[5](200, 50, 144, 48);
  });
  expect(menus()).toHaveLength(2);
});

test('a stale root measurement cannot move an open menu away from its anchor', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <MaterialMenu anchor={{ x: 100, y: 150, width: 48, height: 48 }}
        items={[{ label: '倍速' }]} onClose={() => {}} />,
    );
  });
  const callbacks: Function[] = [];
  installMeasurements(done => callbacks.push(done));
  const root = tree.root.findAll(node =>
    jest.isMockFunction(node.instance?.measureInWindow) && node.props.onLayout,
  )[0];
  await Renderer.act(async () => {
    root.props.onLayout();
    root.props.onLayout();
  });
  const left = () => tree.root.findAll(node =>
    node.props.style?.shadowOffset?.height === 2,
  )[0].props.style.start;
  await Renderer.act(async () => callbacks[1](30, 0, 320, 500));
  expect(left()).toBe(70);
  await Renderer.act(async () => callbacks[0](0, 0, 350, 500));
  expect(left()).toBe(70);
});

test('an open submenu follows its trigger as the parent menu scrolls', async () => {
  const { ScrollView } = require('react-native');
  await Renderer.act(async () => {
    tree = Renderer.create(
      <MaterialMenu
        anchor={{ x: 100, y: 150, width: 48, height: 48 }}
        items={[{ label: '倍速', children: [{ label: '1.0x' }] }]}
        onClose={() => {}}
      />,
    );
  });
  installMeasurements(done => done(200, 300, 144, 48));
  const trigger = tree.root.findAllByProps({ accessibilityLabel: '倍速' })
    .find(node => typeof node.props.onPress === 'function')!;
  const scroll = tree.root.findByType(ScrollView);
  const scrollTo = (y: number) =>
    scroll.props.onScroll({ nativeEvent: { contentOffset: { y } } });
  await Renderer.act(async () => scrollTo(20));
  await Renderer.act(async () => trigger.props.onPress());
  const submenu = () => tree.root.findAllByType(MaterialMenu)[1];
  const measuredAnchor = submenu().props.anchor;
  expect(submenu().props.anchorOffsetY).toBe(0);
  await Renderer.act(async () => scrollTo(56));
  expect(submenu().props.anchor).toBe(measuredAnchor);
  expect(submenu().props.anchorOffsetY).toBe(-36);
});
test.each([40, 0])('a submenu remeasures after scrolling to 40 and settling at %i', async finalOffset => {
  const { ScrollView } = require('react-native');
  await Renderer.act(async () => {
    tree = Renderer.create(
      <MaterialMenu anchor={{ x: 100, y: 150, width: 48, height: 48 }}
        items={[{ label: '倍速', children: [{ label: '1.0x' }] }]}
        onClose={() => {}} />,
    );
  });
  const measurements: Function[] = [];
  installMeasurements(done => measurements.push(done));
  const trigger = tree.root.findAllByProps({ accessibilityLabel: '倍速' })
    .find(node => typeof node.props.onPress === 'function')!;
  await Renderer.act(async () => trigger.props.onPress());
  await Renderer.act(async () => tree.root.findByType(ScrollView).props
    .onScroll({ nativeEvent: { contentOffset: { y: 40 } } }));
  if (finalOffset === 0) {
    await Renderer.act(async () => tree.root.findByType(ScrollView).props
      .onScroll({ nativeEvent: { contentOffset: { y: 0 } } }));
  }
  await Renderer.act(async () => measurements[0](200, 280, 144, 48));
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(1);
  expect(measurements).toHaveLength(2);
  await Renderer.act(async () => measurements[1](200, 300 - finalOffset, 144, 48));
  expect(tree.root.findAllByType(MaterialMenu)[1].props.anchor.y).toBe(300 - finalOffset);
});

test('player speed submenu measures its own labels at large system text sizes', async () => {
  const textWidth = jest.spyOn(require('@/services/flutter-font'), 'measureFlutterTextWidth')
    .mockImplementation((label: unknown) => label === '0.25x' ? 125.2 : 100);
  jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 400, height: 800, fontScale: 3, scale: 2 });
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerVideoControls {...base} />);
  });
  installMeasurements();
  await clickMore();
  installMeasurements();
  const speed = tree.root.findAll(
    node => node.props.accessibilityRole === 'menuitem' &&
      node.props.accessibilityLabel === '倍速' &&
      typeof node.props.onPress === 'function',
  )[0];
  await Renderer.act(async () => speed.props.onPress());
  const submenu = tree.root.findAllByType(MaterialMenu)[1];
  expect(textWidth).toHaveBeenCalledWith('0.25x', 42, 500, expect.closeTo(0.3));
  expect(submenu.props.width).toBe(159);
  expect(submenu.props.items.map((item: { label: string }) => item.label))
    .toContain('2.75x');
});

test.each([
  { windowWidth: 402, top: 148 },
  { windowWidth: 874, top: 92 },
])('speed submenu avoids a capsule from the current window ($windowWidth pt)', async ({
  windowWidth, top,
}) => {
  jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 402, height: 874, fontScale: 1, scale: 3 });
  jest.spyOn(jssdk, 'getMenuButtonBoundingClientRect').mockReturnValue({
    left: 300, right: 385, top: 70, bottom: 130,
    width: 85, height: 60, windowWidth,
  });
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerVideoControls {...base} />);
  });
  installMeasurements();
  await clickMore();
  installMeasurements();
  const speed = tree.root.findAll(
    node => node.props.accessibilityLabel === '倍速' &&
      typeof node.props.onPress === 'function',
  )[0];
  await Renderer.act(async () => speed.props.onPress());
  const childMenu = tree.root.findAllByType(MaterialMenu)[1];
  const panel = childMenu.findAllByProps({ testID: 'material-menu-panel' })
    .find(node => node.props.style?.top !== undefined)!;
  expect(panel.props.style.top).toBe(top);
});

test('menu viewport grows for measured large-text rows and caps at available height', async () => {
  const { ScrollView } = require('react-native');
  jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 400, height: 300, fontScale: 3, scale: 2 });
  await Renderer.act(async () => {
    tree = Renderer.create(
      <MaterialMenu
        anchor={{ x: 80, y: 110, width: 48, height: 48 }}
        items={[{ label: '倍速' }, { label: '超分辨率' }]}
        onClose={() => {}}
        screenPadding={0}
      />,
    );
  });
  const scroll = () => tree.root.findByType(ScrollView);
  expect(scroll().props.style.height).toBe(96);
  await Renderer.act(async () => scroll().props.onContentSizeChange(144, 160));
  expect(scroll().props.style.height).toBe(160);
  await Renderer.act(async () => scroll().props.onContentSizeChange(144, 320));
  // 300 pt screen minus 62/34 safe insets and 16 pt menu padding.
  expect(scroll().props.style.height).toBe(188);
});

test('accessibility escape closes a player submenu before releasing the root panel hold', async () => {
  const held = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerVideoControls {...base} onMenuVisibleChange={held} />);
  });
  installMeasurements();
  await clickMore();
  installMeasurements();
  const row = (label: string) => tree.root.findAll(
    node => node.props.accessibilityRole === 'menuitem' &&
      node.props.accessibilityLabel === label &&
      typeof node.props.onPress === 'function',
  )[0];
  await Renderer.act(async () => row('倍速').props.onPress());
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(2);
  await Renderer.act(async () => row('1.0x').props.onAccessibilityEscape());
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(1);
  expect(held).toHaveBeenLastCalledWith(true);
  await Renderer.act(async () => row('倍速').props.onAccessibilityEscape());
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(0);
  expect(held).toHaveBeenLastCalledWith(false);
});

test('reopening at the same anchor discards selection and focus callbacks from the previous opening', async () => {
  const anchor = { x: 80, y: 110, width: 48, height: 48 };
  const select = jest.fn();
  const close = jest.fn();
  const menu = (open: boolean) => (
    <MaterialMenu anchor={open ? anchor : null}
      items={[{ label: '倍速', onPress: select }]} onClose={close} />
  );
  const row = () => tree.root.findAllByProps({ accessibilityRole: 'menuitem' })
    .find(node => typeof node.props.style === 'function')!.props;
  await Renderer.act(async () => { tree = Renderer.create(menu(true)); });
  const previous = row();
  await Renderer.act(async () => tree.update(menu(false)));
  await Renderer.act(async () => tree.update(menu(true)));
  await Renderer.act(async () => {
    previous.onFocus();
    previous.onPress();
  });
  expect(select).not.toHaveBeenCalled();
  expect(row().style({ pressed: false }).backgroundColor).toBe('transparent');
  await Renderer.act(async () => row().onPress());
  expect(select).toHaveBeenCalledTimes(1);
});

test('a completed exit callback from an old animation cannot remove a reopened menu', async () => {
  const { Animated } = require('react-native');
  const callbacks: Array<(state: { finished: boolean }) => void> = [];
  jest.spyOn(Animated, 'parallel').mockImplementation(() => ({
    start: (done: (state: { finished: boolean }) => void) => callbacks.push(done),
    stop: jest.fn(),
    reset: jest.fn(),
  }));
  const anchor = { x: 80, y: 110, width: 48, height: 48 };
  const menu = (open: boolean) => (
    <MaterialMenu animated anchor={open ? anchor : null}
      items={[{ label: '倍速' }]} onClose={() => {}} />
  );
  await Renderer.act(async () => { tree = Renderer.create(menu(true)); });
  await Renderer.act(async () => tree.update(menu(false)));
  const oldExit = callbacks.at(-1)!;
  await Renderer.act(async () => tree.update(menu(true)));
  await Renderer.act(async () => oldExit({ finished: true }));
  expect(tree.root.findAllByProps({ accessibilityLabel: '倍速' }).length).toBeGreaterThan(0);
});

test('reopening a retained menu resets its content size and ignores old native measurements', async () => {
  const { ScrollView } = require('react-native');
  const anchor = { x: 80, y: 110, width: 48, height: 48 };
  const draw = (open: boolean) => (
    <MaterialMenu anchor={open ? anchor : null} items={[{ label: '倍速' }]}
      onClose={() => {}} animated />
  );
  await Renderer.act(async () => { tree = Renderer.create(draw(true)); });
  const scroll = () => tree.root.findByType(ScrollView);
  const oldMeasure = scroll().props.onContentSizeChange;
  await Renderer.act(async () => oldMeasure(144, 136));
  expect(scroll().props.style.height).toBe(136);
  await Renderer.act(async () => tree.update(draw(false)));
  await Renderer.act(async () => tree.update(draw(true)));
  expect(scroll().props.style.height).toBe(48);
  await Renderer.act(async () => oldMeasure(144, 200));
  expect(scroll().props.style.height).toBe(48);
  await Renderer.act(async () => scroll().props.onContentSizeChange(144, 81));
  expect(scroll().props.style.height).toBe(81);
});

test('a queued menu selection is rejected when its live row becomes disabled or changes', async () => {
  const anchor = { x: 80, y: 110, width: 48, height: 48 };
  const select = jest.fn();
  const replacement = jest.fn();
  const renderMenu = (label: string, disabled = false, onPress = select) => (
    <MaterialMenu anchor={anchor} items={[{ label, disabled, onPress }]}
      onClose={() => {}} />
  );
  const row = () => tree.root.findAllByProps({ accessibilityRole: 'menuitem' })
    .find(node => typeof node.props.onPress === 'function')!.props;
  await Renderer.act(async () => { tree = Renderer.create(renderMenu('倍速')); });
  const oldPress = row().onPress;
  await Renderer.act(async () => tree.update(renderMenu('倍速', true)));
  await Renderer.act(async () => oldPress());
  await Renderer.act(async () => tree.update(renderMenu('视频详情', false, replacement)));
  await Renderer.act(async () => oldPress());
  expect(select).not.toHaveBeenCalled();
  expect(replacement).not.toHaveBeenCalled();
  await Renderer.act(async () => row().onPress());
  expect(replacement).toHaveBeenCalledTimes(1);
});

test('a submenu closes when its parent becomes disabled and does not reopen on enable', async () => {
  const anchor = { x: 80, y: 110, width: 48, height: 48 };
  const menu = (disabled: boolean) => (
    <MaterialMenu anchor={anchor}
      items={[{ label: '倍速', disabled, children: [{ label: '1.0x' }] }]}
      onClose={() => {}} />
  );
  await Renderer.act(async () => { tree = Renderer.create(menu(false)); });
  installMeasurements();
  const open = () => tree.root.findAllByProps({ accessibilityLabel: '倍速' })
    .find(node => typeof node.props.onPress === 'function')!.props.onPress();
  await Renderer.act(async () => open());
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(2);
  await Renderer.act(async () => tree.update(menu(true)));
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(1);
  await Renderer.act(async () => tree.update(menu(false)));
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(1);
  installMeasurements();
  await Renderer.act(async () => open());
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(2);
});

test('a disabled menu row loses its focus and hover layers before it is enabled again', async () => {
  const anchor = { x: 24, y: 80, width: 48, height: 48 };
  const menu = (disabled: boolean) => (
    <MaterialMenu anchor={anchor} items={[{ label: '倍速', disabled }]}
      onClose={() => {}} />
  );
  const row = () => tree.root.findAllByProps({ accessibilityLabel: '倍速' })
    .find(node => typeof node.props.style === 'function')!.props;
  await Renderer.act(async () => { tree = Renderer.create(menu(false)); });
  await Renderer.act(async () => { row().onHoverIn(); row().onFocus(); });
  expect(row().style({ pressed: false }).backgroundColor).toMatch(/1a$/);
  await Renderer.act(async () => tree.update(menu(true)));
  await Renderer.act(async () => tree.update(menu(false)));
  expect(row().style({ pressed: false }).backgroundColor).toBe('transparent');
});

test('menu state layers prioritize focus and press and exclude disabled rows', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <MaterialMenu
        anchor={{ x: 24, y: 80, width: 48, height: 48 }}
        items={[{ label: '启用' }, { label: '禁用', disabled: true }]}
        onClose={() => {}}
      />,
    );
  });
  const row = (label: string) =>
    tree.root.findAllByProps({ accessibilityLabel: label })
      .find(node => typeof node.props.style === 'function')!.props;
  const color = (label: string, pressed = false) =>
    row(label).style({ pressed }).backgroundColor;
  expect(color('启用')).toBe('transparent');
  await Renderer.act(async () => row('启用').onHoverIn());
  expect(color('启用')).toMatch(/14$/);
  await Renderer.act(async () => row('启用').onFocus());
  expect(color('启用')).toMatch(/1a$/);
  await Renderer.act(async () => row('启用').onBlur());
  expect(color('启用')).toMatch(/14$/);
  expect(color('启用', true)).toMatch(/1a$/);
  await Renderer.act(async () => row('禁用').onFocus());
  expect(color('禁用', true)).toBe('transparent');
});

test('an open submenu hides the parent rows from accessibility until Back closes it', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <MaterialMenu anchor={{ x: 24, y: 80, width: 48, height: 48 }}
        items={[{ label: '倍速', children: [{ label: '1.0x' }] }]}
        onClose={() => {}} />,
    );
  });
  installMeasurements();
  const trigger = tree.root.findAllByProps({ accessibilityLabel: '倍速' })
    .find(node => typeof node.props.onPress === 'function')!;
  const panels = () => tree.root.findAllByProps({ testID: 'material-menu-panel' })
    .filter(node => node.props.importantForAccessibility !== undefined);
  await Renderer.act(async () => trigger.props.onPress());
  expect(panels().map(node => node.props.importantForAccessibility))
    .toContain('no-hide-descendants');
  await Renderer.act(async () => trigger.props.onAccessibilityEscape());
  expect(panels().map(node => node.props.importantForAccessibility))
    .not.toContain('no-hide-descendants');
});

test.each([
  [false, 104],
  [true, 120],
])('menu panel uses capsule clearance in its rendered direction (RTL %s)', async (rtl, top) => {
  jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 402, height: 874, scale: 3, fontScale: 1 });
  const previousDirection = I18nManager.isRTL;
  I18nManager.isRTL = rtl;
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(
        <MaterialMenu
          anchor={{ x: 85, y: 56, width: 48, height: 48 }}
          capsuleBounds={{ left: -9, top: 70, right: 76, bottom: 112 }}
          items={[{ label: '详情操作' }]}
          width={144}
          screenPadding={0}
          onClose={() => {}}
        />,
      );
    });
    const panel = tree.root.findAllByProps({ testID: 'material-menu-panel' })
      .find(node => node.props.style?.top !== undefined)!;
    const renderedTop = panel.props.style.top;
    expect(typeof renderedTop === 'number' ? renderedTop : renderedTop.__getValue())
      .toBe(top);
  } finally {
    I18nManager.isRTL = previousDirection;
  }
});

test('hover requests native focus only for enabled rows in the active menu', async () => {
  let active = true;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <MaterialMenu anchor={{ x: 24, y: 80, width: 48, height: 48 }}
        items={[{ label: '启用' }, { label: '禁用', disabled: true }, { label: '设置', requestFocusOnHover: false }]}
        onClose={() => {}} isCurrent={() => active} />,
    );
  });
  const row = (label: string) => tree.root.findAllByProps({ accessibilityLabel: label })
    .find(node => typeof node.props.onHoverIn === 'function')!;
  const enabled = row('启用'), disabled = row('禁用');
  const focus = jest.fn();
  for (const node of tree.root.findAll(n => jest.isMockFunction(n.instance?.measureInWindow)))
    node.instance.focus = focus;
  await Renderer.act(async () => { enabled.props.onHoverIn(); disabled.props.onHoverIn(); row('设置').props.onHoverIn(); });
  expect(focus).toHaveBeenCalledTimes(1);
  active = false;
  await Renderer.act(async () => enabled.props.onHoverIn());
  expect(focus).toHaveBeenCalledTimes(1);
});

test('a portrait safe-area update discards a menu measured before the player moved', async () => {
  let finishMeasurement: ((x: number, y: number, width: number, height: number) => void) | undefined;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoControls {...base} playerOrigin={{ x: 0, y: 0 }} />,
      { createNodeMock: () => ({ measureInWindow: jest.fn() }) },
    );
  });
  installMeasurements(done => { finishMeasurement = done as typeof finishMeasurement; });
  await clickMore();
  expect(finishMeasurement).toBeDefined();
  await Renderer.act(async () => {
    tree.update(<PlayerVideoControls {...base} playerOrigin={{ x: 0, y: 62 }} />);
  });
  await Renderer.act(async () => finishMeasurement?.(200, 4, 48, 48));
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(0);

  installMeasurements();
  await clickMore();
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(1);
});

test('a queued popup row or backdrop press does not act after the popup closes', async () => {
  const onPress = jest.fn();
  const onClose = jest.fn();
  const items = [{ label: '执行操作', onPress }];
  const menu = (open: boolean) => (
    <MaterialMenu
      anchor={open ? { x: 100, y: 150, width: 48, height: 48 } : null}
      items={items}
      onClose={onClose}
      animated
    />
  );
  await Renderer.act(async () => { tree = Renderer.create(menu(true)); });
  const getPress = (label: string) => tree.root.findAllByProps({ accessibilityLabel: label })
    .find(node => typeof node.props.onPress === 'function')!.props.onPress;
  const escape = () => tree.root.findAllByProps({ accessibilityLabel: '执行操作' })
    .find(node => typeof node.props.onAccessibilityEscape === 'function')!
    .props.onAccessibilityEscape;
  const oldEscape = escape();
  const pressRow = getPress('执行操作');
  const pressBackdrop = getPress('关闭菜单');
  await Renderer.act(async () => { tree.update(menu(false)); });
  await Renderer.act(async () => { pressRow(); pressBackdrop(); });
  expect(onPress).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  await Renderer.act(async () => { tree.update(menu(true)); });
  await Renderer.act(async () => { oldEscape(); });
  expect(onClose).not.toHaveBeenCalled();
  await Renderer.act(async () => { escape()(); });
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('hardware Back closes the submenu first and yields when another layer owns input', async () => {
  const { BackHandler } = require('react-native');
  const listeners: (() => boolean)[] = [];
  const subscription = jest.spyOn(BackHandler, 'addEventListener')
    .mockImplementation((_event: any, handler: any) => {
      listeners.push(handler);
      return { remove: () => listeners.splice(listeners.indexOf(handler), 1) };
    });
  const back = () => [...listeners].reverse().some(handler => handler());
  const close = jest.fn();
  let current = true;
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(
        <MaterialMenu
          anchor={{ x: 100, y: 150, width: 48, height: 48 }}
          items={[{ label: '倍速', children: [{ label: '1.0x' }] }]}
          onClose={close}
          isCurrent={() => current}
        />,
      );
    });
    installMeasurements();
    const row = tree.root.findAllByProps({ accessibilityLabel: '倍速' })
      .find(node => typeof node.props.onPress === 'function')!;
    await Renderer.act(async () => { row.props.onPress(); });
    expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(2);
    current = false;
    await Renderer.act(async () => { expect(back()).toBe(false); });
    expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(2);
    current = true;
    await Renderer.act(async () => { expect(back()).toBe(true); });
    expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(1);
    expect(close).not.toHaveBeenCalled();
    await Renderer.act(async () => { expect(back()).toBe(true); });
    expect(close).toHaveBeenCalledTimes(1);
  } finally {
    subscription.mockRestore();
  }
});

test('a more press received while covered cannot open the popup after the sheet closes', async () => {
  let current = false;
  const measurements: Function[] = [];
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerVideoControls {...base} isCurrent={() => current} />);
  });
  installMeasurements(done => measurements.push(done));
  await clickMore();
  current = true;
  await Renderer.act(async () => {
    measurements.splice(0).forEach(done => done(200, 100, 48, 48));
  });
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(0);
  await clickMore();
  await Renderer.act(async () => measurements[0](200, 100, 48, 48));
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(1);
});

test('a pending player menu measurement expires if a dialog covers the player', async () => {
  const measurements: Function[] = [];
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerVideoControls {...base} isCurrent={() => !sourceDialogRoutes.current} />);
  });
  installMeasurements(done => measurements.push(done));
  await clickMore();
  expect(measurements).toHaveLength(1);
  await Renderer.act(async () => {
    void sourceDialogRoutes.show(() => null);
    sourceDialogRoutes.nativeDismissed(sourceDialogRoutes.current!.id);
    measurements.shift()!(200, 100, 48, 48);
  });
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(0);
  await clickMore();
  await Renderer.act(async () => measurements.shift()!(200, 100, 48, 48));
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(1);
});

test('an open player menu cannot act after it has been covered by a dialog', async () => {
  const onMoreAction = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoControls {...base} onMoreAction={onMoreAction}
        isCurrent={() => !sourceDialogRoutes.current} />,
    );
  });
  installMeasurements();
  await clickMore();
  const oldPress = tree.root.findAllByProps({ accessibilityLabel: '弹幕切换' })
    .find(node => typeof node.props.onPress === 'function')!.props.onPress;
  await Renderer.act(async () => {
    void sourceDialogRoutes.show(() => null);
    sourceDialogRoutes.nativeDismissed(sourceDialogRoutes.current!.id);
    oldPress();
  });
  expect(onMoreAction).not.toHaveBeenCalled();
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(0);
  await clickMore();
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(1);
});

test('mouse holds overlap across HUD bars and menus without trapping touch input', async () => {
  const held = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerVideoControls {...base} onMenuVisibleChange={held} />);
  });
  const bar = (name: string) => tree.root.findAllByProps({
    testID: 'source-player-' + name + '-controls',
  })[0].props;
  const mouse = { nativeEvent: { pointerType: 'mouse', pointerId: 1 } };
  await Renderer.act(async () => bar('top').onPointerEnter({ nativeEvent: { pointerType: 'touch' } }));
  expect(held).toHaveBeenLastCalledWith(false);
  await Renderer.act(async () => bar('top').onPointerEnter(mouse));
  expect(held).toHaveBeenLastCalledWith(true);
  await Renderer.act(async () => bar('bottom').onPointerEnter(mouse));
  await Renderer.act(async () => bar('top').onPointerLeave(mouse));
  expect(held).toHaveBeenLastCalledWith(true);
  installMeasurements();
  await clickMore();
  await Renderer.act(async () => bar('bottom').onPointerLeave(mouse));
  expect(held).toHaveBeenLastCalledWith(true);
  await Renderer.act(async () => tree.root.findByType(MaterialMenu).props.onClose());
  expect(held).toHaveBeenLastCalledWith(false);
});

test('right HUD hover releases on rotation and removal, including the locked panel', async () => {
  jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 900, height: 500, fontScale: 1, scale: 2 });
  const held = jest.fn();
  const view = (fullscreen: boolean, locked = false) => (
    <PlayerVideoControls {...base} viewportWidth={900} fullscreen={fullscreen}
      locked={locked} onMenuVisibleChange={held} />
  );
  const right = () => tree.root.findAllByProps({ testID: 'source-player-right-controls' })[0].props;
  const mouse = { nativeEvent: { pointerType: 'mouse', pointerId: 1 } };
  await Renderer.act(async () => { tree = Renderer.create(view(true)); });
  const old = right();
  await Renderer.act(async () => old.onPointerEnter(mouse));
  expect(held).toHaveBeenLastCalledWith(true);
  await Renderer.act(async () => tree.update(view(false)));
  expect(held).toHaveBeenLastCalledWith(false);
  await Renderer.act(async () => tree.update(view(false, true)));
  expect(held).toHaveBeenLastCalledWith(false);
  await Renderer.act(async () => right().onPointerEnter(mouse));
  await Renderer.act(async () => old.onPointerEnter(mouse));
  expect(held).toHaveBeenLastCalledWith(true);
  await Renderer.act(async () => old.onPointerLeave(mouse));
  expect(held).toHaveBeenLastCalledWith(true);
  await Renderer.act(async () => right().onPointerCancel(mouse));
  expect(held).toHaveBeenLastCalledWith(false);
});

test('an open speed submenu follows a delayed portrait capsule and ignores earlier reads', async () => {
  jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 402, height: 874, fontScale: 1, scale: 3 });
  const rect = {
    left: 300, right: 385, top: 70, bottom: 130,
    width: 85, height: 60, windowWidth: 402, windowHeight: 874,
  };
  const landscape = { ...rect, windowWidth: 874, windowHeight: 402 };
  jest.spyOn(jssdk, 'getMenuButtonBoundingClientRect').mockReturnValue(landscape);
  let late!: (value: typeof rect) => void;
  const read = jest.spyOn(jssdk, 'getMenuButtonBoundingClientRectAsync')
    .mockImplementationOnce(() => new Promise(resolve => { late = resolve; }))
    .mockResolvedValueOnce(rect)
    .mockResolvedValue(landscape);
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerVideoControls {...base} />);
  });
  installMeasurements();
  await clickMore();
  installMeasurements();
  const speed = tree.root.findAll(
    node => node.props.accessibilityLabel === '倍速' &&
      typeof node.props.onPress === 'function',
  )[0];
  await Renderer.act(async () => speed.props.onPress());
  const top = () => tree.root.findAllByType(MaterialMenu)[1]
    .findAllByProps({ testID: 'material-menu-panel' })
    .find(node => node.props.style?.top !== undefined)!.props.style.top;
  expect(top()).toBe(92);
  await Renderer.act(async () => jest.advanceTimersByTime(125));
  expect(top()).toBe(148);
  await Renderer.act(async () => late({ ...rect, top: 5, bottom: 65 }));
  await Renderer.act(async () => jest.advanceTimersByTime(225));
  expect(top()).toBe(148);
  await Renderer.act(async () => tree.root.findAllByType(MaterialMenu)[0].props.onClose());
  const count = read.mock.calls.length;
  await Renderer.act(async () => jest.advanceTimersByTime(2000));
  expect(read).toHaveBeenCalledTimes(count);
});

test.each(['rotation', 'font scale', 'background'])('detail actions reject stale anchors after %s', async change => {
  const cycle = trackAppState();
  const { InfoActionsMenu } = require('@/components/InfoActionsMenu');
  const { parseBangumiItem } = require('@/types/bangumi');
  const size = jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 874, height: 402, fontScale: 1, scale: 3 });
  const item = parseBangumiItem({ id: 1, name: 'Test' });
  await Renderer.act(async () => {
    tree = Renderer.create(<InfoActionsMenu item={item} />);
  });
  let done!: Function;
  installMeasurements(callback => { done = callback; });
  const open = () => tree.root.findAll(node =>
    node.props.accessibilityLabel === '更多操作' && typeof node.props.onPress === 'function',
  )[0].props.onPress();
  await Renderer.act(async () => open());
  if (change === 'rotation')
    size.mockReturnValue({ width: 402, height: 874, fontScale: 1, scale: 3 });
  if (change === 'font scale')
    size.mockReturnValue({ width: 874, height: 402, fontScale: 1.6, scale: 3 });
  if (change === 'background') await cycle();
  await Renderer.act(async () => tree.update(<InfoActionsMenu item={item} />));
  await Renderer.act(async () => done(700, 10, 48, 48));
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(0);
  installMeasurements();
  await Renderer.act(async () => open());
  expect(tree.root.findByType(MaterialMenu).props.anchor.x).toBe(200);
});

test('collection menu uses host clearance and selecting the current status is a no-op', async () => {
  jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 402, height: 874, fontScale: 1, scale: 3 });
  jest.spyOn(jssdk, 'getMenuButtonBoundingClientRect').mockReturnValue({
    left: 300, right: 385, top: 70, bottom: 130, width: 85, height: 60,
    windowWidth: 402, windowHeight: 874,
  });
  const change = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerVideoControls {...base} collectType={1} onCollect={change} />);
  });
  installMeasurements(done => done(270, 62, 48, 48));
  const button = tree.root.findAllByType(PlayerIconButton).find(n => n.props.label === '在看')!;
  expect(button.props.showTooltip).not.toBe(false);
  await Renderer.act(async () => button.props.onPress());
  const menu = tree.root.findByType(MaterialMenu);
  const panel = menu.findAllByProps({ testID: 'material-menu-panel' })
    .find(node => node.props.style?.top !== undefined)!;
  const top = panel.props.style.top;
  expect(typeof top === 'number' ? top : top.__getValue()).toBeGreaterThanOrEqual(130);
  await Renderer.act(async () => menu.props.items[1].onPress());
  expect(change).not.toHaveBeenCalled();
  await Renderer.act(async () => menu.props.items[2].onPress());
  expect(change).toHaveBeenCalledWith(2);
});

test.each([true, false])('submenu moves accessibility focus into an enabled row and back to its trigger (selected %s)', async selected => {
  const { AccessibilityInfo } = require('react-native');
  const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockClear().mockImplementation(() => {});
  const anchor = { x: 24, y: 80, width: 48, height: 48 };
  const menu = (disabled = false) => (
    <MaterialMenu anchor={anchor} onClose={() => {}} items={[{
      label: '倍速', disabled, children: [
        { label: '不可用', disabled: true, selected: true },
        { label: '', divider: true },
        { label: '1.0x' },
        { label: '1.5x', selected },
      ],
    }]} />
  );
  const row = (label: string) => tree.root.findAllByProps({ accessibilityLabel: label })
    .find(node => typeof node.props.onPress === 'function')!;
  const target = (label: string) => row(label).findAll(n => jest.isMockFunction(n.instance?.measureInWindow))[0].instance;
  try {
    await Renderer.act(async () => { tree = Renderer.create(menu()); });
    installMeasurements();
    await Renderer.act(async () => row('倍速').props.onPress());
    expect(focus).toHaveBeenCalledTimes(1);
    const labels = tree.root.findAllByType(AppText);
    for (const label of ['倍速', '1.0x', '1.5x']) {
      expect(labels.find(node => node.props.children === label)?.props.style).toMatchObject({
        fontSize: 14, lineHeight: 20, fontWeight: '500', letterSpacing: 0.1,
      });
    }
    expect(focus.mock.calls[0][0]).toBe(target(selected ? '1.5x' : '1.0x'));
    await Renderer.act(async () => tree.update(menu()));
    expect(focus).toHaveBeenCalledTimes(1);
    await Renderer.act(async () => row('1.0x').props.onAccessibilityEscape());
    expect(focus).toHaveBeenCalledTimes(2);
    expect(focus.mock.calls[1][0]).toBe(target('倍速'));
    expect(focus.mock.calls[1][1]).toBe('focus');
    await Renderer.act(async () => row('倍速').props.onPress());
    expect(focus).toHaveBeenCalledTimes(3);
    await Renderer.act(async () => tree.update(menu(true)));
    expect(focus).toHaveBeenCalledTimes(3);
  } finally {
    focus.mockRestore();
  }
});

test('shows the selected speed in a short menu until the user starts scrolling', async () => {
  const { ScrollView } = require('react-native');
  const anchor = { x: 594, y: 334, width: 64, height: 48 };
  const draw = (open: boolean) => (
    <MaterialMenu anchor={open ? anchor : null} maxHeight={308}
      items={Array.from({ length: 12 }, (_, i) => ({
        label: ((i + 1) / 4).toFixed(2), selected: i === 11,
      }))} onClose={() => {}} />
  );
  await Renderer.act(async () => { tree = Renderer.create(draw(true)); });
  const list = () => tree.root.findByType(ScrollView);
  const selected = () => tree.root.findAllByProps({ testID: 'material-menu-selected-row' })[0].props;
  const layout = (y: number, height: number) => ({ nativeEvent: { layout: { y, height } } });
  const scroll = jest.spyOn(list().instance, 'scrollTo').mockImplementation(() => {});
  const old = selected();
  await Renderer.act(async () => {
    old.onLayout(layout(528, 48));
    list().props.onLayout(layout(0, 292));
    list().props.onContentSizeChange(144, 576);
  });
  expect(scroll).toHaveBeenLastCalledWith({ y: 284, animated: false });
  await Renderer.act(async () => selected().onLayout(layout(539, 61)));
  expect(scroll).toHaveBeenLastCalledWith({ y: 308, animated: false });
  await Renderer.act(async () => list().props.onScrollBeginDrag());
  scroll.mockClear();
  await Renderer.act(async () => {
    selected().onLayout(layout(550, 64));
    list().props.onLayout(layout(0, 244));
    list().props.onContentSizeChange(144, 614);
  });
  expect(scroll).not.toHaveBeenCalled();
  await Renderer.act(async () => tree.update(draw(false)));
  await Renderer.act(async () => tree.update(draw(true)));
  const reopened = jest.spyOn(list().instance, 'scrollTo').mockImplementation(() => {});
  await Renderer.act(async () => {
    old.onLayout(layout(600, 48));
    list().props.onLayout(layout(0, 292));
    list().props.onContentSizeChange(144, 576);
  });
  expect(reopened).not.toHaveBeenCalled();
  await Renderer.act(async () => selected().onLayout(layout(528, 48)));
  expect(reopened).toHaveBeenCalledWith({ y: 284, animated: false });
});

function trackAppState() {
  const changes = new Set<(state: string) => void>();
  jest.spyOn(require('react-native').AppState, 'addEventListener')
    .mockImplementation((event, listener) => {
      const callback = listener as (state: string) => void;
      if (event === 'change') changes.add(callback);
      return { remove: () => changes.delete(callback) };
    });
  return () => Renderer.act(async () => {
    for (const state of ['inactive', 'background', 'active'])
      changes.forEach(callback => callback(state));
  });
}

test('backgrounding retires open menus and invalidates pending anchors across resume', async () => {
  const cycle = trackAppState();
  const held = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerVideoControls {...base} onMenuVisibleChange={held} />);
  });
  let done!: Function;
  installMeasurements(callback => { done = callback; });
  await clickMore();
  await cycle();
  await Renderer.act(async () => done(200, 100, 48, 48));
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(0);
  installMeasurements();
  await clickMore();
  expect(held).toHaveBeenLastCalledWith(true);
  await cycle();
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(0);
  expect(held).toHaveBeenLastCalledWith(false);
  await clickMore();
  expect(held).toHaveBeenLastCalledWith(true);
});

test.each([false, true])('speed submenu tracks parent reflow while measurement is pending: %s', async pending => {
  const { ScrollView } = require('react-native');
  jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 874, height: 402, fontScale: 1, scale: 3 });
  const anchor = { x: 200, y: 330, width: 48, height: 48 };
  const menu = (left: number) => (
    <MaterialMenu anchor={anchor} screenPadding={0} capsuleBounds={null}
      viewportBounds={{ left, top: 0, right: 874, bottom: 402 }}
      items={[{ label: '倍速', children: [{ label: '1.0x' }] }]} onClose={() => {}} />
  );
  await Renderer.act(async () => { tree = Renderer.create(menu(0)); });
  const measurements: Function[] = [];
  installMeasurements(done => measurements.push(done));
  const trigger = tree.root.findAllByProps({ accessibilityLabel: '倍速' })
    .find(node => typeof node.props.onPress === 'function')!;
  const scroll = tree.root.findByType(ScrollView);
  await Renderer.act(async () => trigger.props.onPress());
  if (!pending) await Renderer.act(async () => measurements[0](200, 274, 192, 48));
  await Renderer.act(async () => {
    tree.update(menu(240));
    scroll.props.onContentSizeChange(192, 96);
  });
  if (pending) {
    await Renderer.act(async () => measurements[0](200, 274, 192, 48));
    expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(1);
    await Renderer.act(async () => measurements[1](240, 226, 192, 48));
  }
  const panel = () => tree.root.findAllByType(MaterialMenu)[1]
    .findAllByProps({ testID: 'material-menu-panel' }).find(n => n.props.style?.top !== undefined)!.props.style;
  expect(panel().top).toBe(218);
  expect(panel().start).toBe(432);
  await Renderer.act(async () => scroll.props.onScroll({ nativeEvent: { contentOffset: { y: 12 } } }));
  expect(panel().top).toBe(206);
});

test('a wrapping sibling moves the speed trigger without resetting submenu focus', async () => {
  const anchor = { x: 100, y: 10, width: 48, height: 48 };
  const focus = jest.spyOn(require('react-native').AccessibilityInfo, 'sendAccessibilityEvent')
    .mockImplementation(() => {});
  await Renderer.act(async () => {
    tree = Renderer.create(<MaterialMenu anchor={anchor} capsuleBounds={null}
      items={[{ label: '视频比例' }, { label: '倍速', children: [{ label: '2.0x' }] }]}
      onClose={() => {}} />);
  });
  const measurements: Function[] = [];
  installMeasurements(done => measurements.push(done));
  const trigger = tree.root.findAllByProps({ accessibilityLabel: '倍速' })
    .find(node => typeof node.props.onPress === 'function')!;
  const layout = () => tree.root.findAllByProps({ testID: 'material-menu-trigger-row' })[0].props.onLayout({
    nativeEvent: { layout: { x: 0, y: 80, height: 48, width: 192 } },
  });
  await Renderer.act(async () => trigger.props.onPress());
  await Renderer.act(async () => measurements[0](100, 114, 192, 48));
  const child = () => tree.root.findAllByType(MaterialMenu)[1];
  const original = child().props.anchor;
  focus.mockClear();
  await Renderer.act(async () => { layout(); layout(); });
  await Renderer.act(async () => {
    measurements[2](100, 146, 192, 48);
    measurements[1](100, 122, 192, 48);
  });
  expect(child().props.anchor).toBe(original);
  const panel = child().findAllByProps({ testID: 'material-menu-panel' }).find(n => n.props.style?.top !== undefined)!;
  expect(panel.props.style.top).toBe(138);
  expect(focus).not.toHaveBeenCalled();
  await Renderer.act(async () => layout());
  await Renderer.act(async () => trigger.props.onPress());
  await Renderer.act(async () => measurements[3](100, 180, 192, 48));
  expect(child()).toBeUndefined();
});
