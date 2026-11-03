import { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  useWindowDimensions,
  View,
} from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlutterText as Text } from '@/components/FlutterText';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { colors, useThemeColors } from '@/theme/colors';
import { useReducedMotion } from '@/hooks/useReducedMotion';
const entries: { label: string; icon: AppIconName; selected: AppIconName }[] = [
  { label: '推荐', icon: 'homeOutline', selected: 'home' },
  { label: '时间表', icon: 'timeline', selected: 'timeline' },
  { label: '追番', icon: 'favoriteOutline', selected: 'favorite' },
  { label: '我的', icon: 'navSettings', selected: 'navSettings' },
];
function Destination({
  entry,
  selected,
  rail,
  onPress,
  onLongPress,
}: {
  entry: (typeof entries)[number];
  selected: boolean;
  rail: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const progress = useRef(new Animated.Value(selected ? 1 : 0)).current;
  const reduced = useReducedMotion();
  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: selected ? 1 : 0,
      duration: reduced ? 0 : 500,
      easing: Easing.bezier(0.2, 0, 0, 1),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, selected, reduced]);
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={entry.label}
      accessibilityState={{ selected }}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => ({
        flex: rail ? undefined : 1,
        minHeight: rail ? 64 : 80,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <View
        style={{
          width: 64,
          height: 32,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Animated.View
          style={{
            position: 'absolute',
            width: 64,
            height: 32,
            borderRadius: 16,
            backgroundColor: colors.secondaryContainer,
            opacity: progress,
            transform: [
              {
                scaleX: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.4, 1],
                }),
              },
            ],
          }}
        />
        <AppIcon
          name={selected ? entry.selected : entry.icon}
          size={24}
          color={selected ? colors.onSecondaryContainer : colors.textSecondary}
        />
      </View>
      {!rail || selected ? (
        <Text
          variant="labelMedium"
          intrinsic
          style={{
            fontSize: 12,
            width: '100%',
            textAlign: 'center',
            lineHeight: 16,
            fontWeight: '500',
            color: selected ? colors.text : colors.textSecondary,
          }}
        >
          {entry.label}
        </Text>
      ) : null}
    </Pressable>
  );
}
/** Flutter ScaffoldMenu: 80pt NavigationBar; landscape switches to an 80pt NavigationRail. */
export function MaterialNavigationBar({
  state,
  navigation,
}: BottomTabBarProps) {
  useThemeColors();
  const dimensions = useWindowDimensions(),
    insets = useSafeAreaInsets();
  const rail = dimensions.width > dimensions.height;
  return (
    <View
      style={
        rail
          ? {
              width: 80 + insets.left,
              paddingLeft: insets.left,
              paddingTop: insets.top,
              paddingBottom: insets.bottom,
              backgroundColor: colors.surfaceContainer,
              justifyContent: 'flex-end',
            }
          : {
              flexDirection: 'row',
              paddingBottom: insets.bottom,
              paddingLeft: insets.left,
              paddingRight: insets.right,
              backgroundColor: colors.surfaceContainer,
            }
      }
    >
      {rail ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="搜索"
          onPress={() => navigation.getParent()?.navigate('Search')}
          style={{
            marginTop: 8,
            marginBottom: 'auto',
            marginHorizontal: 12,
            width: 56,
            height: 56,
            borderRadius: 16,
            backgroundColor: colors.primarySoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppIcon name="search" color={colors.onPrimaryContainer} size={24} />
        </Pressable>
      ) : null}
      {state.routes.map((route, i) => (
        <Destination
          key={route.key}
          entry={entries[i]}
          selected={state.index === i}
          rail={rail}
          onLongPress={() =>
            navigation.emit({ type: 'tabLongPress', target: route.key })
          }
          onPress={() => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (state.index !== i && !event.defaultPrevented)
              navigation.navigate(route.name, route.params);
          }}
        />
      ))}
    </View>
  );
}
