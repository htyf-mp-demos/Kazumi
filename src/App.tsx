import { SourceExternalVideoHost } from '@/components/SourceExternalVideoHost';
import { SourceThemeProvider } from '@/theme/SourceThemeProvider';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StatusBar,
  useColorScheme,
  View,
} from 'react-native';
import { useFonts } from 'expo-font';
import { useSettingsStore } from '@/stores/settings-store';
import { startAutomaticServices } from '@/services/automatic-services';
import { log } from '@/services/logger';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CollectorProvider } from '@/collector';
import { RootNavigator } from '@/navigation/RootNavigator';
import { DialogHost } from '@/components/DialogHost';
import { prepareFlutterFont } from '@/services/flutter-font';
import { PageOverlayHost } from '@/components/PageOverlay';
import type { RootStackParamList } from '@/navigation/types';
import { sourceTooltipRegistry } from '@/services/source-tooltip';
import { createDefaultDrpy3Runtime } from '@/collector/script/drpy3-assets-default';
import { createDefaultScriptNetworkHost } from '@/collector/script/script-network-policy';

const scriptRuntime = createDefaultDrpy3Runtime(() => createDefaultScriptNetworkHost());
export function App({
  initialRouteName,
}: { initialRouteName?: keyof RootStackParamList } = {}) {
  const mode = useSettingsStore(state => state.settings.themeMode);
  const system = useColorScheme();
  const dark = mode === 'dark' || (mode === 'system' && system === 'dark');
  const [fontsReady, fontError] = useFonts({
    MI_Sans_Regular: require('../assets/fonts/MiSans-Regular.ttf'),
  });
  const [paragraphReady, setParagraphReady] = useState(false);
  useEffect(() => {
    if (fontError) {
      useSettingsStore.getState().set('useSystemFont', true);
      log('MiSans 字体加载失败，使用系统字体', 'error');
    }
  }, [fontError]);
  useEffect(() => startAutomaticServices(), []);
  useEffect(() => {
    let live = true;
    void prepareFlutterFont()
      .catch(() => {
        log('MiSans SkParagraph 初始化失败，保留原生文字渲染', 'error');
      })
      .finally(() => {
        if (live) setParagraphReady(true);
      });
    return () => {
      live = false;
    };
  }, []);
  if ((!fontsReady && !fontError) || !paragraphReady) {
    return (
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }
  return (
    <SourceThemeProvider>
      <SafeAreaProvider>
        <GestureHandlerRootView
          style={{ flex: 1 }}
          onTouchStart={event =>
            sourceTooltipRegistry.pointerEvent(
              String(event.nativeEvent.identifier),
            )
          }
          onPointerDown={event =>
            sourceTooltipRegistry.pointerEvent(
              String(event.nativeEvent.pointerId),
            )
          }
        >
          <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
          <CollectorProvider scriptRuntime={scriptRuntime}>
            <BottomSheetModalProvider>
              <RootNavigator initialRouteName={initialRouteName} />
              <DialogHost />
              <PageOverlayHost />
              <SourceExternalVideoHost />
            </BottomSheetModalProvider>
          </CollectorProvider>
        </GestureHandlerRootView>
      </SafeAreaProvider>
    </SourceThemeProvider>
  );
}
export default App;
