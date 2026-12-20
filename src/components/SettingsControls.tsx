import { FlutterLabel } from '@/components/FlutterLabel';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  I18nManager,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Svg, { Circle, ClipPath, Defs, G, Path, Rect } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useId } from 'react';
import { FlutterText } from '@/components/FlutterText';
import { SettingsItem } from '@/components/SettingsGroup';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { MaterialSwitch } from '@/components/MaterialSwitch';
import { useSheetPageActive, useSheetPageSwipeLock } from '@/components/SourceSheetPager';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { colors, useThemeColors } from '@/theme/colors';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedRect = Animated.createAnimatedComponent(Rect);
const sliderTrackInset = 8;

/** Source 2024 discrete Slider; SettingsSliderTile hides the value indicator. */
export function MaterialSlider({
  value,
  min,
  max,
  divisions,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  divisions?: number;
  onChange: (value: number) => void;
  label: string;
}) {
  useThemeColors();
  const reduced = useReducedMotion(),
    id = useId().replace(/:/g, '');
  const [width, setWidth] = useState(0),
    [pressed, setPressed] = useState(false);
  const rtl = I18nManager.isRTL;
  const active = useSheetPageActive();
  const p = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const progress = useSharedValue(p),
    press = useSharedValue(0);
  const current = useRef({ min, max, divisions, onChange, value, width, rtl, active });
  current.current = { min, max, divisions, onChange, value, width, rtl, active };
  const dragging = useRef(false);
  const lockSwipe = useSheetPageSwipeLock();
  const unlockSwipe = useRef<(() => void) | null>(null);
  const releaseSwipe = useCallback(() => {
    unlockSwipe.current?.();
    unlockSwipe.current = null;
  }, []);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      dragging.current = false;
      releaseSwipe();
    };
  }, [releaseSwipe]);
  useEffect(() => {
    progress.value = withTiming(p, {
      duration: reduced ? 0 : 75,
      easing: Easing.linear,
    });
  }, [p, progress, reduced]);
  useEffect(() => {
    press.value = withTiming(pressed ? 1 : 0, { duration: reduced ? 0 : 100 });
  }, [press, pressed, reduced]);
  const setAt = useCallback((x: number) => {
    const c = current.current;
    const trackLength = c.width - 2 * sliderTrackInset;
    if (!mounted.current || !c.active || trackLength <= 0) return;
    const position = Math.max(0, Math.min(1, (x - sliderTrackInset) / trackLength));
    const fraction = c.rtl ? 1 - position : position;
    const next =
      c.min +
      (c.max - c.min) *
        (c.divisions
          ? Math.round(fraction * c.divisions) / c.divisions
          : fraction);
    if (next !== c.value) c.onChange(next);
  }, []);
  const release = useCallback(() => {
    dragging.current = false;
    releaseSwipe();
    if (mounted.current) setPressed(false);
  }, [releaseSwipe]);
  useLayoutEffect(() => {
    if (!active) release();
  }, [active, release]);
  const claimSwipe = () => {
    if (mounted.current && current.current.active && !unlockSwipe.current && lockSwipe)
      unlockSwipe.current = lockSwipe();
  };
  const pan = usePanGesture({
    enabled: active,
    runOnJS: true,
    activeOffsetX: [-4, 4],
    failOffsetY: [-8, 8],
    cancelsJSResponder: true,
    onActivate: event => {
      if (!mounted.current || !current.current.active) return;
      dragging.current = true;
      claimSwipe();
      setPressed(true);
      setAt(event.x);
    },
    onUpdate: event => {
      if (dragging.current) setAt(event.x);
    },
    onDeactivate: event => {
      if (dragging.current && !event.canceled) setAt(event.x);
      release();
    },
    onFinalize: release,
  });
  const left = useAnimatedProps(() => {
    const x = sliderTrackInset + progress.value * Math.max(0, width - 2 * sliderTrackInset),
      gap = 6 - press.value;
    const edge = Math.max(0, x - gap);
    return {
      d:
        x <= 8
          ? ''
          : `M8 14H${Math.max(8, edge - 2)}Q${edge} 14 ${edge} 16V28Q${edge} 30 ${edge - 2} 30H8A8 8 0 0 1 0 22A8 8 0 0 1 8 14Z`,
    };
  });
  const right = useAnimatedProps(() => {
    const x = sliderTrackInset + progress.value * Math.max(0, width - 2 * sliderTrackInset),
      edge = x + 6 - press.value;
    return {
      d:
        x >= width - 8
          ? ''
          : `M${edge + 2} 14H${width - 8}A8 8 0 0 1 ${width} 22A8 8 0 0 1 ${width - 8} 30H${edge + 2}Q${edge} 30 ${edge} 28V16Q${edge} 14 ${edge + 2} 14Z`,
    };
  });
  const handle = useAnimatedProps(() => ({
    x: sliderTrackInset + progress.value * Math.max(0, width - 2 * sliderTrackInset) - 2 + press.value,
    width: 4 - press.value * 2,
  }));
  return (
    <GestureDetector gesture={pan}>
      <Pressable
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{
          min: 0,
          max: divisions ?? 100,
          now: Math.round(p * (divisions ?? 100)),
        }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={event => {
          const { actionName } = event.nativeEvent;
          const c = current.current;
          if (!mounted.current || !c.active || (actionName !== 'increment' && actionName !== 'decrement')) return;
          const step = (c.max - c.min) / (c.divisions ?? 100);
          const next = c.value + (actionName === 'increment' ? step : -step);
          c.onChange(Math.max(c.min, Math.min(c.max, next)));
        }}
        onLayout={event => setWidth(event.nativeEvent.layout.width)}
        onTouchStart={claimSwipe}
        onTouchEnd={() => {
          if (!dragging.current) releaseSwipe();
        }}
        onPress={event => setAt(event.nativeEvent.locationX)}
        onPressIn={() => {
          if (mounted.current && current.current.active) setPressed(true);
        }}
        onPressOut={() => {
          if (!dragging.current) setPressed(false);
        }}
        onTouchCancel={() => {
          if (!dragging.current) release();
        }}
        style={{ height: 44, width: '100%' }}
      >
        {width > 0 ? (
          <Svg
            width={width}
            height={44}
            pointerEvents="none"
            style={rtl ? { transform: [{ scaleX: -1 }] } : undefined}
          >
            <Defs>
              <ClipPath id={id}>
                <Rect x={0} y={14} width={width} height={16} rx={8} />
              </ClipPath>
            </Defs>
            <G clipPath={`url(#${id})`}>
              <AnimatedPath animatedProps={left} fill={colors.primary} />
              <AnimatedPath
                animatedProps={right}
                fill={colors.secondaryContainer}
              />
            </G>
            {divisions && (width - 16) / divisions >= 12
              ? Array.from({ length: divisions + 1 }, (_, index) => (
                  <Circle
                    key={index}
                    cx={8 + (index / divisions) * (width - 16)}
                    cy={22}
                    r={2}
                    fill={
                      index / divisions <= p
                        ? colors.onPrimary
                        : colors.onSecondaryContainer
                    }
                  />
                ))
              : null}
            {pressed ? (
              <Circle
                cx={8 + p * (width - 16)}
                cy={22}
                r={20}
                fill={colors.primary + '1a'}
              />
            ) : null}
            <AnimatedRect
              animatedProps={handle}
              y={0}
              height={44}
              rx={2}
              fill={colors.primary}
            />
          </Svg>
        ) : null}
      </Pressable>
    </GestureDetector>
  );
}

