import React from 'react';
import Renderer from 'react-test-renderer';
import { View } from 'react-native';
import { FlutterLinearProgress } from '@/components/FlutterLinearProgress';
import { sourceLinearDeterminate } from '@/utils/source-linear-progress';
import cases from '../test-support/source-linear-progress/cases.json';
import results from '../test-support/source-linear-progress/results.json';
jest.mock('react-native-reanimated', () =>
  require('../test-support/image-field-native-mock.cjs'),
);
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
const round = (x: unknown): unknown =>
  typeof x === 'number'
    ? Number(x.toFixed(10))
    : Array.isArray(x)
      ? x.map(round)
      : x;
test('complete installed painter matches54determinate gap ramps, clamps and ordered track/stop/active vectors', () => {
  for (const [i, c] of cases.entries()) {
    const g = sourceLinearDeterminate(c.width, c.value),
      commands: unknown[] = [];
    if (g.track)
      commands.push([
        'rrect',
        'track',
        g.track.left,
        0,
        g.track.left + g.track.width,
        4,
        2,
      ]);
    commands.push(['circle', 'stop', g.stop.left + 2, 2, 2]);
    if (g.active)
      commands.push([
        'rrect',
        'active',
        g.active.left,
        0,
        g.active.left + g.active.width,
        4,
        2,
      ]);
    expect({ case: i, commands: round(commands) }).toEqual({
      case: i,
      commands: round(results[i]),
    });
  }
});
test('native rendering boundary paints stop before active and scales narrow-corner radii while preserving progress semantics', async () => {
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <FlutterLinearProgress value={0.5} accessibilityLabel="同步状态" />,
    );
  });
  const root = tree.root
    .findAllByProps({ accessibilityRole: 'progressbar' })
    .at(-1)!;
  await Renderer.act(async () =>
    root.props.onLayout({ nativeEvent: { layout: { width: 200 } } }),
  );
  const spans = () =>
    tree.root
      .findAllByType(View)
      .filter(
        n =>
          Array.isArray(n.props.style) &&
          typeof n.props.style[1]?.sample === 'function',
      )
      .map(n => n.props.style[1].sample());
  expect(spans()).toEqual([
    { left: 104, width: 96, borderRadius: 2 },
    { left: 196, width: 4, borderRadius: 2 },
    { left: 0, width: 100, borderRadius: 2 },
  ]);
  expect(root.props).toMatchObject({
    accessibilityLabel: '同步状态',
    accessibilityValue: { min: 0, max: 1, now: 0.5, text: '50%' },
  });
  await Renderer.act(async () =>
    tree.update(<FlutterLinearProgress value={0.001} />),
  );
  expect(spans()[2]).toEqual({ left: 0, width: 0.2, borderRadius: 0.1 });
  await Renderer.act(async () => tree.unmount());
});
