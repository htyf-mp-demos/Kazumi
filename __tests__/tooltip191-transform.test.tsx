import React from 'react';
import Renderer from 'react-test-renderer';
import { View as MockView, AccessibilityInfo } from 'react-native';
import { SourceIconButton } from '@/components/SourceIconButton';
import { SourceTooltipLayer } from '@/components/SourceTooltip';
import { sourceTooltipRegistry } from '@/services/source-tooltip';
jest.mock('react-native-reanimated', () =>
  require('../test-support/tooltip191-native-mock.cjs'),
);
jest.mock('@/services/source-tooltip-feedback', () => ({
  sourceTooltipFeedback: jest.fn(),
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: MockView }));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
jest.mock('@/components/SourceInkRipple', () => ({
  useSourceInkRipple: () => ({
    begin: jest.fn(),
    confirm: jest.fn(),
    cancel: jest.fn(),
    resize: jest.fn(),
    updateColor: jest.fn(),
    layer: null,
  }),
}));
jest.mock('@/hooks/useSourceButtonMotion', () => ({
  useSourceButtonMotion: () => ({ icon: { value: [] } }),
}));
jest.mock('@/components/SourceRuleOption', () => ({
  useSourceTileHighlight: () => ({}),
}));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
type Measurement = {
  x: number;
  y: number;
  width: number;
  height: number;
  pageX: number;
  pageY: number;
};
type Case = {
  id: string;
  unresolved: boolean;
  visible: boolean;
  position: [number, number] | null;
  target: [number, number] | null;
  markers: Record<string, Measurement>;
  overlayBounds: Measurement;
  anchorBounds: Measurement;
};
const source: Case[] = require('../test-support/source-tooltip191/source-results.json');
const frames = require('../test-support/tooltip191-native-mock.cjs');
let tree: Renderer.ReactTestRenderer | undefined;
let mockEntry: Case;
function port(props: unknown): Measurement {
  const id =
    typeof props === 'object' &&
    props !== null &&
    'testID' in props &&
    typeof props.testID === 'string'
      ? props.testID
      : '';
  if (id.startsWith('source-tooltip-probe-'))
    return mockEntry.markers[id.slice('source-tooltip-probe-'.length)];
  return ['source-tooltip-layer', 'source-tooltip-anchor-space'].includes(id)
    ? mockEntry.overlayBounds
    : mockEntry.anchorBounds;
}
beforeEach(() => {
  jest.useFakeTimers();
  jest
    .spyOn(MockView.prototype, 'measureInWindow')
    .mockImplementation(function (this: any, cb) {
      const p = port(this.props);
      cb(p.pageX, p.pageY, p.width, p.height);
    });
  jest.spyOn(MockView.prototype, 'measure').mockImplementation(function (
    this: any,
    cb,
  ) {
    const p = port(this.props);
    cb(p.x, p.y, p.width, p.height, p.pageX, p.pageY);
  });
  jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation(() => {});
});
afterEach(() => {
  Renderer.act(() => tree?.unmount());
  tree = undefined;
  expect(sourceTooltipRegistry.owners.size).toBe(0);
  jest.clearAllTimers();
  jest.restoreAllMocks();
  jest.useRealTimers();
});
const bubble = () =>
  tree!.root.findAllByProps({ testID: 'source-tooltip-bubble' })[0];
const paint = () =>
  Object.assign(
    {},
    ...bubble().props.style.map((s: any) => (s.sample ? s.sample() : s)),
  );
