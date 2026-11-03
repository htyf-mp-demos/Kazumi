import React from 'react';
import Renderer from 'react-test-renderer';
import * as RN from 'react-native';
import { Text as MockText } from 'react-native';
import { RangeValueIndicators } from '@/components/RangeValueIndicators';
const mockSource: any = { current: null };
let mockSourceBox: any,
  mockRootBox: any,
  mockSystem = false;
let mockCapsule = { left: 0, right: 0, top: 0, bottom: 0 };
let mockOrientation: (() => void) | undefined;
const mockFrames: (() => void)[] = [];
const mockMetrics = jest.fn((..._args: unknown[]) => ({
  width: 48,
  height: 24,
}));
const mockPalette = {
  text: '#000000',
  background: '#ffffff',
  onPrimary: '#ffffff',
};
jest.mock('@/components/PageOverlay', () => ({
  PageOverlay: (p: any) => p.children,
}));
jest.mock('@/components/FlutterLabel', () => ({ FlutterLabel: MockText }));
jest.mock('@/services/flutter-font', () => ({
  measureFlutterLabelMetrics: (...args: any[]) => mockMetrics(...args),
}));
jest.mock('@/stores/settings-store', () => ({
  useSettingsStore: (select: any) =>
    select({ settings: { useSystemFont: mockSystem } }),
}));
jest.mock('@/theme/colors', () => ({ useThemeColors: () => mockPalette }));
jest.mock('@htyf-mp/js-sdk', () => ({
  __esModule: true,
  default: {
    getMenuButtonBoundingClientRect: () => mockCapsule,
    getMenuButtonBoundingClientRectAsync: async () => mockCapsule,
    addOrientationListener: (callback: () => void) => {
      mockOrientation = callback;
      return () => {
        mockOrientation = undefined;
      };
    },
  },
}));
jest.mock('@shopify/react-native-skia', () => {
  const R = require('react'),
    { View } = require('react-native');
  return {
    Canvas: (p: any) => R.createElement(View, p, p.children),
    Path: (p: any) =>
      R.createElement(View, { ...p, vectorStyle: p.style, style: undefined }),
    Skia: {
      Path: {
        MakeFromSVGString: (d: string) => ({ d }),
        Make: () => ({ d: '' }),
      },
    },
  };
});
jest.mock('react-native-reanimated', () => {
  const R = require('react'),
    { View } = require('react-native');
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (component: any) => component },
    useAnimatedRef: () => R.useRef(null),
    useSharedValue: (value: any) => R.useRef({ value }).current,
    useDerivedValue: (sample: any) => ({ sample }),
    useAnimatedStyle: (sample: any) => ({ sample }),
    useFrameCallback: (callback: any) => {
      mockFrames.push(callback);
    },
    measure: (ref: any) => (ref === mockSource ? mockSourceBox : mockRootBox),
  };
});
let tree: Renderer.ReactTestRenderer | null = null;
const mockProgress: any = { value: 1 },
  mockA: any = { value: 0.2 },
  mockB: any = { value: 0.8 };
beforeEach(() => {
  mockFrames.length = 0;
  mockSystem = false;
  mockProgress.value = 1;
  mockA.value = 0.2;
  mockB.value = 0.8;
  mockMetrics.mockClear();
  mockCapsule = { left: 0, right: 0, top: 0, bottom: 0 };
  mockRootBox = { pageX: 40, pageY: 100, width: 402, height: 874 };
  mockSourceBox = { pageX: 60, pageY: 400, width: 300, height: 48 };
  RN.Dimensions.set({
    window: { width: 402, height: 874, scale: 3, fontScale: 1 },
    screen: { width: 402, height: 874, scale: 3, fontScale: 1 },
  });
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = null;
  jest.restoreAllMocks();
});
async function mount() {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <RangeValueIndicators
        source={mockSource}
        a={mockA}
        b={mockB}
        progress={mockProgress}
        last={0}
        labels={['4.0', '8.0']}
      />,
    );
  });
}
const paths = () => tree!.root.findAll(n => n.type === RN.View && n.props.path);
const labels = () =>
  tree!.root.findAll(
    n =>
      n.type === RN.View &&
      Array.isArray(n.props.style) &&
      n.props.style[1]?.sample,
  );
