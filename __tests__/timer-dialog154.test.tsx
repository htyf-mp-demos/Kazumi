import React from 'react';
import Renderer from 'react-test-renderer';
import { VirtualizedList, Text } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { sourceTimerFlingVelocity, sourceTimerWheelMotion } from '@/utils/source-timer-wheel-motion';
import { SourceTimerWheel } from '@/components/SourceTimerWheel';
import {
  SourceCustomTimerDialog,
  SourceTimerExpiryDialog,
} from '@/components/SourceTimedShutdownDialogs';
import { SourceRuleDialog } from '@/components/SourceRuleDialog';
import { SourceTimedShutdownService } from '@/services/source-timed-shutdown';
jest.mock('react-native-reanimated', () =>
  require('../test-support/image-field-native-mock.cjs'),
);
jest.mock('react-native-gesture-handler', () => ({
  Gesture: jest.requireActual('react-native-gesture-handler').Gesture,
  GestureDetector: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/components/SourceRuleDialog', () => ({
  SourceRuleDialog: (p: { children: React.ReactNode }) => <>{p.children}</>,
}));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
let tree: Renderer.ReactTestRenderer;
beforeEach(() => jest.useFakeTimers());
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  jest.useRealTimers();
});
test('wheel selection echo keeps the same drag origin after rendering', async () => {
  function Host() {
    const [value, setValue] = React.useState(0);
    return (
      <SourceTimerWheel
        label="分"
        count={60}
        value={value}
        onChange={setValue}
      />
    );
  }
  await Renderer.act(async () => {
    tree = Renderer.create(<Host />);
  });
  const scroll = tree.root.findByType(VirtualizedList),
    move = jest.spyOn(scroll.instance, 'scrollToOffset');
  const center = tree.root
    .findAllByType(Text)
    .find(node => node.props.children === '00');
  expect(center?.props.numberOfLines).toBe(1);
  expect(center?.props.style).toMatchObject({ width: 100, textAlign: 'center' });
  move.mockClear();
  const pan = tree.root.findByType(GestureDetector).props.gesture.handlers;
  await Renderer.act(async () => {
    pan.onStart();
    pan.onUpdate({ translationY: -52 });
  });
  await Renderer.act(async () => pan.onUpdate({ translationY: -104 }));
  expect(tree.root.findByType(SourceTimerWheel).props.value).toBe(2);
  expect(move).toHaveBeenCalledTimes(2);
});
test.each([25, 60])('first wheel render includes the preceding option for %i entries', async count => {
  await Renderer.act(async () => {
    tree = Renderer.create(<SourceTimerWheel label="时间" count={count} value={0} onChange={jest.fn()} />);
  });
  const list = tree.root.findByType(VirtualizedList);
  const labels = list.findAllByType(Text).map(node => node.props.children);
  expect(labels.slice(0, 3)).toEqual([String(count - 1), '00', '01']);
  expect(list.props.contentOffset).toEqual({ x: 0, y: (list.props.initialScrollIndex + 1) * 52 });
});

test('wheel focus paints the source outline outside the scroll content', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(<SourceTimerWheel label="分" count={60} value={0} onChange={jest.fn()} />);
  });
  const wheel = tree.root.findByType(VirtualizedList);
  expect(wheel.props.removeClippedSubviews).toBe(false);
  const selectedNumber = tree.root.findAllByType(Text).find(node => node.props.children === '00')!;
  expect(selectedNumber.props.style).toMatchObject({
    includeFontPadding: false, lineHeight: 64, fontSize: 57,
  });
  expect(selectedNumber.props.maxFontSizeMultiplier).toBe(1.3);
  expect(selectedNumber.props.nativePaint).toBe(true);
  expect(wheel.props.getItemCount(null)).toBe(100000);
  expect(wheel.props.getItem(null, 50123)).toBe(50123);
  await Renderer.act(async () => wheel.props.onFocus());
  const ring = tree.root.findByProps({ testID: 'source-timer-wheel-focus' });
  expect(ring.props.pointerEvents).toBe('none');
  expect(ring.props.style[1].borderWidth).toBe(3);
  await Renderer.act(async () => wheel.props.onBlur());
  expect(tree.root.findAllByProps({ testID: 'source-timer-wheel-focus' })).toHaveLength(0);
});
test('wheel reads a final drag translation coalesced into the release event', async () => {
  const changed = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(<SourceTimerWheel label="分" count={60} value={0} onChange={changed} />);
  });
  const pan = tree.root.findByType(GestureDetector).props.gesture.handlers;
  await Renderer.act(async () => {
    pan.onStart();
    pan.onUpdate({ translationY: -52 });
    pan.onEnd({ translationY: -104, velocityY: 0 }, true);
    pan.onFinalize();
  });
  expect(changed.mock.calls).toEqual([[1], [2]]);
});

