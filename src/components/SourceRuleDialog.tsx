import {
  useEffect,
  useLayoutEffect,
  useCallback,
  useRef,
  useState,
  type PropsWithChildren,
  type ReactNode,
} from 'react';
import {
  BackHandler,
  Dimensions,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as NativeText,
  View,
  useWindowDimensions,
  type KeyboardEvent,
} from 'react-native';
import Motion, {
  ReduceMotion,
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { FlutterText } from '@/components/FlutterText';
import { FlutterLoadingIndicator } from '@/components/FlutterLoadingIndicator';
import { PageOverlay } from '@/components/PageOverlay';
import { useSourceDialogRoute } from '@/components/SourceDialogRouteContext';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import {
  sourceDialogContentOpacity,
  sourceDialogBarrierAlpha,
} from '@/utils/source-dialog-transition';
import { measureRuleDialogText } from '@/services/source-rule-dialog-text';
import { useSettingsStore } from '@/stores/settings-store';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useThemeColors } from '@/theme/colors';
import {
  sourceDialogOverflow,
  sourceDialogPaddingScale,
  sourceDialogIntrinsicWidth,
  sourceRuleActionMetrics,
  type DialogSize,
} from '@/utils/source-rule-dialog';

export type RuleDialogAction = {
  label: string;
  onPress: () => void;
  kind?: 'text' | 'filled';
  icon?: AppIconName;
  busy?: boolean;
  disabled?: boolean;
  danger?: boolean;
  foregroundColor?: string;
  backgroundColor?: string;
  minimumWidth?: number;
  minimumHeight?: number;
  /** Source StateActionButton explicit20icon/24x12padding/48minimum/28→16shape. */
  stateAction?: boolean;
};
type Metric = { width: number; height: number };
function insetDecelerate(t: number) {
  'worklet';
  return 1 - (1 - t) * (1 - t);
}
/** _RuleDialog's intrinsic AlertDialog and measured OverflowBar. The viewport
 * supplies the host/root frame; actual native route/ink/frames remain open. */
