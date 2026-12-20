import Renderer from 'react-test-renderer';
import { MaterialButton, MaterialChip } from '@/components/MaterialUi';

jest.mock("@/components/FlutterLoadingIndicator", () => ({ FlutterLoadingIndicator: () => null }));
jest.mock("@/components/AppIcon", () => ({ AppIcon: () => null }));
const mockInk = { begin: jest.fn(), confirm: jest.fn(), cancel: jest.fn(), resize: jest.fn(), layer: null };
jest.mock('@/components/SourceInkRipple', () => ({ useSourceInkRipple: () => mockInk }));

test('button confirms ink on release and cancels it when the responder is lost', async () => {
  jest.useFakeTimers();
  let tree!: Renderer.ReactTestRenderer;
  const onPress = jest.fn();
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(<MaterialButton label="应用" onPress={onPress} />);
    });
    const button = () => tree.root.find(node => node.props.accessibilityLabel === '应用' && typeof node.props.children === 'function').props;
    await Renderer.act(async () => {
      button().onLayout({ nativeEvent: { layout: { width: 84, height: 48 } } });
      button().onPressIn({ nativeEvent: { locationX: 14, locationY: 20 } });
      button().onPressOut();
      button().onPress();
      jest.runOnlyPendingTimers();
    });
    expect(mockInk.begin).toHaveBeenCalledWith([14, 20], [84, 48], expect.any(String));
    expect(mockInk.confirm).toHaveBeenCalledTimes(1);
    expect(mockInk.cancel).not.toHaveBeenCalled();
    await Renderer.act(async () => {
      button().onPressIn({ nativeEvent: { locationX: 14, locationY: 20 } });
      button().onPressOut();
      jest.runOnlyPendingTimers();
    });
    expect(mockInk.cancel).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(1);
  } finally {
    await Renderer.act(async () => tree?.unmount());
    jest.useRealTimers();
  }
});
test.each(['filled', 'tonal', 'text'] as const)(
  '%s button applies the M3 state layer and clears it when disabled',
  async kind => {
    const onPress = jest.fn();
    const render = (busy = false) => (
      <MaterialButton label="应用" kind={kind} busy={busy} onPress={onPress} />
    );
    let tree!: Renderer.ReactTestRenderer;
    await Renderer.act(async () => { tree = Renderer.create(render()); });
    try {
      const button = () => tree.root.find(node => node.props.accessibilityLabel === '应用' && typeof node.props.children === 'function').props;
      const layer = (pressed = false) => button().children({ pressed }).props.children[0];
      expect(layer()).toBeNull();
      expect(layer(true).props.style[1].opacity).toBe(0.1);
      await Renderer.act(async () => button().onHoverIn());
      expect(layer().props.style[1].opacity).toBe(0.08);
      await Renderer.act(async () => button().onFocus());
      expect(layer().props.style[1].opacity).toBe(0.08);
      expect(layer(true).props.style[1].opacity).toBe(0.1);
      await Renderer.act(async () => button().onHoverOut());
      expect(layer().props.style[1].opacity).toBe(0.1);
      await Renderer.act(async () => tree.update(render(true)));
      expect(layer(true)).toBeNull();
      button().onPress();
      expect(onPress).not.toHaveBeenCalled();
      await Renderer.act(async () => tree.update(render()));
      expect(layer()).toBeNull();
    } finally {
      await Renderer.act(async () => tree.unmount());
    }
  },
);

test('selected chips can hide the checkmark and disabled chips suppress presses', async () => {
  const onPress = jest.fn();
  const render = (disabled: boolean, showCheck: boolean) => (
    <MaterialChip label="筛选" selected disabled={disabled} showCheck={showCheck} onPress={onPress} />
  );
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => { tree = Renderer.create(render(false, false)); });
  const chip = () => tree.root.find(node =>
    node.props.accessibilityLabel === '筛选' && typeof node.props.children === 'function',
  ).props;
  try {
    expect(chip().accessibilityRole).toBe('checkbox');
    expect(chip().accessibilityState).toEqual({ checked: true, disabled: false });
    expect(chip().children({ pressed: true }).props.children.slice(0, 2))
      .toEqual([expect.any(Object), null]);
    const stateColor = () =>
      chip().children({ pressed: false }).props.children[0]?.props.style[1].backgroundColor;
    await Renderer.act(async () => chip().onHoverIn());
    expect(stateColor()).toMatch(/14$/);
    await Renderer.act(async () => chip().onFocus());
    expect(stateColor()).toMatch(/1f$/);
    await Renderer.act(async () => tree.update(render(true, true)));
    expect(chip().accessibilityState).toEqual({ checked: true, disabled: true });
    expect(chip().onPress).toBeUndefined();
    expect(chip().children({ pressed: true }).props.children.slice(0, 2))
      .toEqual([null, expect.any(Object)]);
    await Renderer.act(async () => tree.update(render(false, false)));
    expect(stateColor()).toBeUndefined();
  } finally {
    await Renderer.act(async () => tree.unmount());
  }
});
