import {
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
} from 'react-native';
import Motion, { useAnimatedRef } from 'react-native-reanimated';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { useSourceInkRipple } from '@/components/SourceInkRipple';
import { useSourceTileHighlight } from '@/components/SourceRuleOption';
import { useSourceButtonMotion } from '@/hooks/useSourceButtonMotion';
import { useThemeColors } from '@/theme/colors';
import { SourceThemeContext } from '@/theme/source-theme-context';
import { sourceRgba } from '@/utils/source-implicit-decoration';
import { useSourceTooltip } from '@/components/SourceTooltip';
import {
  sourceIconButtonInkPosition,
  sourceStandardIconButtonState,
  type SourceIconMaterialBounds,
} from '@/utils/source-icon-button';

function Highlight({
  active,
  alpha,
  duration,
  rgb,
}: {
  active: boolean;
  alpha: number;
  duration: number;
  rgb: string;
}) {
  const style = useSourceTileHighlight(active, alpha, duration, rgb);
  return (
    <Motion.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, style]}
    />
  );
}

/** Source standard mobile M3 IconButton. Keep the padded semantics/tap owner
 * outside its40pt Material; clip ink alone so badge/icon content is not clipped.
 * Native focus mode, pointer dispatch, tooltip/haptic and raster remain gates. */