function RuleDialogSurface({
  visible = true,
  title,
  icon,
  actions,
  onClose,
  maskDismiss = true,
  children,
  textDirection = 'ltr',
  variant = 'rule',
  iconContent,
  pluginName,
}: PropsWithChildren<{
  visible?: boolean;
  title: string;
  icon?: AppIconName;
  /** Original collect-sync AlertDialog overrides; default keeps rule geometry. */
  variant?: 'rule' | 'collectSync' | 'verify';
  /** Source verification frame's labelLarge provider row above its title. */
  pluginName?: string;
  iconContent?: ReactNode;
  actions: RuleDialogAction[];
  onClose: () => void;
  maskDismiss?: boolean;
  textDirection?: 'ltr' | 'rtl';
}>) {
  const palette = useThemeColors(),
    safe = useSafeAreaInsets(),
    window = useWindowDimensions(),
    reduced = useReducedMotion();
  const route = useSourceDialogRoute();
  const routeId = route?.id,
    routeProgress = route?.progress;
  useLayoutEffect(
    () =>
      routeId === undefined
        ? undefined
        : sourceDialogRoutes.setClose(routeId, onClose),
    [routeId, onClose],
  );
  const contentFade = useAnimatedStyle(() => ({
    opacity: routeProgress
      ? sourceDialogContentOpacity(routeProgress.value)
      : 1,
  }));
  const barrierFade = useAnimatedStyle(() => ({
    backgroundColor: `#000000${(routeProgress ? sourceDialogBarrierAlpha(routeProgress.value) : 138).toString(16).padStart(2, '0')}`,
  }));
  const collect = variant === 'collectSync',
    verify = variant === 'verify',
    titleWeight = collect ? 600 : 400,
    contentWidth = verify ? 372 : collect ? 392 : 480,
    iconWidth = iconContent ? 64 : 32,
    actionTop = verify ? 16 : collect ? 0 : 8,
    actionBottom = verify ? 16 : 24;
  const system = useSettingsStore(s => s.settings.useSystemFont);
  const root = useRef<View>(null);
  const [viewport, setViewport] = useState({
    width: window.width,
    height: window.height,
    y: 0,
  });
  const [keyboard, setKeyboard] = useState<{
    top: number;
    docked: boolean;
  } | null>(() => {
    const c = Keyboard.metrics?.();
    return c
      ? {
          top: c.screenY,
          docked:
            c.height > 0 &&
            c.screenY < Dimensions.get('screen').height &&
            c.width >= window.width,
        }
      : null;
  });
  const [bodyHeight, setBodyHeight] = useState<number | null>(null);
  const [native, setNative] = useState<Record<string, Metric>>({});
  const metricKey = `${system}:${window.fontScale}:${titleWeight}`;
  const measure = (
    text: string,
    width: number,
    role: 'title' | 'action',
    wrapped = false,
  ) => {
    const size = (role === 'title' ? 24 : 14) * window.fontScale,
      lineHeight = (role === 'title' ? 31.92 : 20.02) * window.fontScale,
      spacing = (role === 'title' ? 0 : 0.1) * window.fontScale;
    return (
      (!system
        ? measureRuleDialogText(
            text,
            width,
            size,
            lineHeight,
            spacing,
            role === 'title' ? titleWeight : 500,
          )
        : undefined) ??
      native[`${metricKey}:${role}:${text}:${wrapped ? width : 'intrinsic'}`]
    );
  };
  const titleMetric = measure(title, 100000, 'title');
  const natural = actions.map(a => {
    const label = measure(a.label, 100000, 'action');
    return sourceRuleActionMetrics({
      kind: a.kind ?? 'filled',
      iconSize: a.busy ? 20 : a.icon ? (a.stateAction ? 20 : 18) : 0,
      labelWidth: label?.width ?? 0,
      labelHeight: label?.height ?? 20.02 * window.fontScale,
      fontScale: window.fontScale,
      minWidth: a.minimumWidth,
      minHeight: a.minimumHeight ?? (a.stateAction ? 48 : undefined),
      paddingOverride: a.stateAction ? [24, 12, 24, 12] : undefined,
    });
  });
  const scale = sourceDialogPaddingScale(window.fontScale),
    padding = 24 * scale;
  const intrinsic = Math.max(
    contentWidth + padding * 2,
    (titleMetric?.width ?? 0) + padding * 2,
    iconWidth + padding * 2,
    natural.reduce((sum, a) => sum + a.width, 0) +
      Math.max(0, actions.length - 1) * 8 +
      48,
  );
  const width = sourceDialogIntrinsicWidth(
    Math.min(
      verify ? 420 : collect ? 440 : 560,
      Math.max(0, viewport.width - safe.left - safe.right - 48),
    ),
    intrinsic,
  );
  const actionWidth = Math.max(0, width - 48);
  const sizes = actions.map((a, i) => {
    const label = measure(a.label, 100000, 'action');
    const first = sourceRuleActionMetrics({
      kind: a.kind ?? 'filled',
      iconSize: a.busy ? 20 : a.icon ? (a.stateAction ? 20 : 18) : 0,
      labelWidth: label?.width ?? 0,
      labelHeight: 20.02 * window.fontScale,
      fontScale: window.fontScale,
      available: actionWidth,
      minWidth: a.minimumWidth,
      minHeight: a.minimumHeight ?? (a.stateAction ? 48 : undefined),
      paddingOverride: a.stateAction ? [24, 12, 24, 12] : undefined,
    });
    // Source lays an unconstrained Text at its shaped advance. The host floors
    // a fractional paragraph width, which incorrectly wraps even “取消”. Keep
    // its original single-line height and reserve paint-only rounding below;
    // labels actually constrained by the button still use wrapped metrics.
    const unwrapped = label !== undefined && natural[i].width <= actionWidth;
    const paragraph = unwrapped
      ? label
      : measure(a.label, first.labelWidth, 'action', true);
    return {
      ...sourceRuleActionMetrics({
        kind: a.kind ?? 'filled',
        iconSize: a.busy ? 20 : a.icon ? (a.stateAction ? 20 : 18) : 0,
        labelWidth: label?.width ?? 0,
        labelHeight:
          paragraph?.height ??
          natural[i].bodyHeight - first.padding[1] - first.padding[3],
        fontScale: window.fontScale,
        available: actionWidth,
        minWidth: a.minimumWidth,
        minHeight: a.minimumHeight ?? (a.stateAction ? 48 : undefined),
        paddingOverride: a.stateAction ? [24, 12, 24, 12] : undefined,
      }),
      unwrapped,
    };
  });
  const bar = sourceDialogOverflow({
    width: actionWidth,
    maxHeight: Infinity,
    children: sizes.map(s => [s.width, s.height] as DialogSize),
    spacing: 8,
    overflowSpacing: 8,
    alignment: 'end',
    overflowAlignment: 'end',
    direction: 'down',
    textDirection,
  });
  const actionHeight = actions.length
    ? bar.size[1] + actionTop + actionBottom
    : 0;
  const overlap = keyboard?.docked
    ? Math.max(0, viewport.y + viewport.height - keyboard.top)
    : 0;
  const targetBottom = 24 + (keyboard?.docked ? overlap : safe.bottom),
    top = 24 + safe.top;
  const bottom = useSharedValue(targetBottom);
  useEffect(() => {
    bottom.value = withTiming(targetBottom, {
      duration: 100 * (reduced ? 0.05 : 1),
      easing: insetDecelerate,
      reduceMotion: ReduceMotion.Never,
    });
  }, [targetBottom, reduced, bottom]);
  useEffect(() => () => cancelAnimation(bottom), [bottom]);
  const rootStyle = useAnimatedStyle(() => ({ paddingBottom: bottom.value }));
  const scrollStyle = useAnimatedStyle(() => ({
    height: Math.min(
      bodyHeight ?? Infinity,
      Math.max(0, viewport.height - top - bottom.value - actionHeight),
    ),
  }));
  const sampleRoot = useCallback(
    () =>
      root.current?.measureInWindow((_x, y, w, h) => {
        if (w > 0 && h > 0)
          setViewport(old =>
            old.width === w && old.height === h && old.y === y
              ? old
              : { width: w, height: h, y },
          );
      }),
    [],
  );
  useEffect(() => {
    if (!visible) return;
    const back =
      routeId === undefined
        ? BackHandler.addEventListener('hardwareBackPress', () => {
            onClose();
            return true;
          })
        : undefined;
    const update = (event: KeyboardEvent) => {
      const c = event.endCoordinates;
      setKeyboard({
        top: c.screenY,
        docked:
          c.height > 0 &&
          c.screenY < Dimensions.get('screen').height &&
          c.width >= viewport.width,
      });
      sampleRoot();
    };
    const show = Keyboard.addListener('keyboardDidShow', update),
      change = Keyboard.addListener('keyboardWillChangeFrame', update),
      hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(null)),
      willHide = Keyboard.addListener('keyboardWillHide', () =>
        setKeyboard(null),
      );
    return () => {
      back?.remove();
      show.remove();
      change.remove();
      hide.remove();
      willHide.remove();
    };
  }, [visible, onClose, viewport.width, sampleRoot, routeId]);
  useEffect(() => {
    if (!visible) return;
    sampleRoot();
  }, [visible, window.width, window.height, sampleRoot]);
  const nativeMeasure = (key: string, metric: Metric) =>
    setNative(old =>
      old[key]?.width === metric.width && old[key]?.height === metric.height
        ? old
        : { ...old, [key]: metric },
    );
  if (!visible) return null;
  const surface = (
    <Motion.View
      ref={root}
      testID="source-rule-dialog-root"
      accessibilityViewIsModal
      onLayout={e => {
        const { width: w, height: h } = e.nativeEvent.layout;
        setViewport(old => ({ ...old, width: w, height: h }));
        sampleRoot();
      }}
      style={[
        StyleSheet.absoluteFill,
        {
          zIndex: 9000,
          paddingLeft: 24 + safe.left,
          paddingRight: 24 + safe.right,
          paddingTop: top,
          justifyContent: 'center',
        },
        rootStyle,
      ]}
    >
      <Pressable
        testID="source-rule-dialog-barrier"
        accessible={maskDismiss}
        accessibilityRole="button"
        accessibilityLabel="关闭"
        onPress={maskDismiss ? onClose : undefined}
        style={StyleSheet.absoluteFill}
      >
        <Motion.View
          pointerEvents="none"
          testID="source-rule-dialog-barrier-paint"
          style={[StyleSheet.absoluteFill, barrierFade]}
        />
      </Pressable>
      <Motion.View
        testID="source-rule-dialog-surface"
        style={[
          {
            width,
            alignSelf: 'center',
            borderRadius: 28,
            backgroundColor: palette.surfaceElevated,
            flexShrink: 1,
            overflow: collect ? 'hidden' : undefined,
          },
          contentFade,
        ]}
      >
        <Motion.View style={scrollStyle}>
          <ScrollView
            testID="source-rule-dialog-scroll"
            keyboardShouldPersistTaps="always"
            keyboardDismissMode="none"
            onContentSizeChange={(_w, h) =>
              setBodyHeight(old => (old === h ? old : h))
            }
            style={{ flexGrow: 0, flexShrink: 1 }}
          >
            {!verify ? (
              <View
                testID="source-rule-dialog-icon"
                style={{
                  paddingTop: padding,
                  paddingHorizontal: padding,
                  paddingBottom: collect ? 0 : 16,
                  alignItems: 'center',
                }}
              >
                {iconContent ??
                  (icon ? (
                    <AppIcon name={icon} size={32} color={palette.secondary} />
                  ) : null)}
              </View>
            ) : null}
            <View
              testID="source-rule-dialog-title-box"
              style={{
                paddingHorizontal: padding,
                paddingTop: verify ? padding : collect ? 16 : 0,
              }}
            >
              {verify ? (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    marginBottom: 16,
                  }}
                >
                  <AppIcon
                    name="verifiedUser"
                    size={20}
                    color={palette.textSecondary}
                  />
                  <FlutterText
                    variant="labelLarge"
                    style={{
                      flex: 1,
                      marginLeft: 8,
                      color: palette.textSecondary,
                    }}
                  >
                    {pluginName ?? ''}
                  </FlutterText>
                </View>
              ) : null}
              <FlutterText
                variant="headlineSmall"
                accessibilityRole="header"
                accessibilityLiveRegion={collect ? 'polite' : undefined}
                style={{
                  color: palette.text,
                  textAlign: verify ? 'left' : 'center',
                  fontWeight: collect ? '600' : undefined,
                }}
              >
                {title}
              </FlutterText>
            </View>
            <View
              testID="source-rule-dialog-content"
              style={{
                paddingHorizontal: padding,
                paddingTop: verify ? 12 * scale : collect ? 12 : 16,
                paddingBottom: verify ? 0 : 24,
              }}
            >
              {children}
            </View>
          </ScrollView>
        </Motion.View>
        {actions.length ? (
          <View
            testID="source-rule-dialog-actions"
            style={{
              height: actionHeight,
              paddingLeft: 24,
              paddingRight: 24,
              paddingTop: actionTop,
              paddingBottom: actionBottom,
            }}
          >
            <View style={{ width: actionWidth, height: bar.size[1] }}>
              {actions.map((a, i) => (
                <RuleDialogButton
                  key={i}
                  action={a}
                  metric={sizes[i]}
                  position={bar.positions[i]}
                  textDirection={textDirection}
                />
              ))}
            </View>
          </View>
        ) : null}
      </Motion.View>
      <View
        pointerEvents="none"
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        style={{ position: 'absolute', opacity: 0, width: 100000 }}
      >
        {[
          {
            label: title,
            role: 'title' as const,
            width: 100000,
            wrapped: false,
          },
          ...actions.flatMap((a, i) => [
            {
              label: a.label,
              role: 'action' as const,
              width: 100000,
              wrapped: false,
            },
            {
              label: a.label,
              role: 'action' as const,
              width: sizes[i].labelWidth,
              wrapped: true,
            },
          ]),
        ].map((m, i) => (
          <NativeText
            key={i}
            allowFontScaling={false}
            style={{
              width: m.width,
              fontFamily: system ? undefined : 'MI_Sans_Regular',
              fontSize: (m.role === 'title' ? 24 : 14) * window.fontScale,
              lineHeight:
                (m.role === 'title' ? 31.92 : 20.02) * window.fontScale,
              letterSpacing: (m.role === 'title' ? 0 : 0.1) * window.fontScale,
              fontWeight:
                m.role === 'title' ? (collect ? '600' : '400') : '500',
              includeFontPadding: false,
            }}
            onTextLayout={e => {
              const lines = e.nativeEvent.lines;
              if (!lines.length) return;
              nativeMeasure(
                `${metricKey}:${m.role}:${m.label}:${m.wrapped ? m.width : 'intrinsic'}`,
                {
                  width: Math.max(...lines.map(l => l.width)),
                  height: Math.max(...lines.map(l => l.y + l.height)),
                },
              );
            }}
          >
            {m.label}
          </NativeText>
        ))}
      </View>
    </Motion.View>
  );
  return route ? surface : <PageOverlay>{surface}</PageOverlay>;
}
export function RuleDialogButton({
  action: a,
  metric: m,
  position: [x, y],
  textDirection,
}: {
  action: RuleDialogAction;
  metric: ReturnType<typeof sourceRuleActionMetrics> & { unwrapped: boolean };
  position: DialogSize;
  textDirection: 'ltr' | 'rtl';
}) {
  const palette = useThemeColors(),
    reduced = useReducedMotion();
  const radius = useSharedValue(a.stateAction ? 28 : m.bodyHeight / 2);
  const shape = useAnimatedStyle(() => ({ borderRadius: radius.value }));
  const [down, setDown] = useState(false),
    [hover, setHover] = useState(false),
    [focus, setFocus] = useState(false);
  useEffect(() => {
    radius.value = withTiming(
      a.stateAction ? (down ? 16 : 28) : m.bodyHeight / 2,
      {
        duration: a.stateAction && !reduced ? 200 : 0,
        easing:
          a.stateAction && !reduced
            ? Easing.bezier(0.4, 0, 0.2, 1)
            : Easing.linear,
        reduceMotion: ReduceMotion.Never,
      },
    );
  }, [a.stateAction, down, m.bodyHeight, radius, reduced]);
  useEffect(() => () => cancelAnimation(radius), [radius]);
  const disabled = Boolean(a.disabled || a.busy),
    text = a.kind === 'text';
  const foreground = disabled
    ? palette.text + '61'
    : (a.foregroundColor ??
      (text
        ? palette.primary
        : a.danger
          ? palette.onError
          : palette.onPrimary));
  const background = text
    ? 'transparent'
    : disabled
      ? palette.text + '1f'
      : (a.backgroundColor ?? (a.danger ? palette.danger : palette.primary));
  const layer = disabled
    ? 'transparent'
    : down || focus
      ? foreground + '1a'
      : hover
        ? foreground + '14'
        : 'transparent';
  return (
    <Pressable
      testID={`rule-dialog-button-${a.label}`}
      accessibilityRole="button"
      accessibilityLabel={a.label}
      accessibilityState={{ disabled, busy: a.busy }}
      disabled={disabled}
      onPress={a.onPress}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: m.width,
        height: m.height,
      }}
    >
      <Motion.View
        testID={`rule-dialog-action-${a.label}`}
        style={[
          {
            position: 'absolute',
            left: m.offset[0],
            top: m.offset[1],
            width: m.bodyWidth,
            height: m.bodyHeight,
            borderRadius: m.bodyHeight / 2,
            backgroundColor: background,
            overflow: 'hidden',
            paddingLeft: textDirection === 'ltr' ? m.padding[0] : m.padding[2],
            paddingRight: textDirection === 'ltr' ? m.padding[2] : m.padding[0],
            paddingTop: m.padding[1],
            paddingBottom: m.padding[3],
            flexDirection: textDirection === 'ltr' ? 'row' : 'row-reverse',
            alignItems: 'center',
            justifyContent: 'center',
            gap: m.gap,
          },
          shape,
        ]}
      >
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: layer }]}
        />
        {a.busy ? (
          <FlutterLoadingIndicator size={20} color={foreground} />
        ) : a.icon ? (
          <AppIcon
            name={a.icon}
            size={a.stateAction ? 20 : 18}
            color={foreground}
          />
        ) : null}
        <FlutterText
          variant="labelLarge"
          intrinsic={m.unwrapped}
          style={{
            // Only the glyph layout gets the host's whole-point reserve. The
            // Source button, padding, tap frame and overflow thresholds stay
            // fractional, and constrained labels retain their exact width.
            width: m.unwrapped ? Math.ceil(m.labelWidth) : m.labelWidth,
            color: foreground,
            textAlign: 'center',
          }}
        >
          {a.label}
        </FlutterText>
      </Motion.View>
    </Pressable>
  );
}

/** A closed Source dialog has no mounted layout, keyboard or Back ownership. */
export function SourceRuleDialog(
  props: Parameters<typeof RuleDialogSurface>[0],
) {
  return props.visible === false ? null : <RuleDialogSurface {...props} />;
}
