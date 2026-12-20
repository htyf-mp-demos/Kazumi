import { AppText } from '@/components/AppText';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import {
  SourceDanmakuComposer,
  type SourceComposerPlayback,
} from '@/services/source-danmaku-composer';
import { sourceTimedShutdown } from '@/services/source-timed-shutdown';
import { showSourceMessage } from '@/services/source-toast';
import { log } from '@/services/logger';
import {
  SourceDanmakuComposerField,
  type SourceComposerFieldHandle,
} from './SourceDanmakuComposerField';
import {
  SourcePlayerPanelSlide,
  useSourcePlayerPanelMotion,
} from './SourcePlayerPanelSlide';
import { SourcePlayPauseIcon } from './SourcePlayPauseIcon';
import { FlutterCircularProgress } from './FlutterCircularProgress';
import { showSourcePlayerSkipDialog } from './SourcePlayerSkipDialog';
import {
  sourceSkipTargetSeconds,
  sourcePlayerTimePlacement,
  type SourceSkipSeconds,
} from '@/utils/source-player-panel';
import { sourceRuleDoubleText } from '@/collector/parse/source-rule-values';
import {
  sourceIconButtonInkPosition,
  sourceStandardIconButtonState,
} from '@/utils/source-icon-button';
import { useSourceInkRipple } from './SourceInkRipple';
import { useSourceTooltip } from './SourceTooltip';
import { useAnimatedRef } from 'react-native-reanimated';
import { sourceRuleActionPadding } from '@/utils/source-rule-dialog';
import { sourcePlayerDuration } from '@/utils/source-player-hud';
import { collectIcons, collectLabels } from '@/components/CollectButton';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  AppState,
  Keyboard,
  type GestureResponderEvent,
  type PointerEvent,
  Image,
  Platform,
  Text,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, {
  Defs,
  LinearGradient,
  Rect,
  Line,
  Circle,
  Stop,
  SvgXml,
} from 'react-native-svg';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { FlutterLabel } from '@/components/FlutterLabel';
import { FlutterText } from '@/components/FlutterText';
import { CapsuleRow, type PortraitEdge } from '@/components/CapsuleRow';
import { playerAssets } from '@/content/player-assets';
import { useSettingsStore } from '@/stores/settings-store';
import { colors, useThemeColors } from '@/theme/colors';
import { PlayerMoreMenu } from '@/components/PlayerMoreMenu';
import type {
  PlayerMenuDestination,
  PlayerMenuKind,
  SourceAspectMode,
} from '@/utils/source-player-menu';
import { MaterialMenu } from '@/components/MaterialMenu';
import { PageOverlay } from '@/components/PageOverlay';
import type { MenuAnchor } from '@/components/RuleCard';
import type { CollectTypeValue } from '@/types/bangumi';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const timeLabel = (seconds: number) => sourcePlayerDuration(seconds * 1000);
const HudTooltipVisibility = createContext(true);

export function PlayerIconButton({
  label,
  icon,
  children,
  onPress,
  onLongPress,
  disabled,
  showTooltip = true,
}: {
  label: string;
  icon?: AppIconName;
  children?: ReactNode;
  onPress: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  showTooltip?: boolean;
}) {
  return (
    <PlayerHudButton label={label} onPress={onPress} onLongPress={onLongPress}
      disabled={disabled} tooltipLabel={showTooltip ? label : undefined}>
      {children ?? (icon ? <AppIcon name={icon} size={24} color="#fff" /> : null)}
    </PlayerHudButton>
  );
}

