import React from 'react';
import Renderer from 'react-test-renderer';
import { View } from 'react-native';
import { SourceThemeProvider } from '@/theme/SourceThemeProvider';
import { useThemeColors } from '@/theme/colors';
import { useSettingsStore } from '@/stores/settings-store';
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
function Probe() {
  const palette = useThemeColors();
  return <View testID="page" style={{ backgroundColor: palette.primary }} />;
}
let tree: Renderer.ReactTestRenderer;
afterEach(() => Renderer.act(() => tree?.unmount()));
it('keeps one actual Reanimated frame subscription across theme changes and JS palette publications', async () => {
  useSettingsStore.getState().set('themeMode', 'light');
  useSettingsStore.getState().set('themeColor', '#4caf50');
  registry.reset();
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceThemeProvider>
        <Probe />
      </SourceThemeProvider>,
    );
  });
  expect(registry.state.registrations).toBe(1);
  await Renderer.act(async () =>
    useSettingsStore.getState().set('themeColor', '#6750a4'),
  );
  Renderer.act(() => registry.tick(0));
  Renderer.act(() => registry.tick(50));
  Renderer.act(() => registry.tick(100));
  Renderer.act(() => registry.tick(201));
  expect(registry.state.registrations).toBe(1);
  expect(registry.state.unregistrations).toBe(0);
  Renderer.act(() => tree.unmount());
  expect(registry.state.unregistrations).toBe(1);
  expect(registry.state.callbacks.size).toBe(0);
  expect(registry.state.active.size).toBe(0);
});
