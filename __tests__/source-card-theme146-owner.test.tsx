import React from 'react';
import Renderer from 'react-test-renderer';
import { View } from 'react-native';
import { useSourceRuleCardDecorations } from '@/hooks/useSourceRuleCardDecorations';
import { materialPalette } from '@/theme/colors';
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
function Probe({
  selected = false,
  seed = '#4caf50',
}: {
  selected?: boolean;
  seed?: string;
}) {
  useSourceRuleCardDecorations(selected, false, materialPalette(seed, false));
  return <View testID="page" />;
}
let tree: Renderer.ReactTestRenderer;
afterEach(() => Renderer.act(() => tree?.unmount()));
it('keeps one actual Reanimated card subscription through selection/theme/React updates and unregisters once', async () => {
  registry.reset();
  await Renderer.act(async () => {
    tree = Renderer.create(<Probe />);
  });
  await Renderer.act(async () =>
    tree.update(<Probe selected seed="#6750a4" />),
  );
  Renderer.act(() => registry.tick(0));
  Renderer.act(() => registry.tick(110));
  await Renderer.act(async () => tree.update(<Probe seed="#4caf50" />));
  Renderer.act(() => registry.tick(110));
  Renderer.act(() => registry.tick(331));
  expect(registry.state.registrations).toBe(1);
  expect(registry.state.unregistrations).toBe(0);
  Renderer.act(() => tree.unmount());
  expect(registry.state.unregistrations).toBe(1);
  expect(registry.state.callbacks.size).toBe(0);
});
