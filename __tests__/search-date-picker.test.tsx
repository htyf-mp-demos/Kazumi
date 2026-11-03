import React from 'react';
import Renderer from 'react-test-renderer';
import {
  Pressable as MockPressable,
  Text as MockText,
  TextInput,
  FlatList,
  View as MockView,
} from 'react-native';
import { SearchDateRangePicker } from '@/components/SearchDateRangePicker';
import { SearchTextButton } from '@/components/SearchWidgets';
import { useSettingsStore } from '@/stores/settings-store';
jest.mock('@/components/SourceIconButton', () =>
  require('../test-support/search175-icon-session-boundary.cjs'),
);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('@/components/PageOverlay', () => ({
  PageOverlay: (p: any) => p.children,
}));
jest.mock('@/components/ScreenHeader', () => ({
  ScreenHeader: (p: any) => (
    <MockView>
      <MockPressable accessibilityLabel="关闭" onPress={p.onBack} />
      {p.right}
    </MockView>
  ),
}));
jest.mock('@/components/FlutterText', () => ({ FlutterText: MockText }));
jest.mock('@/components/FlutterLabel', () => ({ FlutterLabel: MockText }));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/components/NetworkImage', () => ({ NetworkImage: () => null }));
jest.mock('@/services/flutter-font', () => ({
  measureFlutterTextHeight: () => undefined,
}));
let tree: Renderer.ReactTestRenderer | null = null;
const close = jest.fn(),
  apply = jest.fn();
beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-10-28T08:00:00+08:00'));
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = null;
  close.mockClear();
  apply.mockClear();
  useSettingsStore.getState().reset();
  jest.useRealTimers();
});
async function mount() {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SearchDateRangePicker
        initial={{ start: '2026-01-10', end: '2026-01-20' }}
        onClose={close}
        onApply={apply}
      />,
    );
  });
}
async function press(label: string, prefix = false) {
  const n = tree!.root.findAll(
    node =>
      typeof node.props.accessibilityLabel === 'string' &&
      (prefix
        ? node.props.accessibilityLabel.startsWith(label)
        : node.props.accessibilityLabel === label) &&
      typeof node.props.onPress === 'function',
  )[0];
  expect(n).toBeDefined();
  await Renderer.act(async () => n.props.onPress());
}
test('calendar restarts a completed range, then saves the newly extended range', async () => {
  await mount();
  await press('9，2026年1月9日', true);
  expect(
    tree!.root
      .findAllByType(SearchTextButton)
      .find(n => n.props.label === '保存')!.props.disabled,
  ).toBe(true);
  await press('11，2026年1月11日', true);
  await press('保存');
  expect(apply).toHaveBeenCalledWith({
    start: '2026-01-09',
    end: '2026-01-11',
  });
});
test('input mode validates dates/order before returning and preserves keyboard theme', async () => {
  await mount();
  await press('切换到输入模式');
  let fields = tree!.root.findAllByType(TextInput);
  expect(fields.map(n => n.props.value)).toEqual(['2026/1/10', '2026/1/20']);
  await Renderer.act(async () => fields[0].props.onChangeText('2026/2/30'));
  await press('确定');
  expect(apply).not.toHaveBeenCalled();
  expect(
    tree!.root
      .findAllByType(MockText)
      .some(n => n.props.children === '格式无效。'),
  ).toBe(true);
  await Renderer.act(async () => {
    fields[0].props.onChangeText('2026/2/1');
    fields[1].props.onChangeText('2026/1/1');
  });
  await press('确定');
  expect(
    tree!.root
      .findAllByType(MockText)
      .some(n => n.props.children === '范围无效。'),
  ).toBe(true);
  await Renderer.act(async () => {
    fields[0].props.onChangeText('2026/1/1');
    fields[1].props.onChangeText('2026/1/2');
    useSettingsStore.getState().set('themeMode', 'dark');
  });
  fields = tree!.root.findAllByType(TextInput);
  expect(fields.every(n => n.props.keyboardAppearance === 'dark')).toBe(true);
  await press('确定');
  expect(apply).toHaveBeenCalledWith({
    start: '2026-01-01',
    end: '2026-01-02',
  });
});
test('switching back to calendar drops an invalid/reversed end; cancel returns no range', async () => {
  await mount();
  await press('切换到输入模式');
  const fields = tree!.root.findAllByType(TextInput);
  await Renderer.act(async () => {
    fields[0].props.onChangeText('2026/1/20');
    fields[1].props.onChangeText('2026/1/10');
  });
  await press('切换到日历模式');
  expect(
    tree!.root
      .findAllByType(SearchTextButton)
      .find(n => n.props.label === '保存')!.props.disabled,
  ).toBe(true);
  await press('切换到输入模式');
  const current = tree!.root.findAllByType(TextInput);
  await Renderer.act(async () => {
    current[0].props.onChangeText('2026/5/1');
    current[1].props.onChangeText('2026/5/2');
  });
  await press('切换到日历模式');
  expect(tree!.root.findByType(FlatList).props.initialScrollIndex).toBe(
    (2026 - 1970) * 12 + 4,
  );
  await press('关闭');
  expect(close).toHaveBeenCalledTimes(1);
  expect(apply).not.toHaveBeenCalled();
});
