import React from 'react';
import Renderer from 'react-test-renderer';
import { View, StatusBar } from 'react-native';
import { SourceThemeProvider } from '@/theme/SourceThemeProvider';
import { SourceThemeContext } from '@/theme/source-theme-context';
import { App } from '@/App';
import { useSettingsStore } from '@/stores/settings-store';
import { useThemeColors, materialPalette } from '@/theme/colors';
jest.mock('react-native-reanimated', () =>
  require('../test-support/theme144-native-mock.cjs'),
);
jest.mock('@/services/flutter-font', () => ({
  prepareFlutterFont: async () => undefined,
}));
jest.mock('@/services/automatic-services', () => ({
  startAutomaticServices: () => () => {},
}));
jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetModalProvider: ({ children }: React.PropsWithChildren) => children,
}));
jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: ({ children }: React.PropsWithChildren) => children,
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: React.PropsWithChildren) => children,
}));
jest.mock('@/collector', () => ({
  CollectorProvider: ({ children }: React.PropsWithChildren) => children,
}));
jest.mock('@/components/DialogHost', () => ({
  DialogHost: () => <MockThemeProbe name="dialog" />,
}));
jest.mock('@/components/PageOverlay', () => ({
  PageOverlayHost: () => <MockThemeProbe name="overlay" />,
}));
jest.mock('@/navigation/RootNavigator', () => ({
  RootNavigator: () => <MockThemeProbe name="page" />,
}));
function MockThemeProbe({ name }: { name: string }) {
  const palette = useThemeColors();
  return <View {...{ testID: name, palette }} />;
}
let mockReduced = false;
let mockSystem: 'light' | 'dark' | null = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockSystem,
}));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => mockReduced,
}));
let tree: Renderer.ReactTestRenderer;
const frames = require('../test-support/theme144-native-mock.cjs');
const palette = (id = 'page') =>
  tree.root.findByProps({ testID: id }).props.palette;
beforeEach(() => {
  useSettingsStore.getState().set('themeMode', 'light');
  useSettingsStore.getState().set('themeColor', '#4caf50');
  useSettingsStore.getState().set('oledEnhance', false);
});
afterEach(() => {
  Renderer.act(() => tree?.unmount());
  expect(frames.__frames.size).toBe(0);
  frames.__state.defer = false;
  frames.__state.queue.length = 0;
  mockReduced = false;
  mockSystem = 'light';
});
it('the actual App root keeps pages, dialogs and overlays on the same200ms inherited theme transition', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(<App />);
  });
  const initial = materialPalette('#4caf50', false);
  expect(palette()).toEqual(initial);
  await Renderer.act(async () =>
    useSettingsStore.getState().set('themeColor', '#6750a4'),
  );
  expect(palette()).toEqual(initial);
  Renderer.act(() => {
    frames.__tick(0);
    frames.__tick(100);
  });
  expect(palette()).not.toEqual(initial);
  expect(palette()).not.toEqual(materialPalette('#6750a4', false));
  expect(palette('dialog')).toBe(palette());
  expect(palette('overlay')).toBe(palette());
  Renderer.act(() => frames.__tick(201));
  expect(palette()).toEqual(materialPalette('#6750a4', false));
});