async function show(c: Case) {
  mockEntry = c;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceTooltipLayer>
        <SourceIconButton label="搜索" icon="search" onPress={() => {}} />
      </SourceTooltipLayer>,
      {
        createNodeMock: element => ({
          measureInWindow: (cb: Function) => {
            const p = port(element.props);
            cb(p.pageX, p.pageY, p.width, p.height);
          },
          measure: (cb: Function) => {
            const p = port(element.props);
            cb(p.x, p.y, p.width, p.height, p.pageX, p.pageY);
          },
        }),
      },
    );
  });
  const control = tree!.root.findAll(
    n =>
      n.props.accessibilityLabel === '搜索' &&
      typeof n.props.onPress === 'function',
  )[0];
  Renderer.act(() => {
    control.props.onTouchStart({ nativeEvent: { identifier: '1' } });
    control.props.onLongPress();
  });
  Renderer.act(() =>
    bubble().props.onLayout({
      nativeEvent: { layout: { width: 56, height: 32 } },
    }),
  );
  Renderer.act(() => frames.__tick(0));
  Renderer.act(() => frames.__tick(151));
}
test.each(source.filter(c => !c.unresolved))(
  'ideal paint-point port matches original positioning: $id',
  async c => {
    await show(c);
    const actual = paint();
    if (!c.visible) {
      expect(actual.opacity).toBe(0);
      return;
    }
    expect(actual.opacity).toBe(1);
    expect(actual.left).toBeCloseTo(c.position![0], 6);
    expect(actual.top).toBeCloseTo(c.position![1], 6);
    expect(actual.maxWidth).toBeCloseTo(402, 6);
  },
);
test('projected noncoplanar depth is retained as an open limitation', async () => {
  const c = source.find(c => c.unresolved)!;
  await show(c);
  const actual = paint();
  expect(
    Math.abs(actual.left - c.position![0]) +
      Math.abs(actual.top - c.position![1]),
  ).toBeGreaterThan(1);
});

type NativeMath = {
  id: string;
  root: [number, number][];
  anchor: [number, number][];
  overlayBounds: [number, number, number, number];
  anchorBounds: [number, number, number, number];
};
const nativeMath: NativeMath[] = require('../test-support/source-tooltip191/native-reference/results-ios.json');
function nativePort(row: NativeMath): Case {
  const original = source.find(c => c.id === row.id)!;
  const markers = { ...original.markers };
  for (let i = 0; i < 4; i++)
    markers[`root-${i}`] = {
      ...markers[`root-${i}`],
      pageX: row.root[i][0],
      pageY: row.root[i][1],
    };
  ['center', 'x', 'y'].forEach((name, i) => {
    markers[`anchor-${name}`] = {
      ...markers[`anchor-${name}`],
      pageX: row.anchor[i][0],
      pageY: row.anchor[i][1],
    };
  });
  const bounds = (r: [number, number, number, number]): Measurement => ({
    x: 0,
    y: 0,
    pageX: r[0],
    pageY: r[1],
    width: r[2],
    height: r[3],
  });
  return {
    ...original,
    markers,
    overlayBounds: bounds(row.overlayBounds),
    anchorBounds: bounds(row.anchorBounds),
  };
}
test.each(
  nativeMath.filter(
    c =>
      !c.id.includes('perspective') &&
      !c.id.includes('singular') &&
      !c.id.includes('noncoplanar'),
  ),
)(
  'pinned iOS native-math affine points preserve original local placement: $id',
  async row => {
    const c = nativePort(row);
    await show(c);
    const actual = paint();
    expect(actual.left).toBeCloseTo(c.position![0], 6);
    expect(actual.top).toBeCloseTo(c.position![1], 6);
    expect(actual.maxWidth).toBeCloseTo(402, 6);
  },
);
test.each(nativeMath.filter(c => c.id.includes('singular')))(
  'pinned native-math collapsed points do not retain an old visual: $id',
  async row => {
    await show(nativePort(row));
    expect(paint().opacity).toBe(0);
  },
);
test('pinned native measure still drops perspective w; retain the concrete mismatch', async () => {
  const c = nativePort(nativeMath.find(r => r.id === 'identity--perspective')!);
  await show(c);
  const actual = paint();
  // Independent exact RN C++ arithmetic with explicit origin/tree ports.
  expect(actual.left).toBeCloseTo(100.224, 6);
  expect(actual.top).toBeCloseTo(229.824, 6);
  expect(
    Math.max(
      Math.abs(actual.left - c.position![0]),
      Math.abs(actual.top - c.position![1]),
    ),
  ).toBeGreaterThan(4);
});
