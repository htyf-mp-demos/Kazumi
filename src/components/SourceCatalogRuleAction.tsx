import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { SourceThemeContext } from '@/theme/source-theme-context';
import { sourceRgba } from '@/utils/source-implicit-decoration';
import {
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
} from 'react-native';
import Motion from 'react-native-reanimated';
import { AppIcon } from '@/components/AppIcon';
import { FlutterText } from '@/components/FlutterText';
import { FlutterLoadingIndicator } from '@/components/FlutterLoadingIndicator';
import { useSourceInkRipple } from '@/components/SourceInkRipple';
import { useSourceTileHighlight } from '@/components/SourceRuleOption';
import { colors, useThemeColors } from '@/theme/colors';
import { useSourceButtonMotion } from '@/hooks/useSourceButtonMotion';
import { useSourceButtonBackground } from '@/hooks/useSourceButtonBackground';
import { useSettingsStore } from '@/stores/settings-store';
import {
  sourceCatalogAction,
  sourceTonalButtonState,
  type SourceCatalogStatus,
} from '@/utils/source-catalog-action';
function Highlight({
  active,
  alpha,
  duration,
  rgb,
  id,
}: {
  active: boolean;
  alpha: number;
  duration: number;
  rgb: string;
  id: string;
}) {
  const style = useSourceTileHighlight(active, alpha, duration, rgb);
  return (
    <Motion.View
      pointerEvents="none"
      testID={id}
      style={[StyleSheet.absoluteFill, style]}
    />
  );
}
/** Source _CatalogRuleAction: explicit108x48 minimum,16pt horizontal padding,
 * fixed6pt Row gap, custom20pt primary loader and theme-scaled label. Native
 * focus/gesture/InkSparkle/physical shadow/full ThemeData checks remain open. */
