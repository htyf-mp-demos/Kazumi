import React from 'react';
import Renderer from 'react-test-renderer';
import {
  Dimensions,
  Keyboard,
  StyleSheet,
  TextInput,
  Text as MockText,
  View as MockView,
} from 'react-native';
import {
  SourceRuleDialog,
  type RuleDialogAction,
} from '@/components/SourceRuleDialog';
import { showSourcePlayerSkipDialog, SourcePlayerSkipDialog } from '@/components/SourcePlayerSkipDialog';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { SourceTimerExpiryDialog } from '@/components/SourceTimedShutdownDialogs';
import { colors } from '@/theme/colors';
import { SourceThemeContext } from '@/theme/source-theme-context';
import { sourceThemeTarget } from '@/theme/source-theme-motion';
import { useSettingsStore } from '@/stores/settings-store';
import { withTiming } from 'react-native-reanimated';
const mockInsets = { top: 0, right: 0, bottom: 0, left: 0 };
const mockKeyboard = new Map<string, (e: any) => void>();
let mockViewport = { width: 1024, height: 768, y: 0 };
let mockHostParagraphRounding = false;
jest.mock('react-native-reanimated', () =>
  require('../test-support/image-field-native-mock.cjs'),
);
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => mockInsets,
}));
jest.mock('@/components/PageOverlay', () => ({
  PageOverlay: ({ children }: any) => children,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/components/FlutterText', () => ({ FlutterText: MockText }));
jest.mock('@/services/source-rule-dialog-text', () => ({
  measureRuleDialogText: (
    text: string,
    width: number,
    size: number,
    lineHeight: number,
  ) => {
    const advance =
      [...text].length * size + (mockHostParagraphRounding ? 0.4 : 0);
    const layoutWidth = mockHostParagraphRounding ? Math.floor(width) : width;
    return {
      width: advance,
      height:
        Math.max(1, Math.ceil(advance / Math.max(1, layoutWidth))) * lineHeight,
    };
  },
}));
let view: Renderer.ReactTestRenderer | undefined;
const dismiss = jest.fn(),
  press = jest.fn();
const actions: RuleDialogAction[] = [
  { kind: 'text', label: '取消', onPress: dismiss },
  { icon: 'clipboard', label: '复制链接', onPress: press },
];
const get = (id: string) => view!.root.findAllByProps({ testID: id })[0];
const style = (id: string) => StyleSheet.flatten(get(id).props.style);
const sample = (id: string) =>
  view!.root
    .findAllByProps({ testID: id })
    .map(n => StyleSheet.flatten(n.props.style))
    .find(s => s?.sample)!
    .sample();
function dimensions(width = 1024, height = 768, scale = 1) {
  mockViewport = { width, height, y: 0 };
  Dimensions.set({
    window: { width, height, scale: 3, fontScale: scale },
    screen: { width, height, scale: 3, fontScale: scale },
  });
}
async function mount(list = actions, mask = true) {
  await Renderer.act(async () => {
    view = Renderer.create(
      <SourceRuleDialog
        title="分享规则"
        icon="share"
        onClose={dismiss}
        maskDismiss={mask}
        actions={list}
      >
        <MockView style={{ height: 300 }} />
      </SourceRuleDialog>,
      {
        createNodeMock: () => ({
          measureInWindow: (cb: Function) =>
            cb(0, mockViewport.y, mockViewport.width, mockViewport.height),
        }),
      },
    );
  });
  await Renderer.act(async () => {
    get('source-rule-dialog-scroll').props.onContentSizeChange(480, 300);
  });
}
beforeEach(() => {
  dimensions();
  Object.assign(mockInsets, { top: 0, right: 0, bottom: 0, left: 0 });
  jest.clearAllMocks();
  mockKeyboard.clear();
  mockHostParagraphRounding = false;
  jest.spyOn(Keyboard, 'metrics').mockReturnValue(undefined);
  const subscribe = Keyboard.addListener.bind(Keyboard);
  jest.spyOn(Keyboard, 'addListener').mockImplementation((event, listener) => {
    mockKeyboard.set(event, listener);
    return subscribe(event, listener);
  });
});
afterEach(() => {
  Renderer.act(() => view?.unmount());
  view = undefined;
  jest.restoreAllMocks();
  useSettingsStore.getState().reset();
});
it('uses480content intrinsic width and distinct icon/title/content/action padding without expanding short scroll content', async () => {
  await mount();
  expect(style('source-rule-dialog-surface').width).toBe(528);
  expect(style('source-rule-dialog-content')).toMatchObject({
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 24,
  });
  expect(style('source-rule-dialog-icon')).toMatchObject({
    paddingTop: 24,
    paddingBottom: 16,
  });
  expect(style('source-rule-dialog-actions')).toMatchObject({
    height: 80,
    paddingLeft: 24,
    paddingRight: 24,
    paddingTop: 8,
    paddingBottom: 24,
  });
  const animated = view!.root
    .findAll(n => StyleSheet.flatten(n.props.style)?.sample)
    .map(n => StyleSheet.flatten(n.props.style).sample());
  expect(animated.some(s => s.height === 300)).toBe(true);
  expect(get('source-rule-dialog-scroll').props.keyboardShouldPersistTaps).toBe(
    'always',
  );
});
it('moves every action into its own end-aligned row when the combined row overflows', async () => {
  dimensions(350, 874);
  await mount([...actions, { kind: 'text', label: '保留', onPress: press }]);
  expect(style('source-rule-dialog-surface').width).toBe(302);
  expect(style('source-rule-dialog-actions').height).toBe(192);
  expect(
    ['取消', '复制链接', '保留'].map(
      label => style(`rule-dialog-button-${label}`).top,
    ),
  ).toEqual([0, 56, 112]);
});
it('separates40point material from48point click frame and preserves explicit destructive88by48minimum', async () => {
  await mount([
    { kind: 'text', label: '保留', onPress: press },
    {
      danger: true,
      label: '删除',
      minimumWidth: 88,
      minimumHeight: 48,
      onPress: press,
    },
  ]);
  expect(style('rule-dialog-action-保留')).toMatchObject({
    height: 40,
    top: 4,
    borderRadius: 20,
  });
  expect(style('rule-dialog-action-删除')).toMatchObject({
    width: 88,
    height: 48,
    top: 0,
    borderRadius: 24,
  });
});
it('scales padding down to8at2x while action padding and wrapped labels retain Source dimensions', async () => {
  dimensions(1024, 768, 2);
  await mount();
  expect(style('source-rule-dialog-surface').width).toBe(496);
  expect(style('source-rule-dialog-content').paddingHorizontal).toBe(8);
  expect(style('source-rule-dialog-icon').paddingTop).toBe(8);
  expect(style('rule-dialog-action-取消').height).toBeCloseTo(40.04);
  expect(style('rule-dialog-action-复制链接').paddingLeft).toBe(8);
  expect(style('rule-dialog-action-复制链接').gap).toBe(4);
});
it('does not restore an old viewport after a newer native keyboard layout measurement', async () => {
  dimensions(402, 874);
  jest.mocked(Keyboard.metrics).mockReturnValue({ screenY: 500, screenX: 0, width: 402, height: 374 });
  const pending: ((x: number, y: number, width: number, height: number) => void)[] = [];
  await mount();
  const root = view!.root.findAllByProps({ testID: 'source-rule-dialog-root' })
    .find(node => jest.isMockFunction(node.instance?.measureInWindow))!;
  root.instance.measureInWindow.mockImplementation((callback: typeof pending[number]) => {
    pending.push(callback);
  });
  await Renderer.act(async () => get('source-rule-dialog-root').props.onLayout({
    nativeEvent: { layout: { width: 402, height: 874 } },
  }));
  const first = pending[0];
  await Renderer.act(async () => get('source-rule-dialog-root').props.onLayout({
    nativeEvent: { layout: { width: 402, height: 500 } },
  }));
  await Renderer.act(async () => pending.at(-1)!(0, 0, 402, 500));
  await Renderer.act(async () => first(0, 0, 402, 874));
  expect(sample('source-rule-dialog-root').paddingBottom).toBe(24);
});

it('handles existing and moving docked keyboard against the measured root without deducting Android resize twice', async () => {
  dimensions(402, 874);
  Object.assign(mockInsets, { top: 59, bottom: 34 });
  jest
    .mocked(Keyboard.metrics)
    .mockReturnValue({ screenY: 500, screenX: 0, width: 402, height: 374 });
  await mount();
  expect(sample('source-rule-dialog-root').paddingBottom).toBe(398);
  mockViewport.height = 500;
  await Renderer.act(async () => {
    get('source-rule-dialog-root').props.onLayout({
      nativeEvent: { layout: { width: 402, height: 500 } },
    });
  });
  expect(sample('source-rule-dialog-root').paddingBottom).toBe(24);
  await Renderer.act(async () => {
    mockKeyboard.get('keyboardWillHide')?.({});
  });
  expect(sample('source-rule-dialog-root').paddingBottom).toBe(58);
  expect(
    jest
      .mocked(withTiming)
      .mock.calls.some(([, config]) => config?.duration === 100),
  ).toBe(true);
});
it('ignores floating keyboard and keeps disabled/busy actions and non-dismissible barrier inert', async () => {
  dimensions(402, 874);
  await mount(
    [{ label: '正在导入', icon: 'download', busy: true, onPress: press }],
    false,
  );
  expect(get('source-rule-dialog-barrier').props.onPress).toBeUndefined();
  const button = get('rule-dialog-button-正在导入');
  expect(button.props.disabled).toBe(true);
  expect(button.props.accessibilityState).toMatchObject({
    disabled: true,
    busy: true,
  });
  await Renderer.act(async () => {
    mockKeyboard.get('keyboardWillChangeFrame')?.({
      endCoordinates: { screenY: 400, width: 250, height: 300 },
    });
  });
  expect(sample('source-rule-dialog-root').paddingBottom).toBe(24);
});

it('keeps the default inset for a full-width keyboard frame away from the screen bottom', async () => {
  dimensions(402, 874);
  await mount();
  await Renderer.act(async () => {
    mockKeyboard.get('keyboardWillChangeFrame')?.({
      endCoordinates: { screenY: 400, width: 402, height: 300 },
    });
  });
  expect(sample('source-rule-dialog-root').paddingBottom).toBe(24);
});

it('does not reuse a keyboard frame extending beyond the rotated screen', async () => {
  dimensions(402, 874);
  jest.mocked(Keyboard.metrics).mockReturnValue({ screenY: 300, screenX: 0, width: 402, height: 574 });
  await mount();
  expect(sample('source-rule-dialog-root').paddingBottom).toBe(598);
  await Renderer.act(async () => dimensions(874, 402));
  expect(sample('source-rule-dialog-root').paddingBottom).toBe(24);
});

it('a closed dialog does not own keyboard subscriptions or render a portal surface', async () => {
  await Renderer.act(async () => {
    view = Renderer.create(
      <SourceRuleDialog
        visible={false}
        title="closed"
        icon="share"
        onClose={dismiss}
        actions={actions}
      />,
    );
  });
  expect(view!.toJSON()).toBeNull();
  expect(Keyboard.addListener).not.toHaveBeenCalled();
});

it('keeps fitting fractional action labels on one line when the host floors paragraph widths', async () => {
  dimensions(402, 874);
  mockHostParagraphRounding = true;
  await mount([
    { kind: 'text', label: '取消', onPress: dismiss },
    { icon: 'download', label: '导入规则', onPress: press },
  ]);
  expect(style('source-rule-dialog-actions').height).toBe(80);
  expect(style('rule-dialog-action-取消').height).toBe(40);
  const labels = view!.root
    .findAllByType(MockText)
    .filter(n => ['取消', '导入规则'].includes(n.props.children));
  const painted = labels.filter(
    n => StyleSheet.flatten(n.props.style)?.textAlign === 'center',
  );
  expect(
    painted.map(n => [
      n.props.intrinsic,
      StyleSheet.flatten(n.props.style).width,
    ]),
  ).toEqual([
    [true, 29],
    [true, 57],
  ]);
  // The material and tap frames still use the Source fractional advances.
  expect(style('rule-dialog-action-导入规则').width).toBeCloseTo(122.4);
});

it('retains genuine constrained wrapping instead of forcing long large-text actions onto one line', async () => {
  dimensions(300, 874, 3);
  mockHostParagraphRounding = true;
  const label = '较长的操作按钮文字';
  await mount([{ kind: 'text', label, onPress: press }]);
  const text = view!.root
    .findAllByType(MockText)
    .find(
      n =>
        n.props.children === label &&
        StyleSheet.flatten(n.props.style)?.textAlign === 'center',
    )!;
  expect(text.props.intrinsic).toBe(false);
  expect(StyleSheet.flatten(text.props.style).width).toBe(196);
  expect(style(`rule-dialog-action-${label}`).height).toBeCloseTo(120.12);
});

test('timer expiry uses the compact Flutter alert geometry without an icon slot', async () => {
  await Renderer.act(async () => {
    view = Renderer.create(
      <SourceTimerExpiryDialog repeat={press} onClose={dismiss} />,
    );
  });
  const visible = get('source-rule-dialog-surface').findAllByType(MockText);
  for (const label of ['定时关闭', '定时时间已到，视频已暂停', '重复', '关闭']) {
    expect(visible.find(text => text.props.children === label)?.props.nativePaint).toBe(true);
  }
  expect(style('source-rule-dialog-surface')).toMatchObject({
    width: 280,
    borderRadius: 28,
  });
  expect(style('source-rule-dialog-root')).toMatchObject({
    paddingLeft: 40,
    paddingRight: 40,
  });
  expect(view!.root.findAllByProps({ testID: 'source-rule-dialog-icon' })).toHaveLength(0);
  expect(style('source-rule-dialog-title-box').paddingTop).toBe(24);
  expect(style('source-rule-dialog-content')).toMatchObject({
    paddingTop: 16,
    paddingBottom: 24,
  });
  expect(get('source-rule-dialog-barrier').props.onPress).toBeUndefined();
});

test('skip seconds uses the M3 alert geometry and commits only accepted digits', async () => {
  await Renderer.act(async () => {
    view = Renderer.create(
      <SourcePlayerSkipDialog seconds={80} onClose={dismiss} />,
    );
  });
  expect(style('source-rule-dialog-surface').width).toBe(280);
  expect(view!.root.findAllByProps({ testID: 'source-rule-dialog-icon' })).toHaveLength(0);
  expect(get('source-rule-dialog-barrier').props.onPress).toBe(dismiss);
  const input = () => view!.root.findByType(TextInput);
  expect(input().props.cursorColor).toBe(colors.primary);
  expect(input().props.selectionHandleColor).toBe(colors.primary);
  expect(sample('source-skip-seconds-underline')).toEqual({
    height: 1, backgroundColor: colors.textSecondary,
  });
  await Renderer.act(async () => input().props.onFocus());
  expect(withTiming).toHaveBeenCalledWith(2, expect.objectContaining({ duration: 167 }));
  expect(sample('source-skip-seconds-underline')).toEqual({
    height: 2, backgroundColor: colors.primary,
  });
  await Renderer.act(async () => input().props.onBlur());
  expect(sample('source-skip-seconds-underline').height).toBe(1);
  await Renderer.act(async () => input().props.onChangeText('a1.2秒'));
  expect(input().props.value).toBe('12');
  await Renderer.act(async () => get('rule-dialog-button-取消').props.onPress());
  expect(dismiss).toHaveBeenCalledTimes(1);
  expect(dismiss).toHaveBeenCalledWith();
  await Renderer.act(async () => {
    input().props.onChangeText('4a5');
    get('rule-dialog-button-确定').props.onPress();
  });
  expect(dismiss).toHaveBeenLastCalledWith(45);
});

test('skip seconds confirm returns to the owning HUD before applying the value', async () => {
  showSourcePlayerSkipDialog(17, press, () => !sourceDialogRoutes.current);
  const dialog = sourceDialogRoutes.current!;
  try {
    await Renderer.act(async () => {
      view = Renderer.create(<>{dialog.content}</>);
    });
    await Renderer.act(async () => {
      view!.root.findByType(TextInput).props.onChangeText('2');
      get('rule-dialog-button-确定').props.onPress();
    });
    expect(press).toHaveBeenCalledTimes(1);
    expect(press).toHaveBeenCalledWith(2);
  } finally {
    const entry = sourceDialogRoutes.getSnapshot().find(e => e.id === dialog.id);
    if (entry) sourceDialogRoutes.complete(entry.id, entry.revision, true);
  }
});

it('measures custom timer actions in the inherited system font at large text sizes', async () => {
  dimensions(350, 874, 2);
  useSettingsStore.getState().set('useSystemFont', false);
  await Renderer.act(async () => {
    view = Renderer.create(
      <SourceThemeContext.Provider value={{ palette: colors, raw: sourceThemeTarget(colors, false, true) }}>
        <SourceRuleDialog variant="customTimer" title="自定义定时" actions={actions} onClose={dismiss}>
          <MockView />
        </SourceRuleDialog>
      </SourceThemeContext.Provider>,
    );
  });
  const probes = view!.root.findAllByType(MockText).filter(node =>
    node.props.children === '取消' && typeof node.props.onTextLayout === 'function',
  );
  expect(probes.length).toBeGreaterThan(0);
  expect(probes[0].props.style).toMatchObject({ fontFamily: undefined, fontSize: 28 });
});
