import React from 'react';
import Renderer from 'react-test-renderer';
import { View as MockView, AccessibilityInfo, Keyboard } from 'react-native';
import { SourceIconButton } from '@/components/SourceIconButton';
import { SourceConnectedButtons } from '@/components/SourceConnectedButtons';
import { SourceTooltipLayer } from '@/components/SourceTooltip';
import { sourceTooltipRegistry } from '@/services/source-tooltip';
import { cubic } from '@/theme/source-motion';
const mockInkBegin = jest.fn();
jest.mock('@/services/source-tooltip-feedback', () => ({
  sourceTooltipFeedback: jest.fn(),
}));
jest.mock('react-native-reanimated', () =>
  require('../test-support/tooltip191-native-mock.cjs'),
);
jest.mock('@/components/AppIcon', () => ({ AppIcon: MockView }));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
jest.mock('@/components/SourceInkRipple', () => ({
  useSourceInkRipple: () => ({
    begin: mockInkBegin,
    confirm: jest.fn(),
    cancel: jest.fn(),
    resize: jest.fn(),
    updateColor: jest.fn(),
    layer: null,
  }),
}));
jest.mock('@/hooks/useSourceButtonMotion', () => ({
  useSourceButtonMotion: () => ({ icon: { value: [] } }),
}));
jest.mock('@/components/SourceRuleOption', () => ({
  useSourceTileHighlight: () => ({}),
}));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
let tree: Renderer.ReactTestRenderer;
const frames = require('../test-support/tooltip191-native-mock.cjs');
let mockAnchorRect = [100, 100, 48, 48];
let mockRootRect = [0, 0, 402, 800];
const mockKeyboard = new Map<string, Function>();
// This fixture only models the historical untransformed/translated native
// frames. General paint transforms have their own original-Dart reference.
function mockPaintMeasurement(props: { testID?: string }) {
  const id = props.testID ?? '';
  if (id.startsWith('source-tooltip-probe-root-')) {
    const index = Number(id.slice('source-tooltip-probe-root-'.length));
    const [rx, ry, width, height] = mockRootRect;
    const x = index === 1 || index === 2 ? width : 0;
    const y = index === 2 || index === 3 ? height : 0;
    return { x, y, width: 0, height: 0, pageX: rx + x, pageY: ry + y };
  }
  if (id.startsWith('source-tooltip-probe-anchor-')) {
    const [ax, ay, width, height] = mockAnchorRect;
    const x = id.endsWith('-x') ? width : width / 2;
    const y = id.endsWith('-y') ? height : height / 2;
    return { x, y, width: 0, height: 0, pageX: ax + x, pageY: ay + y };
  }
  const [pageX, pageY, width, height] = [
    'source-tooltip-layer',
    'source-tooltip-anchor-space',
  ].includes(id)
    ? mockRootRect
    : mockAnchorRect;
  return { x: 0, y: 0, pageX, pageY, width, height };
}
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockAnchorRect = [100, 100, 48, 48];
  mockRootRect = [0, 0, 402, 800];
  mockKeyboard.clear();
  jest.spyOn(Keyboard, 'metrics').mockReturnValue(undefined);
  const addKeyboardListener = Keyboard.addListener.bind(Keyboard);
  jest.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
    mockKeyboard.set(name, listener);
    const subscription = addKeyboardListener(name, listener);
    const remove = subscription.remove.bind(subscription);
    subscription.remove = () => {
      mockKeyboard.delete(name);
      remove();
    };
    return subscription;
  });
  jest
    .spyOn(MockView.prototype, 'measureInWindow')
    .mockImplementation(function (this: any, cb) {
      const p = mockPaintMeasurement(this.props);
      cb(p.pageX, p.pageY, p.width, p.height);
    });
  jest.spyOn(MockView.prototype, 'measure').mockImplementation(function (
    this: any,
    cb,
  ) {
    const p = mockPaintMeasurement(this.props);
    cb(p.x, p.y, p.width, p.height, p.pageX, p.pageY);
  });
  jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation(() => {});
});
afterEach(() => {
  Renderer.act(() => tree?.unmount());
  expect(sourceTooltipRegistry.owners.size).toBe(0);
  expect(sourceTooltipRegistry.opened).toHaveLength(0);
  jest.clearAllTimers();
  jest.restoreAllMocks();
  jest.useRealTimers();
});
const control = () =>
  tree.root.findAll(
    n =>
      n.props.accessibilityLabel === '搜索' &&
      typeof n.props.onPress === 'function',
  )[0];
