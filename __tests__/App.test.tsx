/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import App from '../src/App';
import { CollectorProvider } from '../src/collector/CollectorProvider';
// Native worklet execution is outside this root composition test.
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/catalog-action139-native-mock.cjs'),
  runOnJS: (callback: Function) => callback,
}));
jest.mock('../src/services/flutter-font', () => ({
  prepareFlutterFont: async () => undefined,
}));

jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetModalProvider: ({ children }: React.PropsWithChildren) => children,
}));
jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: ({ children }: React.PropsWithChildren) => children,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: React.PropsWithChildren) => children,
}));
jest.mock('../src/navigation/RootNavigator', () => ({
  RootNavigator: () => null,
}));

test('renders correctly', async () => {
  let tree: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(() => {
    tree = ReactTestRenderer.create(<App />);
  });
  expect(tree!.root.findByType(CollectorProvider).props.scriptRuntime).toBeDefined();
  ReactTestRenderer.act(() => tree.unmount());
  expect(
    require('../test-support/catalog-action139-native-mock.cjs').__frames.size,
  ).toBe(0);
});