export function SourceCatalogRuleAction({
  status,
  busy,
  name,
  onPress,
}: {
  status: SourceCatalogStatus;
  busy: boolean;
  name: string;
  onPress: () => void;
}) {
  useThemeColors();
  const inherited = useContext(SourceThemeContext);
  const systemSetting = useSettingsStore(s =>
    inherited ? false : s.settings.useSystemFont,
  );
  const action = sourceCatalogAction(status, busy);
  if (action.installed)
    return (
      <View
        testID="catalog-installed"
        style={{
          paddingHorizontal: 16,
          paddingVertical: 14,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <AppIcon name="check" size={18} color={colors.textSecondary} />
        <FlutterText
          variant="labelLarge"
          intrinsic
          sourceSystemFont={inherited?.raw.fontToken ?? systemSetting}
          style={{ color: colors.textSecondary }}
        >
          已安装
        </FlutterText>
      </View>
    );
  return (
    <SourceCatalogButton
      status={status}
      busy={busy}
      name={name}
      onPress={onPress}
    />
  );
}

const AnimatedPressable = Motion.createAnimatedComponent(Pressable);
function SourceCatalogButton(props: {
  status: SourceCatalogStatus;
  busy: boolean;
  name: string;
  onPress: () => void;
}) {
  const { status, busy, name, onPress } = props;
  useThemeColors();
  const action = sourceCatalogAction(status, busy),
    [down, setDown] = useState(false),
    [hover, setHover] = useState(false),
    [focus, setFocus] = useState(false);
  const ink = useSourceInkRipple(),
    size = useRef<readonly [number, number]>([0, 0]),
    cancel = useRef<ReturnType<typeof setTimeout> | null>(null),
    activation = useRef<ReturnType<typeof setTimeout> | null>(null),
    pointer = useRef(false),
    input = useRef<'pointer' | 'focus'>('focus');
  const state = sourceTonalButtonState(
    { disabled: busy, pressed: down && !busy, hovered: hover, focused: focus },
    colors,
  );
  const inherited = useContext(SourceThemeContext);
  const systemSetting = useSettingsStore(s =>
    inherited ? false : s.settings.useSystemFont,
  );
  const systemFont = inherited?.raw.fontToken ?? systemSetting;
  const rawForeground = inherited?.raw.roles.onSecondaryContainer;
  const textStyle = useMemo(
    () => ({
      // Source disabled withOpacity goes through ARGB and rounds RGB too.
      // The enabled foreground retains the inherited raw ColorScheme channels.
      foreground:
        busy || !rawForeground ? sourceRgba(state.foreground) : rawForeground,
      systemFont,
    }),
    [busy, rawForeground, state.foreground, systemFont],
  );
  const motion = useSourceButtonMotion(
    state.foreground,
    state.elevation,
    String(systemFont),
    JSON.stringify([inherited?.raw ?? colors, systemFont]),
    textStyle,
  );
  const background = useSourceButtonBackground(
    state.elevation,
    state.background,
    motion.enabled,
    [props, down, hover, focus, systemFont, JSON.stringify(colors)],
  );
  const { updateColor } = ink,
    inkColor = state.overlay ?? colors.onSecondaryContainer;
  const stopCancel = () => {
    if (cancel.current !== null) {
      clearTimeout(cancel.current);
      cancel.current = null;
    }
  };
  useEffect(
    () => () => {
      if (cancel.current !== null) clearTimeout(cancel.current);
      if (activation.current !== null) clearTimeout(activation.current);
    },
    [],
  );
  // Source disables pressed state while an installation is in flight. Existing
  // confirmed splashes keep retiring instead of being deleted by a busy render.
  useEffect(() => {
    if (busy) setDown(false);
  }, [busy]);
  useEffect(() => {
    updateColor(inkColor);
  }, [updateColor, inkColor]);
  const begin = (e: GestureResponderEvent) => {
    if (busy) return;
    if (
      !Number.isFinite(e.nativeEvent.locationX) ||
      !Number.isFinite(e.nativeEvent.locationY)
    )
      return;
    stopCancel();
    pointer.current = true;
    input.current = 'pointer';
    setFocus(false);
    setDown(true);
    ink.begin(
      [e.nativeEvent.locationX, e.nativeEvent.locationY],
      size.current,
      colors.onSecondaryContainer,
    );
  };
  return (
    <AnimatedPressable
      testID="catalog-rule-action"
      accessibilityRole="button"
      accessibilityLabel={`${action.label} ${name}`}
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      focusable={!busy}
      onLayout={e => {
        size.current = [
          e.nativeEvent.layout.width,
          e.nativeEvent.layout.height,
        ];
        ink.resize(size.current);
      }}
      onPressIn={begin}
      onPressOut={() => {
        setDown(false);
        stopCancel();
        cancel.current = setTimeout(() => {
          cancel.current = null;
          pointer.current = false;
          ink.cancel();
        }, 0);
      }}
      onTouchCancel={() => {
        stopCancel();
        pointer.current = false;
        setDown(false);
        ink.cancel();
      }}
      onPress={() => {
        stopCancel();
        if (busy) return;
        if (!pointer.current) {
          // Source ActivateIntent starts at center and retains pressed100ms.
          // Actual native keyboard/assistive dispatch remains an acceptance gate.
          ink.begin(
            [size.current[0] / 2, size.current[1] / 2],
            size.current,
            colors.onSecondaryContainer,
          );
          setDown(true);
          if (activation.current !== null) clearTimeout(activation.current);
          activation.current = setTimeout(() => {
            activation.current = null;
            setDown(false);
          }, 100);
        } else setDown(false);
        ink.confirm();
        pointer.current = false;
        onPress();
      }}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      onFocus={() => {
        if (input.current !== 'pointer') setFocus(true);
        input.current = 'focus';
      }}
      onBlur={() => {
        setFocus(false);
        input.current = 'focus';
      }}
      style={[
        {
          minWidth: 108,
          minHeight: 48,
          paddingHorizontal: 16,
          borderRadius: 9999,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          backgroundColor: background,
          elevation: state.elevation,
        },
        motion.style,
      ]}
    >
      <View
        pointerEvents="none"
        testID="catalog-action-ink-clip"
        style={[
          StyleSheet.absoluteFill,
          { borderRadius: 9999, overflow: 'hidden' },
        ]}
      >
        {ink.layer}
        {busy ? null : (
          <Highlight
            active={hover}
            alpha={20}
            duration={50}
            rgb={colors.onSecondaryContainer}
            id="catalog-action-hover"
          />
        )}
        <Highlight
          active={focus && !busy}
          alpha={26}
          duration={50}
          rgb={colors.onSecondaryContainer}
          id="catalog-action-focus"
        />
        <Highlight
          active={down && !busy}
          alpha={26}
          duration={200}
          rgb={colors.onSecondaryContainer}
          id="catalog-action-pressed"
        />
      </View>
      {busy ? (
        <FlutterLoadingIndicator color={colors.primary} size={20} />
      ) : (
        <AppIcon
          name={action.icon}
          size={18}
          color={state.foreground}
          animatedColor={motion.icon}
        />
      )}
      <FlutterText
        variant="labelLarge"
        intrinsic
        animatedColor={motion.text}
        sourceSystemFont={motion.systemFont}
        style={{ color: state.foreground }}
      >
        {action.label}
      </FlutterText>
    </AnimatedPressable>
  );
}