const bubble = () =>
  tree.root.findAllByProps({ testID: 'source-tooltip-bubble' })[0];
const tick = (time: number) => Renderer.act(() => frames.__tick(time));
const paintedTooltip = () =>
  Object.assign(
    {},
    ...bubble().props.style.map((s: any) => (s.sample ? s.sample() : s)),
  );
async function mountLayer(
  press = jest.fn(),
  strict = false,
  connected = false,
) {
  const content = (
    <SourceTooltipLayer>
      {connected ? (
        <SourceConnectedButtons
          selected={0}
          segments={[{ value: 1, tooltip: '搜索', icon: 'search' }]}
          onSelected={press}
        />
      ) : (
        <SourceIconButton label="搜索" icon="search" onPress={press} />
      )}
    </SourceTooltipLayer>
  );
  await Renderer.act(async () => {
    tree = Renderer.create(
      strict ? <React.StrictMode>{content}</React.StrictMode> : content,
      {
        createNodeMock: (element: any) => ({
          measureInWindow: (cb: Function) => {
            const p = mockPaintMeasurement(element.props);
            cb(p.pageX, p.pageY, p.width, p.height);
          },
          measure: (cb: Function) => {
            const p = mockPaintMeasurement(element.props);
            cb(p.x, p.y, p.width, p.height, p.pageX, p.pageY);
          },
        }),
      },
    );
  });
  return press;
}
function touchDown() {
  Renderer.act(() => {
    control().props.onTouchStart({ nativeEvent: { identifier: '1' } });
    sourceTooltipRegistry.pointerEvent('1');
  });
}
async function showTrackedTooltip() {
  await mountLayer();
  touchDown();
  Renderer.act(() => control().props.onLongPress());
  Renderer.act(() =>
    bubble().props.onLayout({
      nativeEvent: { layout: { width: 56, height: 32 } },
    }),
  );
  tick(0);
  tick(151);
}
test('visible tooltip follows target scrolling on the next frame without a React layout event', async () => {
  await showTrackedTooltip();
  expect(paintedTooltip()).toMatchObject({ left: 96, top: 148, opacity: 1 });
  mockAnchorRect = [160, 220, 48, 48];
  tick(200);
  expect(paintedTooltip()).toMatchObject({ left: 156, top: 268, opacity: 1 });
});
test('overlay and target share one current coordinate frame when their route moves', async () => {
  await showTrackedTooltip();
  mockRootRect = [20, 30, 402, 800];
  mockAnchorRect = [120, 130, 48, 48];
  tick(200);
  expect(paintedTooltip()).toMatchObject({ left: 96, top: 148 });
  mockAnchorRect = [100, 100, 48, 48];
  tick(220);
  expect(paintedTooltip()).toMatchObject({ left: 76, top: 118 });
});
test('a target that becomes unmeasurable hides and recovers on frames without replaying announcement', async () => {
  await showTrackedTooltip();
  mockAnchorRect = [100, 100, 0, 0];
  tick(200);
  expect(paintedTooltip().opacity).toBe(0);
  mockAnchorRect = [160, 220, 48, 48];
  tick(220);
  expect(paintedTooltip()).toMatchObject({ left: 156, top: 268, opacity: 1 });
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(1);
});
test('current overlay bounds reflow the tooltip horizontally and above the target', async () => {
  await showTrackedTooltip();
  mockRootRect = [0, 0, 180, 300];
  mockAnchorRect = [150, 240, 48, 48];
  tick(200);
  expect(paintedTooltip()).toMatchObject({
    left: 114,
    top: 208,
    maxWidth: 180,
    opacity: 1,
  });
});
test('standard icons expose the Source500ms tooltip longpress without turning it into a search tap,including disabled icons', async () => {
  const press = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceIconButton label="搜索" icon="search" disabled onPress={press} />,
    );
  });
  const control = tree.root.findAll(
    n =>
      n.props.accessibilityLabel === '搜索' &&
      typeof n.props.onPress === 'function',
  )[0];
  expect(typeof control.props.onLongPress).toBe('function');
  expect(control.props.unstable_pressDelay).toBe(100);
  expect(control.props.delayLongPress + control.props.unstable_pressDelay).toBe(
    500,
  );
  expect(control.props.accessibilityState.disabled).toBe(true);
  // Pressability must keep observing the gesture; the business handler guards disabled.
  expect(control.props.disabled).toBeUndefined();
  Renderer.act(() => control.props.onLongPress());
  expect(press).not.toHaveBeenCalled();
});

