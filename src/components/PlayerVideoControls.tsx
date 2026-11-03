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
import { showSourcePlayerSkipDialog } from './SourcePlayerSkipDialog';
import {
  sourceSkipTargetSeconds,
  sourcePlayerTimePlacement,
  type SourceSkipSeconds,
} from '@/utils/source-player-panel';
import { sourceRuleDoubleText } from '@/collector/parse/source-rule-values';
import { sourcePlayerDuration } from '@/utils/source-player-hud';
import { collectIcons } from '@/components/CollectButton';
import {
  useCallback,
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
  Image,
  Platform,
  Text,
  PanResponder,
  Pressable,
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
import { CapsuleRow } from '@/components/CapsuleRow';
import { playerAssets } from '@/content/player-assets';
import { useSettingsStore } from '@/stores/settings-store';
import { colors, useThemeColors } from '@/theme/colors';
import { PlayerMoreMenu } from '@/components/PlayerMoreMenu';
import type {
  PlayerMenuDestination,
  PlayerMenuKind,
  SourceAspectMode,
  SourceSuperResolutionMode,
} from '@/utils/source-player-menu';
import { MaterialMenu } from '@/components/MaterialMenu';
import { PageOverlay } from '@/components/PageOverlay';
import type { MenuAnchor } from '@/components/RuleCard';
import type { CollectTypeValue } from '@/types/bangumi';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const timeLabel = (seconds: number) => sourcePlayerDuration(seconds * 1000);

export function PlayerIconButton({
  label,
  icon,
  children,
  onPress,
  onLongPress,
}: {
  label: string;
  icon?: AppIconName;
  children?: ReactNode;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={500}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? '#ffffff1a' : 'transparent',
        borderRadius: 24,
      })}
    >
      {children ??
        (icon ? <AppIcon name={icon} size={24} color="#fff" /> : null)}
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
function PlayerProgress({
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
  const inset = sideLabels ? labelSize.width + 13 : 0,
    trackLength = width - 2 * inset - 5,
    seekable = duration > 0 && trackLength > 0;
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
    width,
    inset,
    duration,
    onSeekStart,
    onSeekUpdate,
    onSeekEnd,
  });
  latest.current = {
    width,
    inset,
    duration,
    onSeekStart,
    onSeekUpdate,
    onSeekEnd,
  };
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
  const fraction = (x: number) =>
    Math.max(
      0,
      Math.min(
        1,
        (x - latest.current.inset - 2.5) /
          Math.max(1, latest.current.width - 2 * latest.current.inset - 5),
      ),
    );
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () =>
          latest.current.duration > 0 &&
          latest.current.width > 2 * latest.current.inset + 5,
        onPanResponderGrant: event => {
          if (!drag.alive) return;
          onDraggingChange(true);
          drag.position = fraction(event.nativeEvent.locationX);
          drag.token = latest.current.onSeekStart?.() ?? -1;
          drag.finish = latest.current.onSeekEnd;
          latest.current.onSeekUpdate?.(
            Math.round(drag.position * latest.current.duration * 1000) / 1000,
            drag.token,
          );
          setPreview(drag.position);
        },
        onPanResponderMove: event => {
          if (!drag.alive || drag.position === null) return;
          drag.position = fraction(event.nativeEvent.locationX);
          latest.current.onSeekUpdate?.(
            Math.round(drag.position * latest.current.duration * 1000) / 1000,
            drag.token,
          );
          setPreview(drag.position);
        },
        onPanResponderRelease: () => {
          if (!drag.alive) return;
          if (drag.position !== null) {
            if (drag.finish)
              drag.finish(latest.current.duration <= 0, drag.token);
            else onSeek(drag.position * latest.current.duration);
          }
          drag.position = null;
          setPreview(null);
          onDraggingChange(false);
        },
        onPanResponderTerminate: () => {
          if (!drag.alive) return;
          if (drag.position !== null) drag.finish?.(true, drag.token);
          drag.position = null;
          setPreview(null);
          onDraggingChange(false);
        },
      }),
    [onSeek, onDraggingChange, drag],
  );
  const value =
      preview ?? (duration > 0 ? Math.max(0, Math.min(1, time / duration)) : 0),
    center = inset + 2.5 + value * trackLength,
    barHeight = Math.max(16, sideLabels ? labelSize.height : 0),
    centerY = barHeight / 2;
  return (
    <View
      {...pan.panHandlers}
      accessibilityRole="adjustable"
      accessibilityLabel="播放进度"
      accessibilityValue={{
        min: 0,
        max: 100,
        now: Math.round(value * 100),
        text: `${Math.round(value * 100)}%`,
      }}
      accessibilityActions={
        seekable
          ? [
              { name: 'increment', label: '快进' },
              { name: 'decrement', label: '快退' },
            ]
          : []
      }
      onAccessibilityAction={event => {
        if (!seekable) return;
        const fraction = Math.max(
          0,
          Math.min(
            1,
            value +
              (event.nativeEvent.actionName === 'increment' ? 0.05 : -0.05),
          ),
        );
        onSeek(Math.round(Math.trunc(duration * 1000) * fraction) / 1000);
      }}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      style={{ flex: 1, height: barHeight, justifyContent: 'center' }}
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
                Math.max(
                  0,
                  Math.min(1, duration > 0 ? buffered / duration : 0),
                ) *
                  trackLength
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
      {sideLabels ? (
        <>
          <Text
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 0,
              fontSize: 12,
              color: '#fff',
              fontVariant: ['tabular-nums'],
              includeFontPadding: false,
            }}
          >
            {timeLabel(preview === null ? time : preview * duration)}
          </Text>
          <Text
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
              right: 0,
              fontSize: 12,
              color: '#fff',
              fontVariant: ['tabular-nums'],
              includeFontPadding: false,
            }}
          >
            {timeLabel(duration)}
          </Text>
        </>
      ) : null}
    </View>
  );
}

