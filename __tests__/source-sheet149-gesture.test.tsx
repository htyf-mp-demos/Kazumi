import Renderer from 'react-test-renderer';
import { View as MockView, Text as MockText } from 'react-native';
import { SourceRouteBottomSheet } from '@/components/SourceRouteBottomSheet';
import { SourceDialogRouteContext } from '@/components/SourceDialogRouteContext';
import { withTiming, cancelAnimation, runOnJS } from 'react-native-reanimated';
import { storage } from '@/services/storage';
let mockPan: any;
const mockInk = {
  begin: jest.fn(),
  confirm: jest.fn(),
  cancel: jest.fn(),
  resize: jest.fn(),
  layer: null,
};
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/catalog-action139-native-mock.cjs'),
  withSpring: jest.fn(() => 1),
  ReduceMotion: { Never: 'never' },
  runOnUI: (f: Function) => f,
  runOnJS: jest.fn((f: Function) => f),
  Easing: { linear: (t: number) => t, bezier: () => (t: number) => t },
}));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: (p: any) => p.children,
  usePanGesture: (config: any) => {
    mockPan = config;
    return config;
  },
  ScrollView: require('react-native').ScrollView,
  FlatList: require('react-native').FlatList,
}));
jest.mock('@gorhom/bottom-sheet', () => {
  const React = require('react'),
    Native = require('react-native');
  return {
    BottomSheetModalProvider: (p: any) => p.children,
    BottomSheetScrollView: React.forwardRef((p: any, ref: any) => (
      <Native.ScrollView {...p} ref={ref} />
    )),
    BottomSheetFlatList: React.forwardRef((p: any, ref: any) => (
      <Native.FlatList {...p} ref={ref} />
    )),
  };
});
jest.mock('@/components/SourcePickerSheet', () => ({
  ...jest.requireActual('@/components/SourcePickerSheet'),
  SourceAdaptiveSheet: (p: any) => <MockView testID="adaptive" {...p} />,
}));
jest.mock('@/components/FlutterText', () => ({ FlutterText: MockText }));
jest.mock('@/components/FlutterLabel', () => ({ FlutterLabel: MockText }));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: (p: any) => <MockView testID="loading" {...p} />,
}));
jest.mock('@/components/AppIcon', () => ({
  AppIcon: (p: any) => <MockView testID="icon" {...p} />,
}));
jest.mock('@/components/PageOverlay', () => ({
  PageOverlay: (p: any) => p.children,
}));
jest.mock('@/components/SourceInkRipple', () => ({
  useSourceInkRipple: () => mockInk,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
}));
let tree: Renderer.ReactTestRenderer;
const close = jest.fn();
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  jest.restoreAllMocks();
  jest.clearAllMocks();
  storage.remove('danmakuSearchHistory_42');
});

const progress = { value: 1 };
const finish = jest.fn();
let reversing = false,
  active = true;
