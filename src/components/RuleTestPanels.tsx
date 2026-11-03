import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
  useWindowDimensions,
  useColorScheme,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  interpolateColor,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Path } from 'react-native-svg';
import Clipboard from '@react-native-clipboard/clipboard';
import { FlutterText as Text } from '@/components/FlutterText';
import { FlutterLabel } from '@/components/FlutterLabel';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { FlutterLoadingIndicator } from '@/components/FlutterLoadingIndicator';
import { colors, useThemeColors } from '@/theme/colors';
import { useSettingsStore } from '@/stores/settings-store';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { cubic } from '@/theme/source-motion';
import { materialIconPaths } from '@/content/material-icons';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Source 48pt icon button; label doubles as the tooltip/accessibility action. */
export function RuleTestIcon({
  label,
  icon,
  onPress,
  disabled,
  size = 24,
  color = colors.textSecondary,
}: {
  label: string;
  icon: AppIconName;
  onPress: () => void;
  disabled?: boolean;
  size?: number;
  color?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? colors.text + '14' : 'transparent',
      })}
    >
      <AppIcon name={icon} size={size} color={color} />
    </Pressable>
  );
}

/** Floating outline label and search action follow ruleInputDecoration, in logical points. */
export function RuleTestKeyword({
  value,
  onChange,
  busy,
  onSubmit,
}: {
  value: string;
  onChange: (value: string) => void;
  busy: boolean;
  onSubmit: () => void;
}) {
  const [focused, setFocused] = useState(false);
  const { fontScale } = useWindowDimensions();
  const system = useSettingsStore(s => s.settings.useSystemFont);
  const mode = useSettingsStore(s => s.settings.themeMode);
  const systemTheme = useColorScheme();
  const floating = focused || Boolean(value);
  return (
    <View
      style={{
        minHeight: 24 * fontScale + 36,
        borderRadius: 16,
        backgroundColor: colors.surfaceHighest,
        justifyContent: 'center',
      }}
    >
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 12,
          top: 0,
          bottom: 0,
          width: 24,
          justifyContent: 'center',
        }}
      >
        <AppIcon name="search" size={24} color={colors.textSecondary} />
      </View>
      <TextInput
        accessibilityLabel="测试关键词"
        editable={!busy}
        value={value}
        onChangeText={onChange}
        returnKeyType="search"
        onSubmitEditing={onSubmit}
        autoCorrect
        keyboardAppearance={
          mode === 'dark' || (mode === 'system' && systemTheme === 'dark')
            ? 'dark'
            : 'light'
        }
        autoCapitalize="none"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={floating ? '输入番剧名称' : ''}
        placeholderTextColor={colors.textSecondary}
        style={{
          height: 24 * fontScale + 36,
          paddingLeft: 52,
          paddingRight: 20,
          paddingVertical: 18,
          color: colors.text,
          fontFamily: system ? undefined : 'MI_Sans_Regular',
          fontSize: 16,
          fontWeight: '400',
          lineHeight: 24,
          includeFontPadding: false,
        }}
      />
      {focused ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: 16,
            borderWidth: 2,
            borderColor: colors.primary,
          }}
        />
      ) : null}
      <View
        pointerEvents="none"
        style={
          floating
            ? {
                position: 'absolute',
                left: 20,
                top: -8 * fontScale,
                paddingHorizontal: 4,
                backgroundColor: colors.surface,
              }
            : { position: 'absolute', left: 52, top: 18 }
        }
      >
        <FlutterLabel
          variant={floating ? 'bodySmall' : 'bodyLarge'}
          style={{ color: focused ? colors.primary : colors.textSecondary }}
        >
          测试关键词
        </FlutterLabel>
      </View>
    </View>
  );
}

/** Source ExpansionTile resets expansion when run/completion keys change in the caller. */
export function RuleTestStage({
  number,
  title,
  subtitle,
  completed,
  failed,
  children,
}: {
  number: number;
  title: string;
  subtitle: string;
  completed: boolean;
  failed: boolean;
  children: ReactNode;
}) {
  useThemeColors();
  const [open, setOpen] = useState(completed && number > 1);
  const [mounted, setMounted] = useState(open);
  const progress = useSharedValue(open ? 1 : 0),
    height = useSharedValue(0);
  const isOpen = useRef(open);
  isOpen.current = open;
  const finishClosing = useCallback(() => {
    if (!isOpen.current) setMounted(false);
  }, []);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (open) setMounted(true);
    cancelAnimation(progress);
    const target = open ? 1 : 0;
    // Source drives a linear AnimationController and curves its presentation.
    // Curving the timing itself gives the wrong closing curve, and restarting
    // a full200ms on interruption differs from AnimationController.reverse().
    progress.value = withTiming(
      target,
      {
        duration: reduced ? 0 : 200 * Math.abs(target - progress.value),
        easing: Easing.linear,
      },
      finished => {
        if (finished && !target) scheduleOnRN(finishClosing);
      },
    );
    return () => cancelAnimation(progress);
  }, [open, progress, reduced, finishClosing]);
  const bodyStyle = useAnimatedStyle(() => ({
    height: height.value * cubic(progress.value, 0.42, 0, 1, 1),
  }));
  const foreground = completed
    ? colors.onTertiaryContainer
    : failed
      ? colors.onErrorContainer
      : colors.textSecondary;
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: 28,
        overflow: 'hidden',
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}，${subtitle}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(v => !v)}
        style={({ pressed }) => ({
          minHeight: 96,
          paddingHorizontal: 20,
          paddingVertical: 12,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 16,
          backgroundColor: pressed ? colors.text + '0a' : undefined,
        })}
      >
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: completed ? 20 : 12,
            backgroundColor: completed
              ? colors.tertiaryContainer
              : failed
                ? colors.errorContainer
                : colors.surfaceHighest,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {completed || failed ? (
            <AppIcon
              name={completed ? 'check' : 'errorOutline'}
              size={24}
              color={foreground}
            />
          ) : (
            <Text variant="titleMedium" style={{ color: foreground }}>
              {number}
            </Text>
          )}
        </View>
        <View style={{ flex: 1 }}>
          <Text
            variant="titleMedium"
            style={{ color: colors.text, fontWeight: '600' }}
          >
            {title}
          </Text>
          <Text variant="bodySmall" style={{ color: colors.textSecondary }}>
            {subtitle}
          </Text>
        </View>
        <ExpansionArrow progress={progress} />
      </Pressable>
      <Animated.View style={[{ overflow: 'hidden' }, bodyStyle]}>
        {mounted ? (
          <View
            onLayout={event => {
              height.value = event.nativeEvent.layout.height;
            }}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              paddingHorizontal: 16,
              paddingBottom: 16,
            }}
          >
            {children}
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

