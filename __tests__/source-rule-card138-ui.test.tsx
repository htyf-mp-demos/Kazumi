import React from 'react';
import Renderer from 'react-test-renderer';
import Motion from 'react-native-reanimated';
import {
  NavigationContext,
  NavigationRouteContext,
} from '@react-navigation/native';
import { SourceTickerVisibility } from '@/navigation/source-ticker-visibility';
import { useSourceRuleCardDecorations } from '@/hooks/useSourceRuleCardDecorations';
jest.mock('react-native-reanimated', () =>
  require('../test-support/rule-card138-native-mock.cjs'),
);
let mockReduced = false;
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => mockReduced,
}));
const frames = require('../test-support/rule-card138-native-mock.cjs');
const palette = {
  surface: '#f6f2fa',
  secondary: '#625b71',
  secondaryContainer: '#e8def8',
  primarySoft: '#eaddff',
};
function Probe(p: { selected: boolean; installed?: boolean }) {
  const style = useSourceRuleCardDecorations(
    p.selected,
    Boolean(p.installed),
    palette,
  );
  return (
    <Motion.View testID="outer" style={style.outerStyle}>
      <Motion.View testID="badge" style={style.badgeStyle} />
    </Motion.View>
  );
}
let tree: Renderer.ReactTestRenderer;
const style = (id: string) =>
  tree.root.findByProps({ testID: id }).props.style.sample();
const tick = (t: number) => Renderer.act(() => frames.__tick(t));
async function mount(node: React.ReactElement) {
  await Renderer.act(async () => {
    tree = Renderer.create(node);
  });
}
afterEach(() => {
  Renderer.act(() => tree?.unmount());
  expect(frames.__frames.size).toBe(0);
  mockReduced = false;
});
it('initial mount has target colors, then selection uses separate curves and immediate zero-duration targets', async () => {
  await mount(<Probe selected={false} />);
  expect(style('outer').borderRadius).toBe(28);
  await Renderer.act(async () => tree.update(<Probe selected />));
  expect(style('outer').borderRadius).toBe(28);
  tick(1000);
  tick(1110);
  expect(style('outer').borderRadius).toBeLessThan(22);
  expect(style('badge').backgroundColor).toBe('#e9defcff');
  mockReduced = true;
  await Renderer.act(async () => tree.update(<Probe selected={false} />));
  expect(style('outer').borderRadius).toBe(28);
  expect(style('badge').backgroundColor).toBe('#eaddffff');
});
it('installed badge animates radius linearly while the unselected outer remains stationary', async () => {
  await mount(<Probe selected={false} />);
  await Renderer.act(async () =>
    tree.update(<Probe selected={false} installed />),
  );
  tick(0);
  tick(110);
  expect(style('badge').borderRadius).toBe(20);
  expect(style('outer').borderRadius).toBe(28);
  tick(221);
  expect(style('badge').borderRadius).toBe(24);
});
it('duration-only accessibility changes leave an already running source simulation intact', async () => {
  await mount(<Probe selected={false} />);
  await Renderer.act(async () => tree.update(<Probe selected />));
  tick(0);
  tick(55);
  const current = style('outer');
  mockReduced = true;
  await Renderer.act(async () => tree.update(<Probe selected />));
  expect(style('outer')).toEqual(current);
  tick(110);
  expect(style('outer').borderRadius).toBeLessThan(current.borderRadius);
});
it('transparent root popup permits ticks despite focus loss; opaque routes mute and resume', async () => {
  const nav: any = {
    isFocused: () => false,
    addListener: () => () => {},
    getState: () => ({
      key: 'root',
      index: 1,
      routes: [{ key: 'card' }, { key: 'popup' }],
    }),
    getParent: () => undefined,
  };
  const node = (selected: boolean, enabled: boolean) => (
    <NavigationContext.Provider value={nav}>
      <NavigationRouteContext.Provider value={{ key: 'card', name: 'Rules' }}>
        <SourceTickerVisibility.Provider value={{ enabled, rootKey: 'root' }}>
          <Probe selected={selected} />
        </SourceTickerVisibility.Provider>
      </NavigationRouteContext.Provider>
    </NavigationContext.Provider>
  );
  await mount(node(false, true));
  await Renderer.act(async () => tree.update(node(true, true)));
  tick(0);
  tick(55);
  const before = style('outer');
  await Renderer.act(async () => tree.update(node(true, false)));
  tick(110);
  expect(style('outer')).toEqual(before);
  await Renderer.act(async () => tree.update(node(true, true)));
  tick(221);
  expect(style('outer').borderRadius).toBe(20);
});
it('inactive nested route suppresses ticks even when the root popup is transparent', async () => {
  let index = 0;
  const root: any = {
    getState: () => ({ key: 'root', index: 0, routes: [] }),
    getParent: () => undefined,
  };
  const nav: any = {
    isFocused: () => false,
    addListener: () => () => {},
    getParent: () => root,
    getState: () => ({
      key: 'tabs',
      index,
      routes: [{ key: 'card' }, { key: 'other' }],
    }),
  };
  const node = (selected: boolean) => (
    <NavigationContext.Provider value={nav}>
      <NavigationRouteContext.Provider value={{ key: 'card', name: 'Rules' }}>
        <SourceTickerVisibility.Provider
          value={{ enabled: true, rootKey: 'root' }}
        >
          <Probe selected={selected} />
        </SourceTickerVisibility.Provider>
      </NavigationRouteContext.Provider>
    </NavigationContext.Provider>
  );
  await mount(node(false));
  await Renderer.act(async () => tree.update(node(true)));
  tick(0);
  tick(55);
  const before = style('outer');
  index = 1;
  await Renderer.act(async () => tree.update(node(true)));
  tick(110);
  expect(style('outer')).toEqual(before);
  index = 0;
  await Renderer.act(async () => tree.update(node(true)));
  tick(221);
  expect(style('outer').borderRadius).toBe(20);
});
it('disposal prevents a queued frame from advancing the detached decoration', async () => {
  await mount(<Probe selected={false} />);
  await Renderer.act(async () => tree.update(<Probe selected />));
  tick(0);
  const detached = tree.root.findByProps({ testID: 'outer' }).props.style;
  const frame = [...frames.__frames][0] as (v: { timestamp: number }) => void;
  const before = detached.sample();
  Renderer.act(() => tree.unmount());
  frame({ timestamp: 110 });
  expect(detached.sample()).toEqual(before);
});