test('a cancelled wheel gesture discards its release velocity and queued translation', async () => {
  const changed = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(<SourceTimerWheel label="分" count={60} value={0} onChange={changed} />);
  });
  const pan = tree.root.findByType(GestureDetector).props.gesture.handlers;
  await Renderer.act(async () => {
    pan.onStart();
    pan.onUpdate({ translationY: -52 });
    pan.onEnd({ translationY: -104, velocityY: -4000 }, false);
    pan.onFinalize();
  });
  expect(changed.mock.calls).toEqual([[1]]);
});

test.each([
  ['bounce', 18, 500, 0],
  ['bounce', 50, 100, 0],
  ['bounce', 50, 101, -101],
  ['clamp', -50, -50, 0],
  ['clamp', -50, -51, 51],
  ['clamp', 50, 9000, -8000],
] as const)('qualifies %s flings at %d pt and %d pt/s', (physics, translation, velocity, expected) => {
  expect(sourceTimerFlingVelocity(translation, velocity, physics)).toBe(expected);
});
// Source _ScrollFieldPhysics with extracted Flutter simulators and host metrics
// at 3 pixels per point. The test samples before either branch settles.
test.each([
  ['bounce', 1040, 1200, [1058.9092296487847, 1097.2206969329936, 1149.2234161221118, 1278.4690030371303]],
  ['bounce', 1080, -950, [1065.0488029235155, 1034.8740430018995, 994.1824320686144, 894.5661094070404]],
  ['bounce', 1060, 0, [1059.1703345787455, 1054.7151776468577, 1048.1201169941967, 1040.8085536398903]],
  ['clamp', 1040, 1200, [1058.5119602188693, 1093.6131491961476, 1136.2324482161332, 1218.4544917638193]],
  ['clamp', 1080, -950, [1065.3705137297213, 1037.7831951498376, 1004.5957348597744, 941.8743140040294]],
  ['clamp', 1060, 0, [1059.1703345787455, 1054.7151776468577, 1048.1201169941967, 1040.8085536398903]],
] as const)('wheel %s at %d with %d pt/s follows Source frames', (physics, start, velocity, frames) => {
  const motion = sourceTimerWheelMotion(start, velocity, 5200, 3, physics);
  expect(motion.target % 52).toBe(0);
  expect(motion.sample(0)).toEqual({ offset: start, done: false });
  [0.016, 0.05, 0.1, 0.25].forEach((time, i) => {
    expect(motion.sample(time).offset).toBeCloseTo(frames[i], 7);
  });
  expect(motion.sample(4)).toEqual({ offset: motion.target, done: true });
});
test('custom zero is invalid, valid hours/minutes close before restarting timer', async () => {
  const toast = jest.fn(),
    close = jest.fn(),
    service = new SourceTimedShutdownService({
      toast,
      error: () => {},
      showExpiry: () => {},
    });
  service.start(30);
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceCustomTimerDialog
        service={service}
        onExpired={() => {}}
        onClose={close}
      />,
    );
  });
  const confirm = () =>
    tree.root
      .findByType(SourceRuleDialog)
      .props.actions.find((a: { label: string }) => a.label === '开始')
      .onPress();
  const separator = tree.root.findAllByType(Text).find(node => node.props.children === ':')!;
  expect(separator.props.maxFontSizeMultiplier).toBe(1.3);
  expect(separator.props.numberOfLines).toBe(1);
  expect(separator.props.style).toMatchObject({
    width: 64, textAlign: 'center', color: expect.any(String),
  });
  expect(tree.root.findByType(SourceRuleDialog).props.variant).toBe('customTimer');
  expect(tree.root.findByType(SourceRuleDialog).props.actions[1].disabled).toBe(true);
  await Renderer.act(async () => confirm());
  expect(toast).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  expect(service.getSnapshot().minutes).toBe(30);
  await Renderer.act(async () => {
    const wheels = tree.root.findAllByType(SourceTimerWheel);
    wheels[0].props.onChange(1);
  });
  expect(
    tree.root.findAllByType(SourceTimerWheel).map(n => n.props.count),
  ).toEqual([25, 60]);
  close.mockImplementation(() =>
    expect(service.getSnapshot().minutes).toBe(30),
  );
  await Renderer.act(async () => {
    tree.root.findAllByType(SourceTimerWheel)[1].props.onChange(24);
    confirm();
    confirm();
  });
  expect(close).toHaveBeenCalledTimes(1);
  expect(service.getSnapshot().minutes).toBe(84);
  expect(toast).toHaveBeenLastCalledWith('已设置 1 小时 24 分钟 后定时关闭');
  service.cancel();
});
test('cancel retains an existing timer and a disposed owner cannot confirm a late custom action', async () => {
  const close = jest.fn(),
    service = new SourceTimedShutdownService({
      toast: () => {},
      error: () => {},
      showExpiry: () => {},
    });
  service.start(15);
  let current = true;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceCustomTimerDialog
        service={service}
        onExpired={() => {}}
        onClose={close}
        isCurrent={() => current}
      />,
    );
  });
  await Renderer.act(async () =>
    tree.root.findAllByType(SourceTimerWheel)[1].props.onChange(5),
  );
  const actions = tree.root.findByType(SourceRuleDialog).props.actions;
  const cancel = actions.find((a: { label: string }) => a.label === '取消').onPress;
  const start = actions.find((a: { label: string }) => a.label === '开始').onPress;
  await Renderer.act(async () => {
    cancel();
    start();
    cancel();
  });
  expect(close).toHaveBeenCalledTimes(1);
  expect(service.getSnapshot().minutes).toBe(15);
  current = false;
  await Renderer.act(async () =>
    actions.find((a: { label: string }) => a.label === '开始').onPress(),
  );
  expect(service.getSnapshot().minutes).toBe(15);
  service.cancel();
});
test('a dismissed custom dialog cannot start a timer while the player remains current', async () => {
  const service = new SourceTimedShutdownService({
    toast: () => {},
    error: () => {},
    showExpiry: () => {},
  });
  const close = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceCustomTimerDialog service={service} onExpired={() => {}} onClose={close} />,
    );
  });
  await Renderer.act(async () =>
    tree.root.findAllByType(SourceTimerWheel)[1].props.onChange(5),
  );
  const start = tree.root.findByType(SourceRuleDialog).props.actions[1].onPress;
  await Renderer.act(async () => tree.update(<></>));
  await Renderer.act(async () => start());
  expect(service.getSnapshot().minutes).toBe(0);
  expect(close).not.toHaveBeenCalled();
  service.cancel();
});