/** Source rotates and linearly blends the arrow using the same easeIn value. */
function ExpansionArrow({ progress }: { progress: SharedValue<number> }) {
  const collapsed = colors.textSecondary,
    expanded = colors.primary;
  const rotation = useAnimatedStyle(() => ({
    transform: [{ rotate: `${cubic(progress.value, 0.42, 0, 1, 1) * 180}deg` }],
  }));
  const animatedProps = useAnimatedProps(() => ({
    fill: interpolateColor(
      cubic(progress.value, 0.42, 0, 1, 1),
      [0, 1],
      [collapsed, expanded],
      'RGB',
      { gamma: 1 },
    ),
  }));
  return (
    <Animated.View style={rotation}>
      <Svg
        width={24}
        height={24}
        viewBox="0 0 24 24"
        accessible={false}
        accessibilityElementsHidden
      >
        <AnimatedPath
          d={materialIconPaths.downloadExpand}
          animatedProps={animatedProps}
        />
      </Svg>
    </Animated.View>
  );
}

/** Full selectable response in Source's 220pt viewport; copy reports success/failure in-tree. */
export function RuleTestCode({
  text,
  json,
  onNotice,
}: {
  text: string;
  json?: boolean;
  onNotice: (text: string) => void;
}) {
  let formatted = text;
  if (json) {
    try {
      formatted = JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      /* Source retains non-JSON diagnostics verbatim. */
    }
  }
  return (
    <View
      style={{
        backgroundColor: colors.surfaceHighest,
        borderRadius: 16,
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingLeft: 16,
          paddingRight: 4,
          paddingTop: 4,
        }}
      >
        <Text variant="labelLarge" style={{ flex: 1, color: colors.text }}>
          响应内容
        </Text>
        <RuleTestIcon
          label="复制响应内容"
          icon="copyRounded"
          size={18}
          onPress={() => {
            try {
              Clipboard.setString(formatted);
              onNotice('已复制响应内容');
            } catch {
              onNotice('复制失败，请重试');
            }
          }}
        />
      </View>
      <ScrollView
        nestedScrollEnabled
        style={{ height: 220 }}
        contentContainerStyle={{
          paddingLeft: 16,
          paddingRight: 16,
          paddingTop: 4,
          paddingBottom: 16,
        }}
      >
        <Text
          selectable
          variant="bodySmall"
          style={{
            color: colors.text,
            fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
          }}
        >
          {formatted}
        </Text>
      </ScrollView>
    </View>
  );
}

/** Source stage waiting/error state; busy uses its seven-shape loading indicator. */
export function RuleTestEmpty({
  text,
  error,
  busy,
}: {
  text?: string;
  error?: boolean;
  busy?: boolean;
}) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: busy ? 0 : 16 }}>
      {busy ? (
        <FlutterLoadingIndicator />
      ) : (
        <Text
          variant="bodyMedium"
          style={{ color: error ? colors.danger : colors.textSecondary }}
        >
          {text}
        </Text>
      )}
    </View>
  );
}

/** Parser diagnostics stay adjacent to their stage rather than merging with transport errors. */
export function RuleTestDiagnostics({ messages }: { messages: string[] }) {
  return messages.length ? (
    <View
      style={{
        padding: 12,
        borderRadius: 20,
        marginBottom: 8,
        backgroundColor: colors.errorContainer,
      }}
    >
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <AppIcon name="warningAmberOutline" size={20} color={colors.danger} />
        <Text
          variant="bodyMedium"
          style={{ flex: 1, color: colors.onErrorContainer, fontWeight: '500' }}
        >{`部分节点被跳过（${messages.length}）`}</Text>
      </View>
      <View style={{ height: 8 }} />
      {messages.map((text, i) => (
        <Text
          key={i}
          selectable
          variant="bodySmall"
          style={{ color: colors.onErrorContainer, marginBottom: 4 }}
        >
          {text}
        </Text>
      ))}
    </View>
  ) : null;
}