async function sheet(enableDrag = true) {
  await Renderer.act(async () => {
    const content = (
      <SourceDialogRouteContext.Provider
        value={{
          id: 99,
          progress: progress as any,
          isCurrent: active,
          reversing,
          completeForward: finish,
        }}
      >
        <SourceRouteBottomSheet expanded enableDrag={enableDrag} onClose={close}>
          <MockText>内容</MockText>
        </SourceRouteBottomSheet>
      </SourceDialogRouteContext.Provider>
    );
    if (tree) tree.update(content);
    else tree = Renderer.create(content);
  });
  const surface = tree.root.findAllByProps({
    testID: 'source-route-sheet-surface',
  })[0];
  await Renderer.act(async () =>
    surface.props.onLayout({ nativeEvent: { layout: { height: 500 } } }),
  );
}
beforeEach(() => {
  progress.value = 1;
  reversing = false;
  active = true;
  tree = undefined as any;
});
function start(delta: number) {
  mockPan.onActivate({});
  mockPan.onUpdate({ changeY: delta });
}
function end(velocityY = 0, canceled = false) {
  mockPan.onDeactivate({ velocityY, canceled });
}
function motion() {
  const anchor = tree.root.findAllByProps({
    testID: 'source-route-sheet-anchor',
  })[0];
  return anchor.props.style.find((s: any) => s?.sample)?.sample();
}
test('drag writes the original controller by delta / current child height', async () => {
  await sheet();
  await Renderer.act(async () => start(100));
  expect(progress.value).toBeCloseTo(0.8);
  expect(cancelAnimation).toHaveBeenCalledWith(progress);
  expect(parseFloat(motion().transform[0].translateY)).toBeCloseTo(20);
});
test.each([
  [0.49, 0, true],
  [0.5, 0, false],
  [0.8, 700, false],
  [0.8, 701, true],
])(
  'Source close threshold p=%s velocity=%s closes=%s',
  async (p, v, closes) => {
    await sheet();
    await Renderer.act(async () => {
      start((1 - p) * 500);
      end(v);
    });
    expect(close).toHaveBeenCalledTimes(closes ? 1 : 0);
    if (!closes)
      expect(
        jest.mocked(withTiming).mock.calls.at(-1)?.[1]?.duration,
      ).toBeCloseTo(250 * (1 - p));
  },
);
test('cancel restores the current partial controller and does not pop', async () => {
  await sheet();
  await Renderer.act(async () => {
    start(400);
    end(900, true);
  });
  expect(close).not.toHaveBeenCalled();
  expect(jest.mocked(withTiming).mock.calls.at(-1)?.[1]?.duration).toBeCloseTo(
    200,
  );
});
test('finalize without deactivate restores an activated drag exactly once', async () => {
  await sheet();
  await Renderer.act(async () => {
    start(100);
    mockPan.onFinalize({ canceled: true });
    mockPan.onFinalize({ canceled: true });
  });
  const restores = jest
    .mocked(withTiming)
    .mock.calls.filter(c => c[1]?.duration === 50);
  expect(restores).toHaveLength(1);
  expect(close).not.toHaveBeenCalled();
});
test('external reverse disables queued drag callbacks without replacing the reverse clock', async () => {
  await sheet();
  await Renderer.act(async () => start(100));
  const queued = mockPan;
  reversing = true;
  active = false;
  await sheet();
  expect(parseFloat(motion().transform[0].translateY)).toBeCloseTo(20);
  const count = jest.mocked(withTiming).mock.calls.length;
  await Renderer.act(async () => {
    queued.onUpdate({ changeY: 50 });
    queued.onDeactivate({ velocityY: 0, canceled: true });
    queued.onFinalize({ canceled: true });
  });
  expect(progress.value).toBeCloseTo(0.8);
  expect(jest.mocked(withTiming).mock.calls).toHaveLength(count);
  expect(close).not.toHaveBeenCalled();
});
test('a disposed gesture cannot restore or close its former route', async () => {
  await sheet();
  const queued = mockPan;
  await Renderer.act(async () => tree.unmount());
  await Renderer.act(async () => {
    queued.onActivate({});
    queued.onUpdate({ changeY: 400 });
    queued.onDeactivate({ velocityY: 900, canceled: false });
  });
  expect(progress.value).toBe(1);
  expect(close).not.toHaveBeenCalled();
});

test('a drag dismissal queued before a cover cannot close the sheet after uncover', async () => {
  await sheet();
  await Renderer.act(async () => start(100));
  let deliver: (() => void) | undefined;
  jest.mocked(runOnJS).mockImplementationOnce(callback => (...args) => {
    deliver = () => callback(...args);
  });
  await Renderer.act(async () => end(900));
  expect(deliver).toBeDefined();
  active = false;
  await sheet();
  active = true;
  await sheet();
  await Renderer.act(async () => deliver?.());
  expect(close).not.toHaveBeenCalled();
  expect(progress.value).toBe(1);
  await Renderer.act(async () => {
    start(100);
    end(900);
  });
  expect(close).toHaveBeenCalledTimes(1);
});

