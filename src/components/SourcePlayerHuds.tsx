import {
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Animated,
  Easing,
  I18nManager,
  StyleSheet,
  View,
  type ViewProps,
} from 'react-native';
import Svg, { ClipPath, Defs, Path, Rect } from 'react-native-svg';
import { FlutterText } from './FlutterText';
import { AppIcon, type AppIconName } from './AppIcon';
import { SourceThemeContext } from '@/theme/source-theme-context';
import type { ThemePalette } from '@/theme/colors';
import { useThemeColors } from '@/theme/colors';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import {
  sourceAdjustmentHud,
  sourceHudTrack,
  sourceSeekHud,
} from '@/utils/source-player-hud';
const out = Easing.bezier(0.215, 0.61, 0.355, 1),
  back = Easing.bezier(0.175, 0.885, 0.32, 1.275),
  inside = Easing.bezier(0.55, 0.055, 0.675, 0.19);
/** Source keeps the last visible model through the exit animation. First-show
 * progress snaps for one frame, then later changes animate for180ms. */
function useDisplay<T>(visible: boolean, model: T) {
  const previous = useRef(visible),
    display = useRef(model),
    snap = useRef(false),
    [, render] = useState(0);
  if (visible) {
    display.current = model;
    if (!previous.current) snap.current = true;
  }
  previous.current = visible;
  useEffect(() => {
    if (!snap.current) return;
    const id = requestAnimationFrame(() => {
      snap.current = false;
      render(v => v + 1);
    });
    return () => cancelAnimationFrame(id);
  }, [visible]);
  return { model: display.current, snap: snap.current };
}
function useValue(
  target: number,
  duration: number,
  disabled: boolean,
  easing = out,
) {
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(target)).current;
  const previous = useRef({ target, reduced });
  useLayoutEffect(() => {
    const targetChanged = previous.current.target !== target;
    const reducingMotion = reduced && !previous.current.reduced;
    previous.current = { target, reduced };
    if (!disabled && !targetChanged && !reducingMotion) return;
    v.stopAnimation();
    if (disabled) v.setValue(target);
    else
      Animated.timing(v, {
        toValue: target,
        duration: duration * (reduced ? 0.05 : 1),
        easing,
        useNativeDriver: false,
      }).start();
  }, [v, target, duration, disabled, easing, reduced]);
  useEffect(() => () => v.stopAnimation(), [v]);
  return v;
}
function HudSurface({
  visible,
  width,
  radius,
  speed = false,
  disableAnimations = false,
  accent,
  accentRole,
  children,
  testID,
  semantics,
}: {
  visible: boolean;
  width: number;
  radius: number;
  speed?: boolean;
  disableAnimations?: boolean;
  accent?: string;
  accentRole?: keyof ThemePalette;
  children: ReactNode;
  testID: string;
  semantics?: Pick<
    ViewProps,
    'accessibilityRole' | 'accessibilityLabel' | 'accessibilityValue'
  >;
}) {
  const p = useThemeColors(),
    disabled = disableAnimations,
    [height, setHeight] = useState(0),
    duration = speed ? 160 : 200;
  const surfaceColor = useHudColor(
      p.surfaceHighest,
      1,
      duration,
      disabled,
      'surfaceHighest',
    ),
    borderColor = useHudColor(
      p.border,
      speed ? 0.22 : 0.34,
      duration,
      disabled,
      'border',
    ),
    glow = useHudColor(
      accent ?? p.surfaceHighest,
      visible ? 0.24 : 0,
      duration,
      disabled,
      accentRole,
    );
  const opacity = useValue(visible ? 1 : 0, duration, disabled),
    scale = useValue(
      visible ? 1 : speed ? 0.96 : 0.92,
      duration,
      disabled,
      speed ? out : back,
    );
  return (
    <Animated.View
      testID={testID}
      pointerEvents="none"
      accessible={visible && semantics !== undefined}
      {...semantics}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
      onLayout={e => setHeight(e.nativeEvent.layout.height)}
      style={{
        width,
        borderRadius: radius,
        opacity,
        transform: [
          {
            translateY: opacity.interpolate({
              inputRange: [0, 1],
              outputRange: [-(speed ? 0.12 : 0.18) * height, 0],
            }),
          },
          { scale },
        ],
      }}
    >
      <View
        style={{
          backgroundColor: surfaceColor,
          borderRadius: radius,
          borderWidth: 1,
          borderColor,
          boxShadow: speed
            ? [
                {
                  color: 'rgba(0,0,0,0.18)',
                  offsetX: 0,
                  offsetY: 5,
                  blurRadius: 12,
                },
              ]
            : [
                {
                  color: glow,
                  offsetX: 0,
                  offsetY: 0,
                  blurRadius: 32,
                  spreadDistance: 1,
                },
                {
                  color: 'rgba(0,0,0,0.28)',
                  offsetX: 0,
                  offsetY: 12,
                  blurRadius: 24,
                },
              ],
        }}
      >
        {children}
      </View>
    </Animated.View>
  );
}
type SwitchEntry = {
  id: number;
  icon: AppIconName;
  color: string;
  initial: number;
  leaving: boolean;
};
function IconTransition({
  icon,
  size,
  color,
  duration,
  disabled,
}: {
  icon: AppIconName;
  size: number;
  color: string;
  duration: number;
  disabled: boolean;
}) {
  const [entries, setEntries] = useState<SwitchEntry[]>(() => [
      { id: 0, icon, color, initial: 1, leaving: false },
    ]),
    id = useRef(0),
    previousColor = useRef(color);
  const active = entries.find(e => !e.leaving);
  if (active?.icon !== icon) {
    const outgoingColor = previousColor.current;
    const nextId = ++id.current;
    setEntries(old => [
      ...old.map(e =>
        e.leaving ? e : { ...e, color: outgoingColor, leaving: true },
      ),
      {
        id: nextId,
        icon,
        color,
        initial: disabled ? 1 : 0,
        leaving: false,
      },
    ]);
  }
  previousColor.current = color;
  return (
    <View style={{ width: size, height: size }}>
      {entries.map(entry => (
        <SwitchGlyph
          key={entry.id}
          entry={entry}
          size={size}
          color={entry.leaving ? entry.color : color}
          duration={duration}
          disabled={disabled}
          onDismiss={() =>
            setEntries(old => old.filter(e => e.id !== entry.id))
          }
        />
      ))}
    </View>
  );
}
function SwitchGlyph({
  entry,
  size,
  color,
  duration,
  disabled,
  onDismiss,
}: {
  entry: SwitchEntry;
  size: number;
  color: string;
  duration: number;
  disabled: boolean;
  onDismiss: () => void;
}) {
  const raw = useRef(entry.initial),
    animation = useRef(new Animated.Value(entry.initial)).current,
    curve = useRef(back),
    [value, setValue] = useState(entry.initial),
    dismiss = useRef(onDismiss);
  const reduced = useReducedMotion();
  dismiss.current = onDismiss;
  useEffect(() => {
    const id = animation.addListener(e => {
      raw.current = e.value;
      setValue(e.value);
    });
    return () => animation.removeListener(id);
  }, [animation]);
  useEffect(() => {
    animation.stopAnimation();
    if (entry.leaving && raw.current === 1) curve.current = inside;
    if (disabled) {
      animation.setValue(entry.leaving ? 0 : 1);
      if (entry.leaving) dismiss.current();
      return;
    }
    // AnimationController.reverse/forward uses remaining controller distance.
    const remaining = entry.leaving ? raw.current : 1 - raw.current;
    Animated.timing(animation, {
      toValue: entry.leaving ? 0 : 1,
      duration:
        (Math.round(duration * 1000 * remaining) / 1000) * (reduced ? 0.05 : 1),
      easing: Easing.linear,
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished && entry.leaving) dismiss.current();
    });
    return () => animation.stopAnimation();
  }, [animation, entry.leaving, duration, disabled, reduced]);
  const transformed = curve.current(value);
  return (
    <View
      style={{
        position: 'absolute',
        opacity: Math.max(0, Math.min(1, transformed)),
        transform: [{ scale: transformed }],
      }}
    >
      <AppIcon name={entry.icon} color={color} size={size} />
    </View>
  );
}
/** AnimatedContainer's ColorTween retains fractional channels on retarget.
 * RN color strings and shadow rasterization remain platform paint boundaries. */
