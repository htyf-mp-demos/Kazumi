import Renderer from 'react-test-renderer';
import { Platform } from 'react-native';
import { showSuperResolutionDialog } from '@/components/SuperResolutionDialog';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { useSettingsStore } from '@/stores/settings-store';
import { showSourceMessage } from '@/services/source-toast';
import { SourceRuleDialog } from '@/components/SourceRuleDialog';
import { SourceConnectedButtons } from '@/components/SourceConnectedButtons';

jest.mock('@/components/SourceRuleDialog', () => ({
  SourceRuleDialog: ({ children }: any) => children,
}));
jest.mock('@/components/SourceConnectedButtons', () => ({
  SourceConnectedButtons: () => null,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/FlutterText', () => ({ FlutterText: () => null }));
jest.mock('@/services/source-toast', () => ({ showSourceMessage: jest.fn() }));

const original = Platform.OS;
let tree: Renderer.ReactTestRenderer;
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  for (const entry of sourceDialogRoutes.getSnapshot())
    sourceDialogRoutes.nativeDismissed(entry.id);
  Platform.OS = original;
  useSettingsStore.getState().reset();
  jest.clearAllMocks();
});

test.each(['cancel', 'apply', 'stale', 'disposed'])(
  'resolution preferences only commit on live apply (%s)',
  async action => {
    Platform.OS = 'ios';
    const result = showSuperResolutionDialog(
      () => action !== 'stale',
      () => action !== 'disposed',
    );
    await Renderer.act(async () => {
      tree = Renderer.create(<>{sourceDialogRoutes.current!.content}</>);
    });
    const groups = tree.root.findAllByType(SourceConnectedButtons);
    expect(groups).toHaveLength(1);
    await Renderer.act(async () => groups[0].props.onSelected(3));
    expect(
      useSettingsStore.getState().settings.defaultSuperResolutionMode,
    ).toBe(1);
    tree.root
      .findByType(SourceRuleDialog)
      .props.actions[action === 'cancel' ? 0 : 1].onPress();
    await Renderer.act(async () => {
      await result;
    });
    expect(
      useSettingsStore.getState().settings.defaultSuperResolutionMode,
    ).toBe(action === 'apply' ? 3 : 1);
    if (action === 'stale') {
      expect(showSourceMessage).toHaveBeenCalledWith(
        '播放内容已切换，本次超分辨率偏好未保存',
      );
    } else {
      expect(showSourceMessage).toHaveBeenCalledTimes(
        action === 'apply' ? 1 : 0,
      );
    }
  },
);
test('Android shader choice is stored together with the mode and cleared on player reset', async () => {
  Platform.OS = 'android';
  const result = showSuperResolutionDialog(
    () => true,
    () => true,
  );
  await Renderer.act(async () => {
    tree = Renderer.create(<>{sourceDialogRoutes.current!.content}</>);
  });
  const groups = tree.root.findAllByType(SourceConnectedButtons);
  expect(groups).toHaveLength(2);
  await Renderer.act(async () => {
    groups[0].props.onSelected(2);
    groups[1].props.onSelected(2);
  });
  tree.root.findByType(SourceRuleDialog).props.actions[1].onPress();
  await Renderer.act(async () => {
    await result;
  });
  expect(useSettingsStore.getState().settings).toMatchObject({
    defaultSuperResolutionMode: 2,
    superResolutionShader: 2,
  });
  await Renderer.act(async () => useSettingsStore.getState().resetPlayer());
  expect(useSettingsStore.getState().settings).toMatchObject({
    defaultSuperResolutionMode: 1,
    superResolutionShader: 1,
  });
});

test('help floats above or below its anchor and stays inside narrow windows', () => {
  const { hintPosition } = require('@/components/ResolutionHints');
  const anchor = { title: '档位', x: 40, y: 220, width: 32, height: 32 };
  expect(hintPosition(anchor, 402, 874, 312, 144)).toEqual({
    left: 40,
    top: 72,
  });
  expect(
    hintPosition({ ...anchor, x: 360, y: 28 }, 402, 874, 312, 144),
  ).toEqual({ left: 80, top: 64 });
  expect(hintPosition({ ...anchor, x: 155 }, 320, 600, 312, 144).left).toBe(0);
});

test('a rotated window rejects old help measurements and the new overlay lasts five seconds', async () => {
  jest.useFakeTimers();
  const rn = require('react-native');
  const dimensions = jest
    .spyOn(rn, 'useWindowDimensions')
    .mockReturnValue({ width: 402, height: 874, fontScale: 1, scale: 3 });
  const {
    SuperResolutionDialog,
  } = require('@/components/SuperResolutionDialog');
  const { ResolutionHint } = require('@/components/ResolutionHints');
  const render = () => <SuperResolutionDialog onClose={jest.fn()} />;
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(render());
    });
    const { AppText } = require('@/components/AppText');
    const header = tree.root.findAllByType(AppText)
      .find(node => node.props.children === '档位');
    expect(header?.props.numberOfLines).toBe(1);
    let done!: Function;
    const press = () =>
      tree.root
        .findAllByProps({ accessibilityLabel: '档位说明' })[0]
        .props.onPress({
          currentTarget: {
            measureInWindow: (cb: Function) => {
              done = cb;
            },
          },
        });
    await Renderer.act(async () => press());
    dimensions.mockReturnValue({
      width: 874,
      height: 402,
      fontScale: 1,
      scale: 3,
    });
    await Renderer.act(async () => tree.update(render()));
    await Renderer.act(async () => done(40, 200, 32, 32));
    expect(tree.root.findAllByType(ResolutionHint)).toHaveLength(0);
    await Renderer.act(async () => {
      press();
      done(100, 64, 32, 32);
    });
    const scroller = () => tree.root.findByType(rn.ScrollView).props;
    await Renderer.act(async () => scroller().onContentSizeChange(312, 620));
    expect(scroller().scrollEnabled).toBe(true);
    await Renderer.act(async () => scroller().onTouchStart());
    await Renderer.act(async () => jest.advanceTimersByTime(6000));
    expect(tree.root.findAllByType(ResolutionHint)).toHaveLength(1);
    await Renderer.act(async () => scroller().onTouchEnd());
    await Renderer.act(async () => jest.advanceTimersByTime(4999));
    expect(tree.root.findAllByType(ResolutionHint)).toHaveLength(1);
    await Renderer.act(async () => jest.advanceTimersByTime(1));
    expect(tree.root.findAllByType(ResolutionHint)).toHaveLength(0);
  } finally {
    dimensions.mockRestore();
    jest.useRealTimers();
  }
});

