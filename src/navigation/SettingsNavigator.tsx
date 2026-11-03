import { useRef, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { CommonActions, type NavigationState } from '@react-navigation/native';
import {
  CardStyleInterpolators,
  createStackNavigator,
  type StackNavigationProp,
  type StackScreenProps,
} from '@react-navigation/stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/components/ScreenHeader';
import { settingsBackIcon } from '@/components/AppIcon';
import {
  SettingsScreen,
  SettingsDetailScreen,
  SettingsMenu,
} from '@/screens/SettingsScreen';
import { PluginManageScreen } from '@/screens/PluginManageScreen';
import { PluginShopScreen } from '@/screens/PluginShopScreen';
import { PluginEditorScreen } from '@/screens/PluginEditorScreen';
import { PluginTestScreen } from '@/screens/PluginTestScreen';
import { SyncScreen, SyncServiceScreen } from '@/screens/SyncScreen';
import { AboutScreen } from '@/screens/AboutScreen';
import { LogsScreen } from '@/screens/LogsScreen';
import { SettingsPaneContext } from '@/navigation/SettingsPaneContext';
import type { RootStackParamList } from '@/navigation/types';
import { colors, useThemeColors } from '@/theme/colors';

export type SettingsRouteName =
  | 'Settings'
  | 'SettingsDetail'
  | 'PluginManage'
  | 'PluginShop'
  | 'PluginEditor'
  | 'PluginTest'
  | 'Sync'
  | 'BangumiSync'
  | 'WebdavSync'
  | 'WebdavServer'
  | 'About'
  | 'Logs';
type SettingsStackParamList = Pick<RootStackParamList, SettingsRouteName>;
const Stack = createStackNavigator<SettingsStackParamList>();

function categoryOf(name: string, params?: object): string {
  if (name.startsWith('Plugin')) return 'rules';
  if (['Sync', 'BangumiSync', 'WebdavSync', 'WebdavServer'].includes(name))
    return 'sync';
  if (name === 'About') return 'about';
  if (name === 'Logs') return 'storage';
  if (name === 'SettingsDetail') {
    const category = (params as { category?: string })?.category ?? 'player';
    if (category === 'display-mode') return 'theme';
    if (category.startsWith('danmaku-')) return 'danmaku';
    return ['decoder', 'renderer', 'super-resolution'].includes(category)
      ? 'player'
      : category;
  }
  return 'player';
}

/** One routed outlet survives portrait/landscape changes, as in SettingsPage. */
export function SettingsNavigator({
  route,
  navigation,
}: StackScreenProps<RootStackParamList, SettingsRouteName>) {
  useThemeColors();
  const dimensions = useWindowDimensions();
  const wide = dimensions.width > 600;
  const insets = useSafeAreaInsets();
  const nested = useRef<StackNavigationProp<SettingsStackParamList> | null>(
    null,
  );
  const [active, setActive] = useState({
    name: route.name as string,
    params: route.params as object | undefined,
  });
  const selected = categoryOf(active.name, active.params);
  const secondary =
    [
      'PluginShop',
      'PluginEditor',
      'PluginTest',
      'BangumiSync',
      'WebdavSync',
      'WebdavServer',
      'Logs',
    ].includes(active.name) ||
    (active.name === 'SettingsDetail' &&
      (active.params as { category?: string })?.category !== selected);
  const goBack = () => {
    if (nested.current?.getState().index) nested.current.goBack();
    else navigation.goBack();
  };
  const select = (category: string) => {
    const name =
      category === 'rules'
        ? 'PluginManage'
        : category === 'sync'
          ? 'Sync'
          : category === 'about'
            ? 'About'
            : 'SettingsDetail';
    const params = name === 'SettingsDetail' ? { category } : undefined;
    if (
      selected === category &&
      !secondary &&
      !nested.current?.getState().index
    )
      return;
    nested.current?.dispatch(
      CommonActions.reset({ index: 0, routes: [{ name, params }] }),
    );
  };
  const onState = (state: NavigationState) => {
    const current = state.routes[state.index];
    setActive({ name: current.name, params: current.params });
  };
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {wide ? (
        <ScreenHeader
          title="设置"
          showBack
          backIcon={settingsBackIcon}
          onBack={() => navigation.goBack()}
        />
      ) : null}
      <View
        style={{
          flex: 1,
          flexDirection: 'row',
          paddingLeft: insets.left,
          paddingRight: insets.right,
          paddingBottom: insets.bottom,
        }}
      >
        <View
          style={{ width: wide ? 280 : 0, overflow: 'hidden' }}
          pointerEvents={wide ? 'auto' : 'none'}
          accessibilityElementsHidden={!wide}
          importantForAccessibility={wide ? 'auto' : 'no-hide-descendants'}
        >
          <SettingsMenu wide selected={selected} onSelect={select} />
        </View>
        <View style={{ flex: 1 }}>
          <SettingsPaneContext.Provider
            value={{
              embedded: wide,
              secondary,
              onBack: goBack,
              bounds: {
                x: insets.left + (wide ? 280 : 0),
                y: wide ? insets.top + 56 : 0,
                width:
                  dimensions.width -
                  insets.left -
                  insets.right -
                  (wide ? 280 : 0),
                height:
                  dimensions.height -
                  insets.bottom -
                  (wide ? insets.top + 56 : 0),
              },
            }}
          >
            <Stack.Navigator
              initialRouteName={route.name}
              screenOptions={{
                headerShown: false,
                cardStyle: { backgroundColor: colors.background },
                cardStyleInterpolator: CardStyleInterpolators.forHorizontalIOS,
              }}
              screenListeners={({ navigation: child }) => {
                nested.current = child;
                return { state: event => onState(event.data.state) };
              }}
            >
              <Stack.Screen name="Settings" component={SettingsScreen} />
              <Stack.Screen
                name="SettingsDetail"
                component={SettingsDetailScreen}
                initialParams={
                  route.name === 'SettingsDetail'
                    ? (route.params as RootStackParamList['SettingsDetail'])
                    : undefined
                }
              />
              <Stack.Screen
                name="PluginManage"
                component={PluginManageScreen}
              />
              <Stack.Screen name="PluginShop" component={PluginShopScreen} />
              <Stack.Screen
                name="PluginEditor"
                component={PluginEditorScreen}
                initialParams={
                  route.name === 'PluginEditor'
                    ? (route.params as RootStackParamList['PluginEditor'])
                    : undefined
                }
              />
              <Stack.Screen
                name="PluginTest"
                component={PluginTestScreen}
                initialParams={
                  route.name === 'PluginTest'
                    ? (route.params as RootStackParamList['PluginTest'])
                    : undefined
                }
              />
              <Stack.Screen name="Sync" component={SyncScreen} />
              <Stack.Screen name="BangumiSync" component={SyncServiceScreen} />
              <Stack.Screen name="WebdavSync" component={SyncServiceScreen} />
              <Stack.Screen name="WebdavServer" component={SyncServiceScreen} />
              <Stack.Screen name="About" component={AboutScreen} />
              <Stack.Screen name="Logs" component={LogsScreen} />
            </Stack.Navigator>
          </SettingsPaneContext.Provider>
        </View>
      </View>
    </View>
  );
}