test('held longpress has no timeout; actual release starts1500ms then75ms fade, with original positioning', async () => {
  await mountLayer();
  touchDown();
  Renderer.act(() => control().props.onLongPress());
  expect(bubble()).toBeDefined();
  Renderer.act(() =>
    bubble().props.onLayout({
      nativeEvent: { layout: { width: 56, height: 32 } },
    }),
  );
  tick(0);
  expect(paintedTooltip()).toEqual(
    expect.objectContaining({
      left: 96,
      top: 148,
      minHeight: 32,
      paddingHorizontal: 16,
      paddingVertical: 4,
      borderRadius: 4,
      backgroundColor: '#616161e6',
    }),
  );
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(1);
  tick(0);
  tick(75);
  expect(bubble().props.style[1].sample().opacity).toBe(
    cubic(0.5, 0.4, 0, 0.2, 1),
  );
  tick(151);
  Renderer.act(() => jest.advanceTimersByTime(5000));
  expect(bubble()).toBeDefined();
  // Leaving Pressability's press rectangle is not the pointer-up event.
  Renderer.act(() => control().props.onPressOut());
  Renderer.act(() => jest.advanceTimersByTime(5000));
  expect(bubble()).toBeDefined();
  Renderer.act(() =>
    control().props.onTouchEnd({ nativeEvent: { identifier: '1' } }),
  );
  Renderer.act(() => jest.advanceTimersByTime(1499));
  expect(bubble()).toBeDefined();
  Renderer.act(() => jest.advanceTimersByTime(1));
  tick(200);
  tick(276);
  expect(bubble()).toBeUndefined();
});

test('short tap dismisses a previously hovered tooltip and still executes exactly one business action', async () => {
  const press = await mountLayer();
  Renderer.act(() => control().props.onHoverIn());
  tick(0);
  tick(151);
  expect(bubble()).toBeDefined();
  touchDown();
  Renderer.act(() => {
    control().props.onTouchEnd({ nativeEvent: { identifier: '1' } });
    control().props.onPressOut();
    control().props.onPress();
  });
  expect(press).toHaveBeenCalledTimes(1);
  tick(200);
  tick(276);
  expect(bubble()).toBeUndefined();
});

test('W3C/numeric and legacy/string pointer adapters refer to the same trigger, and longpress never taps', async () => {
  const press = await mountLayer();
  Renderer.act(() => {
    control().props.onPointerDown({
      nativeEvent: { pointerId: 1, pointerType: 'touch' },
    });
    sourceTooltipRegistry.pointerEvent('1');
    control().props.onTouchStart({ nativeEvent: { identifier: '1' } });
    sourceTooltipRegistry.pointerEvent('1');
    control().props.onLongPress();
  });
  tick(0);
  tick(151);
  expect(bubble()).toBeDefined();
  Renderer.act(() => {
    control().props.onTouchEnd({ nativeEvent: { identifier: '1' } });
    control().props.onPressOut();
    control().props.onPress();
  });
  expect(press).not.toHaveBeenCalled();
});

test('pointer cancellation after recognition does not fabricate a press-up timeout; a later outside down dismisses', async () => {
  await mountLayer();
  touchDown();
  Renderer.act(() => control().props.onLongPress());
  tick(0);
  tick(151);
  Renderer.act(() => control().props.onPointerCancel());
  Renderer.act(() => jest.advanceTimersByTime(5000));
  expect(bubble()).toBeDefined();
  Renderer.act(() => sourceTooltipRegistry.pointerEvent('1'));
  tick(200);
  tick(276);
  expect(bubble()).toBeUndefined();
});

