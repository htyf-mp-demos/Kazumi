import { Animated } from 'react-native';
import {
  adaptiveSheetOptions,
  pickerBackdropDescriptors,
  playerPageOptions,
  sourcePageCardStyle,
  sourceDialogCardStyle,
} from '@/navigation/source-stack-adapter';
import { sourceTickerVisible } from '@/navigation/source-ticker-visibility';

// Exercise the installed scene reducer and transition curves. Only the native
// screen and header renderers are outside this test.
jest.mock('@react-navigation/elements', () => ({
  getDefaultHeaderHeight: () => 0,
}));
jest.mock(
  '../node_modules/@react-navigation/stack/src/views/Screens',
  () => ({}),
);
jest.mock(
  '../node_modules/@react-navigation/stack/src/views/Stack/CardContainer',
  () => ({}),
);
jest.mock('@react-navigation/stack', () => ({
  StackView: require('react').Component,
  TransitionPresets: require('../node_modules/@react-navigation/stack/src/TransitionConfigs/TransitionPresets'),
}));
const {
  CardStack,
} = require('../node_modules/@react-navigation/stack/src/views/Stack/CardStack');
const info = { key: 'info', name: 'Info' },
  picker = { key: 'picker', name: 'SourcePicker' },
  loading = { key: 'loading', name: 'KazumiDialog' },
  player = { key: 'player', name: 'Player' };
function derive(
  routes: (typeof info)[],
  width: number,
  prior?: any,
  transparent = true,
) {
  const defaults = {
    presentation: 'card' as const,
    cardStyleInterpolator: sourcePageCardStyle,
  };
  const descriptors = {
    info: { options: defaults },
    picker: { options: transparent ? adaptiveSheetOptions : defaults },
    loading: {
      options: {
        ...adaptiveSheetOptions,
        animation: 'fade' as const,
        cardStyleInterpolator: sourceDialogCardStyle,
      },
    },
    player: { options: { ...defaults, ...playerPageOptions(true) } },
  };
  const layout = { width, height: width === 402 ? 874 : 402 };
  const state = {
    routes: [],
    gestures: {},
    descriptors: {},
    scenes: [],
    activeStates: [],
    headerHeights: {},
    ...prior,
    layout,
  };
  return {
    ...state,
    ...CardStack.getDerivedStateFromProps(
      {
        routes,
        descriptors: transparent ? pickerBackdropDescriptors(routes, descriptors) : descriptors,
        openingRouteKeys: [],
        state: { preloadedRoutes: [] },
        insets: { top: 0 },
        direction: 'ltr',
      },
      state,
    ),
  };
}
function shift(state: any, index: number) {
  const scene = state.scenes[index];
  const { cardStyle } = scene.descriptor.options.cardStyleInterpolator({
    current: { progress: scene.progress.current },
    next: scene.progress.next ? { progress: scene.progress.next } : undefined,
    layouts: { screen: state.layout },
    inverted: new Animated.Value(1),
  });
  return (cardStyle.transform ?? []).reduce(
    (x: number, t: any) =>
      x +
      (typeof t.translateX === 'number'
        ? t.translateX
        : t.translateX.__getValue()),
    0,
  );
}
it('detects the 30 percent right gap with an ordinary iOS push', () => {
  expect(shift(derive([info, picker], 402, undefined, false), 0)).toBeCloseTo(
    -120.6,
  );
});
it('keeps details and picker attached at x=0 across playlist dialog retirement, rotation and player pop', () => {
  let state = derive([info, picker], 402);
  for (const routes of [
    [info, picker, loading],
    [info, picker, loading, player],
    [info, picker, player],
  ]) {
    state = derive(routes, 402, state);
    expect(shift(state, 0)).toBe(0);
    expect(shift(state, 1)).toBe(0);
  }
  for (const width of [874, 402]) {
    state = derive([info, picker, player], width, state);
    for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
      state.gestures.player.setValue(width * fraction);
      expect(shift(state, 2)).toBeCloseTo(width * fraction);
      for (const i of [0, 1]) {
        expect(shift(state, i)).toBe(0);
        expect(state.activeStates[i].__getValue()).toBeGreaterThan(0);
      }
    }
    state.gestures.player.setValue(0);
  }
  state = derive([info, picker], 402, state);
  expect(shift(state, 0)).toBe(0);
  expect(shift(state, 1)).toBe(0);
});
it('resumes the visible detail layer as soon as player exit begins', () => {
  const layers = {
    rootKey: 'root',
    routes: [info, picker, player],
    transparent: new Set([picker.key]),
    opening: [],
  };
  expect(sourceTickerVisible(layers, info.key)).toBe(false);
  expect(
    sourceTickerVisible({ ...layers, closing: [player.key] }, info.key),
  ).toBe(true);
  expect(
    sourceTickerVisible({ ...layers, routes: [info, picker] }, info.key),
  ).toBe(true);
});

it('removes the native animated transform from the backdrop only while the picker covers it', () => {
  const initial = derive([info], 402);
  const covered = derive([info, picker], 402, initial);
  const returning = derive([info, picker, player], 874, covered);
  const popped = derive([info, picker], 402, returning);
  for (const state of [covered, returning, popped]) {
    const options = state.scenes[0].descriptor.options;
    expect(options.freezeOnBlur).toBe(false);
    expect(options.cardStyleInterpolator({}).cardStyle.transform).toEqual([{ translateX: 0 }]);
  }
  const uncovered = derive([info], 402, popped);
  expect(uncovered.scenes[0].descriptor.options.cardStyleInterpolator).toBe(sourcePageCardStyle);
});
