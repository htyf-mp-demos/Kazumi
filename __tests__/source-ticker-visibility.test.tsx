import React from 'react';
import Renderer from 'react-test-renderer';
import {
  NavigationContext,
  NavigationRouteContext,
} from '@react-navigation/native';
import { cancelAnimation, withTiming } from 'react-native-reanimated';
import { FlutterLoadingIndicator } from '@/components/FlutterLoadingIndicator';
import {
  SourceTickerLayers,
  SourceTickerScope,
  sourceTickerVisible,
  sourceLocalTickerCurrent,
} from '@/navigation/source-ticker-visibility';
jest.mock('@react-navigation/native', () => ({
  NavigationContext: require('react').createContext(undefined),
  NavigationRouteContext: require('react').createContext(undefined),
}));
jest.mock('react-native-svg', () => ({
  __esModule: true,
  default: 'svg',
  G: 'group',
  Path: 'path',
}));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
jest.mock('react-native-reanimated', () => {
  const base = require('../test-support/image-field-native-mock.cjs');
  return {
    ...base,
    default: {
      ...base.default,
      createAnimatedComponent: (component: unknown) => component,
    },
    useAnimatedProps: (sample: Function) => ({ sample }),
    withSequence: (...values: unknown[]) => values.at(-1),
    withRepeat: (value: unknown) => value,
  };
});
const page = { key: 'page', name: 'PluginManage' },
  modal = { key: 'modal', name: 'KazumiDialog' },
  next = { key: 'next', name: 'PluginShop' };
let view: Renderer.ReactTestRenderer | undefined;
afterEach(async () => {
  await Renderer.act(async () => view?.unmount());
  view = undefined;
  jest.clearAllMocks();
});
it('keeps the page and popup layers ticking through transparent dialogs and disables them only below an opaque page', () => {
  const layers = {
    rootKey: 'root',
    routes: [page, modal, { key: 'second', name: 'KazumiDialog' }],
    opening: [],
  };
  expect(layers.routes.map(r => sourceTickerVisible(layers, r.key))).toEqual([
    true,
    true,
    true,
  ]);
  const covered = { ...layers, routes: [...layers.routes, next] };
  expect(covered.routes.map(r => sourceTickerVisible(covered, r.key))).toEqual([
    false,
    false,
    false,
    true,
  ]);
});
it('preserves visible loading through page entry and an exiting modal retained below that page', () => {
  const entering = {
    rootKey: 'root',
    routes: [page, modal, next],
    opening: ['next'],
  };
  expect(
    entering.routes.map(r => sourceTickerVisible(entering, r.key)),
  ).toEqual([true, true, true]);
  const completed = { ...entering, opening: [] };
  expect(
    completed.routes.map(r => sourceTickerVisible(completed, r.key)),
  ).toEqual([false, false, true]);
  const popping = { ...completed, closing: ['next'] };
  expect(popping.routes.map(r => sourceTickerVisible(popping, r.key))).toEqual([
    true,
    true,
    true,
  ]);
  expect(sourceTickerVisible(completed, 'removed')).toBe(false);
});
it('preserves local and nested selection while ignoring only the root popup focus', () => {
  const root = {
    getState: () => ({ key: 'root', index: 1, routes: [page, modal] }),
    getParent: () => undefined,
  };
  let index = 0;
  const nested = {
    getState: () => ({
      key: 'settings',
      index,
      routes: [{ key: 'active' }, { key: 'hidden' }],
    }),
    getParent: () => root,
  };
  expect(sourceLocalTickerCurrent(nested, 'active', 'root')).toBe(true);
  expect(sourceLocalTickerCurrent(nested, 'hidden', 'root')).toBe(false);
  index = 1;
  expect(sourceLocalTickerCurrent(nested, 'active', 'root')).toBe(false);
  const parent = {
    getState: () => ({
      key: 'middle',
      index: 0,
      routes: [{ key: 'child-host', state: { key: 'settings' } }],
    }),
    getParent: () => root,
  };
  expect(
    sourceLocalTickerCurrent(
      { ...nested, getParent: () => parent },
      'hidden',
      'root',
    ),
  ).toBe(true);
});
it('binds actual loading animation to visible layers even when native page focus is false, then pauses after opaque coverage', async () => {
  const navigation: any = {
    isFocused: () => false,
    getState: () => ({ key: 'root', index: 1, routes: [page, modal] }),
    getParent: () => undefined,
    addListener: () => () => {},
  };
  const scene = (covered: boolean) => (
    <NavigationContext.Provider value={navigation}>
      <NavigationRouteContext.Provider
        value={{ key: 'page', name: 'PluginManage' }}
      >
        <SourceTickerLayers.Provider
          value={{
            rootKey: 'root',
            routes: covered ? [page, modal, next] : [page, modal],
            opening: [],
          }}
        >
          <SourceTickerScope routeKey="page">
            <FlutterLoadingIndicator />
          </SourceTickerScope>
        </SourceTickerLayers.Provider>
      </NavigationRouteContext.Provider>
    </NavigationContext.Provider>
  );
  await Renderer.act(async () => {
    view = Renderer.create(scene(false));
  });
  expect(withTiming).toHaveBeenCalled();
  const started = jest.mocked(withTiming).mock.calls.length;
  expect(cancelAnimation).not.toHaveBeenCalled();
  await Renderer.act(async () => view!.update(scene(true)));
  expect(cancelAnimation).toHaveBeenCalledTimes(1);
  expect(jest.mocked(withTiming).mock.calls).toHaveLength(started);
});
