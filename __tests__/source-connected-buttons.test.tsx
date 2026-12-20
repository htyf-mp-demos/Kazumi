import Renderer from 'react-test-renderer';
import { SourceConnectedButtons } from '@/components/SourceConnectedButtons';
import { materialPalette } from '@/theme/colors';
import { sourceTooltipRegistry } from '@/services/source-tooltip';

jest.mock('react-native-reanimated', () =>
  require('../test-support/image-field-native-mock.cjs'),
);
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: jest.fn(() => true) }));
jest.mock('@/components/FlutterLabel', () => ({
  FlutterLabel: require('react-native').Text,
}));

it('maintains each outside corner while the selected inner corner responds to press', async () => {
  const onSelected = jest.fn();
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceConnectedButtons
        segments={[
          { value: 'a', label: '甲' },
          { value: 'b', label: '乙', enabled: false },
        ]}
        selected="a"
        onSelected={onSelected}
      />,
    );
  });
  const button = (label: string) =>
    tree.root.findAll(node => node.props.accessibilityLabel === label &&
      typeof node.props.onPressIn === 'function')[0];
  const first = button('甲'), second = button('乙');
  const visual = () => first.findAll(node =>
    node.props.style?.borderStartEndRadius?.__getValue)[0].props.style;
  const inner = () => visual().borderStartEndRadius.__getValue();
  const palette = materialPalette('#4caf50', false);
  expect(first.props.style.minHeight).toBe(48);
  expect(visual()).toMatchObject({
    height: 60,
    backgroundColor: palette.primary,
    borderStartStartRadius: 30,
  });
  expect(inner()).toBe(30);
  await Renderer.act(async () => first.props.onPressIn());
  expect(visual().borderStartStartRadius).toBe(30);
  expect(inner()).toBe(4);
  await Renderer.act(async () => first.props.onPressOut());
  expect(inner()).toBe(30);
  expect(second.props.accessibilityState).toEqual({ selected: false, disabled: true });
  expect(second.props.onPress).toBeUndefined();
  first.props.onPress();
  expect(onSelected).toHaveBeenCalledWith('a');
  await Renderer.act(async () => tree.unmount());
});

it.each(['onTouchCancel', 'onPointerCancel'])('%s restores a text tab pressed shape', async cancelEvent => {
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceConnectedButtons
        segments={[{ value: 'overview', label: '概览' }, { value: 'logs', label: '日志' }]}
        selected="overview"
        onSelected={() => {}}
      />,
    );
  });
  try {
    const tab = tree.root.findAllByProps({ accessibilityLabel: '概览' })
      .find(node => typeof node.props.onPressIn === 'function')!;
    const radius = () => tab.findAll(node => node.props.style?.borderStartEndRadius?.__getValue)[0]
      .props.style.borderStartEndRadius.__getValue();
    const rest = radius();
    await Renderer.act(async () => tab.props.onPressIn());
    expect(radius()).toBe(4);
    await Renderer.act(async () => tab.props[cancelEvent]?.());
    expect(radius()).toBe(rest);
  } finally {
    await Renderer.act(async () => tree.unmount());
  }
});

it('does not restore the old pressed shape when a covered tab is enabled again', async () => {
  const select = jest.fn();
  const render = (enabled: boolean) => (
    <SourceConnectedButtons
      segments={[{ value: 'overview', label: '概览' }, { value: 'logs', label: '日志' }]}
      selected="overview"
      onSelected={enabled ? select : undefined}
    />
  );
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => { tree = Renderer.create(render(true)); });
  try {
    const tab = () => tree.root.findAllByProps({ accessibilityLabel: '概览' })
      .find(node => typeof node.props.onPressIn === 'function')!;
    const radius = () => tab().findAll(node => node.props.style?.borderStartEndRadius?.__getValue)[0]
      .props.style.borderStartEndRadius.__getValue();
    const rest = radius();
    const oldPress = tab().props.onPress;
    await Renderer.act(async () => tab().props.onPressIn());
    expect(radius()).toBe(4);
    await Renderer.act(async () => tree.update(render(false)));
    await Renderer.act(async () => oldPress());
    await Renderer.act(async () => tree.update(render(true)));
    await Renderer.act(async () => oldPress());
    expect(select).not.toHaveBeenCalled();
    expect(radius()).toBe(rest);
    await Renderer.act(async () => tab().props.onPress());
    expect(select).toHaveBeenCalledTimes(1);
  } finally {
    await Renderer.act(async () => tree.unmount());
  }
});

it('disposes the tooltip owner when a connected button becomes disabled', async () => {
  const render = (enabled: boolean) => (
    <SourceConnectedButtons
      segments={[{ value: 'overview', label: '概览', tooltip: '显示概览' }]}
      selected="overview"
      onSelected={enabled ? () => {} : undefined}
    />
  );
  let tree!: Renderer.ReactTestRenderer;
  const count = sourceTooltipRegistry.owners.size;
  await Renderer.act(async () => { tree = Renderer.create(render(true)); });
  try {
    expect(sourceTooltipRegistry.owners.size).toBe(count + 1);
    await Renderer.act(async () => tree.update(render(false)));
    expect(sourceTooltipRegistry.owners.size).toBe(count);
    await Renderer.act(async () => tree.update(render(true)));
    expect(sourceTooltipRegistry.owners.size).toBe(count + 1);
  } finally {
    await Renderer.act(async () => tree.unmount());
  }
  expect(sourceTooltipRegistry.owners.size).toBe(count);
});

it('retargets an active corner spring without stopping it between press and release', async () => {
  const { Animated } = require('react-native');
  const { useReducedMotion } = require('@/hooks/useReducedMotion');
  const stop = jest.fn();
  const spring = jest.spyOn(Animated, 'spring').mockImplementation(() => ({
    start: jest.fn(),
    stop,
  }));
  useReducedMotion.mockReturnValue(false);
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(
        <SourceConnectedButtons
          segments={[{ value: 1, label: '选集' }]}
          selected={1}
          onSelected={jest.fn()}
        />,
      );
    });
    const corner = spring.mock.calls[0][0] as InstanceType<typeof Animated.Value>;
    const rest = corner.__getValue();
    const dispose = jest.spyOn(corner, 'stopAnimation');
    const tab = tree.root.findAllByProps({ accessibilityLabel: '选集' })
      .find(node => typeof node.props.onPressIn === 'function')!;
    await Renderer.act(async () => tab.props.onPressIn());
    await Renderer.act(async () => tab.props.onPressOut());
    expect(spring.mock.calls.map(([, config]: any) => config.toValue)).toEqual([rest, 4, rest]);
    expect(stop).not.toHaveBeenCalled();
    expect(dispose).not.toHaveBeenCalled();
    await Renderer.act(async () => tree.unmount());
    expect(dispose).toHaveBeenCalled();
  } finally {
    await Renderer.act(async () => tree?.unmount());
    useReducedMotion.mockReturnValue(true);
    spring.mockRestore();
  }
});