function PlayerHudButton({
  label,
  children,
  onPress,
  onLongPress,
  text = false,
  disabled = false,
  tooltipLabel,
}: {
  label: string;
  children: ReactNode;
  onPress: () => void;
  onLongPress?: () => void;
  text?: boolean;
  disabled?: boolean;
  tooltipLabel?: string;
}) {
  const palette = useThemeColors();
  const button = useAnimatedRef<View>();
  const tooltipVisible = useContext(HudTooltipVisibility);
  const tooltip = useSourceTooltip(tooltipVisible ? tooltipLabel ?? '' : '', button, true);
  const touchTooltip = Boolean(tooltipVisible && tooltipLabel && !tooltip.mouseMode && !onLongPress);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const { tapSize, materialSize, rgb } = sourceStandardIconButtonState(
    { selected: text },
    palette,
  );
  const { fontScale } = useWindowDimensions();
  const [horizontal, vertical] = sourceRuleActionPadding('text', false, fontScale);
  const bodyHeight = text ? Math.max(materialSize, 20 * fontScale + vertical * 2) : materialSize;
  const controlHeight = Math.max(tapSize, bodyHeight);
  const bounds = useRef({
    x: text ? 0 : (tapSize - materialSize) / 2,
    y: (controlHeight - bodyHeight) / 2,
    width: text ? 64 : materialSize,
    height: bodyHeight,
  });
  const ink = useSourceInkRipple();
  const inkActive = useRef(false);
  const cancelTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearCancel = () => {
    if (cancelTimer.current !== null) clearTimeout(cancelTimer.current);
    cancelTimer.current = null;
  };
  useEffect(() => clearCancel, []);
  const cancel = () => {
    clearCancel();
    if (!inkActive.current) return;
    inkActive.current = false;
    ink.cancel();
  };
  const begin = (event: GestureResponderEvent) => {
    if (disabled) return;
    cancel();
    const { locationX, locationY } = event.nativeEvent;
    const point = sourceIconButtonInkPosition([locationX, locationY], bounds.current);
    if (!point) return;
    const { width, height } = bounds.current;
    ink.begin(point, [width, height], rgb);
    inkActive.current = true;
  };
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;
  const confirm = (action: () => void) => {
    if (disabledRef.current) return;
    clearCancel();
    if (!inkActive.current) {
      const { width, height } = bounds.current;
      ink.begin([width / 2, height / 2], [width, height], rgb);
    }
    inkActive.current = false;
    ink.confirm();
    action();
  };
  return (
    <Pressable
      ref={button}
      collapsable={false}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      focusable={!disabled}
      disabled={disabled && !tooltipLabel}
      onPress={() => { if (tooltip.allowPress()) confirm(onPress); }}
      onLongPress={onLongPress
        ? () => { tooltip.cancel(); confirm(onLongPress); }
        : touchTooltip ? () => { if (tooltip.longPress()) cancel(); } : undefined}
      onTouchStart={event => tooltip.pointerDown(event.nativeEvent.identifier)}
      onTouchEnd={event => tooltip.release(event.nativeEvent.identifier)}
      onPointerDown={event => tooltip.pointerDown(event.nativeEvent.pointerId, event.nativeEvent.pointerType)}
      onPointerUp={event => tooltip.release(event.nativeEvent.pointerId)}
      onPressIn={begin}
      onPressOut={() => {
        clearCancel();
        // Pressability dispatches press-out before a successful onPress.
        cancelTimer.current = setTimeout(cancel, 0);
      }}
      onTouchCancel={() => { tooltip.cancel(); cancel(); }}
      onPointerCancel={() => { tooltip.cancel(); cancel(); }}
      unstable_pressDelay={touchTooltip ? 100 : 0}
      delayLongPress={touchTooltip ? 400 : 500}
      onHoverIn={() => { setHovered(true); tooltip.enter(); }}
      onHoverOut={() => { setHovered(false); tooltip.exit(); }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{
        width: text ? undefined : tapSize,
        height: controlHeight,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {({ pressed }) => {
        const { overlay } = sourceStandardIconButtonState(
          { pressed, hovered, focused, selected: text, disabled },
          palette,
        );
        return (
          <>
            {tooltip.anchorProbe}
            <View
              testID={text ? "player-text-material" : "player-icon-material"}
              onLayout={event => {
                const layout = event.nativeEvent.layout;
                bounds.current = layout;
                ink.resize([layout.width, layout.height]);
              }}
              pointerEvents="none"
              style={{
                width: text ? undefined : materialSize,
                minWidth: text ? 64 : undefined,
                paddingHorizontal: text ? horizontal : undefined,
                height: bodyHeight,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: overlay,
                borderRadius: bodyHeight / 2,
              }}
            >
              <View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  { borderRadius: bodyHeight / 2, overflow: 'hidden' },
                ]}
              >
                {ink.layer}
              </View>
              {children}
            </View>
          </>
        );
      }}
    </Pressable>
  );
}

function Scrim({ bottom = false }: { bottom?: boolean }) {
  return (
    <Svg width="100%" height="100%">
      <Defs>
        <LinearGradient id="scrim" x1="0" y1="0" x2="0" y2="1">
          <Stop
            offset="0"
            stopColor="#000"
            stopOpacity={bottom ? 0 : 115 / 255}
          />
          <Stop
            offset="1"
            stopColor="#000"
            stopOpacity={bottom ? 115 / 255 : 0}
          />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#scrim)" />
    </Svg>
  );
}

type SeekInteractions = {
  onSeekStart?: () => number;
  onSeekUpdate?: (seconds: number, token: number) => void;
  onSeekEnd?: (cancelled: boolean, token: number) => void;
};
/** Source PlayerProgressBar: 5pt track, 8pt thumb, 18pt drag glow, 5% semantics. */
function progressTime(duration: number, fraction: number) {
  return Math.round(Math.trunc(duration * 1000) * fraction) / 1000;
}

function progressFraction(seconds: number, duration: number) {
  const totalMs = Math.trunc(duration * 1000);
  return totalMs > 0 ? Math.max(0, Math.min(1, Math.trunc(seconds * 1000) / totalMs)) : 0;
}

// Tabular digits share a width until the hour field or font scale changes.
// Scope native layout callbacks to that format so a retired view cannot move a new preview.
function ProgressPreview({ label, width, barHeight, anchor }: {
  label: string;
  width: number;
  barHeight: number;
  anchor: number;
}) {
  const [tooltipWidth, setTooltipWidth] = useState(0);
  return (
    <View
      testID="source-player-progress-preview"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={event => setTooltipWidth(event.nativeEvent.layout.width)}
      style={{
        position: 'absolute',
        bottom: barHeight + 8,
        start: 0,
        maxWidth: width,
        transform: [{
          translateX: Math.max(0, Math.min(
            width - tooltipWidth,
            anchor - tooltipWidth / 2,
          )),
        }],
        backgroundColor: 'rgba(0,0,0,0.85)',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 6,
        opacity: tooltipWidth > 0 ? 1 : 0,
      }}
    >
      <AppText
        numberOfLines={1}
        style={{ writingDirection: 'ltr', color: '#fff', fontSize: 12, fontVariant: ['tabular-nums'] }}
      >
        {label}
      </AppText>
    </View>
  );
}

