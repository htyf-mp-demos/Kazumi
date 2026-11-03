import React from 'react';
import Renderer from 'react-test-renderer';
import { View as MockView } from 'react-native';
import { SourceThemeProvider } from '@/theme/SourceThemeProvider';
import { SourceCatalogRuleAction } from '@/components/SourceCatalogRuleAction';
import { useSettingsStore } from '@/stores/settings-store';
jest.mock('react-native-reanimated', () =>
  require('../test-support/theme144-native-mock.cjs'),
);
jest.mock('@shopify/react-native-skia', () =>
  require('../test-support/ink-sparkle140-skia-mock.cjs'),
);
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
jest.mock('@/components/AppIcon', () => ({
  AppIcon: (p: any) => <MockView testID="action-icon" {...p} />,
}));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/components/FlutterText', () => ({ FlutterText: MockLabel }));
function MockLabel(p: any) {
  const setting = useSettingsStore(s => s.settings.useSystemFont);
  return (
    <MockView
      {...p}
      testID="label"
      effectiveSystemFont={p.sourceSystemFont ?? setting}
    />
  );
}
const frames = require('../test-support/theme144-native-mock.cjs');
let tree: Renderer.ReactTestRenderer;
const font = () =>
  tree.root.findByProps({ testID: 'label' }).props.effectiveSystemFont;
afterEach(() => {
  Renderer.act(() => tree?.unmount());
  expect(frames.__frames.size).toBe(0);
  frames.__state.defer = false;
  frames.__state.queue.length = 0;
});
it('the catalog label retains its rendered family when settings change, then follows root and nested Source transitions', async () => {
  const store = useSettingsStore.getState();
  store.set('themeMode', 'light');
  store.set('themeColor', '#4caf50');
  store.set('useSystemFont', false);
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceThemeProvider>
        <SourceCatalogRuleAction
          status="install"
          busy={false}
          name="reference"
          onPress={() => {}}
        />
      </SourceThemeProvider>,
    );
  });
  expect(font()).toBe(false);
  await Renderer.act(async () =>
    useSettingsStore.getState().set('useSystemFont', true),
  );
  expect(font()).toBe(false);
  for (const time of [0, 50, 100]) Renderer.act(() => frames.__tick(time));
  expect(font()).toBe(false);
  for (const time of [150, 200, 201, 300, 400, 501])
    Renderer.act(() => frames.__tick(time));
  expect(font()).toBe(true);
});
it('inherited color consumers do not rebuild directly from an unapplied settings target', async () => {
  const { useThemeColors } = require('../src/theme/colors');
  let renders = 0;
  function ColorProbe() {
    useThemeColors();
    renders++;
    return <MockView />;
  }
  useSettingsStore.getState().set('useSystemFont', false);
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceThemeProvider>
        <ColorProbe />
      </SourceThemeProvider>,
    );
  });
  const before = renders;
  await Renderer.act(async () =>
    useSettingsStore.getState().set('useSystemFont', true),
  );
  expect(renders).toBe(before);
});
it('installed text uses explicit root labelLarge family at the root midpoint', async () => {
  useSettingsStore.getState().set('useSystemFont', false);
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceThemeProvider>
        <SourceCatalogRuleAction
          status="installed"
          busy={false}
          name="reference"
          onPress={() => {}}
        />
      </SourceThemeProvider>,
    );
  });
  await Renderer.act(async () =>
    useSettingsStore.getState().set('useSystemFont', true),
  );
  expect(font()).toBe(false);
  for (const time of [0, 99.999]) Renderer.act(() => frames.__tick(time));
  expect(font()).toBe(false);
  Renderer.act(() => frames.__tick(100));
  expect(font()).toBe(true);
});
it('button family publication rejects old generations and reordered JS after a reverse', async () => {
  const {
    useSourceButtonMotion,
  } = require('../src/hooks/useSourceButtonMotion');
  const raw = [0.101, 0.202, 0.303, 1];
  function Probe({ system }: { system: boolean }) {
    const style = React.useMemo(
      () => ({ foreground: raw, systemFont: system }),
      [system],
    );
    const motion = useSourceButtonMotion(
      '#1a344d',
      0,
      String(system),
      String(system),
      style,
    );
    return <MockView {...motion} testID="motion" />;
  }
  const value = () => tree.root.findByProps({ testID: 'motion' }).props;
  await Renderer.act(async () => {
    tree = Renderer.create(<Probe system={false} />);
  });
  expect(value().text.value).toEqual(raw);
  frames.__state.defer = true;
  await Renderer.act(async () => tree.update(<Probe system />));
  Renderer.act(() => frames.__tick(0));
  Renderer.act(() => frames.__tick(100));
  await Renderer.act(async () => tree.update(<Probe system={false} />));
  Renderer.act(() => frames.__flush(true));
  expect(value().systemFont).toBe(true);
  Renderer.act(() => frames.__tick(100));
  Renderer.act(() => frames.__tick(200));
  Renderer.act(() => frames.__flush(true));
  expect(value().systemFont).toBe(false);
  Renderer.act(() => frames.__tick(301));
  Renderer.act(() => tree.unmount());
  Renderer.act(() => frames.__flush());
  frames.__state.defer = false;
});
