import Renderer from 'react-test-renderer';
import { I18nManager } from 'react-native';
import { usePanGesture } from 'react-native-gesture-handler';
import { withTiming } from 'react-native-reanimated';
import { MaterialSwitch } from '@/components/MaterialSwitch';

jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  usePanGesture: jest.fn((config: unknown) => config),
}));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/catalog-action139-native-mock.cjs'),
  interpolateColor: (_progress: number, _inputs: number[], outputs: string[]) => outputs[0],
  withTiming: jest.fn((value: number) => value),
  Easing: { linear: (value: number) => value, bezier: () => (value: number) => value },
}));

test.each([
  { samples: [5], velocity: 3, rtl: false, accept: true, disabled: false, canceled: false, requested: false },
  { samples: [25, 12], velocity: 3, rtl: false, accept: true, disabled: false, canceled: false, requested: false },
  { initial: true, samples: [-15], velocity: 3, rtl: false, accept: true, disabled: false, canceled: false, requested: true },
  { samples: [-12], velocity: 3, rtl: true, accept: true, disabled: false, canceled: false, requested: true },
  { samples: [12], velocity: -3, rtl: false, accept: false, disabled: false, canceled: false, requested: true },
  { samples: [12], velocity: 3, rtl: false, accept: true, disabled: true, canceled: false, requested: false },
  { samples: [12], velocity: 3, rtl: false, accept: true, disabled: false, canceled: true, requested: false },
])('settles a controlled switch drag %#', async ({
  initial = false, samples, velocity, rtl, accept, disabled, canceled, requested,
}) => {
  const gestures = jest.mocked(usePanGesture);
  gestures.mockClear();
  const config = () => gestures.mock.calls.at(-1)![0]!;
  const originalDirection = I18nManager.isRTL;
  const onChange = jest.fn();
  const render = (value: boolean, isDisabled = false) => (
    <MaterialSwitch value={value} disabled={isDisabled} onChange={onChange} />
  );
  let tree!: Renderer.ReactTestRenderer;
  I18nManager.isRTL = rtl;
  try {
    await Renderer.act(async () => { tree = Renderer.create(render(initial)); });
    expect(config()).toMatchObject({
      enabled: true,
      activeOffsetX: [-18, 18],
      failOffsetY: [-18, 18],
    });
    await Renderer.act(async () => {
      config().onActivate?.({ translationX: 20 } as never);
      const onUpdate = config().onUpdate;
      if (typeof onUpdate !== 'function') throw new Error('Missing pan update callback');
      for (const dx of samples) {
        onUpdate({ translationX: 20 + dx } as never);
      }
    });
    jest.mocked(withTiming).mockClear();
    if (disabled) await Renderer.act(async () => tree.update(render(initial, true)));
    onChange.mockImplementation((value: boolean) => {
      if (accept) tree.update(render(value));
    });
    await Renderer.act(async () => {
      config().onDeactivate?.({ canceled, velocityX: velocity } as never);
    });
    expect(onChange.mock.calls).toEqual(requested ? [[!initial]] : []);
    expect(jest.mocked(withTiming).mock.calls.at(-1)?.[0]).toBe(Number(requested && accept ? !initial : initial));
  } finally {
    await Renderer.act(async () => tree?.unmount());
    I18nManager.isRTL = originalDirection;
  }
});

test('a switch drag invalidated by disabling cannot commit after re-enabling', async () => {
  const onChange = jest.fn();
  const render = (disabled: boolean) => (
    <MaterialSwitch value={false} disabled={disabled} onChange={onChange} />
  );
  const config = () => jest.mocked(usePanGesture).mock.calls.at(-1)![0]!;
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => { tree = Renderer.create(render(false)); });
    await Renderer.act(async () => {
      config().onActivate?.({ translationX: 20 } as never);
      const update = config().onUpdate;
      if (typeof update === 'function') update({ translationX: 34 } as never);
    });
    await Renderer.act(async () => tree.update(render(true)));
    await Renderer.act(async () => tree.update(render(false)));
    await Renderer.act(async () => {
      config().onDeactivate?.({ canceled: false } as never);
    });
    expect(onChange).not.toHaveBeenCalled();
  } finally {
    await Renderer.act(async () => tree?.unmount());
  }
});

test.each(['onTouchCancel', 'onPointerCancel'])('%s resets the switch press reaction', async event => {
  const onChange = jest.fn();
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(<MaterialSwitch value={false} onChange={onChange} />);
    });
    const target = tree.root.findAllByProps({ accessibilityRole: 'switch' })
      .find(node => typeof node.props[event] === 'function')!;
    await Renderer.act(async () => { target.props.onPressIn(); });
    expect(jest.mocked(withTiming).mock.calls.at(-1)?.[0]).toBe(1);
    await Renderer.act(async () => { target.props[event](); });
    expect(jest.mocked(withTiming).mock.calls.at(-1)?.[0]).toBe(0);
    expect(onChange).not.toHaveBeenCalled();
  } finally {
    await Renderer.act(async () => tree?.unmount());
  }
});

test('an unmounted switch cannot commit a queued native drag or press', async () => {
  const onChange = jest.fn();
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(<MaterialSwitch value={false} onChange={onChange} />);
  });
  const gesture = jest.mocked(usePanGesture).mock.calls.at(-1)![0]!;
  const press = tree.root.findAllByProps({ accessibilityRole: 'switch' })
    .find(node => typeof node.props.onPress === 'function')!.props.onPress;
  await Renderer.act(async () => {
    gesture.onActivate?.({ translationX: 20 } as never);
    if (typeof gesture.onUpdate !== 'function') throw new Error('Missing pan update callback');
    gesture.onUpdate({ translationX: 34 } as never);
  });
  await Renderer.act(async () => tree.unmount());
  await Renderer.act(async () => {
    gesture.onDeactivate?.({ canceled: false } as never);
    press();
  });
  expect(onChange).not.toHaveBeenCalled();
});
