import { createSourceDialogNavigationPort } from '@/navigation/source-dialog-port';
import { SettingsNavigator } from '@/navigation/SettingsNavigator';
/** TODO(htyf-native): kazumi:// 的 OS scheme 注册需要宿主配置；JS 内部路由已接入，见 docs/htyf-migration-gaps.md。 */
import { CharacterScreen } from '@/screens/CharacterScreen';
import { ImagePreviewScreen } from '@/screens/ImagePreviewScreen';
import { ImageSearchScreen } from '@/screens/ImageSearchScreen';
import { DownloadScreen } from '@/screens/DownloadScreen';
import { OnboardingScreen } from '@/screens/OnboardingScreen';
import { SubjectLinkScreen } from '@/screens/SubjectLinkScreen';
import {
  DefaultTheme,
  DarkTheme,
  NavigationContainer,
  useNavigationContainerRef,
} from '@react-navigation/native';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { SourceThemeContext } from '@/theme/source-theme-context';
import { Easing, useColorScheme } from 'react-native';
import { createSourceStackNavigator } from '@/navigation/createSourceStackNavigator';
import { SourceDialogScreen } from '@/navigation/SourceDialogScreen';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { SourceDialogNavigation } from '@/services/source-dialog-navigation';
import {
  sourceDialogCardStyle,
  sourcePageCardStyle,
} from '@/navigation/source-stack-adapter';
import { TabNavigator } from '@/navigation/TabNavigator';
import type { RootStackParamList } from '@/navigation/types';
import { HistoryScreen } from '@/screens/HistoryScreen';
import { InfoScreen } from '@/screens/InfoScreen';
import { PlayerScreen } from '@/screens/PlayerScreen';
import { BangumiProxyScreen } from '@/screens/BangumiProxyScreen';
import { SearchScreen } from '@/screens/SearchScreen';
import { SourcePickerScreen } from '@/screens/SourcePickerScreen';
import { useSettingsStore } from '@/stores/settings-store';
import { colors, useThemeColors } from '@/theme/colors';
import { SourceToastHost } from '@/components/SourceToastHost';
import {
  observeSourceToastPages,
  removeSourceToast,
  setSourceToastPage,
  sourceToastPageKeys,
  sourceToastActivePage,
  sourceToastRootPageName,
} from '@/services/source-toast';
const Stack = createSourceStackNavigator<RootStackParamList>();
export function RootNavigator({
  initialRouteName,
}: { initialRouteName?: keyof RootStackParamList } = {}) {
  useThemeColors();
  const settings = useSettingsStore(s => s.settings);
  const navigation = useNavigationContainerRef<RootStackParamList>();
  const dialogs = useMemo(
    () =>
      new SourceDialogNavigation(
        sourceDialogRoutes,
        createSourceDialogNavigationPort(navigation),
      ),
    [navigation],
  );
  useEffect(() => {
    dialogs.bind();
    return () => dialogs.dispose();
  }, [dialogs]);
  const previousPages = useRef<string[]>([]);
  const [mainShell, setMainShell] = useState(
    (initialRouteName ??
      (settings.onboardingCompleted ? 'MainTabs' : 'Onboarding')) ===
      'MainTabs',
  );
  useEffect(
    () => () => {
      removeSourceToast();
      setSourceToastPage(null);
    },
    [],
  );
  const observePages = () => {
    dialogs.observe();
    const state = navigation.getRootState();
    if (!state) return;
    const keys = sourceToastPageKeys(state);
    observeSourceToastPages(previousPages.current, keys);
    setSourceToastPage(sourceToastActivePage(state));
    previousPages.current = keys;
    setMainShell(sourceToastRootPageName(state) === 'MainTabs');
  };
  const systemDark = useColorScheme() === 'dark';
  const inheritedTheme = useContext(SourceThemeContext);
  const baseTheme =
    (inheritedTheme?.raw.dark ??
    (settings.themeMode === 'dark' ||
      (settings.themeMode === 'system' && systemDark)))
      ? DarkTheme
      : DefaultTheme;
  return (
    <NavigationContainer
      ref={navigation}
      onReady={() => {
        dialogs.bind();
        observePages();
      }}
      onStateChange={observePages}
      theme={{
        ...baseTheme,
        colors: {
          ...baseTheme.colors,
          primary: colors.primary,
          background: colors.background,
          card: colors.surface,
          text: colors.text,
          border: colors.border,
        },
      }}
      linking={{
        prefixes: ['kazumi://'],
        config: { screens: { SubjectLink: 'bangumi/:id', Search: 'search' } },
      }}
    >
      <Stack.Navigator
        initialRouteName={
          initialRouteName ??
          (settings.onboardingCompleted ? 'MainTabs' : 'Onboarding')
        }
        screenOptions={{
          headerShown: false,
          cardStyle: { backgroundColor: colors.background },
          presentation: 'card',
          cardStyleInterpolator: sourcePageCardStyle,
        }}
      >
        <Stack.Screen
          name="KazumiDialog"
          component={SourceDialogScreen}
          listeners={({ route }) => ({
            beforeRemove: event =>
              dialogs.beforeRemove(
                route.params.dialogId,
                event.data.action.type,
              ),
          })}
          options={{
            presentation: 'transparentModal',
            animation: 'fade',
            gestureEnabled: false,
            detachPreviousScreen: false,
            freezeOnBlur: false,
            cardOverlayEnabled: false,
            cardStyle: { backgroundColor: 'transparent' },
            cardStyleInterpolator: sourceDialogCardStyle,
            transitionSpec: {
              open: {
                animation: 'timing',
                config: { duration: 0, easing: Easing.linear },
              },
              close: {
                animation: 'timing',
                config: { duration: 0, easing: Easing.linear },
              },
            },
          }}
        />
        <Stack.Screen name="MainTabs" component={TabNavigator} />
        <Stack.Screen name="Search" component={SearchScreen} />
        <Stack.Screen
          name="Character"
          component={CharacterScreen}
          options={{
            cardStyle: { backgroundColor: 'transparent' },
            detachPreviousScreen: false,
            animation: 'none',
          }}
        />
        <Stack.Screen name="ImageSearch" component={ImageSearchScreen} />
        <Stack.Screen name="ImagePreview" component={ImagePreviewScreen} />
        <Stack.Screen name="Downloads" component={DownloadScreen} />
        <Stack.Screen name="Sync" component={SettingsNavigator} />
        <Stack.Screen name="BangumiSync" component={SettingsNavigator} />
        <Stack.Screen name="WebdavSync" component={SettingsNavigator} />
        <Stack.Screen name="WebdavServer" component={SettingsNavigator} />
        <Stack.Screen name="Logs" component={SettingsNavigator} />
        <Stack.Screen name="About" component={SettingsNavigator} />
        <Stack.Screen
          name="Onboarding"
          component={OnboardingScreen}
          options={{ gestureEnabled: false }}
        />
        <Stack.Screen name="SubjectLink" component={SubjectLinkScreen} />
        <Stack.Screen name="Settings" component={SettingsNavigator} />
        <Stack.Screen name="SettingsDetail" component={SettingsNavigator} />
        <Stack.Screen name="History" component={HistoryScreen} />
        <Stack.Screen name="Info" component={InfoScreen} />
        <Stack.Screen
          name="SourcePicker"
          component={SourcePickerScreen}
          options={{
            cardStyle: { backgroundColor: 'transparent' },
            detachPreviousScreen: false,
            animation: 'none',
          }}
        />
        <Stack.Screen name="PluginShop" component={SettingsNavigator} />
        <Stack.Screen name="PluginManage" component={SettingsNavigator} />
        <Stack.Screen name="BangumiProxy" component={BangumiProxyScreen} />
        <Stack.Screen name="PluginEditor" component={SettingsNavigator} />
        <Stack.Screen name="PluginTest" component={SettingsNavigator} />
        <Stack.Screen
          name="Player"
          component={PlayerScreen}
          options={{ gestureEnabled: false }}
        />
      </Stack.Navigator>
      <SourceToastHost mainShell={mainShell} />
    </NavigationContainer>
  );
}
