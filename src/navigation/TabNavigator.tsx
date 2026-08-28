import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import { AppIcon, type AppIconName } from '@/components/AppIcon';
import type { TabParamList } from '@/navigation/types';
import { CollectScreen } from '@/screens/CollectScreen';
import { MyScreen } from '@/screens/MyScreen';
import { PopularScreen } from '@/screens/PopularScreen';
import { TimelineScreen } from '@/screens/TimelineScreen';
import { colors } from '@/theme/colors';

const Tab = createBottomTabNavigator<TabParamList>();

const tabIcons: Record<keyof TabParamList, AppIconName> = {
  Popular: 'sparkles',
  Timeline: 'calendar',
  Collect: 'collection',
  My: 'profile',
};

export function TabNavigator() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textTertiary,
        tabBarHideOnKeyboard: true,
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '600',
          marginTop: 2,
        },
        tabBarStyle: {
          minHeight: 62,
          paddingTop: 7,
          paddingBottom: 6,
          backgroundColor: colors.surface,
          borderTopColor: colors.divider,
          borderTopWidth: 1,
          elevation: 0,
        },
        tabBarIcon: ({ color, size }) => (
          <AppIcon name={tabIcons[route.name]} color={color} size={size} />
        ),
      })}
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