export function SourceIconButton({
  label,
  icon,
  onPress,
  disabled = false,
  selected,
  adornment,
}: {
  label: string;
  icon: AppIconName;
  onPress: () => void;
  disabled?: boolean;
  selected?: boolean;
  adornment?: ReactNode;
}) {
  const palette = useThemeColors(),
    inherited = useContext(SourceThemeContext);
  const [down, setDown] = useState(false),
    [hover, setHover] = useState(false),
    [focus, setFocus] = useState(false);
  const ink = useSourceInkRipple();
  const button = useAnimatedRef<View>();
  const tooltip = useSourceTooltip(label, button);
  const touchOrigin = useRef<readonly [number, number] | null>(null);
  const bounds = useRef<SourceIconMaterialBounds>({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  });
  const pointer = useRef(false),
    input = useRef<'pointer' | 'focus'>('focus');
  const cancelTimer = useRef<ReturnType<typeof setTimeout> | null>(null),
    activation = useRef<ReturnType<typeof setTimeout> | null>(null);
  const state = sourceStandardIconButtonState(
    {
      disabled,
      selected,
      pressed: down && !disabled,
      hovered: hover,
      focused: focus,
    },
    palette,
  );
  const rawForeground =
    inherited?.raw.roles[selected ? 'primary' : 'textSecondary'];
  const textStyle = useMemo(
    () => ({
      foreground:
        disabled || !rawForeground
          ? sourceRgba(state.foreground)
          : rawForeground,
      systemFont: false,
    }),
    [disabled, rawForeground, state.foreground],
  );
  const motion = useSourceButtonMotion(
    state.foreground,
    0,
    '',
    JSON.stringify([inherited?.raw ?? palette, disabled, selected]),
    textStyle,
  );
  const { updateColor } = ink;
  useEffect(() => updateColor(state.rgb), [updateColor, state.rgb]);
  const stopCancel = () => {
    if (cancelTimer.current !== null) clearTimeout(cancelTimer.current);
    cancelTimer.current = null;
  };
  const stopActivation = () => {
    if (activation.current !== null) clearTimeout(activation.current);
    activation.current = null;
  };
  useEffect(
    () => () => {
      stopCancel();
      stopActivation();
    },
    [],
  );
  useEffect(() => {
    if (disabled) {
      stopCancel();
      stopActivation();
      pointer.current = false;
      setDown(false);
      ink.cancel();
    }
    // The ink hook retains confirmed retiring splashes; disabling only cancels
    // the current pointer owner. Do not recreate that owner on theme changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled]);
  const begin = (event: GestureResponderEvent) => {
    if (disabled) return;
    const point = sourceIconButtonInkPosition(
      (!tooltip.isMouse && touchOrigin.current) || [
        event.nativeEvent.locationX,
        event.nativeEvent.locationY,
      ],
      bounds.current,
    );
    if (!point) return;
    stopCancel();
    stopActivation();
    pointer.current = true;
    input.current = 'pointer';
    setFocus(false);
    setDown(true);
    ink.begin(
      point,
      [bounds.current.width, bounds.current.height],
      state.rgb,
      26,
    );
  };
  const cancel = () => {
    tooltip.cancel();
    stopCancel();
    pointer.current = false;
    setDown(false);
    ink.cancel();
  };
  return (
    <Pressable
      ref={button}
      collapsable={false}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected }}
      focusable={!disabled}
      onTouchStart={event => {
        const { locationX, locationY, identifier } = event.nativeEvent;
        touchOrigin.current = [locationX, locationY].every(Number.isFinite)
          ? [locationX, locationY]
          : null;
        tooltip.pointerDown(identifier);
      }}
      onTouchEnd={event => tooltip.release(event.nativeEvent.identifier)}
      onPointerDown={event =>
        tooltip.pointerDown(
          event.nativeEvent.pointerId,
          event.nativeEvent.pointerType,
        )
      }
      onPointerUp={event => tooltip.release(event.nativeEvent.pointerId)}
      onPointerCancel={cancel}
      unstable_pressDelay={label && !tooltip.mouseMode ? 100 : 0}
      delayLongPress={label && !tooltip.mouseMode ? 400 : 500}
      onLongPress={
        !label || tooltip.mouseMode
          ? undefined
          : () => {
              if (tooltip.longPress()) {
                stopCancel();
                pointer.current = false;
                setDown(false);
                ink.cancel();
              }
            }
      }
      onPressIn={begin}
      onPressOut={() => {
        setDown(false);
        stopCancel();
        if (tooltip.isLongPress) {
          pointer.current = false;
          return;
        }
        cancelTimer.current = setTimeout(() => {
          cancelTimer.current = null;
          pointer.current = false;
          ink.cancel();
        }, 0);
      }}
      onTouchCancel={cancel}
      onPress={() => {
        if (!tooltip.allowPress()) return;
        if (disabled) return;
        stopCancel();
        if (!pointer.current) {
          const b = bounds.current;
          if (b.width > 0 && b.height > 0)
            ink.begin(
              [b.width / 2, b.height / 2],
              [b.width, b.height],
              state.rgb,
              26,
            );
          setDown(true);
          stopActivation();
          activation.current = setTimeout(() => {
            activation.current = null;
            setDown(false);
          }, 100);
        } else setDown(false);
        ink.confirm();
        pointer.current = false;
        onPress();
      }}
      onHoverIn={() => {
        setHover(true);
        tooltip.enter();
      }}
      onHoverOut={() => {
        setHover(false);
        tooltip.exit();
      }}
      onFocus={() => {
        if (input.current !== 'pointer') setFocus(true);
        input.current = 'focus';
      }}
      onBlur={() => {
        setFocus(false);
        input.current = 'focus';
      }}
      style={{
        width: state.tapSize,
        height: state.tapSize,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View
        testID="source-icon-material"
        accessible={false}
        pointerEvents="none"
        onLayout={event => {
          bounds.current = event.nativeEvent.layout;
          ink.resize([bounds.current.width, bounds.current.height]);
        }}
        style={{
          width: state.materialSize,
          height: state.materialSize,
          maxWidth: '100%',
          maxHeight: '100%',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={[
            StyleSheet.absoluteFill,
            { borderRadius: 9999, overflow: 'hidden' },
          ]}
        >
          {ink.layer}
          {disabled ? null : (
            <Highlight
              active={hover}
              alpha={20}
              duration={50}
              rgb={state.rgb}
            />
          )}
          <Highlight
            active={focus && !disabled}
            alpha={26}
            duration={50}
            rgb={state.rgb}
          />
          <Highlight
            active={down && !disabled}
            alpha={26}
            duration={200}
            rgb={state.rgb}
          />
        </View>
        <View>
          <AppIcon
            name={icon}
            size={state.iconSize}
            color={state.foreground}
            animatedColor={motion.icon}
          />
          {adornment}
        </View>
      </View>
      {tooltip.anchorProbe}
    </Pressable>
  );
}
