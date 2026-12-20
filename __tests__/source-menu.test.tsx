import React from 'react';
import Renderer from 'react-test-renderer';
import { AppText } from '@/components/AppText';
import { useSettingsStore } from '@/stores/settings-store';
import { SourceIconButton } from '@/components/SourceIconButton';
import { MaterialMenu } from '@/components/MaterialMenu';
import { SourceMenu } from '@/components/SourceGroupMenu';

// Gorhom reparents children outside the screen navigation context at runtime.
// Keep the navigation mock without useIsFocused: the menu must use its owner prop.
type Measure = (x: number, y: number, width: number, height: number) => void;
const mockMeasurements: Measure[] = [];
jest.mock('react-native', () => {
  const native = jest.requireActual('react-native');
  const React = require('react');
  return Object.create(native, {
    View: {
      value: React.forwardRef((props: any, ref: any) => {
        React.useImperativeHandle(ref, () => ({
          measureInWindow: (callback: Measure) => mockMeasurements.push(callback),
        }));
        return React.createElement(native.View, props);
      }),
    },
  });
});
jest.mock('@gorhom/bottom-sheet', () => ({}));
jest.mock('@/components/SourceIconButton', () =>
  require('../test-support/search175-icon-session-boundary.cjs'),
);
jest.mock('@/components/PageOverlay', () => ({ PageOverlay: ({ children }: React.PropsWithChildren) => children }));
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
  const trigger = () => tree.root.findByType(SourceIconButton).props;
  expect(trigger()).toMatchObject({ icon: 'more', iconSize: 20, showTooltip: false });
  await Renderer.act(async () => trigger().onPress());
  await Renderer.act(async () => {
    tree.update(<SourceMenu {...props} focused={false} />);
  });
  await Renderer.act(async () => {
    tree.update(<SourceMenu {...props} focused />);
    mockMeasurements[0](12, 24, 48, 48);
  });
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(0);
  await Renderer.act(async () => trigger().onPress());
  await Renderer.act(async () => mockMeasurements[1](12, 24, 48, 48));
  expect(tree.root.findByType(MaterialMenu).props.anchor).toEqual({
    x: 12, y: 24, width: 48, height: 48,
  });
  await Renderer.act(async () => useSettingsStore.getState().set('useSystemFont', true));
  const probes = tree.root.findAllByType(AppText);
  expect(probes).toHaveLength(4);
  await Renderer.act(async () => {
    probes.forEach(node =>
      node.props.onTextLayout({ nativeEvent: { lines: [{ width: 170 }] } }),
    );
  });
  expect(tree.root.findByType(MaterialMenu).props.width).toBe(202);
  await Renderer.act(async () => tree.root.findByType(MaterialMenu).props.onClose());
  expect(tree.root.findByType(MaterialMenu).props.anchor).toBeNull();
  await Renderer.act(async () => tree.root.findByType(MaterialMenu).props.onDismissed());
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(0);
  await Renderer.act(async () => useSettingsStore.getState().reset());
  await Renderer.act(async () => tree.unmount());
});