export function SettingsSliderTile({
  title,
  description,
  icon,
  valueLabel,
  edgeStyle,
  ...slider
}: {
  title: string;
  description?: string;
  icon?: AppIconName;
  valueLabel: string;
  edgeStyle?: StyleProp<ViewStyle>;
} & Omit<Parameters<typeof MaterialSlider>[0], 'label'>) {
  useThemeColors();
  return (
    <View
      style={[
        {
          paddingHorizontal: 16,
          paddingVertical: 12,
          backgroundColor: colors.surface,
          overflow: 'hidden',
        },
        StyleSheet.flatten(edgeStyle),
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 16,
          }}
        >
          {icon ? (
            <AppIcon name={icon} size={24} color={colors.textSecondary} />
          ) : null}
          <View style={{ flex: 1, gap: 2 }}>
            <FlutterText variant="bodyLarge" style={{ color: colors.text }}>
              {title}
            </FlutterText>
            {description ? (
              <FlutterText
                variant="bodySmall"
                style={{ color: colors.textSecondary }}
              >
                {description}
              </FlutterText>
            ) : null}
          </View>
        </View>
        <View
          style={{
            paddingHorizontal: 10,
            paddingVertical: 4,
            backgroundColor: colors.secondaryContainer,
            borderRadius: 8,
          }}
        >
          <FlutterLabel
            variant="labelMedium"
            style={{
              color: colors.onSecondaryContainer,
              fontVariant: ['tabular-nums'],
            }}
          >
            {valueLabel}
          </FlutterLabel>
        </View>
      </View>
      <View style={{ height: 8 }} />
      <MaterialSlider {...slider} label={title} />
    </View>
  );
}

export function SettingsSwitchTile({
  title,
  description,
  value,
  onChange,
  icon,
  disabled,
  edgeStyle,
}: {
  title: string;
  description?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  icon?: AppIconName;
  disabled?: boolean;
  edgeStyle?: StyleProp<ViewStyle>;
}) {
  return (
    <SettingsItem
      title={title}
      description={description}
      icon={icon}
      detail
      checked={value}
      disabled={disabled}
      edgeStyle={edgeStyle}
      onPress={() => onChange(!value)}
      value={
        <MaterialSwitch
          value={value}
          onChange={onChange}
          disabled={disabled}
          accessible={false}
        />
      }
    />
  );
}