function PlayerProgress({
  visible,
  canTouch,
  isCurrent,
  time,
  buffered,
  duration,
  onSeek,
  onDraggingChange,
  onSeekStart,
  onSeekUpdate,
  onSeekEnd,
  sideLabels = false,
}: SeekInteractions & {
  visible: boolean;
  canTouch: () => boolean;
  isCurrent: () => boolean;
  sideLabels?: boolean;
  time: number;
  buffered: number;
  duration: number;
  onSeek: (seconds: number) => void;
  onDraggingChange: (dragging: boolean) => void;
}) {
  const [width, setWidth] = useState(0),
    [preview, setPreview] = useState<number | null>(null),
    [labelSize, setLabelSize] = useState({ width: 0, height: 0 });
  const [hover, setHover] = useState<number | null>(null);
  const [mouseDown, setMouseDown] = useState(false);
  const { fontScale } = useWindowDimensions();
  useLayoutEffect(() => {
    if (visible) return;
    setHover(null);
    setMouseDown(false);
  }, [visible]);
  const inset = sideLabels ? labelSize.width + 13 : 0,
    trackLength = width - 2 * inset - 5;
  const drag = useMemo(
    () => ({
      position: null as number | null,
      alive: true,
      token: -1,
      finish: undefined as SeekInteractions['onSeekEnd'],
    }),
    [],
  );
  const latest = useRef({
    isCurrent,
    canTouch,
    visible,
    width,
    inset,
    time,
    duration,
    onSeek,
    onSeekStart,
    onSeekUpdate,
    onSeekEnd,
  });
  latest.current = {
    isCurrent,
    canTouch,
    visible,
    width,
    inset,
    time,
    duration,
    onSeek,
    onSeekStart,
    onSeekUpdate,
    onSeekEnd,
  };
  const canInteract = () => latest.current.visible && latest.current.isCurrent();
  useLayoutEffect(() => {
    drag.alive = true;
    return () => {
      drag.alive = false;
      if (drag.position !== null) {
        drag.position = null;
        const finish = drag.finish,
          token = drag.token;
        void Promise.resolve().then(() => finish?.(true, token));
        onDraggingChange(false);
      }
    };
  }, [drag, onDraggingChange]);
  const fraction = (x: number) => {
    const { inset: edge, width: measuredWidth } = latest.current;
    const length = measuredWidth - 2 * edge - 5;
    return length > 0 ? Math.max(0, Math.min(1, (x - edge - 2.5) / length)) : 0;
  };
  const pan = useMemo(
    () => {
      const canDrag = () => {
        const { duration, width, inset, isCurrent, canTouch } = latest.current;
        return (
          isCurrent() &&
          (drag.position !== null || canTouch()) &&
          duration > 0 &&
          width > 2 * inset + 5
        );
      };
      const endDrag = (cancelled: boolean) => {
        if (!drag.alive) return;
        if (drag.position !== null) {
          const canCommit = !cancelled && canDrag();
          if (drag.finish) drag.finish(!canCommit, drag.token);
          else if (canCommit) onSeek(progressTime(latest.current.duration, drag.position));
        }
        drag.position = null;
        setPreview(null);
        setMouseDown(false);
        onDraggingChange(false);
      };
      const canStartDrag = () => drag.alive && drag.position === null && canDrag();
      const responder = PanResponder.create({
        onStartShouldSetPanResponder: canStartDrag,
        onPanResponderGrant: event => {
          if (!canStartDrag()) return;
          onDraggingChange(true);
          setHover(null);
          drag.position = fraction(event.nativeEvent.locationX);
          drag.token = latest.current.onSeekStart?.() ?? -1;
          drag.finish = latest.current.onSeekEnd;
          latest.current.onSeekUpdate?.(
            progressTime(latest.current.duration, drag.position),
            drag.token,
          );
          setPreview(drag.position);
        },
        onPanResponderMove: event => {
          if (!drag.alive || drag.position === null) return;
          if (!canDrag()) {
            endDrag(true);
            return;
          }
          drag.position = fraction(event.nativeEvent.locationX);
          latest.current.onSeekUpdate?.(
            progressTime(latest.current.duration, drag.position),
            drag.token,
          );
          setPreview(drag.position);
        },
        onPanResponderRelease: () => endDrag(false),
        onPanResponderTerminate: () => endDrag(true),
      });
      return {
        panHandlers: responder.panHandlers,
        cancelDrag: () => {
          endDrag(true);
          setHover(null);
        },
      };
    },
    [onSeek, onDraggingChange, drag],
  );
  const seekable = duration > 0 && trackLength > 0;
  useLayoutEffect(() => {
    // The track can disappear briefly during rotation, then recover before release.
    if (!seekable && drag.position !== null) pan.cancelDrag();
  }, [seekable, drag, pan]);
  useLayoutEffect(() => {
    // A hover fraction belongs to the previous pointer coordinate space.
    setHover(null);
  }, [width, inset, seekable]);
  useLayoutEffect(() => {
    const interrupt = () => {
      if (drag.position !== null) pan.cancelDrag();
      else {
        setHover(null);
        setMouseDown(false);
      }
    };
    const unsubscribe = sourceDialogRoutes.subscribeToOpen(interrupt);
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') interrupt();
    });
    return () => {
      unsubscribe();
      subscription.remove();
    };
  }, [drag, pan]);
  const value = preview ?? progressFraction(time, duration),
    center = inset + 2.5 + value * trackLength,
    barHeight = Math.max(16, sideLabels ? labelSize.height : 0),
    centerY = barHeight / 2;
  const hoverAt = ({ nativeEvent }: PointerEvent) => {
    if (!canInteract() || nativeEvent.pointerType !== 'mouse' || drag.position !== null) return;
    const x = nativeEvent.offsetX;
    setHover(duration > 0 && trackLength > 0 && x >= inset && x <= width - inset
      ? fraction(x)
      : null);
  };
  const tooltipFraction = preview === null ? hover : mouseDown ? preview : null;
  const tooltipLabel = tooltipFraction === null ? '' : timeLabel(progressTime(duration, tooltipFraction));
  return (
    <View
      {...pan.panHandlers}
      onPointerEnter={hoverAt}
      onPointerMove={hoverAt}
      onPointerLeave={() => setHover(null)}
      onPointerDown={({ nativeEvent }) => {
        if (canInteract()) setMouseDown(nativeEvent.pointerType === 'mouse');
      }}
      onPointerUp={() => setMouseDown(false)}
      onPointerCancel={pan.cancelDrag}
      onTouchCancel={pan.cancelDrag}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="播放进度"
      accessibilityValue={{
        min: 0,
        max: 100,
        now: Math.round(value * 100),
        text: `${Math.round(value * 100)}%`,
      }}
      accessibilityActions={
        duration > 0
          ? [
              { name: 'increment', label: '快进' },
              { name: 'decrement', label: '快退' },
            ]
          : []
      }
      onAccessibilityAction={event => {
        const { actionName } = event.nativeEvent;
        const current = latest.current;
        if (
          !drag.alive || !canInteract() || !(current.duration > 0) ||
          (actionName !== 'increment' && actionName !== 'decrement')
        ) return;
        const step = actionName === 'increment' ? 0.05 : -0.05;
        const position = drag.position ?? progressFraction(current.time, current.duration);
        const target = Math.max(0, Math.min(1, position + step));
        current.onSeek(progressTime(current.duration, target));
      }}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      style={{ flex: 1, height: barHeight, direction: 'ltr', justifyContent: 'center' }}
    >
      <Svg width="100%" height={barHeight} pointerEvents="none">
        {trackLength > 0 ? (
          <>
            <Line
              x1={inset + 2.5}
              y1={centerY}
              x2={width - inset - 2.5}
              y2={centerY}
              stroke={colors.primary}
              strokeOpacity={0.24}
              strokeWidth={5}
              strokeLinecap="round"
            />
            <Line
              x1={inset + 2.5}
              y1={centerY}
              x2={
                inset +
                2.5 +
                progressFraction(buffered, duration) * trackLength
              }
              y2={centerY}
              stroke={colors.primary}
              strokeOpacity={0.24}
              strokeWidth={5}
              strokeLinecap="round"
            />
            <Line
              x1={inset + 2.5}
              y1={centerY}
              x2={center}
              y2={centerY}
              stroke={colors.primary}
              strokeWidth={5}
              strokeLinecap="round"
            />
            {preview !== null ? (
              <Circle
                cx={center}
                cy={centerY}
                r={18}
                fill={colors.primary}
                fillOpacity={80 / 255}
              />
            ) : null}
            <Circle cx={center} cy={centerY} r={8} fill={colors.primary} />
          </>
        ) : null}
      </Svg>
      {visible && tooltipFraction !== null && duration > 0 && trackLength > 0 ? (
        <ProgressPreview
          key={`${fontScale}-${tooltipLabel.length}`}
          label={tooltipLabel}
          width={width}
          barHeight={barHeight}
          anchor={inset + 2.5 + tooltipFraction * trackLength}
        />
      ) : null}
      {sideLabels ? (
        <>
          <AppText
            pointerEvents="none"
            style={{
              position: 'absolute',
              start: 0,
              writingDirection: 'ltr',
              fontSize: 12,
              color: '#fff',
              fontVariant: ['tabular-nums'],
              includeFontPadding: false,
            }}
          >
            {timeLabel(preview === null ? time : progressTime(duration, preview))}
          </AppText>
          <AppText
            testID="source-player-side-time-total"
            pointerEvents="none"
            numberOfLines={1}
            onTextLayout={event => {
              const line = event.nativeEvent.lines[0];
              if (line)
                setLabelSize(old =>
                  old.width === line.width && old.height === line.height
                    ? old
                    : { width: line.width, height: line.height },
                );
            }}
            style={{
              position: 'absolute',
              end: 0,
              writingDirection: 'ltr',
              fontSize: 12,
              color: '#fff',
              fontVariant: ['tabular-nums'],
              includeFontPadding: false,
            }}
          >
            {timeLabel(duration)}
          </AppText>
        </>
      ) : null}
    </View>
  );
}

