import React from 'react';
import Renderer from 'react-test-renderer';
import { SettingsDropdown } from '@/components/SettingsDropdown';
import { SettingsItem } from '@/components/SettingsGroup';
import { MaterialMenu } from '@/components/MaterialMenu';
import { FlutterText } from '@/components/FlutterText';

const mockInsets = { top: 62, bottom: 34, left: 0, right: 0 };
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => mockInsets,
}));
jest.mock('@react-navigation/native', () => ({
  NavigationContext: require('react').createContext(null),
}));
jest.mock('@/components/SettingsGroup', () => ({
  SettingsItem: ({ value }: any) => value,
}));
jest.mock('@/components/FlutterText', () => ({ FlutterText: () => null }));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/MaterialMenu', () => ({ MaterialMenu: () => null }));
jest.mock('@/components/PageOverlay', () => ({
  PageOverlay: ({ children }: any) => children,
}));

let tree: Renderer.ReactTestRenderer;
const change = jest.fn();
const options = [
  { value: 1, label: '浅色' },
  { value: 2, label: '深色' },
];
const render = async (items = options, disabled = false) => {
  await Renderer.act(async () => {
    const node = (
      <SettingsDropdown
        title="深色模式"
        value={9}
        options={items}
        onChange={change}
        disabled={disabled}
        fallbackLabel="跟随系统"
      />
    );
    if (tree) tree.update(node);
    else tree = Renderer.create(node);
  });
};
const item = () => tree.root.findByType(SettingsItem).props;
function measure() {
  let done!: (x: number, y: number, width: number, height: number) => void;
  for (const node of tree.root.findAll(n =>
    jest.isMockFunction(n.instance?.measureInWindow),
  )) {
    node.instance.measureInWindow.mockImplementation(
      (callback: typeof done) => {
        done = callback;
      },
    );
  }
  item().onPress();
  return () => done(30, 110, 60, 22);
}
afterEach(async () => {
  await Renderer.act(async () => tree.unmount());
  tree = undefined as unknown as Renderer.ReactTestRenderer;
  mockInsets.top = 62;
  change.mockClear();
});
test('shows the source fallback and disables an empty menu', async () => {
  await render([]);
  expect(item().disabled).toBe(true);
  expect(tree.root.findByType(FlutterText).props.children).toBe('跟随系统');
});
test('discards outstanding measurements on safe area, option and disabled changes', async () => {
  await render();
  const stale = measure();
  mockInsets.top = 0;
  await render();
  await Renderer.act(async () => stale());
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(0);
  const next = measure();
  await render(options.slice(1));
  await Renderer.act(async () => next());
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(0);
  const last = measure();
  await render(options.slice(1), true);
  await Renderer.act(async () => last());
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(0);
});
test('keeps an equivalent menu open without requesting hover focus, closes on disable', async () => {
  await render();
  await Renderer.act(async () => measure()());
  await render([...options]);
  const menu = tree.root.findByType(MaterialMenu);
  expect(menu.props.items[0].requestFocusOnHover).toBe(false);
  await render(options, true);
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(0);
});