test('unmount cancels pending release timers/frames and StrictMode keeps only one committed owner', async () => {
  await mountLayer(jest.fn(), true);
  expect(sourceTooltipRegistry.owners.size).toBe(1);
  touchDown();
  Renderer.act(() => control().props.onLongPress());
  Renderer.act(() =>
    control().props.onTouchEnd({ nativeEvent: { identifier: '1' } }),
  );
  const announce = jest.mocked(AccessibilityInfo.announceForAccessibility).mock
    .calls.length;
  Renderer.act(() => tree.unmount());
  Renderer.act(() => jest.advanceTimersByTime(5000));
  tick(10000);
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(
    announce,
  );
});

test('mouse hover keeps the click gesture available, rather than installing the touch longpress recognizer', async () => {
  const press = await mountLayer();
  Renderer.act(() => control().props.onHoverIn());
  expect(control().props.onLongPress).toBeUndefined();
  Renderer.act(() => {
    control().props.onPointerDown({
      nativeEvent: { pointerId: 4, pointerType: 'mouse' },
    });
    sourceTooltipRegistry.pointerEvent('4');
    control().props.onPressOut();
    control().props.onPress();
  });
  expect(press).toHaveBeenCalledTimes(1);
});
test('empty tooltip message does not consume a long hold', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceIconButton label="" icon="search" onPress={() => {}} />,
    );
  });
  const node = tree.root.findAll(
    n =>
      n.props.accessibilityLabel === '' &&
      typeof n.props.onPress === 'function',
  )[0];
  expect(node.props.onLongPress).toBeUndefined();
});
test('invalid target geometry hides the visual entry instead of retaining an old position', async () => {
  await mountLayer();
  touchDown();
  Renderer.act(() => control().props.onLongPress());
  Renderer.act(() =>
    bubble().props.onLayout({
      nativeEvent: { layout: { width: 56, height: 32 } },
    }),
  );
  tick(0);
  expect(paintedTooltip().left).toBe(96);
  mockAnchorRect = [100, 100, 0, 0];
  Renderer.act(() =>
    tree.root
      .findAllByProps({ testID: 'source-tooltip-layer' })[0]
      .props.onLayout({
        nativeEvent: { layout: { x: 0, y: 0, width: 403, height: 800 } },
      }),
  );
  tick(1);
  expect(paintedTooltip().opacity).toBe(0);
});
test('keyboard view inset reduces the overlay positioning area and hiding the keyboard restores it', async () => {
  await mountLayer();
  touchDown();
  Renderer.act(() => control().props.onLongPress());
  Renderer.act(() =>
    bubble().props.onLayout({
      nativeEvent: { layout: { width: 56, height: 32 } },
    }),
  );
  tick(0);
  expect(paintedTooltip().top).toBe(148);
  Renderer.act(() =>
    mockKeyboard.get('keyboardDidShow')!({ endCoordinates: { screenY: 140 } }),
  );
  tick(1);
  expect(paintedTooltip().top).toBe(68);
  Renderer.act(() => mockKeyboard.get('keyboardDidHide')!());
  tick(2);
  expect(paintedTooltip().top).toBe(148);
});