test('only vertical primary displacement activates a sheet drag', async () => {
  await sheet();
  expect(mockPan.minDistance).toBeUndefined();
  expect(mockPan.activeOffsetY).toEqual([-18, 18]);
  expect(mockPan.failOffsetX).toEqual([-18, 18]);
});

test('cover retains the active drag pose and uncover resumes its remaining forward clock', async () => {
  await sheet();
  await Renderer.act(async () => start(100));
  active = false;
  await sheet();
  expect(progress.value).toBeCloseTo(0.8);
  expect(parseFloat(motion().transform[0].translateY)).toBeCloseTo(20);
  active = true;
  await sheet();
  expect(jest.mocked(withTiming).mock.calls.at(-1)?.[1]?.duration).toBeCloseTo(
    50,
  );
  expect(progress.value).toBe(1);
});

test('a covered or reopened sheet ignores queued accessibility and backdrop dismissals', async () => {
  await sheet();
  const barrier = tree.root.findAllByProps({ accessibilityLabel: '纱罩' })
    .find(node => typeof node.props.onPress === 'function')!;
  const handle = tree.root.findAllByProps({ accessibilityLabel: '关闭' })
    .find(node => typeof node.props.onAccessibilityAction === 'function')!;
  const press = barrier.props.onPress;
  const dismiss = handle.props.onAccessibilityAction;
  active = false;
  await sheet();

  await Renderer.act(async () => {
    press();
    dismiss({ nativeEvent: { actionName: 'dismiss' } });
  });
  expect(close).not.toHaveBeenCalled();

  active = true;
  await sheet();
  await Renderer.act(async () => {
    press();
    dismiss({ nativeEvent: { actionName: 'dismiss' } });
  });
  expect(close).not.toHaveBeenCalled();
  const reopenedHandle = tree.root.findAllByProps({ accessibilityLabel: '关闭' })
    .find(node => typeof node.props.onAccessibilityAction === 'function')!;
  await Renderer.act(async () =>
    reopenedHandle.props.onAccessibilityAction({ nativeEvent: { actionName: 'dismiss' } }),
  );
  expect(close).toHaveBeenCalledTimes(1);
});

test('accessibility escape works without a drag handle and respects route ownership', async () => {
  await sheet(false);
  const modal = () => tree.root.findAllByProps({ accessibilityViewIsModal: true })[0];
  const escape = modal().props.onAccessibilityEscape;
  await Renderer.act(async () => { escape(); });
  expect(close).toHaveBeenCalledTimes(1);

  reversing = true;
  await sheet(false);
  await Renderer.act(async () => { escape(); });
  expect(close).toHaveBeenCalledTimes(1);
});

test('a drag before the surface has a height cannot interrupt or dismiss an entering sheet', async () => {
  await sheet();
  const surface = tree.root.findAllByProps({ testID: 'source-route-sheet-surface' })[0];
  await Renderer.act(async () => {
    surface.props.onLayout({ nativeEvent: { layout: { height: 0 } } });
    progress.value = 0.4;
    mockPan.onActivate({});
    mockPan.onDeactivate({ canceled: false, velocityY: 900 });
  });
  expect(progress.value).toBe(0.4);
  expect(close).not.toHaveBeenCalled();
});

test.each([0, 500])('a drag interrupted by a collapsed surface restores the sheet when released at height %s', async releaseHeight => {
  await sheet();
  start(300);
  expect(progress.value).toBeCloseTo(0.4);
  const surface = tree.root.findAllByProps({ testID: 'source-route-sheet-surface' })[0];
  await Renderer.act(async () => {
    surface.props.onLayout({ nativeEvent: { layout: { height: 0 } } });
    if (releaseHeight > 0) {
      surface.props.onLayout({ nativeEvent: { layout: { height: releaseHeight } } });
    }
    mockPan.onDeactivate({ canceled: false, velocityY: 900 });
  });
  expect(progress.value).toBe(1);
  expect(close).not.toHaveBeenCalled();
});