/** Mobile PlayerItemPanel geometry and 300ms easeInOut slide transitions. */
export function PlayerVideoControls({
  visible,
  time,
  duration,
  buffered,
  paused,
  title = '',
  fullscreen,
  danmakuEnabled,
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
  superResolutionMode = 1,
  onAspectChange,
  onRateChange,
  onSuperResolutionChange,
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
  isPip = false,
  onPictureInPicture,
  skipSeconds,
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
  isPip?: boolean;
  onPictureInPicture?: () => void;
  skipSeconds?: SourceSkipSeconds;
  onSkipSecondsChange?: (value: SourceSkipSeconds) => void;
  onCapture?: () => void;
  onToggleLock?: () => void;
  onToggleSidePanel?: () => void;
  visible: boolean;
  time: number;
  duration: number;
  buffered: number;
  paused: boolean;
  title?: string;
  fullscreen?: boolean;
  danmakuEnabled?: boolean;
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
  superResolutionMode?: SourceSuperResolutionMode;
  onAspectChange?: (mode: SourceAspectMode) => void;
  onRateChange?: (rate: number) => void;
  onSuperResolutionChange?: (mode: SourceSuperResolutionMode) => void;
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
  const [draft, setDraft] = useState(''),
    [editorFocused, setEditorFocused] = useState(false),
    composerField = useRef<SourceComposerFieldHandle>(null),
    liveComposer = useRef(composerPlayback);
  liveComposer.current = composerPlayback;

  const collectButton = useRef<View>(null),
    [collectMenu, setCollectMenu] = useState<MenuAnchor | null>(null);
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
  const menuRefs = useRef(new Map<PlayerMenuKind, View>()),
    measurement = useRef(0),
    mounted = useRef(true),
    owner = useRef(isCurrent);
  owner.current = isCurrent;
  const held =
    !locked &&
    (collectMenu !== null ||
      (dragging && !releasedHolds.dragging) ||
      playerMenu !== null ||
      (editorFocused && !releasedHolds.focused));
  const currentSkip = skipSeconds ?? settings.buttonSkipTime;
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
    return () => {
      mounted.current = false;
      visibilityListener.current?.(false);
    };
  }, []);
  useLayoutEffect(() => {
    measurement.current++;
    setCollectMenu(null);
    setPlayerMenu(null);
  }, [width, height, fontScale, viewportWidth, fullscreen, locked]);
  const compact = (viewportWidth ?? width) < 600 * fontScale;
  const closePlayerMenu = () => {
    measurement.current++;
    setPlayerMenu(null);
  };
  const togglePlayerMenu = (kind: PlayerMenuKind) => {
    const request = ++measurement.current;
    if (playerMenu?.kind === kind) {
      setPlayerMenu(null);
      return;
    }
    setCollectMenu(null);
    menuRefs.current.get(kind)?.measureInWindow((x, y, buttonWidth, height) => {
      if (
        mounted.current &&
        request === measurement.current &&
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
  const disabled = disableAnimations ?? settings.playerDisableAnimations;
  const { progress, revision: controlsRevision } = useSourcePlayerPanelMotion(
    visible,
    disabled,
  );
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
  const danmakuToggle = (
    <PlayerIconButton
      label={danmakuEnabled ? '关闭弹幕' : '打开弹幕'}
      onPress={() => onToggleDanmaku?.()}
    >
      <SvgXml
        xml={
          danmakuEnabled
            ? playerAssets.danmakuOn.replace(/00AEEC/g, colors.primary.slice(1))
            : playerAssets.danmakuOff
        }
        width={24}
        height={24}
      />
    </PlayerIconButton>
  );
  const pause = (
    <PlayerIconButton label={paused ? '播放' : '暂停'} onPress={onPlayPause}>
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
      onPress={() => onFullscreen?.()}
    />
  );
  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
    >
      {!locked && (!disabled || visible) ? (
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
          <SourcePlayerPanelSlide
            progress={progress}
            direction={-1}
            accessibilityElementsHidden={!visible}
            importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
            pointerEvents={visible ? 'box-none' : 'none'}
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
                  <FlutterText numberOfLines={1} variant="titleMedium" style={{ color: '#fff' }}>
                    {title}
                  </FlutterText>
                ) : null}
              </View>
              <PlayerIconButton
                label={`快进${currentSkip}秒，长按修改时间`}
                onPress={() => {
                  if (mounted.current && owner.current())
                    onSeek(sourceSkipTargetSeconds(time, currentSkip));
                }}
                onLongPress={() => {
                  if (mounted.current && owner.current())
                    showSourcePlayerSkipDialog(
                      currentSkip,
                      value => onSkipSecondsChange?.(value),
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
              <View ref={collectButton} collapsable={false}>
                <PlayerIconButton
                  label={
                    ['未追', '在看', '想看', '搁置', '看过', '抛弃'][
                      collectType
                    ]
                  }
                  icon={collectIcons[collectType]}
                  onPress={() => {
                    closePlayerMenu();
                    const request = measurement.current;
                    collectButton.current?.measureInWindow(
                      (x, y, buttonWidth, buttonHeight) => {
                        if (
                          mounted.current &&
                          request === measurement.current &&
                          owner.current()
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
            progress={progress}
            accessibilityElementsHidden={!visible}
            importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
            pointerEvents={visible ? 'auto' : 'none'}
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
                    onPress={() => onNext?.()}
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
                  {(['super', 'speed', 'aspect'] as const).map(
                    (kind, index) => (
                      <View
                        key={kind}
                        ref={anchorRef(kind)}
                        collapsable={false}
                      >
                        {kind === 'aspect' ? (
                          <PlayerIconButton
                            label="视频比例"
                            icon="aspectRatio"
                            onPress={() => togglePlayerMenu(kind)}
                          />
                        ) : (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={
                              ['超分辨率', '倍速', '视频比例'][index]
                            }
                            onPress={() => togglePlayerMenu(kind)}
                            style={{
                              minHeight: 48,
                              paddingHorizontal: 12,
                              justifyContent: 'center',
                            }}
                          >
                            <FlutterLabel
                              variant="labelLarge"
                              style={{ color: '#fff' }}
                            >
                              {kind === 'speed' && rate !== 1
                                ? `${sourceRuleDoubleText(rate)}x`
                                : ['超分辨率', '倍速', '视频比例'][index]}
                            </FlutterLabel>
                          </Pressable>
                        )}
                      </View>
                    ),
                  )}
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
      {((!compact && fillsWindow) || locked) && (!disabled || visible) ? (
        <SourcePlayerPanelSlide
          progress={progress}
          axis="x"
          testID="source-player-right-controls"
          accessibilityElementsHidden={!visible}
          importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
          pointerEvents={visible ? 'auto' : 'none'}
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
                if (mounted.current && owner.current()) onCapture?.();
              }}
            />
          ) : null}
          <PlayerIconButton
            label={locked ? '解锁面板' : '锁定面板'}
            icon={locked ? 'lockOutline' : 'lockOpen'}
            onPress={() => {
              if (mounted.current && owner.current()) onToggleLock?.();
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
            superResolution={superResolutionMode}
            onClose={closePlayerMenu}
            isCurrent={() => mounted.current && owner.current()}
            isTimerOwnerCurrent={isTimerOwnerCurrent}
            onTimerExpired={() => onTimerExpired?.()}
            actions={{
              aspect: mode => onAspectChange?.(mode),
              rate: value => onRateChange?.(value),
              superResolution: mode => onSuperResolutionChange?.(mode),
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
            onClose={() => setCollectMenu(null)}
            items={['未追', '在看', '想看', '搁置', '看过', '抛弃'].map(
              (label, value) => ({
                label,
                selected: value === collectType,
                onPress: () => {
                  if (mounted.current && owner.current())
                    onCollect?.(value as CollectTypeValue);
                },
              }),
            )}
          />
        </PageOverlay>
      ) : null}
    </View>
  );
}
