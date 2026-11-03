import React from 'react';
import Renderer from 'react-test-renderer';
import Video from 'react-native-video';
import { Platform } from 'react-native';
import { App } from '@/App';
import { openSourceExternalPlayback } from '@/services/source-external-native';
import { sourceExternalVideo } from '@/services/source-external-video';
import { useSourceToast, removeSourceToast } from '@/services/source-toast';
const mockPresent = jest.fn(async () => {}),
  mockDismiss = jest.fn(async () => {});
jest.mock('react-native-video', () => ({
  __esModule: true,
  default: require('react').forwardRef((_p: unknown, ref: unknown) => {
    require('react').useImperativeHandle(ref, () => ({
      presentFullscreenPlayer: mockPresent,
      dismissFullscreenPlayer: mockDismiss,
    }));
    return null;
  }),
}));
jest.mock('@/theme/SourceThemeProvider', () => ({
  SourceThemeProvider: (p: any) => p.children,
}));
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('@/services/flutter-font', () => ({
  prepareFlutterFont: async () => {},
}));
jest.mock('@/services/automatic-services', () => ({
  startAutomaticServices: () => () => {},
}));
jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetModalProvider: (p: any) => p.children,
}));
jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: require('react-native').View,
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: (p: any) => p.children,
}));
jest.mock('@/collector', () => ({ CollectorProvider: (p: any) => p.children }));
jest.mock('@/navigation/RootNavigator', () => ({ RootNavigator: () => null }));
jest.mock('@/components/DialogHost', () => ({ DialogHost: () => null }));
jest.mock('@/components/PageOverlay', () => ({ PageOverlayHost: () => null }));
let tree: Renderer.ReactTestRenderer;
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  removeSourceToast();
  jest.restoreAllMocks();
});
test('actual App mounts independent media host and real source launch waits for its native acknowledgement', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  await Renderer.act(async () => {
    tree = Renderer.create(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    );
  });
  let opened!: Promise<void>;
  await Renderer.act(async () => {
    opened = openSourceExternalPlayback(
      'https://a/one.m3u8',
      'https://origin/',
    );
  });
  const native = () => tree.root.findByType(Video).props;
  expect(native().source.headers).toEqual({ Referer: 'https://origin/' });
  expect(useSourceToast.getState().current).toBe(null);
  await Renderer.act(async () => native().onLoad());
  await Renderer.act(async () => native().onFullscreenPlayerWillPresent());
  await opened;
  expect(useSourceToast.getState().current?.message).toBe('尝试唤起外部播放器');
  await Renderer.act(async () => native().onFullscreenPlayerDidPresent());
  expect(native().paused).toBe(false);
  await Renderer.act(async () => tree.unmount());
  expect(mockDismiss).toHaveBeenCalled();
  expect(sourceExternalVideo.getSnapshot()).toBe(null);
});