test('expiry dialog exposes repeat/close and prevents barrier dismissal', async () => {
  const repeat = jest.fn(),
    close = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceTimerExpiryDialog repeat={repeat} onClose={close} />,
    );
  });
  const dialog = tree.root.findByType(SourceRuleDialog).props;
  expect(dialog.variant).toBe('alert');
  expect(dialog.maskDismiss).toBe(false);
  expect(dialog.actions.map((a: { label: string }) => a.label)).toEqual([
    '重复',
    '关闭',
  ]);
  dialog.actions[0].onPress();
  expect(repeat).toHaveBeenCalledTimes(1);
  dialog.actions[1].onPress();
  expect(close).toHaveBeenCalledTimes(1);
});

test('wheel steps retarget 250ms cubic scrolling and a drag retires queued frames', async () => {
  let frame: FrameRequestCallback | undefined;
  const request = jest.spyOn(globalThis, 'requestAnimationFrame')
    .mockImplementation(callback => { frame = callback; return 1; });
  const changed: number[] = [];
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(<SourceTimerWheel label="分" count={60} value={58} onChange={v => changed.push(v)} />);
    });
    const scroll = tree.root.findByType(VirtualizedList);
    const move = jest.spyOn(scroll.instance as VirtualizedList<number>, 'scrollToOffset');
    const offset = (step: number) => scroll.props.contentOffset.y + step * 52;
    const pan = tree.root.findByType(GestureDetector).props.gesture.handlers;
    const increment = () => scroll.props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } });
    await Renderer.act(async () => {
      increment();
      increment();
      frame!(100);
      frame!(225);
    });
    const midpoint = move.mock.lastCall![0].offset;
    expect(midpoint).toBeGreaterThan(offset(1));
    expect(midpoint).toBeLessThan(offset(2));
    await Renderer.act(async () => {
      increment();
      frame!(225);
    });
    expect(move).toHaveBeenLastCalledWith({ offset: midpoint, animated: false });
    await Renderer.act(async () => frame!(475));
    expect(move).toHaveBeenLastCalledWith({ offset: offset(3), animated: false });
    expect(changed.at(-1)).toBe(1);
    await Renderer.act(async () => {
      increment();
      const queued = frame!;
      pan.onBegin();
      queued(500);
      expect(move).toHaveBeenLastCalledWith({ offset: offset(3), animated: false });
      pan.onStart();
      pan.onUpdate({ translationY: 52 });
      queued(500);
    });
    expect(changed.at(-1)).toBe(0);
    expect(move).toHaveBeenLastCalledWith({ offset: offset(2), animated: false });
  } finally {
    request.mockRestore();
  }
});

test('reduced-motion wheel publishes accessibility jumps immediately', async () => {
  const reduced = jest.spyOn(require('@/hooks/useReducedMotion'), 'useReducedMotion')
    .mockReturnValue(true);
  const changed = jest.fn();
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(<SourceTimerWheel label="分钟" count={60} value={0} onChange={changed} />);
    });
    const list = tree.root.findByType(VirtualizedList);
    const increment = () => list.props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } });
    await Renderer.act(async () => {
      increment();
      increment();
    });
    expect(changed.mock.calls).toEqual([[1], [2]]);
  } finally {
    reduced.mockRestore();
  }
});