function responder() {
  return tree.root.findAll(
    n =>
      n.props.accessibilityLabel === '搜索' &&
      typeof n.props.onResponderGrant === 'function',
  )[0];
}
function event(x: number, y: number): any {
  return {
    persist: jest.fn(),
    currentTarget: { measure: (cb: Function) => cb(0, 0, 48, 48, 100, 100) },
    nativeEvent: {
      identifier: '1',
      locationX: x,
      locationY: y,
      pageX: 100 + x,
      pageY: 100 + y,
      timestamp: Date.now(),
      touches: [{}],
    },
  };
}
function materialLayout() {
  Renderer.act(() =>
    tree.root
      .findAllByProps({ testID: 'source-icon-material' })[0]
      .props.onLayout({
        nativeEvent: { layout: { x: 4, y: 4, width: 40, height: 40 } },
      }),
  );
}
test('actual RN Pressability schedules touch feedback at100ms and tooltip recognition at500ms', async () => {
  await mountLayer();
  materialLayout();
  const down = event(8, 8);
  Renderer.act(() => {
    control().props.onTouchStart(down);
    responder().props.onResponderGrant(down);
  });
  expect(mockInkBegin).not.toHaveBeenCalled();
  Renderer.act(() => jest.advanceTimersByTime(99));
  expect(mockInkBegin).not.toHaveBeenCalled();
  Renderer.act(() => jest.advanceTimersByTime(1));
  expect(mockInkBegin).toHaveBeenCalledTimes(1);
  expect(bubble()).toBeUndefined();
  Renderer.act(() => jest.advanceTimersByTime(399));
  expect(bubble()).toBeUndefined();
  Renderer.act(() => jest.advanceTimersByTime(1));
  expect(bubble()).toBeDefined();
});
test('actual RN Pressability quick tap uses the original down point even when activation waits until release', async () => {
  const press = await mountLayer();
  materialLayout();
  const down = event(8, 9),
    up = event(22, 24);
  Renderer.act(() => {
    control().props.onTouchStart(down);
    responder().props.onResponderGrant(down);
  });
  Renderer.act(() => jest.advanceTimersByTime(50));
  expect(mockInkBegin).not.toHaveBeenCalled();
  Renderer.act(() => {
    control().props.onTouchEnd(up);
    responder().props.onResponderRelease(up);
  });
  expect(mockInkBegin.mock.calls[0][0]).toEqual([4, 5]);
  expect(press).toHaveBeenCalledTimes(1);
  expect(bubble()).toBeUndefined();
});
test('tooltip entries belong to their own route layer and disappear when that layer is removed', async () => {
  const render = (a = true) => (
    <MockView>
      {a ? (
        <SourceTooltipLayer key="a">
          <SourceIconButton label="搜索" icon="search" onPress={() => {}} />
        </SourceTooltipLayer>
      ) : null}
      <SourceTooltipLayer key="b">
        <SourceIconButton label="另一页面" icon="search" onPress={() => {}} />
      </SourceTooltipLayer>
    </MockView>
  );
  await Renderer.act(async () => {
    tree = Renderer.create(render());
  });
  Renderer.act(() => control().props.onLongPress());
  let layers = tree.root.findAllByType(SourceTooltipLayer);
  expect(
    layers[0].findAllByProps({ testID: 'source-tooltip-bubble' }).length,
  ).toBeGreaterThan(0);
  expect(
    layers[1].findAllByProps({ testID: 'source-tooltip-bubble' }),
  ).toHaveLength(0);
  await Renderer.act(async () => tree.update(render(false)));
  expect(sourceTooltipRegistry.opened).toHaveLength(0);
  expect(bubble()).toBeUndefined();
});

test('connected button tracks real touch release after leaving the press rectangle', async () => {
  const select = await mountLayer(jest.fn(), false, true);
  touchDown();
  Renderer.act(() => {
    control().props.onPressIn();
    control().props.onLongPress();
  });
  tick(0);
  tick(151);
  Renderer.act(() => control().props.onPressOut());
  Renderer.act(() => jest.advanceTimersByTime(5000));
  expect(bubble()).toBeDefined();
  Renderer.act(() => {
    control().props.onTouchEnd({ nativeEvent: { identifier: '1' } });
    control().props.onPress();
  });
  expect(select).not.toHaveBeenCalled();
  Renderer.act(() => jest.advanceTimersByTime(1499));
  expect(bubble()).toBeDefined();
  Renderer.act(() => jest.advanceTimersByTime(1));
  tick(200);
  tick(276);
  expect(bubble()).toBeUndefined();
});

test('connected mouse hold leaves selection available and a new touch restores help', async () => {
  const select = await mountLayer(jest.fn(), false, true);
  Renderer.act(() => control().props.onHoverIn());
  expect(control().props.onLongPress).toBeUndefined();
  Renderer.act(() => {
    control().props.onPointerDown({
      nativeEvent: { pointerType: 'mouse', pointerId: 4 },
    });
    control().props.onPointerUp({ nativeEvent: { pointerId: 4 } });
    control().props.onPress();
    control().props.onHoverOut();
  });
  expect(select).toHaveBeenCalledWith(1);
  touchDown();
  expect(typeof control().props.onLongPress).toBe('function');
});
