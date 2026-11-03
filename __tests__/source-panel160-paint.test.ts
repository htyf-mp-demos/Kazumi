import { sourcePlayPauseFrames } from '@/content/source-play-pause';
import { sourcePlayPausePaths } from '@/utils/source-play-pause';
import {
  sourceScreenshotFeedback,
  sourceVideoPageLayout,
} from '@/utils/source-player-panel';
const iconCases: {
  id: string;
  progress: number;
  size: number;
}[] = require('../test-support/source-panel160/play-pause-cases.json');
const iconResults: {
  id: string;
  paths: { ops: (string | number)[][]; alpha: number }[];
}[] = require('../test-support/source-panel160/play-pause-results.json');
const parse = (d: string) =>
  Array.from(d.matchAll(/([MLCZ])([^MLCZ]*)/g), m => [
    m[1],
    ...m[2].split(',').filter(Boolean).map(Number),
  ]);
function closeOps(
  actual: (string | number)[][],
  expected: (string | number)[][],
) {
  expect(actual.length).toBe(expected.length);
  actual.forEach((op, i) => {
    expect(op[0]).toBe(expected[i][0]);
    expect(op.length).toBe(expected[i].length);
    op.slice(1).forEach((v, j) =>
      expect(v).toBeCloseTo(expected[i][j + 1] as number, 12),
    );
  });
}
test('all immutable frame arrays equal the actual Dart framework data dump', () => {
  expect(sourcePlayPauseFrames).toEqual(
    require('../test-support/source-panel160/play-pause-frames.json'),
  );
});
test.each(iconCases)('matches actual full framework path painter: $id', c => {
  const expected = iconResults.find(v => v.id === c.id)!;
  sourcePlayPausePaths(c.progress).forEach((p, i) => {
    closeOps(parse(p.d), expected.paths[i].ops);
    expect(p.opacity).toBeCloseTo(expected.paths[i].alpha, 12);
  });
});
const cases: {
  id: string;
  width: number;
  height: number;
  value: number;
}[] = require('../test-support/source-panel160/feedback-cases.json');
const results: {
  id: string;
  dimOpacity: number;
  frameOpacity: number;
  frameProgress: number;
  paths: { ops: (string | number)[][]; alpha: number; stroke: number }[];
}[] = require('../test-support/source-panel160/feedback-results.json');
test.each(cases)(
  'matches original complete screenshot overlay/painter: $id',
  c => {
    const expected = results.find(v => v.id === c.id)!,
      actual = sourceScreenshotFeedback(c.value, c.width, c.height);
    for (const p of ['dimOpacity', 'frameOpacity', 'frameProgress'] as const)
      expect(actual[p]).toBeCloseTo(expected[p], 12);
    if (expected.paths.length) {
      closeOps(parse(actual.path), expected.paths[0].ops);
      expect(actual.strokeWidth).toBeCloseTo(expected.paths[0].stroke, 12);
    } else expect(actual.path).toBe('');
  },
);
const layouts: {
  id: string;
  width: number;
  height: number;
  fullscreen: boolean;
  pip: boolean;
  side: boolean;
}[] = require('../test-support/source-panel160/layout-cases.json');
const layoutResults: {
  id: string;
  tree: {
    props: { top: boolean };
    children: {
      children: { children: { props: Record<string, unknown> }[] }[];
    }[];
  };
}[] = require('../test-support/source-panel160/layout-results.json');
test.each(layouts)('matches original complete page layout: $id', c => {
  const expected = layoutResults.find(v => v.id === c.id)!,
    actual = sourceVideoPageLayout(
      c.width,
      c.height,
      c.fullscreen,
      c.pip,
      c.side,
    );
  expect(actual.fillsWindow).toBe(!expected.tree.props.top);
  expect(actual.hasSidePanel).toBe(
    expected.tree.children[0].children.length === 2,
  );
});
const placementCases: {
  id: string;
  width: number;
  height: number;
  desktop: boolean;
}[] = require('../test-support/source-panel160/placement-cases.json');
const placementResults: {
  id: string;
  placement: string;
}[] = require('../test-support/source-panel160/placement-results.json');
test.each(placementCases)(
  'matches actual Source placement enum at boundary: $id',
  c => {
    const {
      sourcePlayerTimePlacement,
    } = require('@/utils/source-player-panel');
    expect(sourcePlayerTimePlacement(c.width, c.height, c.desktop)).toBe(
      (
        {
          aboveProgress: 'above',
          besideProgress: 'beside',
          afterPlaybackButtons: 'after',
        } as Record<string, string>
      )[placementResults.find(v => v.id === c.id)!.placement],
    );
  },
);
const animationCases: {
  id: string;
  milliseconds: number;
  current: number;
  target: number;
  reduced: boolean;
}[] = require('../test-support/source-panel160/animation-cases.json');
const animationResults: {
  id: string;
  milliseconds: number;
}[] = require('../test-support/source-panel160/animation-results.json');
test.each(animationCases)(
  'matches complete original controller/simulation remaining duration: $id',
  c => {
    const {
      sourcePlayerAnimationDuration,
    } = require('@/utils/source-play-pause');
    expect(
      sourcePlayerAnimationDuration(
        c.milliseconds,
        c.current,
        c.target,
        c.reduced,
      ),
    ).toBeCloseTo(animationResults.find(v => v.id === c.id)!.milliseconds, 12);
  },
);
