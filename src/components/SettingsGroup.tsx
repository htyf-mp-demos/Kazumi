import { useThemeColors } from '@/theme/colors';
import { FlutterText as Text } from '@/components/FlutterText';
import {
  Children,
  cloneElement,
  isValidElement,
  useEffect,
  useRef,
  type ReactNode,
} from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { colors } from '@/theme/colors';
type SettingsItemProps = {
  title: string;
  description?: string;
  onPress?: () => void;
  icon?: AppIconName;
  edgeStyle?: StyleProp<ViewStyle>;
  selected?: boolean;
  value?: ReactNode;
  detail?: boolean;
  category?: boolean;
  disabled?: boolean;
  checked?: boolean;
  radio?: boolean;
  descriptionContent?: ReactNode;
  valueGap?: number;
  /** Optional Source ListTile minimum, logical points before text expansion. */
  minimumHeight?: number;
};
/** Flutter ContentSection.group / SplitListRow：外侧24、内侧4点圆角，间隔4点。 */
export function SettingsGroup({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  useThemeColors();
  const items = Children.toArray(children);
  return (
    <View style={{ gap: 8 }}>
      {title ? (
        <Text
          variant="titleSmall"
          accessibilityRole="header"
          style={{
            color: colors.primary,
            fontSize: 14,
            fontWeight: '600',
            marginLeft: 16,
          }}
        >
          {title}
        </Text>
      ) : null}
      <View style={{ gap: 4 }}>
        {items.map((child, i) =>
          isValidElement<SettingsItemProps>(child)
            ? cloneElement(child, {
                edgeStyle: {
                  borderTopLeftRadius: i === 0 ? 24 : 4,
                  borderTopRightRadius: i === 0 ? 24 : 4,
                  borderBottomLeftRadius: i === items.length - 1 ? 24 : 4,
                  borderBottomRightRadius: i === items.length - 1 ? 24 : 4,
                },
              })
            : child,
        )}
      </View>
    </View>
  );
}
/** 与源 SettingsTile 对齐的可点击设置行，按压反馈和大字体不会裁切。 */
export function SettingsItem({
  title,
  description,
  onPress,
  icon,
  edgeStyle,
  selected,
  value,
  detail,
  category,
  disabled,
  checked,
  radio,
  descriptionContent,
  valueGap,
  minimumHeight,
}: SettingsItemProps) {
  useThemeColors();
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(0)).current;
  const animation = useRef<Animated.CompositeAnimation | null>(null);
  useEffect(() => () => animation.current?.stop(), []);
  const corners = StyleSheet.flatten(edgeStyle) ?? {};
  const corner = (value: number) =>
    progress.interpolate({ inputRange: [0, 1], outputRange: [value, 24] });
  const press = (active: boolean) => {
    animation.current?.stop();
    animation.current = Animated.timing(progress, {
      toValue: active ? 1 : 0,
      duration: reduced ? 0 : 250,
      easing: Easing.bezier(0.645, 0.045, 0.355, 1),
      useNativeDriver: false,
    });
    animation.current.start();
  };
  return (
    <Animated.View
      style={{
        overflow: 'hidden',
        borderTopLeftRadius: corner(Number(corners.borderTopLeftRadius ?? 4)),
        borderTopRightRadius: corner(Number(corners.borderTopRightRadius ?? 4)),
        borderBottomLeftRadius: corner(
          Number(corners.borderBottomLeftRadius ?? 4),
        ),
        borderBottomRightRadius: corner(
          Number(corners.borderBottomRightRadius ?? 4),
        ),
        backgroundColor: selected ? colors.secondaryContainer : colors.surface,
      }}
    >
      <Pressable
        accessibilityRole={
          radio
            ? 'radio'
            : checked === undefined
              ? onPress
                ? 'button'
                : 'text'
              : 'switch'
        }
        accessibilityState={{ selected, checked, disabled }}
        accessibilityLabel={`${title}${description ? `，${description}` : ''}`}
        android_ripple={{ color: colors.primarySoft }}
        onPress={onPress}
        disabled={disabled}
        onPressIn={onPress ? () => press(true) : undefined}
        onPressOut={onPress ? () => press(false) : undefined}
        style={({ pressed }) => [
          {
            minHeight: minimumHeight ?? (detail ? 56 : description ? 72 : 56),
            paddingHorizontal: 16,
            paddingVertical: detail ? 12 : 4,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 16,
            backgroundColor: pressed ? colors.text + '14' : 'transparent',
          },
        ]}
      >
        {icon ? (
          category ? (
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: colors.secondaryContainer,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppIcon
                name={icon}
                size={18}
                color={colors.onSecondaryContainer}
              />
            </View>
          ) : (
            <AppIcon
              name={icon}
              size={24}
              color={disabled ? colors.text + '61' : colors.textSecondary}
            />
          )
        ) : null}
        <View
          style={{
            flex: 1,
            gap: detail ? 2 : 4,
            marginRight: (valueGap ?? (checked === undefined ? 16 : 12)) - 16,
          }}
        >
          <Text
            variant="bodyLarge"
            style={{
              fontSize: 16,
              lineHeight: 24,
              color: disabled ? colors.text + '61' : colors.text,
            }}
          >
            {title}
          </Text>
          {descriptionContent ??
            (description ? (
              <Text
                variant={detail ? 'bodySmall' : 'bodyMedium'}
                style={{
                  fontSize: detail ? 12 : 14,
                  lineHeight: detail ? 15.96 : 20,
                  color: disabled ? colors.text + '61' : colors.textSecondary,
                }}
              >
                {description}
              </Text>
            ) : null)}
        </View>
        {value ??
          (detail && !category ? null : (
            <AppIcon
              name="chevronRight"
              size={category ? 24 : 20}
              color={colors.textSecondary}
            />
          ))}
      </Pressable>
    </Animated.View>
  );
}