// Flutter gives each MouseRegion a separate hold. A delayed leave from a
// removed region must not release its replacement after a fullscreen change.
function usePanelHover(enabled: boolean, fullscreen: boolean) {
  const region = useMemo(() => ({ enabled, fullscreen }), [enabled, fullscreen]);
  const live = useRef(region);
  useLayoutEffect(() => {
    live.current = region;
  }, [region]);
  const [hover, setHover] = useState<{
    region: typeof region;
    id: number;
  } | null>(null);
  const leave = ({ nativeEvent }: PointerEvent) => {
    const id = nativeEvent.pointerId;
    setHover(old => old?.region === region && old.id === id ? null : old);
  };
  return {
    held: enabled && hover?.region === region,
    events: {
      onPointerEnter: ({ nativeEvent }: PointerEvent) => {
        if (enabled && live.current === region && nativeEvent.pointerType === 'mouse')
          setHover({ region, id: nativeEvent.pointerId });
      },
      onPointerLeave: leave,
      onPointerCancel: leave,
    },
  };
}

/** Mobile PlayerItemPanel geometry and 300ms easeInOut slide transitions. */
export function PlayerVideoControls({
  visible,
  hud,
  time,
  duration,
  buffered,
  paused,
  title = '',
  fullscreen,
  danmakuEnabled,
  danmakuLoading = false,
  collectType = 0,
  onSeek,
  onPlayPause,
  onBack,
  onNext,
  onFullscreen,
  onTools,
  onToggleDanmaku,
  onCollect,
  onMenuVisibleChange,
  aspectMode = 1,
  rate = 1,
  onAspectChange,
  onRateChange,
  onMoreAction,
  onTimerExpired,
  isCurrent = () => true,
  viewportWidth,
  isTimerOwnerCurrent = isCurrent,
  onSeekStart,
  onSeekUpdate,
  onSeekEnd,
  disableAnimations,
  composerPlayback,
  registerComposerPointer,
  locked = false,
  fillsWindow = Boolean(fullscreen),
  playerOrigin,
  portraitEdge,
  isPip = false,
  onPictureInPicture,
  skipSeconds,
  onSkipForward,
  onSkipSecondsChange,
  onCapture,
  onToggleLock,
  onToggleSidePanel,
}: SeekInteractions & {
  disableAnimations?: boolean;
  composerPlayback?: SourceComposerPlayback;
  registerComposerPointer?: (
    handler: (event: GestureResponderEvent) => boolean,
  ) => () => void;
  locked?: boolean;
  fillsWindow?: boolean;
  portraitEdge?: { current: PortraitEdge | null };
  playerOrigin?: { x: number; y: number };
  isPip?: boolean;
  onPictureInPicture?: () => void;
  skipSeconds?: SourceSkipSeconds;
  onSkipForward?: () => void;
  onSkipSecondsChange?: (value: SourceSkipSeconds) => void;
  onCapture?: () => void;
  onToggleLock?: () => void;
  onToggleSidePanel?: () => void;
  visible: boolean;
  hud?: React.ReactNode;
  time: number;
  duration: number;
  buffered: number;
  paused: boolean;
  title?: string;
  fullscreen?: boolean;
  danmakuEnabled?: boolean;
  danmakuLoading?: boolean;
  collectType?: CollectTypeValue;
  onSeek: (seconds: number) => void;
  onPlayPause: () => void;
  onBack?: () => void;
  onNext?: () => void;
  onFullscreen?: () => void;
  onTools?: () => void;
  onToggleDanmaku?: () => void;
  onCollect?: (value: CollectTypeValue) => void;
  onMenuVisibleChange?: (open: boolean) => void;
  aspectMode?: SourceAspectMode;
  rate?: number;
  onAspectChange?: (mode: SourceAspectMode) => void;
  onRateChange?: (rate: number) => void;
  onMoreAction?: (action: PlayerMenuDestination) => void;
  onTimerExpired?: () => void;
  isCurrent?: () => boolean;
  viewportWidth?: number;
  isTimerOwnerCurrent?: () => boolean;
}) {
  useThemeColors();
  const settings = useSettingsStore(state => state.settings);
  const { width, height, fontScale } = useWindowDimensions();
  const safe = useSafeAreaInsets();
  const { x: playerX, y: playerY } = playerOrigin ?? {};
  const [draft, setDraft] = useState(''),
    [editorFocused, setEditorFocused] = useState(false),
    composerField = useRef<SourceComposerFieldHandle>(null),
    liveComposer = useRef(composerPlayback);
  liveComposer.current = composerPlayback;

  const collectButton = useRef<View>(null),
    [collectMenu, setCollectMenu] = useState<MenuAnchor | null>(null);
  const currentCollectMenu = useRef(collectMenu);
  currentCollectMenu.current = collectMenu;
  const [dragging, setDragging] = useState(false);
  const [releasedHolds, setReleasedHolds] = useState({ dragging: false, focused: false });
  const changeDragging = useCallback((value: boolean) => {
    setDragging(value);
    if (!value)
      setReleasedHolds(previous => previous.dragging ? { ...previous, dragging: false } : previous);
  }, []);
  const changeEditorFocused = useCallback((value: boolean) => {
    setEditorFocused(value);
    if (!value)
      setReleasedHolds(previous => previous.focused ? { ...previous, focused: false } : previous);
  }, []);
  const holdInputs = useRef({ dragging, focused: editorFocused });
  holdInputs.current = { dragging, focused: editorFocused };
  const previousFullscreen = useRef(Boolean(fullscreen));
  useLayoutEffect(() => {
    const current = Boolean(fullscreen);
    if (previousFullscreen.current === current) return;
    previousFullscreen.current = current;
    // Flutter releases existing holds silently on a fullscreen transition.
    // A later blur/release followed by a new interaction acquires a new hold.
    setReleasedHolds(holdInputs.current);
  }, [fullscreen]);
  const [playerMenu, setPlayerMenu] = useState<{
    kind: PlayerMenuKind;
    anchor: MenuAnchor;
  } | null>(null);
  const currentPlayerMenu = useRef(playerMenu);
  currentPlayerMenu.current = playerMenu;
  const menuRefs = useRef(new Map<PlayerMenuKind, View>()),
    measurement = useRef(0),
    mounted = useRef(true),
    owner = useRef(isCurrent),
    controlsVisible = useRef(visible);
  owner.current = isCurrent;
  controlsVisible.current = visible;
  const isCollectMenuCurrent = () =>
    mounted.current && owner.current() && currentCollectMenu.current === collectMenu;
  const isPlayerMenuCurrent = () =>
    mounted.current && owner.current() && currentPlayerMenu.current === playerMenu;
  // The native video surface can report its landscape width for one more
  // layout pass after the page has restored the inline portrait slot.
  const widthLimit = playerOrigin ? Math.min(width, height) : width;
  const compact = Math.min(viewportWidth ?? width, widthLimit) < 600 * fontScale;
  const hasRightControls = (!compact && fillsWindow) || Boolean(locked);
  const topHover = usePanelHover(visible && !locked, Boolean(fullscreen));
  const bottomHover = usePanelHover(visible && !locked, Boolean(fullscreen));
  const rightHover = usePanelHover(visible && hasRightControls, Boolean(fullscreen));
  const held = topHover.held || bottomHover.held || rightHover.held || (
    !locked &&
    (collectMenu !== null ||
      (dragging && !releasedHolds.dragging) ||
      playerMenu !== null ||
      (editorFocused && !releasedHolds.focused)));
  const currentSkip = skipSeconds ?? settings.buttonSkipTime;
  const skipControl = useRef({ time, currentSkip, onSeek, onSkipForward, onSkipSecondsChange });
  skipControl.current = { time, currentSkip, onSeek, onSkipForward, onSkipSecondsChange };
  const composer = useMemo(
    () =>
      new SourceDanmakuComposer({
        isCurrent: () => mounted.current && owner.current(),
        expiryTicks: () => sourceTimedShutdown.getSnapshot().ticks,
        hasSession: () => liveComposer.current?.hasSession() ?? false,
        playing: () => liveComposer.current?.playing() ?? false,
        pauseOnEdit: () =>
          useSettingsStore.getState().settings.pauseOnDanmakuEdit,
        lifecycleResumed: () =>
          AppState.currentState === null || AppState.currentState === 'active',
        routeCurrent: () =>
          liveComposer.current?.routeCurrent() ?? !sourceDialogRoutes.current,
        pause: () => liveComposer.current?.pause(),
        play: () => liveComposer.current?.play(),
        unfocus: () => {
          composerField.current?.blur();
          if (mounted.current) changeEditorFocused(false);
        },
        // TODO(htyf-native): physical keyboard shortcut FocusNode handoff requires
        // host focus acceptance; dismiss IME without faking a focused scope. See docs/htyf-migration-gaps.md.
        focusKeyboard: () => Keyboard.dismiss(),
        chooseDestination: async () => {
          const { showDanmakuDestinationSheet } =
            require('./DanmakuDestinationSheet') as typeof import('./DanmakuDestinationSheet');
          return (await showDanmakuDestinationSheet()) ?? null;
        },
        hasData: () => liveComposer.current?.hasData() ?? false,
        room: () => liveComposer.current?.room() ?? '',
        username: () => liveComposer.current?.username(),
        addCanvas: content => liveComposer.current?.addCanvas(content),
        sendChat: message => liveComposer.current?.sendChat(message),
        clearText: () => setDraft(''),
        toast: showSourceMessage,
        now: () => Date.now(),
        reportAsyncError: error =>
          log(`PlayerController: chat failed: ${String(error)}`, 'error'),
      }),
    [changeEditorFocused],
  );
  useLayoutEffect(() => () => composer.dispose(), [composer]);
  useLayoutEffect(
    () =>
      registerComposerPointer?.(event => {
        if (
          !mounted.current ||
          !owner.current() ||
          !composer.hasFocus ||
          composerField.current?.contains(event)
        )
          return false;
        return composer.outsideTap();
      }),
    [composer, registerComposerPointer],
  );
  const submitDanmaku = (message: string) => {
    void composer
      .submit(message)
      .catch(error =>
        log(
          `PlayerController: danmaku submit failed: ${String(error)}`,
          'error',
        ),
      );
  };

  useLayoutEffect(() => {
    onMenuVisibleChange?.(held);
  }, [held, onMenuVisibleChange]);
  const visibilityListener = useRef(onMenuVisibleChange);
  visibilityListener.current = onMenuVisibleChange;
  useLayoutEffect(() => {
    mounted.current = true;
    const retireMenus = () => {
      // Native anchors may resolve after a dialog or a background/foreground cycle.
      measurement.current++;
      currentCollectMenu.current = null;
      currentPlayerMenu.current = null;
      setCollectMenu(null);
      setPlayerMenu(null);
    };
    const unsubscribe = sourceDialogRoutes.subscribeToOpen(retireMenus);
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') retireMenus();
    });
    return () => {
      mounted.current = false;
      subscription.remove();
      unsubscribe();
      visibilityListener.current?.(false);
    };
  }, []);
  useLayoutEffect(() => {
    measurement.current++;
    setCollectMenu(null);
    setPlayerMenu(null);
  }, [
    width, height, fontScale, viewportWidth, fullscreen, fillsWindow, locked, visible,
    playerX, playerY, safe.top, safe.right, safe.bottom, safe.left,
  ]);
  const disabled = disableAnimations ?? settings.playerDisableAnimations;
  const { progress, revision: controlsRevision } = useSourcePlayerPanelMotion(
    visible,
    disabled,
  );
  // Flutter's SlideTransition moves the hit target with the painted control.
  const canPressControls = () =>
    mounted.current && owner.current() &&
    (controlsVisible.current || (!disabled && progress.value > 0));
  const closePlayerMenu = () => {
    measurement.current++;
    setPlayerMenu(null);
  };
  const togglePlayerMenu = (kind: PlayerMenuKind) => {
    if (!canPressControls()) return;
    const request = ++measurement.current;
    if (playerMenu?.kind === kind) {
      setPlayerMenu(null);
      return;
    }
    setCollectMenu(null);
    const dialogs = sourceDialogRoutes.getSnapshot();
    menuRefs.current.get(kind)?.measureInWindow((x, y, buttonWidth, height) => {
      if (
        mounted.current &&
        request === measurement.current &&
        dialogs === sourceDialogRoutes.getSnapshot() &&
        owner.current() &&
        buttonWidth > 0 &&
        height > 0
      )
        setPlayerMenu({ kind, anchor: { x, y, width: buttonWidth, height } });
    });
  };
  const anchorRef = (kind: PlayerMenuKind) => (node: View | null) => {
    if (node) menuRefs.current.set(kind, node);
    else menuRefs.current.delete(kind);
  };
  const editorMounted =
    !compact && !locked && Boolean(danmakuEnabled) && (!disabled || visible);
  useLayoutEffect(() => {
    if (!editorMounted && composer.hasFocus) {
      composer.focusChanged(false);
      changeEditorFocused(false);
    }
  }, [editorMounted, composer, changeEditorFocused]);

  const timePlacement = sourcePlayerTimePlacement(width, height);
  const label = `${compact ? '    ' : ''}${timeLabel(time)} / ${timeLabel(duration)}`;
  const videoTime = (
    <FlutterLabel
      variant="bodyMedium"
      style={{
        color: '#fff',
        fontSize: 12,
        lineHeight: 17.16,
        fontVariant: ['tabular-nums'],
      }}
    >
      {label}
    </FlutterLabel>
  );
  const compactDanmakuLoading = compact && danmakuLoading;
  const danmakuToggle = (
    <PlayerIconButton
      label={compactDanmakuLoading ? '弹幕加载中...' : danmakuEnabled ? '关闭弹幕' : '打开弹幕'}
      disabled={compactDanmakuLoading}
      onPress={() => onToggleDanmaku?.()}
    >
      {compactDanmakuLoading ? (
        <FlutterCircularProgress />
      ) : (
        <SvgXml
          xml={
            danmakuEnabled
              ? playerAssets.danmakuOn.replace(/00AEEC/g, colors.primary.slice(1))
              : playerAssets.danmakuOff
          }
          width={24}
          height={24}
        />
      )}
    </PlayerIconButton>
  );
  const pause = (
    <PlayerIconButton
      label={paused ? '播放' : '暂停'}
      onPress={() => {
        if (canPressControls()) onPlayPause();
      }}
    >
      <SourcePlayPauseIcon playing={!paused} />
    </PlayerIconButton>
  );
  const full = isPip ? (
    compact ? (
      <Text style={{ color: '#fff' }}> </Text>
    ) : null
  ) : fillsWindow && !fullscreen ? null : (
    <PlayerIconButton
      label={fullscreen ? '退出全屏' : '全屏'}
      icon={fullscreen ? 'fullscreenExit' : 'fullscreen'}
      onPress={() => {
        if (canPressControls()) onFullscreen?.();
      }}
    />
  );
  const speedLabel = rate === 1 ? '倍速' : `${sourceRuleDoubleText(rate)}x`;
  const showControls = !locked && (!disabled || visible);
  return (
    <HudTooltipVisibility.Provider value={visible && !playerMenu && !collectMenu}>
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
    >
      {showControls ? (
        <>
          <SourcePlayerPanelSlide
            progress={progress}
            pointerEvents="none"
            extent={50}
            direction={-1}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: 50,
            }}
          >
            <Scrim />
          </SourcePlayerPanelSlide>
          <SourcePlayerPanelSlide
            progress={progress}
            pointerEvents="none"
            extent={100}
            style={{
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 0,
              height: 100,
            }}
          >
            <Scrim bottom />
          </SourcePlayerPanelSlide>
        </>
      ) : null}
      {hud}
      {showControls ? (
        <>
          <SourcePlayerPanelSlide
            testID="source-player-top-controls"
            {...topHover.events}
            progress={progress}
            direction={-1}
            accessibilityElementsHidden={!visible}
            importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
            pointerEvents="box-none"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              paddingLeft: fillsWindow && !compact ? safe.left : 0,
              right: 0,
              paddingRight: fillsWindow && !compact ? safe.right : 0,
            }}
          >
            <CapsuleRow
              fullscreen={fillsWindow}
              portraitEdge={portraitEdge}
              playerOrigin={playerOrigin}
              layoutRevision={controlsRevision}
              style={{ flexDirection: 'row', alignItems: 'center' }}
            >
              <PlayerIconButton
                label="返回"
                icon="playerBack"
                onPress={() => onBack?.()}
              />
              <View style={{ flex: 1 }}>
                {!compact ? (
                  <FlutterText showWhileMeasuring numberOfLines={1} variant="titleMedium" style={{ color: '#fff' }}>
                    {title}
                  </FlutterText>
                ) : null}
              </View>
              <PlayerIconButton
                label={`快进${currentSkip}秒，长按修改时间`}
                onPress={() => {
                  if (!mounted.current || !owner.current()) return;
                  const latest = skipControl.current;
                  if (latest.onSkipForward) return latest.onSkipForward();
                  latest.onSeek(sourceSkipTargetSeconds(latest.time, latest.currentSkip));
                }}
                onLongPress={() => {
                  if (mounted.current && owner.current())
                    showSourcePlayerSkipDialog(
                      skipControl.current.currentSkip,
                      value => skipControl.current.onSkipSecondsChange?.(value),
                      () => mounted.current && owner.current(),
                    );
                }}
              >
                <Image
                  source={require('../../assets/images/forward_80.png')}
                  style={{ width: 24, height: 24, tintColor: '#fff' }}
                />
              </PlayerIconButton>
              {Platform.OS === 'android' ? (
                <PlayerIconButton
                  label="画中画"
                  icon="pictureInPicturePlain"
                  onPress={() => {
                    if (mounted.current && owner.current())
                      onPictureInPicture?.();
                  }}
                />
              ) : null}
              {compact ? danmakuToggle : null}
              <View ref={collectButton} collapsable={false} testID="source-player-collect-anchor">
                <PlayerIconButton
                  label={collectLabels[collectType]}
                  icon={collectIcons[collectType]}
                  onPress={() => {
                    if (!canPressControls()) return;
                    closePlayerMenu();
                    const request = measurement.current;
                    const dialogs = sourceDialogRoutes.getSnapshot();
                    collectButton.current?.measureInWindow(
                      (x, y, buttonWidth, buttonHeight) => {
                        if (
                          mounted.current &&
                          request === measurement.current &&
                          dialogs === sourceDialogRoutes.getSnapshot() &&
                          owner.current() &&
                          buttonWidth > 0 &&
                          buttonHeight > 0
                        )
                          setCollectMenu({
                            x,
                            y,
                            width: buttonWidth,
                            height: buttonHeight,
                          });
                      },
                    );
                  }}
                />
              </View>
              <View
                ref={anchorRef('more')}
                collapsable={false}
                testID="source-player-more-anchor"
              >
                <PlayerIconButton
                  label="更多选项"
                  icon="moreVert"
                  onPress={() => togglePlayerMenu('more')}
                />
              </View>
            </CapsuleRow>
          </SourcePlayerPanelSlide>
          <SourcePlayerPanelSlide
            testID="source-player-bottom-controls"
            {...bottomHover.events}
            progress={progress}
            accessibilityElementsHidden={!visible}
            importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
            pointerEvents="auto"
            style={{
              position: 'absolute',
              bottom: 0,
              paddingBottom: fillsWindow && !compact ? safe.bottom : 0,
              paddingLeft: fillsWindow && !compact ? safe.left : 0,
              paddingRight: fillsWindow && !compact ? safe.right : 0,
              left: 0,
              right: 0,
            }}
          >
            {compact ? (
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                {pause}
                <PlayerProgress
                  visible={visible}
                  canTouch={canPressControls}
                  isCurrent={isCurrent}
                  key={compact ? 'compact-progress' : 'wide-progress'}
                  time={time}
                  buffered={buffered}
                  duration={duration}
                  onSeek={onSeek}
                  onDraggingChange={changeDragging}
                  onSeekStart={onSeekStart}
                  onSeekUpdate={onSeekUpdate}
                  onSeekEnd={onSeekEnd}
                />
                {videoTime}
                {full}
              </View>
            ) : (
              <View>
                {timePlacement === 'above' ? (
                  <View style={{ paddingLeft: 10, paddingBottom: 10 }}>
                    {videoTime}
                  </View>
                ) : null}
                <View style={{ paddingHorizontal: 10 }}>
                  <PlayerProgress
                    visible={visible}
                    canTouch={canPressControls}
                    isCurrent={isCurrent}
                    sideLabels={timePlacement === 'beside'}
                    key={compact ? 'compact-progress' : 'wide-progress'}
                    time={time}
                    buffered={buffered}
                    duration={duration}
                    onSeek={onSeek}
                    onDraggingChange={changeDragging}
                    onSeekStart={onSeekStart}
                    onSeekUpdate={onSeekUpdate}
                    onSeekEnd={onSeekEnd}
                  />
                </View>
                <View
                  style={{
                    paddingHorizontal: 10,
                    flexDirection: 'row',
                    alignItems: 'center',
                  }}
                >
                  {pause}
                  <PlayerIconButton
                    label="下一集"
                    icon="skipNext"
                    onPress={() => {
                      if (canPressControls()) onNext?.();
                    }}
                  />
                  {danmakuToggle}
                  {danmakuEnabled ? (
                    <PlayerIconButton
                      label="弹幕设置"
                      onPress={() => {
                        if (mounted.current && owner.current())
                          onMoreAction?.('settings');
                      }}
                    >
                      <SvgXml
                        xml={playerAssets.danmakuSettings}
                        width={24}
                        height={24}
                      />
                    </PlayerIconButton>
                  ) : null}
                  {danmakuEnabled ? (
                    <SourceDanmakuComposerField
                      ref={composerField}
                      value={draft}
                      onChange={setDraft}
                      onFocus={() => {
                        if (mounted.current && owner.current()) {
                          changeEditorFocused(true);
                          composer.focusChanged(true);
                        }
                      }}
                      onBlur={() => {
                        if (mounted.current) {
                          changeEditorFocused(false);
                          composer.focusChanged(false);
                        }
                      }}
                      onSubmit={submitDanmaku}
                      layoutRevision={controlsRevision}
                    />
                  ) : (
                    <View style={{ flex: 1 }} />
                  )}
                  <PlayerHudButton text label="超分辨率" onPress={() => {
                    if (canPressControls()) onMoreAction?.('super');
                  }}>
                    <FlutterLabel variant="labelLarge" style={{ color: '#fff' }}>
                      超分辨率
                    </FlutterLabel>
                  </PlayerHudButton>
                  <View ref={anchorRef('speed')} collapsable={false}>
                    <PlayerHudButton text label={speedLabel} onPress={() => togglePlayerMenu('speed')}>
                      <FlutterLabel variant="labelLarge" style={{ color: '#fff' }}>
                        {speedLabel}
                      </FlutterLabel>
                    </PlayerHudButton>
                  </View>
                  <View ref={anchorRef('aspect')} collapsable={false}>
                    <PlayerIconButton
                      label="视频比例"
                      icon="aspectRatio"
                      onPress={() => togglePlayerMenu('aspect')}
                    />
                  </View>
                  {onToggleSidePanel ? (
                    <PlayerIconButton
                      label="选集面板"
                      icon="menuOpenRounded"
                      onPress={() => {
                        if (mounted.current && owner.current())
                          onToggleSidePanel();
                      }}
                    />
                  ) : null}
                  {full}
                </View>
                {timePlacement !== 'above' ? (
                  <View style={{ height: 6 }} />
                ) : null}
              </View>
            )}
          </SourcePlayerPanelSlide>
        </>
      ) : null}
      {hasRightControls && (!disabled || visible) ? (
        <SourcePlayerPanelSlide
          progress={progress}
          axis="x"
          testID="source-player-right-controls"
          {...rightHover.events}
          accessibilityElementsHidden={!visible}
          importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            bottom: 0,
            paddingLeft: fillsWindow ? safe.left : 0,
            paddingRight: fillsWindow ? safe.right : 0,
            justifyContent: 'center',
          }}
        >
          {!locked ? (
            <PlayerIconButton
              label="截图"
              icon="photoCameraOutlined"
              onPress={() => {
                if (canPressControls()) onCapture?.();
              }}
            />
          ) : null}
          <PlayerIconButton
            label={locked ? '解锁面板' : '锁定面板'}
            icon={locked ? 'lockOutline' : 'lockOpen'}
            onPress={() => {
              if (canPressControls()) onToggleLock?.();
            }}
          />
        </SourcePlayerPanelSlide>
      ) : null}
      {playerMenu && !locked ? (
        <PageOverlay>
          <PlayerMoreMenu
            anchor={playerMenu.anchor}
            kind={playerMenu.kind}
            compact={compact}
            aspect={aspectMode}
            rate={rate}
            onClose={() => {
              if (isPlayerMenuCurrent()) closePlayerMenu();
            }}
            isCurrent={isPlayerMenuCurrent}
            isTimerOwnerCurrent={isTimerOwnerCurrent}
            onTimerExpired={() => onTimerExpired?.()}
            actions={{
              aspect: mode => onAspectChange?.(mode),
              rate: value => onRateChange?.(value),
              destination: action => {
                if (onMoreAction) onMoreAction(action);
                else onTools?.();
              },
            }}
          />
        </PageOverlay>
      ) : null}
      {collectMenu && !locked ? (
        <PageOverlay>
          <MaterialMenu
            screenPadding={0}
            width={144}
            anchor={collectMenu}
            isCurrent={isCollectMenuCurrent}
            onClose={() => setCollectMenu(current => current === collectMenu ? null : current)}
            items={collectLabels.map(
              (label, value) => ({
                label,
                selected: value === collectType,
                onPress: () => {
                  if (value !== collectType && isCollectMenuCurrent())
                    onCollect?.(value as CollectTypeValue);
                },
              }),
            )}
          />
        </PageOverlay>
      ) : null}
    </View>
    </HudTooltipVisibility.Provider>
  );
}
