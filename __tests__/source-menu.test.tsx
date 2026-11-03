import React from 'react';
import Renderer from 'react-test-renderer';
import { SourceMenu } from '@/components/SourceGroupMenu';

// Gorhom reparents children outside the screen navigation context at runtime.
// Keep the navigation mock without useIsFocused: the menu must use its owner prop.
jest.mock('@gorhom/bottom-sheet', () => ({}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/MaterialMenu', () => ({ MaterialMenu: () => null }));
jest.mock('@/services/flutter-font', () => ({
  measureFlutterTextWidth: () => 140,
}));
jest.mock('@/collector', () => ({}));
it('mounts in the sheet portal without requiring a navigation object and accepts owner focus changes', async () => {
  let tree!: Renderer.ReactTestRenderer;
  const props = {
    name: '本地来源',
    onSearch: jest.fn(),
    onAlias: jest.fn(),
    onRetry: jest.fn(),
    onBrowser: jest.fn(),
  };
  await Renderer.act(async () => {
    tree = Renderer.create(<SourceMenu {...props} focused />);
  });
  expect(
    tree.root.findAllByProps({ accessibilityLabel: '本地来源 的更多操作' })
      .length,
  ).toBeGreaterThan(0);
  await Renderer.act(async () => {
    tree.update(<SourceMenu {...props} focused={false} />);
  });
  await Renderer.act(async () => tree.unmount());
});
