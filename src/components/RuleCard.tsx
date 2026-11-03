import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import type { PluginRule } from '@/collector';
import { FlutterText as Text } from '@/components/FlutterText';
import { AppIcon } from '@/components/AppIcon';
import { FlutterLoadingIndicator } from '@/components/FlutterLoadingIndicator';
import { useThemeColors } from '@/theme/colors';
import Motion from 'react-native-reanimated';
import { useSourceRuleCardDecorations } from '@/hooks/useSourceRuleCardDecorations';
import { useSourceSystemFont } from '@/hooks/useSourceSystemFont';
export type MenuAnchor = {
  x: number;
  y: number;
  width: number;
  height: number;
};
export type RuleDrag = {
  start: () => void;
  move: (dy: number) => void;
  finish: () => void;
  cancel: () => void;
};
/** Canonical RuleCard: 2pt border, 14pt inset, 48pt identity, 28/20pt corners. */
export function RuleCard({
  rule,
  selected,
  selecting,
  updatable,
  updating = false,
  searchValid,
  onPress,
  onLongPress,
  onMenu,
  onLayout,
  drag,
  translation,
  shift = 0,
}: {
  rule: PluginRule;
  selected: boolean;
  selecting: boolean;
  updatable: boolean;
  updating?: boolean;
  searchValid?: boolean;
  onPress: () => void;
  onLongPress: () => void;
  onMenu: (anchor: MenuAnchor) => void;
  onLayout: (event: LayoutChangeEvent) => void;
  drag?: RuleDrag;
  translation?: Animated.Value;
  shift?: number;
}) {
  const palette = useThemeColors();
  const systemFont = useSourceSystemFont();
  const decoration = useSourceRuleCardDecorations(selected, false, palette);
  const dimensions = useWindowDimensions();
  const [rowWidth, setRowWidth] = useState(dimensions.width - 32);
  const stacked = rowWidth - 32 < 300 || dimensions.fontScale > 20 / 14;
  const more = useRef<View>(null),
    callbacks = useRef(drag);
  callbacks.current = drag;
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => Boolean(callbacks.current),
        onMoveShouldSetPanResponder: () => Boolean(callbacks.current),
        onPanResponderGrant: () => callbacks.current?.start(),
        onPanResponderMove: (_event, gesture) =>
          callbacks.current?.move(gesture.dy),
        onPanResponderRelease: () => callbacks.current?.finish(),
        onPanResponderTerminate: () => callbacks.current?.cancel(),
        onPanResponderTerminationRequest: () => false,
      }),
    [],
  );
  const offset = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(offset, {
      toValue: shift,
      duration: 180,
      useNativeDriver: true,
    }).start();
  }, [offset, shift]);
  let host = rule.baseUrl;
  try {
    host = new URL(host).hostname;
    if (host.startsWith('[')) host = host.slice(1, -1);
  } catch {}
  return (
    <Animated.View
      onLayout={event => {
        setRowWidth(event.nativeEvent.layout.width);
        onLayout(event);
      }}
      style={{
        marginBottom: 8,
        transform: [{ translateY: translation ?? offset }],
        zIndex: translation ? 20 : 0,
      }}
    >
      <Motion.View
        style={[
          {
            borderWidth: 2,
          },
          decoration.outerStyle,
        ]}
      >
        <View style={{ borderRadius: selected ? 18 : 26, overflow: 'hidden' }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={rule.name}
            accessibilityState={{ selected }}
            onPress={onPress}
            onLongPress={onLongPress}
            android_ripple={{ color: palette.secondaryContainer }}
            style={{
              padding: 14,
              flexDirection: stacked ? 'column' : 'row',
              alignItems: stacked ? 'stretch' : 'center',
              gap: stacked ? 8 : 12,
            }}
          >
            <View
              style={{
                flex: stacked ? undefined : 1,
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: 12,
              }}
            >
              <Motion.View
                style={[
                  {
                    width: 48,
                    height: 48,
                    alignItems: 'center',
                    justifyContent: 'center',
                  },
                  decoration.badgeStyle,
                ]}
              >
                <AppIcon
                  name={selected ? 'check' : 'extension'}
                  size={24}
                  color={
                    selected
                      ? palette.onSecondaryContainer
                      : palette.onPrimaryContainer
                  }
                />
              </Motion.View>
              <View style={{ flex: 1 }}>
                <Text
                  sourceSystemFont={systemFont}
                  variant="titleMedium"
                  numberOfLines={2}
                  style={{
                    fontSize: 16,
                    lineHeight: 24,
                    fontWeight: '700',
                    color: palette.text,
                  }}
                >
                  {rule.name}
                </Text>
                <Text
                  sourceSystemFont={systemFont}
                  variant="bodySmall"
                  numberOfLines={1}
                  style={{
                    marginTop: 3,
                    fontSize: 12,
                    lineHeight: 16,
                    color: palette.textSecondary,
                  }}
                >
                  {host}
                </Text>
                <View
                  style={{
                    marginTop: 8,
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    gap: 6,
                  }}
                >
                  {[
                    {
                      label: rule.version,
                      background: palette.surfaceHighest,
                      foreground: palette.textSecondary,
                    },
                    ...(updatable
                      ? [
                          {
                            label: '可更新',
                            background: palette.secondaryContainer,
                            foreground: palette.onSecondaryContainer,
                          },
                        ]
                      : []),
                    ...(searchValid
                      ? [
                          {
                            label: '搜索通过',
                            background: palette.tertiaryContainer,
                            foreground: palette.onTertiaryContainer,
                          },
                        ]
                      : []),
                  ].map((tag, i) => (
                    <View
                      key={i}
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        borderRadius: 8,
                        backgroundColor: tag.background,
                      }}
                    >
                      <Text
                        sourceSystemFont={systemFont}
                        variant="labelSmall"
                        style={{
                          fontSize: 11,
                          lineHeight: 16,
                          fontWeight: '600',
                          color: tag.foreground,
                        }}
                      >
                        {tag.label}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            </View>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                alignSelf: stacked ? 'flex-end' : undefined,
              }}
            >
              {selecting ? (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel={`选择 ${rule.name}`}
                  accessibilityState={{ checked: selected }}
                  onPress={onPress}
                  style={{
                    width: 48,
                    height: 48,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <View
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: 2,
                      borderWidth: 2,
                      borderColor: selected
                        ? palette.primary
                        : palette.textSecondary,
                      backgroundColor: selected
                        ? palette.primary
                        : 'transparent',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {selected ? (
                      <AppIcon
                        name="check"
                        size={16}
                        color={palette.onPrimary}
                      />
                    ) : null}
                  </View>
                </Pressable>
              ) : updating ? (
                <View style={{ padding: 12 }}>
                  <FlutterLoadingIndicator
                    size={24}
                    accessibilityLabel={`${rule.name} 更新中`}
                  />
                </View>
              ) : (
                <Pressable
                  ref={more}
                  accessibilityRole="button"
                  accessibilityLabel={`${rule.name} 的更多操作`}
                  onPress={() =>
                    more.current?.measureInWindow((x, y, width, height) =>
                      onMenu({ x, y, width, height }),
                    )
                  }
                  style={{
                    width: 48,
                    height: 48,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AppIcon name="more" size={24} />
                </Pressable>
              )}
              {drag ? (
                <View
                  {...pan.panHandlers}
                  accessibilityRole="button"
                  accessibilityLabel={`拖动排序 ${rule.name}`}
                  style={{
                    width: 48,
                    height: 48,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AppIcon name="drag" size={24} />
                </View>
              ) : null}
            </View>
          </Pressable>
        </View>
      </Motion.View>
    </Animated.View>
  );
}