async function mountProvider() {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceThemeProvider>
        <MockThemeProbe name="page" />
      </SourceThemeProvider>,
    );
  });
}
const tick = (time: number) => Renderer.act(() => frames.__tick(time));
it('reverses from the current root frame and uses a fresh full200ms duration', async () => {
  await mountProvider();
  const initial = palette();
  await Renderer.act(async () =>
    useSettingsStore.getState().set('themeColor', '#6750a4'),
  );
  tick(0);
  tick(50);
  const current = palette();
  await Renderer.act(async () =>
    useSettingsStore.getState().set('themeColor', '#4caf50'),
  );
  expect(palette()).toEqual(current);
  tick(50);
  tick(100);
  expect(palette()).not.toEqual(initial);
  tick(250.001);
  expect(palette()).toEqual(initial);
});
it('a reduced-motion-only update preserves the running epoch; the next changed target uses10ms', async () => {
  await mountProvider();
  const initial = palette();
  await Renderer.act(async () =>
    useSettingsStore.getState().set('themeColor', '#6750a4'),
  );
  tick(0);
  tick(50);
  mockReduced = true;
  await Renderer.act(async () =>
    tree.update(
      <SourceThemeProvider>
        <MockThemeProbe name="page" />
      </SourceThemeProvider>,
    ),
  );
  tick(100);
  expect(palette()).not.toEqual(materialPalette('#6750a4', false));
  await Renderer.act(async () =>
    useSettingsStore.getState().set('themeColor', '#4caf50'),
  );
  tick(100);
  tick(105);
  expect(palette()).not.toEqual(initial);
  tick(110.001);
  expect(palette()).toEqual(initial);
});
it('rejects older queued frames and old-generation publications after a new target', async () => {
  await mountProvider();
  frames.__state.defer = true;
  await Renderer.act(async () =>
    useSettingsStore.getState().set('themeColor', '#6750a4'),
  );
  tick(0);
  tick(50);
  tick(100);
  Renderer.act(() => frames.__flush(true));
  const atHalf = palette();
  expect(atHalf).not.toEqual(materialPalette('#4caf50', false));
  tick(150);
  await Renderer.act(async () =>
    useSettingsStore.getState().set('themeColor', '#4caf50'),
  );
  Renderer.act(() => frames.__flush(true));
  expect(palette()).not.toEqual(atHalf);
  const reversed = palette();
  expect(reversed).not.toEqual(materialPalette('#6750a4', false));
  tick(150);
  tick(350.001);
  Renderer.act(() => frames.__flush(true));
  expect(palette()).toEqual(materialPalette('#4caf50', false));
});
it('root ticks remain independent of covered routes and queued work is harmless after disposal', async () => {
  await mountProvider();
  frames.__state.defer = true;
  await Renderer.act(async () =>
    useSettingsStore.getState().set('themeMode', 'dark'),
  );
  tick(0);
  tick(201);
  const callbacks = [...frames.__frames] as ((f: {
    timestamp: number;
  }) => void)[];
  Renderer.act(() => tree.unmount());
  expect(frames.__frames.size).toBe(0);
  Renderer.act(() => {
    callbacks.forEach(f => f({ timestamp: 400 }));
    frames.__flush();
  });
});
it('StatusBar changes to target immediately while inherited brightness changes at midpoint', async () => {
  function BrightnessProbe() {
    const context = React.useContext(SourceThemeContext);
    return <View {...{ testID: 'brightness', dark: context?.raw.dark }} />;
  }
  await Renderer.act(async () => {
    tree = Renderer.create(
      <>
        <App />
        <SourceThemeProvider>
          <BrightnessProbe />
        </SourceThemeProvider>
      </>,
    );
  });
  await Renderer.act(async () =>
    useSettingsStore.getState().set('themeMode', 'dark'),
  );
  expect(tree.root.findByType(StatusBar).props.barStyle).toBe('light-content');
  expect(tree.root.findByProps({ testID: 'brightness' }).props.dark).toBe(
    false,
  );
  tick(0);
  tick(99.999);
  expect(tree.root.findByProps({ testID: 'brightness' }).props.dark).toBe(
    false,
  );
  tick(100);
  expect(tree.root.findByProps({ testID: 'brightness' }).props.dark).toBe(true);
});

it('follows the system color-scheme adapter through the same root transition', async () => {
  await Renderer.act(async () =>
    useSettingsStore.getState().set('themeMode', 'system'),
  );
  await mountProvider();
  const light = palette();
  mockSystem = 'dark';
  await Renderer.act(async () =>
    tree.update(
      <SourceThemeProvider>
        <MockThemeProbe name="page" />
      </SourceThemeProvider>,
    ),
  );
  expect(palette()).toEqual(light);
  tick(0);
  tick(100);
  expect(palette()).not.toEqual(light);
  tick(201);
  expect(palette()).toEqual(materialPalette('#4caf50', true));
});
it('OLED dark endpoints preserve source overrides after the inherited transition', async () => {
  await mountProvider();
  await Renderer.act(async () => {
    useSettingsStore.getState().set('themeMode', 'dark');
    useSettingsStore.getState().set('oledEnhance', true);
  });
  tick(0);
  tick(201);
  expect(palette()).toEqual(materialPalette('#4caf50', true, true));
  expect(palette().background).toBe('#000000');
  expect(palette().text).toBe('#ffffff');
});
it('equal mapped palettes and unrelated settings do not restart a running root animation', async () => {
  await mountProvider();
  await Renderer.act(async () =>
    useSettingsStore.getState().set('themeColor', '#6750a4'),
  );
  tick(0);
  tick(50);
  await Renderer.act(async () => {
    useSettingsStore.getState().set('themeColor', '#6750A4');
    useSettingsStore.getState().set('oledEnhance', true);
  });
  tick(201);
  expect(palette()).toEqual(materialPalette('#6750a4', false));
});