test('warning animates its measured height in both directions', async () => {
  const { Animated } = require('react-native');
  const { ResolutionWarning } = require('@/components/ResolutionHints');
  const timing = jest.spyOn(Animated, 'timing');
  const view = (visible: boolean) => (
    <ResolutionWarning text="警告" visible={visible} />
  );
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(view(false));
    });
    await Renderer.act(async () =>
      tree.root
        .findAll(n => typeof n.props.onLayout === 'function')[0]
        .props.onLayout({ nativeEvent: { layout: { height: 48 } } }),
    );
    await Renderer.act(async () => tree.update(view(true)));
    expect(timing).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ duration: 250, toValue: 48 }),
    );
    await Renderer.act(async () => tree.update(view(false)));
    expect(timing).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ duration: 250, toValue: 0 }),
    );
  } finally {
    timing.mockRestore();
  }
});

test('hover help tracks its owner and rejects measurements after exit or scrolling', async () => {
  jest.useFakeTimers();
  Platform.OS = 'android';
  const {
    SuperResolutionDialog,
  } = require('@/components/SuperResolutionDialog');
  const { ResolutionHint } = require('@/components/ResolutionHints');
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(<SuperResolutionDialog onClose={jest.fn()} />);
    });
    const button = (title: string) =>
      tree.root.findAllByProps({ accessibilityLabel: title + '说明' })[0].props;
    const callbacks: Array<() => void> = [];
    const event = {
      currentTarget: {
        measureInWindow: (done: Function) =>
          callbacks.push(() => done(32, 120, 32, 32)),
      },
    };
    const scroll = () =>
      tree.root.findByType(SourceRuleDialog).props.onBodyScroll();
    await Renderer.act(async () => {
      button('档位').onHoverIn(event);
      button('档位').onHoverOut();
      callbacks[0]();
    });
    expect(tree.root.findAllByType(ResolutionHint)).toHaveLength(0);
    await Renderer.act(async () => {
      button('档位').onHoverIn(event);
      button('着色器').onHoverIn(event);
      button('档位').onHoverOut();
      callbacks[2]();
      callbacks[1]();
    });
    await Renderer.act(async () => {
      jest.advanceTimersByTime(6000);
    });
    expect(tree.root.findByType(ResolutionHint).props.anchor.title).toBe(
      '着色器',
    );
    await Renderer.act(async () => scroll());
    expect(tree.root.findAllByType(ResolutionHint)).toHaveLength(0);
    await Renderer.act(async () => {
      button('档位').onHoverIn(event);
      scroll();
      callbacks[3]();
    });
    expect(tree.root.findAllByType(ResolutionHint)).toHaveLength(0);
  } finally {
    jest.useRealTimers();
  }
});

test('resolution help chooses the unobstructed side and limits large text to the available space', () => {
  const { hintFrame } = require('@/components/ResolutionHints');
  const anchor = { title: '档位', x: 340, y: 230, width: 32, height: 32 };
  const area = { left: 0, top: 62, right: 402, bottom: 840 };
  const capsule = { left: 282, top: 62, right: 392, bottom: 98 };
  expect(hintFrame(anchor, area, 312, 144, null)).toMatchObject({ left: 60, top: 82 });
  expect(hintFrame(anchor, area, 312, 144, capsule)).toMatchObject({ left: 60, top: 266 });
  const wide = { left: 62, top: 0, right: 812, bottom: 382 };
  expect(hintFrame({ ...anchor, x: 72, y: 150 }, wide, 312, 560, capsule))
    .toEqual({ left: 72, top: 186, maxHeight: 196 });
  expect(hintFrame({ ...anchor, x: 790, y: 315 }, wide, 312, 560, null))
    .toEqual({ left: 500, top: 0, maxHeight: 311 });
});
