import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, View, useWindowDimensions } from 'react-native';
import { useAnimatedRef } from 'react-native-reanimated';
import { useSourceTooltip } from './SourceTooltip';
import { AppIcon, type AppIconName } from './AppIcon';
import { FlutterLabel } from './FlutterLabel';
import { useThemeColors } from '@/theme/colors';
import { useReducedMotion } from '@/hooks/useReducedMotion';

type Segment<T> = {
  value: T;
  label?: string;
  accessibilityLabel?: string;
  icon?: AppIconName;
  tooltip?: string;
  enabled?: boolean;
};

/** Material 3 Expressive single-choice buttons. The painted height and touch height are independent. */
export function SourceConnectedButtons<T extends string | number | boolean>({
  segments,
  selected,
  onSelected,
  expanded = true,
  color,
  nativePaint,
}: {
  segments: readonly Segment<T>[];
  selected: T;
  onSelected?: (value: T) => void;
  expanded?: boolean;
  color?: string;
  nativePaint?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {segments.map((segment, index) => (
        <ConnectedButton
          key={String(segment.value)}
          segment={segment}
          selected={segment.value === selected}
          leading={index === 0}
          trailing={index === segments.length - 1}
          expanded={expanded}
          nativePaint={nativePaint}
          color={color}
          onPress={
            onSelected && segment.enabled !== false
              ? () => onSelected(segment.value)
              : undefined
          }
        />
      ))}
    </View>
  );
}

function ConnectedButton({
  segment,
  selected,
  leading,
  trailing,
  expanded,
  color,
  nativePaint,
  onPress,
}: {
  segment: Segment<unknown>;
  selected: boolean;
  leading: boolean;
  trailing: boolean;
  expanded: boolean;
  color?: string;
  nativePaint?: boolean;
  onPress?: () => void;
}) {
  const palette = useThemeColors();
  const anchor = useAnimatedRef<View>();
  const tooltip = useSourceTooltip(
    onPress ? (segment.tooltip ?? '') : '',
    anchor,
  );
  const reduced = useReducedMotion();
  const { fontScale } = useWindowDimensions();
  const height = Math.max(40, 20 * fontScale + 20);
  const [pressed, setPressed] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const enabled = Boolean(onPress);
  const pressSession = useMemo(() => ({ enabled }), [enabled]);
  const activeSession = useRef<typeof pressSession | null>(null);
  const action = useRef(onPress);
  useLayoutEffect(() => {
    action.current = onPress;
  }, [onPress]);
  useLayoutEffect(() => {
    activeSession.current = pressSession;
    return () => {
      activeSession.current = null;
    };
  }, [pressSession]);
  useEffect(() => {
    if (enabled) return;
    setPressed(false);
    setFocused(false);
    setHovered(false);
  }, [enabled]);
  const outer = height / 2;
  const target = pressed && onPress ? 4 : selected ? outer : 8;
  const corner = useRef(new Animated.Value(target)).current;
  // Animated.Value passes the active spring velocity to its successor.
  // Stopping it on each target change would reset rapid press/release motion.
  useEffect(() => () => corner.stopAnimation(), [corner]);
  useEffect(() => {
    if (reduced) {
      corner.setValue(target);
      return;
    }
    const animation = Animated.spring(corner, {
      toValue: target,
      mass: 1,
      stiffness: 800,
      damping: 2 * 0.6 * Math.sqrt(800),
      useNativeDriver: false,
    });
    animation.start();
  }, [corner, target, reduced]);
  const inner = corner.interpolate({
    inputRange: [0, outer],
    outputRange: [0, outer],
    extrapolate: 'clamp',
  });
  const foreground = !onPress
    ? palette.text + '61'
    : selected
      ? palette.onPrimary
      : palette.textSecondary;
  const background = !onPress
    ? palette.text + '1a'
    : selected
      ? palette.primary
      : (color ?? palette.surfaceContainer);
  const touchTooltip = Boolean(segment.tooltip && !tooltip.mouseMode);
  const releasePress = () => {
    tooltip.cancel();
    setPressed(false);
  };
  return (
    <Pressable
      ref={anchor}
      collapsable={false}
      accessibilityRole="button"
      accessibilityLabel={
        segment.accessibilityLabel ?? segment.label ?? segment.tooltip
      }
      accessibilityState={{ selected, disabled: !onPress }}
      disabled={!onPress}
      onPress={
        onPress &&
        (() => {
          if (activeSession.current === pressSession && tooltip.allowPress())
            action.current?.();
        })
      }
      onTouchStart={
        segment.tooltip
          ? e => tooltip.pointerDown(e.nativeEvent.identifier)
          : undefined
      }
      onTouchEnd={
        segment.tooltip
          ? e => tooltip.release(e.nativeEvent.identifier)
          : undefined
      }
      onPointerDown={
        segment.tooltip
          ? e =>
              tooltip.pointerDown(
                e.nativeEvent.pointerId,
                e.nativeEvent.pointerType,
              )
          : undefined
      }
      onPointerUp={
        segment.tooltip
          ? e => tooltip.release(e.nativeEvent.pointerId)
          : undefined
      }
      onTouchCancel={releasePress}
      onPointerCancel={releasePress}
      unstable_pressDelay={touchTooltip ? 100 : 0}
      delayLongPress={touchTooltip ? 400 : 500}
      onLongPress={
        touchTooltip
          ? () => {
              if (tooltip.longPress()) setPressed(false);
            }
          : undefined
      }
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        releasePress();
      }}
      onHoverIn={() => {
        tooltip.enter();
        setHovered(true);
      }}
      onHoverOut={() => {
        tooltip.exit();
        setHovered(false);
      }}
      onPressIn={() => setPressed(true)}
      // Leaving the press rectangle ends the shape animation, not the touch.
      onPressOut={() => setPressed(false)}
      style={{
        flex: expanded ? 1 : undefined,
        minWidth: 48,
        minHeight: 48,
        justifyContent: 'center',
      }}
    >
      <Animated.View
        style={{
          height,
          backgroundColor: background,
          borderStartStartRadius: leading ? outer : inner,
          borderEndStartRadius: leading ? outer : inner,
          borderStartEndRadius: trailing ? outer : inner,
          borderEndEndRadius: trailing ? outer : inner,
          overflow: 'hidden',
        }}
      >
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            paddingHorizontal: expanded
              ? 8
              : segment.label === undefined
                ? 12
                : 16,
            backgroundColor:
              onPress && (pressed || focused || hovered)
                ? foreground + (pressed || focused ? '1a' : '14')
                : 'transparent',
          }}
        >
          {segment.icon && (
            <AppIcon name={segment.icon} color={foreground} size={20} />
          )}
          {segment.label !== undefined && (
            <FlutterLabel
              nativePaint={nativePaint}
              variant="labelLarge"
              numberOfLines={1}
              style={{ color: foreground, flexShrink: 1 }}
            >
              {segment.label}
            </FlutterLabel>
          )}
        </View>
      </Animated.View>
      {tooltip.anchorProbe}
    </Pressable>
  );
}
