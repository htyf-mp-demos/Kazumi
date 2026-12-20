import React from 'react';
import Renderer from 'react-test-renderer';
import {
  Keyboard,
  Dimensions,
  StyleSheet,
  TextInput as MockTextInput,
  Text as MockText,
  View as MockView,
} from 'react-native';
import {
  SearchFilterSheet,
  type SearchFilterResult,
} from '@/components/SearchFilterSheet';
import { SourceAdaptiveSheet } from '@/components/SourcePickerSheet';
import { SourceDropdown } from '@/components/SourceDropdown';
import { SourceRangeSlider } from '@/components/SourceRangeSlider';
import { SearchDateRangePicker } from '@/components/SearchDateRangePicker';
import { sourceSearchParse } from '@/utils/source-search';
import { useSettingsStore } from '@/stores/settings-store';
jest.mock('@/components/SourceIconButton', () =>
  require('../test-support/search175-icon-session-boundary.cjs'),
);

jest.mock('@/components/SourcePickerSheet', () => ({
  sourceSheetSize: (width: number, height: number, factor: number) => ({
    width,
    height: height * factor,
  }),
  SourceAdaptiveSheet: (p: any) => (
    <MockView {...p}>
      {p.showHeader ? <MockText>{p.title}</MockText> : null}
      {p.children}
    </MockView>
  ),
}));
jest.mock('react-native-reanimated', () => {
  const R = require('react');
  const RN = require('react-native');
  return {
    __esModule: true,
    default: { View: RN.View },
    Easing: { linear: (v: number) => v },
    useSharedValue: (value: any) => R.useRef({ value }).current,
    useAnimatedStyle: (fn: () => any) => fn(),
    cancelAnimation: () => {},
    runOnJS: (fn: any) => fn,
    withTiming: (
      to: number,
      _config: any,
      callback?: (done: boolean) => void,
    ) => {
      callback?.(true);
      return to;
    },
  };
});
jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetScrollView: (p: any) => <MockView {...p} />,
  BottomSheetTextInput: (p: any) => <MockTextInput {...p} />,
}));
jest.mock('@/components/MaterialSwitch', () => ({
  MaterialSwitch: () => null,
}));
jest.mock('@/components/FlutterText', () => ({ FlutterText: MockText }));
jest.mock('@/components/FlutterLabel', () => ({ FlutterLabel: MockText }));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/components/NetworkImage', () => ({ NetworkImage: () => null }));
jest.mock('@/components/SourceDropdown', () => ({
  SourceDropdown: (p: any) => <MockView {...p} />,
}));
jest.mock('@/components/SourceRangeSlider', () => ({
  SourceRangeSlider: (p: any) => <MockView {...p} />,
}));
jest.mock('@/components/SearchDateRangePicker', () => ({
  SearchDateRangePicker: (p: any) => <MockView {...p} />,
}));
jest.mock('@/services/flutter-font', () => ({
  measureFlutterTextHeight: () => undefined,
}));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));

let tree: Renderer.ReactTestRenderer | null = null;
const apply = jest.fn(),
  close = jest.fn();
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = null;
  apply.mockClear();
  close.mockClear();
  jest.restoreAllMocks();
  useSettingsStore.getState().reset();
});
async function mount(
  query = '名称',
  flags = { hideWatched: false, hideAbandoned: false },
) {
  const initial: SearchFilterResult = {
    state: sourceSearchParse(query),
    ...flags,
  };
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SearchFilterSheet initial={initial} onApply={apply} onClose={close} />,
    );
  });
  return initial;
}
async function press(label: string, prefix = false) {
  const node = tree!.root.findAll(
    n =>
      typeof n.props.accessibilityLabel === 'string' &&
      (prefix
        ? n.props.accessibilityLabel.startsWith(label)
        : n.props.accessibilityLabel === label) &&
      typeof n.props.onPress === 'function',
  )[0];
  expect(node).toBeDefined();
  await Renderer.act(async () => node.props.onPress());
}
async function dismiss() {
  await Renderer.act(async () =>
    tree!.root.findByType(SourceAdaptiveSheet).props.onDismissed(),
  );
}

