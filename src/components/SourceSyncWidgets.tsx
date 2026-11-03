import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { FlutterText as Text } from '@/components/FlutterText';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { StateIconBadge } from '@/components/StateIconBadge';
import { FlutterLinearProgress } from '@/components/FlutterLinearProgress';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useThemeColors } from '@/theme/colors';
import { cubic } from '@/theme/source-motion';
import { sourceTabLabelColor } from '@/utils/source-tab-motion';
export function SyncPageIntro({
  icon,
  title,
  description,
}: {
  icon: AppIconName;
  title: string;
  description: string;
}) {
  const p = useThemeColors();
  return (
    <View
      style={{
        paddingVertical: 8,
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 16,
      }}
    >
      <StateIconBadge
        icon={icon}
        size={64}
        iconSize={28}
        background={p.primarySoft}
        foreground={p.onPrimaryContainer}
      />
      <View style={{ flex: 1 }}>
        <Text
          variant="headlineSmall"
          accessibilityRole="header"
          style={{ color: p.text }}
        >
          {title}
        </Text>
        <Text
          variant="bodyMedium"
          style={{ marginTop: 6, color: p.textSecondary }}
        >
          {description}
        </Text>
      </View>
    </View>
  );
}
/** Installed ExpansionTile/Expansible:200ms linear controller, easeIn height,
 * turns and icon color, remaining distance on reversal. Source account bodies
 * maintain state; preference bodies are removed only after closing finishes. */
export function SyncExpansion({
  title,
  subtitle,
  icon,
  initiallyExpanded = false,
  maintainState = false,
  bodyPadding = 20,
  children,
}: {
  title: string;
  subtitle: string;
  icon: AppIconName;
  initiallyExpanded?: boolean;
  maintainState?: boolean;
  bodyPadding?: number;
  children: ReactNode;
}) {
  const p = useThemeColors(),
    reduced = useReducedMotion(),
    raw = useRef(new Animated.Value(initiallyExpanded ? 1 : 0)).current;
  const [expanded, setExpanded] = useState(initiallyExpanded),
    [fraction, setFraction] = useState(initiallyExpanded ? 1 : 0),
    [height, setHeight] = useState(0),
    [mounted, setMounted] = useState(initiallyExpanded || maintainState);
  const value = useRef(initiallyExpanded ? 1 : 0),
    expandedRef = useRef(initiallyExpanded),
    motion = useRef<Animated.CompositeAnimation | null>(null),
    token = useRef(0);
  useEffect(() => {
    const id = raw.addListener(({ value: v }) => {
      value.current = v;
      setFraction(cubic(v, 0.42, 0, 1, 1));
    });
    return () => {
      raw.removeListener(id);
      motion.current?.stop();
    };
  }, [raw]);
  const toggle = () => {
    const next = !expandedRef.current,
      id = ++token.current;
    expandedRef.current = next;
    motion.current?.stop();
    setExpanded(next);
    setMounted(true);
    motion.current = Animated.timing(raw, {
      toValue: next ? 1 : 0,
      duration:
        (Math.round(200000 * Math.abs((next ? 1 : 0) - value.current)) / 1000) *
        (reduced ? 0.05 : 1),
      easing: Easing.linear,
      useNativeDriver: false,
    });
    motion.current.start(({ finished }) => {
      if (finished && token.current === id && !next && !maintainState)
        setMounted(false);
    });
  };
  const iconColor = sourceTabLabelColor(p.textSecondary, p.primary, fraction);
  return (
    <View
      style={{
        backgroundColor: p.surface,
        borderRadius: 24,
        overflow: 'hidden',
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}，${subtitle}`}
        accessibilityState={{ expanded }}
        onPress={toggle}
        style={({ pressed }) => ({
          minHeight: 80,
          paddingHorizontal: 20,
          paddingVertical: 4,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 16,
          backgroundColor: pressed ? p.text + '1a' : 'transparent',
        })}
      >
        <View style={{ width: 24 }}>
          <AppIcon name={icon} size={24} color={iconColor} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="bodyLarge" style={{ color: p.text }}>
            {title}
          </Text>
          <Text variant="bodyMedium" style={{ color: p.text }}>
            {subtitle}
          </Text>
        </View>
        <View style={{ transform: [{ rotate: `${fraction * 180}deg` }] }}>
          <AppIcon name="expandMorePlain" size={24} color={iconColor} />
        </View>
      </Pressable>
      <View
        accessibilityElementsHidden={!expanded && fraction === 0}
        importantForAccessibility={
          !expanded && fraction === 0 ? 'no-hide-descendants' : 'auto'
        }
        style={{
          height: height ? height * fraction : expanded ? undefined : 0,
          overflow: 'hidden',
        }}
      >
        {mounted ? (
          <View
            onLayout={e => setHeight(e.nativeEvent.layout.height)}
            style={{
              position: height || !expanded ? 'absolute' : 'relative',
              top: 0,
              left: 0,
              right: 0,
              paddingHorizontal: bodyPadding,
              paddingBottom: bodyPadding,
            }}
          >
            {children}
          </View>
        ) : null}
      </View>
    </View>
  );
}
export function SyncRadioTile({
  title,
  subtitle,
  selected,
  disabled,
  onPress,
}: {
  title: string;
  subtitle: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const p = useThemeColors(),
    color = disabled ? p.text + '61' : selected ? p.primary : p.textSecondary;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={`${title}，${subtitle}`}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 72,
        paddingHorizontal: 16,
        paddingVertical: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
        backgroundColor: pressed ? p.text + '1a' : 'transparent',
      })}
    >
      <View
        style={{
          width: 48,
          height: 48,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Svg width={24} height={24}>
          <Circle
            cx={12}
            cy={12}
            r={8}
            stroke={color}
            strokeWidth={2}
            fill="none"
          />
          {selected ? <Circle cx={12} cy={12} r={4.5} fill={color} /> : null}
        </Svg>
      </View>
      <View style={{ flex: 1 }}>
        <Text
          variant="bodyLarge"
          style={{ color: disabled ? p.text + '61' : p.text }}
        >
          {title}
        </Text>
        <Text
          variant="bodyMedium"
          style={{ color: disabled ? p.text + '61' : p.textSecondary }}
        >
          {subtitle}
        </Text>
      </View>
    </Pressable>
  );
}
export function SyncFeedback({
  message,
  error = false,
  busy = false,
  progress = null,
}: {
  message: string;
  error?: boolean;
  busy?: boolean;
  progress?: number | null;
}) {
  const p = useThemeColors(),
    fg = error ? p.onErrorContainer : p.onSecondaryContainer;
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        padding: 16,
        borderRadius: 20,
        backgroundColor: error ? p.errorContainer : p.secondaryContainer,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <AppIcon
          name={
            error ? 'errorOutline' : busy ? 'sync' : 'checkCircleOutlineRounded'
          }
          size={20}
          color={fg}
        />
        <Text variant="bodyMedium" style={{ flex: 1, color: fg }}>
          {message}
        </Text>
      </View>
      {busy ? (
        <View style={{ marginTop: 12 }}>
          <FlutterLinearProgress
            accessibilityLabel={message}
            value={progress}
          />
        </View>
      ) : null}
    </View>
  );
}
