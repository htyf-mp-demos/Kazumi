import React from 'react';
import Renderer from 'react-test-renderer';
import { View } from 'react-native';
import { useSourceButtonMotion } from '@/hooks/useSourceButtonMotion';
jest.mock(
  'react-native-reanimated/src/frameCallback/FrameCallbackRegistryJS',
  () => require('../test-support/theme144-frame-registry.cjs'),
);
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/catalog-action139-native-mock.cjs'),
  useFrameCallback: jest.requireActual(
    'react-native-reanimated/src/hook/useFrameCallback',
  ).useFrameCallback,
}));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
const registry = require('../test-support/theme144-frame-registry.cjs');
function Probe({ system = false }: { system?: boolean }) {
  const style = React.useMemo(
    () => ({
      foreground: [0.101, 0.202, 0.303, 1] as const,
      systemFont: system,
    }),
    [system],
  );
  const motion = useSourceButtonMotion(
    '#1a344d',
    0,
    String(system),
    String(system),
    style,
  );
  return <View {...motion} style={{}} testID="page" />;
}
let tree: Renderer.ReactTestRenderer;
afterEach(() => Renderer.act(() => tree?.unmount()));
it('keeps one actual Reanimated subscription through target changes and discrete family React publication', async () => {
  registry.reset();
  await Renderer.act(async () => {
    tree = Renderer.create(<Probe />);
  });
  await Renderer.act(async () => tree.update(<Probe system />));
  Renderer.act(() => registry.tick(0));
  Renderer.act(() => registry.tick(100));
  expect(tree.root.findByProps({ testID: 'page' }).props.systemFont).toBe(true);
  expect(registry.state.registrations).toBe(1);
  expect(registry.state.unregistrations).toBe(0);
  Renderer.act(() => tree.unmount());
  expect(registry.state.unregistrations).toBe(1);
  expect(registry.state.callbacks.size).toBe(0);
});