test('tag/chip/custom-tag edits remain private and cancellation discards the draft', async () => {
  const initial = await mount('名称 tag:治愈');
  await press('校园');
  const input = tree!.root.findByType(MockTextInput);
  await Renderer.act(async () => input.props.onChangeText(' 新标签 '));
  await press('添加标签');
  expect(tree!.root.findByType(MockTextInput).props.value).toBe('');
  expect(initial.state.tags).toEqual(['治愈']);
  expect(apply).not.toHaveBeenCalled();
  await Renderer.act(async () =>
    tree!.root.findByType(SourceAdaptiveSheet).props.onClose(),
  );
  expect(close).toHaveBeenCalledTimes(1);
  expect(apply).not.toHaveBeenCalled();
});
test('range, weekday and collection drafts commit only after Source dismissal', async () => {
  await mount();
  await press('评分与排名，', true);
  await press('限定评分');
  const slider = tree!.root
    .findAllByType(SourceRangeSlider)
    .find(n => n.props.label === '评分')!;
  expect(slider.props).toMatchObject({ start: 7, end: 10, divisions: 20 });
  await Renderer.act(async () => slider.props.onChange(8.5, 9.5));
  await press('限定排名');
  await Renderer.act(async () =>
    tree!.root
      .findAllByType(SourceRangeSlider)
      .find(n => n.props.label === '排名')!
      .props.onChange(200.98, 8000.2),
  );
  await press('放送时间，', true);
  await press('周三');
  await press('收藏状态，', true);
  await press('隐藏看过的番剧');
  await press('查看结果');
  expect(apply).not.toHaveBeenCalled();
  expect(tree!.root.findByType(SourceAdaptiveSheet).props.visible).toBe(false);
  await dismiss();
  expect(apply).toHaveBeenCalledWith({
    state: expect.objectContaining({
      keyword: '名称',
      scoreRange: { min: 8.5, max: 9.5 },
      rankRange: { min: '201', max: '8000' },
      weekdays: [3],
    }),
    hideWatched: true,
    hideAbandoned: false,
  });
  await dismiss();
  expect(apply).toHaveBeenCalledTimes(1);
});
test('reset keeps id/keyword, clears advanced criteria/visibility, and clear-id unlocks combined filters', async () => {
  await mount('名称 id:123 tag:治愈 season:2025Q4', {
    hideWatched: true,
    hideAbandoned: true,
  });
  await press('重置');
  await press('查看结果');
  await dismiss();
  expect(apply.mock.calls[0][0]).toMatchObject({
    state: {
      id: '123',
      keyword: '名称',
      tags: [],
      season: '',
      rankRange: null,
      scoreRange: null,
    },
    hideWatched: false,
    hideAbandoned: false,
  });
});
test('date selection clears season, season selection clears custom dates, and cancelled date edits preserve draft', async () => {
  await mount('名称 season:2025Q4');
  await press('自定义日期');
  expect(tree!.root.findByType(SourceAdaptiveSheet).props.active).toBe(false);
  await Renderer.act(async () =>
    tree!.root.findByType(SearchDateRangePicker).props.onClose(),
  );
  expect(tree!.root.findByType(SourceAdaptiveSheet).props.active).toBe(true);
  expect(
    tree!.root
      .findAllByType(SourceDropdown)
      .find(n => n.props.label === '放送季度')!.props.value,
  ).toBe('2025Q4');
  await press('自定义日期');
  await Renderer.act(async () =>
    tree!.root
      .findByType(SearchDateRangePicker)
      .props.onApply({ start: '2024-01-02', end: '2024-03-04' }),
  );
  const dropdown = tree!.root
    .findAllByType(SourceDropdown)
    .find(n => n.props.label === '放送季度')!;
  expect(dropdown.props.value).toBe('');
  expect(
    dropdown.props.options.some(
      (o: any) => o.value === `${new Date().getFullYear() - 19}Q1`,
    ),
  ).toBe(true);
  await Renderer.act(async () => dropdown.props.onChange('2025Q2'));
  await press('查看结果');
  await dismiss();
  expect(apply.mock.calls[0][0].state).toMatchObject({
    season: '2025Q2',
    dateRange: null,
  });
});
test('view results keeps the standard filled button height and scales its horizontal padding', async () => {
  jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({
    width: 402,
    height: 874,
    scale: 3,
    fontScale: 2,
  });
  await mount();
  const button = tree!.root.findAllByProps({ accessibilityLabel: '查看结果' })
    .find(node => typeof node.props.onPress === 'function')!;
  const style = StyleSheet.flatten(button.props.style);
  expect(style).toMatchObject({ minHeight: 56, minWidth: 48, paddingHorizontal: 12 });
  expect(style.paddingVertical ?? 0).toBe(0);
});
test('short keyboard window hides header/footer while keeping editable fields reachable', async () => {
  const listeners = new Map<string, (event: any) => void>();
  const originalAddListener = Keyboard.addListener.bind(Keyboard);
  jest.spyOn(Keyboard, 'addListener').mockImplementation((name, callback) => {
    listeners.set(name, callback);
    return originalAddListener(name, callback);
  });
  await mount('名称 tag:治愈');
  const { width, height } = Dimensions.get('window');
  const showFrame = (frameWidth: number) =>
    listeners.get('keyboardWillChangeFrame')!({
      endCoordinates: { width: frameWidth, height: height - 100, screenY: 100 },
    });
  await Renderer.act(async () => showFrame(width / 2));
  expect(tree!.root.findByType(SourceAdaptiveSheet).props.showHeader).toBe(true);
  await Renderer.act(async () =>
    showFrame(width),
  );
  expect(tree!.root.findByType(SourceAdaptiveSheet).props.showHeader).toBe(
    false,
  );
  expect(
    tree!.root.findAll(n => n.props.accessibilityLabel === '查看结果'),
  ).toHaveLength(0);
  expect(tree!.root.findByType(MockTextInput).props.accessibilityLabel).toBe(
    '自定义标签',
  );
  await Renderer.act(async () => listeners.get('keyboardWillHide')!({}));
  expect(tree!.root.findByType(SourceAdaptiveSheet).props.showHeader).toBe(
    true,
  );
});