function useHudColor(
  hex: string,
  alpha: number,
  duration: number,
  disabled: boolean,
  role?: keyof ThemePalette,
) {
  const theme = useContext(SourceThemeContext),
    reduced = useReducedMotion();
  const rgbaValue = (h: string, a: number) => [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
    a,
  ];
  const raw = role && theme?.raw.roles[role as keyof typeof theme.raw.roles];
  const target = raw
      ? [raw[0] * 255, raw[1] * 255, raw[2] * 255, alpha]
      : rgbaValue(hex, alpha),
    current = useRef(target),
    animation = useRef(new Animated.Value(1)).current,
    [frame, setFrame] = useState(target);
  const signature = target.join(','),
    previous = useRef({ signature, reduced }),
    listener = useRef<string | null>(null);
  useLayoutEffect(() => {
    const colorChanged = previous.current.signature !== signature;
    const shorten = reduced && !previous.current.reduced &&
      current.current.join(',') !== signature;
    previous.current = { signature, reduced };
    if (!disabled && !colorChanged && !shorten) return;
    animation.stopAnimation();
    if (listener.current !== null) animation.removeListener(listener.current);
    listener.current = null;
    if (disabled) {
      current.current = target;
      setFrame(target);
      return;
    }
    const begin = current.current,
      end = target;
    const id = animation.addListener(({ value }) => {
      const color = begin.map((v, i) => v * (1 - value) + end[i] * value);
      current.current = color;
      setFrame(color);
    });
    listener.current = id;
    animation.setValue(0);
    Animated.timing(animation, {
      toValue: 1,
      duration: duration * (reduced ? 0.05 : 1),
      easing: out,
      useNativeDriver: false,
    }).start();

    // The canonical channel signature is stable across recreated arrays.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, animation, duration, disabled, reduced]);
  useEffect(
    () => () => {
      animation.stopAnimation();
      if (listener.current !== null) animation.removeListener(listener.current);
    },
    [animation],
  );
  return `rgba(${frame.join(',')})`;
}
function useProgress(target: number, snap: boolean, disabled: boolean) {
  const value = useValue(target, 180, disabled || snap),
    [progress, setProgress] = useState(target);
  useEffect(() => {
    const id = value.addListener(e => setProgress(e.value));
    return () => value.removeListener(id);
  }, [value]);
  return disabled || snap ? target : progress;
}
export function SourcePlayerSpeedHud({
  visible,
  speed,
  disableAnimations = false,
}: {
  visible: boolean;
  speed: number;
  disableAnimations?: boolean;
}) {
  const p = useThemeColors(),
    display = useDisplay(visible, speed).model;
  const disabled = disableAnimations,
    tile = useHudColor(p.inverseSurface, 1, 160, disabled, 'inverseSurface');
  const speedText = `${display.toFixed(1)}x`;
  return (
    <HudSurface
      disableAnimations={disabled}
      testID="source-speed-hud"
      visible={visible}
      width={94}
      radius={18}
      semantics={{ accessibilityRole: 'text', accessibilityLabel: speedText }}
      speed
    >
      <View
        style={{
          paddingVertical: 4,
          paddingHorizontal: 8,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 12,
            backgroundColor: tile,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppIcon name="speed" color={p.inverseOnSurface} size={15} />
        </View>
        <View style={{ width: 6 }} />
        <FlutterText
          variant="labelMedium"
          numberOfLines={1}
          style={{ flex: 1, color: p.text, fontWeight: '700', includeFontPadding: false }}
        >{speedText}</FlutterText>
      </View>
    </HudSurface>
  );
}
export function SourcePlayerSeekHud({
  visible,
  current,
  player,
  duration,
  direction,
  cancelPending,
  disableAnimations = false,
}: {
  visible: boolean;
  current: number;
  player: number;
  duration: number;
  direction: number;
  cancelPending: boolean;
  disableAnimations?: boolean;
}) {
  const p = useThemeColors(),
    disabled = disableAnimations,
    display = useDisplay(visible, {
      current,
      player,
      duration,
      direction,
      cancelPending,
    });
  const m = display.model,
    model = sourceSeekHud(
      m.current,
      m.player,
      m.duration,
      m.direction,
      m.cancelPending,
    ),
    progress = useProgress(model.progress, display.snap, disabled);
  const tile = useHudColor(p.secondary, 1, 200, disabled, 'secondary');
  return (
    <HudSurface
      disableAnimations={disabled}
      testID="source-seek-hud"
      visible={visible}
      width={248}
      radius={30}
      accent={p.secondaryContainer}
      accentRole="secondaryContainer"
      semantics={{
        accessibilityRole: 'text',
        accessibilityLabel: `${model.primary}，${model.secondary}`,
      }}
    >
      <View
        testID="source-seek-hud-content"
        style={{ borderRadius: 29, overflow: 'hidden' }}
      >
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            // The original uses physical Alignment.centerLeft, even in RTL.
            { direction: 'ltr', alignItems: 'flex-start' },
          ]}
        >
          <View
            style={{
              flex: 1,
              width: `${progress * 100}%`,
              backgroundColor: p.secondaryContainer,
            }}
          />
        </View>
        <View
          style={{
            paddingVertical: 8,
            paddingHorizontal: 10,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 20,
              backgroundColor: tile,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <IconTransition
              icon={model.icon as AppIconName}
              color={p.onSecondary}
              size={22}
              duration={200}
              disabled={disabled}
            />
          </View>
          <View style={{ width: 10 }} />
          <View style={{ flex: 1 }}>
            <FlutterText
              variant="labelLarge"
              numberOfLines={1}
              style={{ color: p.text, fontWeight: '600', includeFontPadding: false }}
            >
              {model.primary}
            </FlutterText>
            <View style={{ height: 1 }} />
            <FlutterText
              variant="bodySmall"
              numberOfLines={1}
              style={{ color: p.textSecondary, includeFontPadding: false }}
            >
              {model.secondary}
            </FlutterText>
          </View>
        </View>
      </View>
    </HudSurface>
  );
}
export function SourcePlayerAdjustmentHud({
  visible,
  type,
  value,
  disableAnimations = false,
}: {
  visible: boolean;
  type: 'brightness' | 'volume';
  value: number;
  disableAnimations?: boolean;
}) {
  const p = useThemeColors(),
    disabled = disableAnimations,
    display = useDisplay(visible, { type, value }),
    model = sourceAdjustmentHud(display.model.type, display.model.value),
    progress = useProgress(model.progress, display.snap, disabled),
    brightness = display.model.type === 'brightness';
  const active = brightness ? p.tertiary : p.primary,
    inactive = brightness ? p.tertiaryContainer : p.secondaryContainer;
  const tile = useHudColor(
    active,
    1,
    200,
    disabled,
    brightness ? 'tertiary' : 'primary',
  );
  return (
    <HudSurface
      disableAnimations={disabled}
      testID="source-adjustment-hud"
      visible={visible}
      width={200}
      radius={30}
      accent={brightness ? p.tertiaryContainer : p.primarySoft}
      accentRole={brightness ? 'tertiaryContainer' : 'primarySoft'}
      semantics={{
        accessibilityRole: 'progressbar',
        accessibilityLabel: brightness ? '亮度' : '音量',
        accessibilityValue: {
          min: 0,
          max: 100,
          now: model.percent,
          text: `${model.percent}%`,
        },
      }}
    >
      <View
        style={{
          paddingVertical: 4,
          paddingHorizontal: 8,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 20,
            backgroundColor: tile,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <IconTransition
            icon={model.icon as AppIconName}
            color={brightness ? p.onTertiary : p.onPrimary}
            size={20}
            duration={200}
            disabled={disabled}
          />
        </View>
        <View style={{ width: 8 }} />
        <HudSlider progress={progress} active={active} inactive={inactive} />
      </View>
    </HudSurface>
  );
}
function HudSlider({
  progress,
  active,
  inactive,
}: {
  progress: number;
  active: string;
  inactive: string;
}) {
  const [width, setWidth] = useState(0);
  const id = useId().replace(/:/g, '');
  // The track needs room for the 4 pt thumb before its geometry is valid.
  const g = width >= 4 ? sourceHudTrack(width, 40, progress, I18nManager.isRTL) : null;
  return (
    <View
      testID="source-adjustment-track"
      onLayout={e => setWidth(e.nativeEvent.layout.width)}
      style={{ flex: 1, height: 40 }}
    >
      {g ? (
        <Svg width="100%" height={40}>
          <Defs>
            <ClipPath id={id + 'left'}>
              <Rect
                x={g.left}
                y={g.top}
                width={Math.max(0, g.leftEnd - g.left)}
                height={32}
              />
            </ClipPath>
            <ClipPath id={id + 'right'}>
              <Rect
                x={g.rightStart}
                y={g.top}
                width={Math.max(0, g.right - g.rightStart)}
                height={32}
              />
            </ClipPath>
          </Defs>
          {g.leftEnd > g.left ? (
            <Path
              d={segment(
                g.left,
                g.top,
                Math.max(14, g.leftEnd - g.left),
                32,
                12,
                2,
              )}
              clipPath={`url(#${id}left)`}
              fill={g.rtl ? inactive : active}
            />
          ) : null}
          {g.right > g.rightStart ? (
            <Path
              d={segment(
                g.right - Math.max(14, g.right - g.rightStart),
                g.top,
                Math.max(14, g.right - g.rightStart),
                32,
                2,
                12,
              )}
              clipPath={`url(#${id}right)`}
              fill={g.rtl ? active : inactive}
            />
          ) : null}
          <Rect
            x={g.thumb - 2}
            y={0}
            width={4}
            height={40}
            rx={2}
            fill={active}
          />
        </Svg>
      ) : null}
    </View>
  );
}
function segment(
  x: number,
  y: number,
  w: number,
  h: number,
  a: number,
  b: number,
) {
  return `M${x + a},${y}H${x + w - b}A${b},${b} 0 0 1 ${x + w},${y + b}V${y + h - b}A${b},${b} 0 0 1 ${x + w - b},${y + h}H${x + a}A${a},${a} 0 0 1 ${x},${y + h - a}V${y + a}A${a},${a} 0 0 1 ${x + a},${y}Z`;
}
