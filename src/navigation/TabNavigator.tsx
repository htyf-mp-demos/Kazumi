import { useThemeColors } from '@/theme/colors';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useWindowDimensions } from 'react-native';
import { MaterialNavigationBar } from '@/components/MaterialNavigationBar';
import type { TabParamList } from '@/navigation/types';
import { CollectScreen } from '@/screens/CollectScreen';
import { MyScreen } from '@/screens/MyScreen';
import { PopularScreen } from '@/screens/PopularScreen';
import { TimelineScreen } from '@/screens/TimelineScreen';
import { useSettingsStore } from '@/stores/settings-store';
import { colors } from '@/theme/colors';
const Tab = createBottomTabNavigator<TabParamList>();
export function TabNavigator() {
  useThemeColors();
  const start = useSettingsStore(s => s.settings.defaultStartupPage);
  const { width, height } = useWindowDimensions();
  return (
    <Tab.Navigator
      initialRouteName={start}
      tabBar={props => <MaterialNavigationBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarPosition: width > height ? 'left' : 'bottom',
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tab.Screen
        name="Popular"
        component={PopularScreen}
        options={{ tabBarLabel: '推荐' }}
      />
      <Tab.Screen
        name="Timeline"
        component={TimelineScreen}
        options={{ tabBarLabel: '时间表' }}
      />
      <Tab.Screen
        name="Collect"
        component={CollectScreen}
        options={{ tabBarLabel: '追番' }}
      />
      <Tab.Screen
        name="My"
        component={MyScreen}
        options={{ tabBarLabel: '我的' }}
      />
    </Tab.Navigator>
  );
}