const frame = async () =>
  Renderer.act(async () => {
    mockFrames.at(-1)!();
  });
test('root-local frame measurement follows scrolling, keeps exact stroke-before-fill order and disappears when unmeasurable', async () => {
  await mount();
  await frame();
  const nodes = paths();
  expect(nodes).toHaveLength(4);
  expect(nodes[0].props.vectorStyle).toBe('stroke');
  expect(nodes[1].props.vectorStyle).toBe('fill');
  expect(nodes[1].props.color).toBeInstanceOf(Float32Array);
  expect(nodes[1].props.color[0]).toBeCloseTo(92 / 245, 7);
  // Last start thumb is on top; end lobe is the first pair in the layer.
  expect(nodes[1].props.path.sample().d.startsWith('M244.4,310L')).toBe(true);
  expect(
    labels()[0].props.style[1].sample().transform[0].translateX,
  ).toBeCloseTo(220.4);
  mockSourceBox = { ...mockSourceBox, pageY: 450 };
  await frame();
  expect(nodes[1].props.path.sample().d.startsWith('M244.4,360L')).toBe(true);
  mockSourceBox = null;
  await frame();
  expect(nodes[1].props.path.sample().d).toBe('');
  expect(labels()[0].props.style[1].sample().opacity).toBe(0);
});
test('overlapping Source lobes outline only the last thumb and zero phase paints nothing', async () => {
  mockA.value = mockB.value = 0.5;
  await mount();
  await frame();
  expect(paths().map(n => n.props.opacity?.sample())).toEqual([
    0,
    undefined,
    1,
    undefined,
  ]);
  expect(paths()[0].props.path.sample().d).toBe(
    paths()[1].props.path.sample().d,
  );
  mockProgress.value = 0;
  await frame();
  expect(paths().every(n => n.props.path.sample().d === '')).toBe(true);
});
test('a real capsule is converted from window coordinates once and moves only the intersecting tooltip', async () => {
  await mount();
  await frame();
  mockCapsule = { left: 280, right: 360, top: 370, bottom: 410 };
  await Renderer.act(async () => mockOrientation!());
  await frame();
  expect(
    labels()[0].props.style[1].sample().transform[0].translateX,
  ).toBeCloseTo(168);
  expect(
    labels()[1].props.style[1].sample().transform[0].translateX,
  ).toBeCloseTo(71.6);
  const root = tree!.root.findAll(
    n => n.type === RN.View && n.props.testID === 'range-indicator-layer',
  )[0];
  expect(root.props.pointerEvents).toBe('none');
  expect(root.props.style[1]).toEqual(
    expect.objectContaining({ overflow: 'hidden', zIndex: 9000 }),
  );
});
test('system-font labels wait for measured fractional metrics and retain Source text scaling', async () => {
  mockSystem = true;
  RN.Dimensions.set({
    window: { width: 402, height: 874, scale: 3, fontScale: 1.3 },
    screen: { width: 402, height: 874, scale: 3, fontScale: 1.3 },
  });
  await mount();
  await frame();
  expect(paths()[1].props.path.sample().d).toBe('');
  const inputs = tree!.root.findAll(
    n => n.type === MockText && n.props.onTextLayout,
  );
  expect(inputs).toHaveLength(2);
  await Renderer.act(async () =>
    inputs.forEach(input =>
      input.props.onTextLayout({
        nativeEvent: { lines: [{ width: 47.5, height: 31.2 }] },
      }),
    ),
  );
  await frame();
  expect(paths()[1].props.path.sample().d).not.toBe('');
  expect(
    labels()[0].props.style[1].sample().transform[1].translateY,
  ).toBeCloseTo(262.8);
  expect(mockMetrics).not.toHaveBeenCalled();
  expect(inputs[0].props.style.fontSize).toBe(20.8);
  expect(inputs[0].props.allowFontScaling).toBe(false);
});
