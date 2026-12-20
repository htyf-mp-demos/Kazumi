import type { SourceSyncplayUiController } from '@/services/source-syncplay-ui-controller';
import { SourcePlayerPeriodic } from '@/services/source-player-periodic';
import { sourceResumedNearEnd } from '@/services/playback-policy';
import { SourcePlayerDebug } from '@/services/source-player-debug';
import { SourceResolverConsole } from '@/utils/source-player-details';
import { FlutterLoadingIndicator } from './FlutterLoadingIndicator';
import { FlutterText } from './FlutterText';
import { materialText } from '@/theme/material-text';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import type { GestureResponderEvent } from 'react-native';
import { saveLocalPhotoToAlbum } from '@/services/local-photo-album';
import { saveSourcePlayerScreenshot } from '@/services/source-player-screenshot';
import { SourceScreenshotFeedback } from './SourceScreenshotFeedback';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { sourceSkipTargetSeconds, type SourceSkipSeconds } from '@/utils/source-player-panel';
import { showSourceToast, showSourceMessage } from '@/services/source-toast';
/** TODO(htyf-native): PiP、锁屏后台媒体会话与方向恢复需要宿主双平台验收，见 docs/htyf-migration-gaps.md。 */
import { useThemeColors } from '@/theme/colors';
import { AppText as Text } from '@/components/AppText';
import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  AppState,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  FlatList,
  View,
  useWindowDimensions,
} from 'react-native';
import Video, {
  type VideoRef,
  type OnLoadData,
  type SelectedTrack,
  type SelectedVideoTrack,
  ViewType,
} from 'react-native-video';
import {
  PlayerIconButton,
  PlayerVideoControls,
} from '@/components/PlayerVideoControls';
import { captureVideoFrame, releaseVideoFrame } from '@/services/video-frame';
import { CapsuleRow, type PortraitEdge } from '@/components/CapsuleRow';
import { PlayerHudLayer } from './PlayerHudLayer';
import { SourceMediaError } from './SourceMediaError';
import type { CollectTypeValue } from '@/types/bangumi';
import { DanmakuLayer } from '@/components/DanmakuLayer';
import {
  sourceAspectFromSetting,
  sourceAspectResizeMode,
  type SourceAspectMode,
  type PlayerMenuDestination,
} from '@/utils/source-player-menu';
import { PlayerDanmakuCanvas } from '@/services/player-danmaku-canvas';
import type { DanmakuEntry } from '@/services/danmaku';
import { useSettingsStore } from '@/stores/settings-store';
import {
  lowMemoryEnabled,
  playbackBufferPolicy,
  useMeteredNetwork,
  playbackErrorNotice,
  nativePlaybackErrorMessage,
} from '@/services/playback-policy';
import { SourcePlayerSeekController } from '@/services/source-player-seek';
import { PlayerSeekBridge } from '@/services/player-seek-bridge';
import {
  SourcePlayerAdjustmentHud,
  SourcePlayerSeekHud,
  SourcePlayerSpeedHud,
} from './SourcePlayerHuds';
import { log } from '@/services/logger';
import { usePlayerAdjustments } from '@/services/player-adjustments';

export type PlayerHandle = {
  seek: (seconds: number) => void;
  pause: () => void;
  resume: () => void;
  pictureInPicture: () => void;
  openDanmakuSettings?: () => void;
};
export type VideoPlayerProps = {
  uri: string;
  /** 明确识别的流格式；未知时由原生播放器自动推断。 */
  sourceFormat?: 'hls';
  /** A resolution/init attempt, including retries that produce the same URI. */
  playbackSession?: number;
  /** The route invalidates this synchronously when a replacement begins. */
  isPlaybackSessionCurrent?: () => boolean;
  headers?: Record<string, string>;
  startPositionMs?: number;
  syncplay?: SourceSyncplayUiController;
  onProgressMs?: (ms: number, durationMs?: number) => void;
  onHistoryTick?: (ms: number, durationMs: number) => void;
  canRecordHistory?: () => boolean;
  onAutoNext?: () => void;
  hasNext?: boolean;
  nextEpisodeTitle?: string;
  onError?: (message: string) => void;
  resolverConsole?: SourceResolverConsole;
  resolving?: boolean;
  error?: string | null;
  onRetry?: () => void;
  rate?: number;
  onEnd?: () => void;
  onLoad?: (data: OnLoadData) => void;
  fullscreen?: boolean;
  fillsWindow?: boolean;
  playerWidth?: number;
  playerOrigin?: { x: number; y: number };
  isPip?: boolean;
  onPictureInPictureChange?: (active: boolean) => void;
  disableAnimations?: boolean;
  onToggleSidePanel?: () => void;
  isPageCurrent?: () => boolean;
  onFullscreen?: () => void;
  onTools?: () => void;
  onTimerExpired?: () => void;
  isTimerOwnerCurrent?: () => boolean;
  onMoreAction?: (action: PlayerMenuDestination) => void;
  onRateChange?: (rate: number) => void;
  onBack?: () => void;
  onNext?: () => void;
  onToggleDanmaku?: () => void;
  onCollect?: (value: CollectTypeValue) => void;
  collectType?: CollectTypeValue;
  title?: string;
  onPlayingChange?: (playing: boolean) => void;
  onItemInitialized?: (enabled: boolean) => void;
  audioTrack?: SelectedTrack;
  videoTrack?: SelectedVideoTrack;
  textTrack?: SelectedTrack;
  danmaku?: DanmakuEntry[];
  danmakuEnabled?: boolean;
  danmakuLoading?: boolean;
  canvasClearGeneration?: number;
};
/** 播放器只在应用树内切换全屏。时长/seek 单位秒，历史回调单位毫秒。 */
const PlayerSeekHud = memo(SourcePlayerSeekHud);
const PlayerSpeedHud = memo(SourcePlayerSpeedHud);
const PlayerAdjustmentHud = memo(SourcePlayerAdjustmentHud);

export const VideoPlayer = forwardRef<PlayerHandle, VideoPlayerProps>(
  function VideoPlayer(
    {
      uri,
      sourceFormat,
      playbackSession = 0,
      isPlaybackSessionCurrent,
      headers,
      startPositionMs = 0,
      onProgressMs,
      syncplay,
      onHistoryTick,
      canRecordHistory,
      onAutoNext,
      hasNext = false,
      nextEpisodeTitle,
      onError,
      resolving = false,
      resolverConsole,
      error,
      onRetry,
      rate = 1,
      onEnd,
      onLoad,
      fullscreen,
      fillsWindow = Boolean(fullscreen),
      playerOrigin,
      playerWidth,
      isPip = false,
      onPictureInPictureChange,
      disableAnimations,
      onToggleSidePanel,
      isPageCurrent,
      onFullscreen,
      onTools,
      onMoreAction,
      onTimerExpired,
      isTimerOwnerCurrent,
      onRateChange,
      onBack,
      onNext,
      onToggleDanmaku,
      onCollect,
      collectType,
      title,
      onPlayingChange,
      onItemInitialized,
      audioTrack,
      videoTrack,
      textTrack,
      danmaku = [],
      danmakuEnabled,
      danmakuLoading,
      canvasClearGeneration = 0,
    },
    ref,
  ) {
    const palette = useThemeColors();
    const styles = useStyles();
    const debug = useRef(new SourcePlayerDebug()).current;
    const localConsole = useRef(new SourceResolverConsole()).current;
    const consoleModel = resolverConsole ?? localConsole;
    const resolver = useSyncExternalStore(
      consoleModel.subscribe,
      consoleModel.getSnapshot,
    );
    useLayoutEffect(() => {
      debug.beginPlayback(uri);
    }, [debug, uri, playbackSession]);
    useLayoutEffect(() => {
      if (!resolverConsole) localConsole.begin();
    }, [uri, playbackSession, localConsole, resolverConsole]);
    const settings = useSettingsStore(s => s.settings);
    const itemOwner = useMemo(
      () => Symbol(`PlayerItem:${playbackSession}:${uri}`),
      [uri, playbackSession],
    );
    const activeOwner = useRef<symbol | null>(null);
    const pageAlive = useRef(true);
    useLayoutEffect(() => {
      pageAlive.current = true;
      return () => {
        pageAlive.current = false;
      };
    }, []);
    const initialPosition = useRef(startPositionMs);
    initialPosition.current = startPositionMs;
    const slot = useMemo(() => {
      const defaults = useSettingsStore.getState().settings;
      return {
        owner: itemOwner,
        canvas: null as PlayerDanmakuCanvas | null,
        gestures: null as {
          rate: number;
          enabled: boolean;
          hideMs: number;
          autoNext: boolean;
        } | null,
        aspect: sourceAspectFromSetting(defaults.defaultAspectRatioType),
        defaultRate: defaults.defaultPlaySpeed,
        autoPlay: defaults.autoPlay,
        skipSeconds: defaults.buttonSkipTime,
        defaultsApplied: false,
        initialPositionMs: Math.max(0, initialPosition.current),
        resumeOffsetMs: Math.max(0, initialPosition.current),
        eofBootstrapFallback: false,
        loadStarted: false,
        loadFailed: false,
        bootstrapSeekCompleted: false,
        loaded: false,
        directSeeks: 0,
      };
    }, [itemOwner]);
    const [aspectChoice, setAspectChoice] = useState<{
      owner: symbol;
      value: SourceAspectMode;
    } | null>(null);
    const aspectMode =
      aspectChoice?.owner === itemOwner ? aspectChoice.value : slot.aspect;
    const rateCallback = useRef(onRateChange);
    rateCallback.current = onRateChange;
    const [item, setItem] = useState<{
      owner: symbol;
      canvas: PlayerDanmakuCanvas;
    } | null>(null);
    useLayoutEffect(() => {
      activeOwner.current = itemOwner;
      if (uri && !slot.defaultsApplied) {
        slot.defaultsApplied = true;
        rateCallback.current?.(slot.defaultRate);
      }
      return () => {
        activeOwner.current = null;
        slot.canvas?.dispose();
        slot.canvas = null;
      };
    }, [itemOwner, slot, uri]);
    const currentSession = useRef(isPlaybackSessionCurrent);
    currentSession.current = isPlaybackSessionCurrent;
    const ownsNativeEvent = useCallback(
      () =>
        activeOwner.current === itemOwner &&
        (currentSession.current?.() ?? true),
      [itemOwner],
    );
    const pageCurrent = useRef(isPageCurrent);
    pageCurrent.current = isPageCurrent;
    const isInteractivePage = useCallback(
      () => !sourceDialogRoutes.current && (pageCurrent.current?.() ?? true),
      [],
    );
    const finishItemInitialization = () => {
      if (!ownsNativeEvent()) return false;
      // Source PlayerItem is constructed after loading, including an owned error.
      // The mutable slot also makes repeated native callbacks in one React batch
      // initialize only once. Settings never run inside a state updater.
      if (!slot.canvas) {
        const current = useSettingsStore.getState().settings;
        slot.gestures = {
          rate: current.defaultShortcutForwardPlaySpeed,
          enabled: current.brightnessVolumeGesture,
          hideMs: current.playerControllerLayerDisappearTime,
          autoNext: current.autoPlayNext,
        };
        slot.canvas = new PlayerDanmakuCanvas(
          useSettingsStore.getState().settings,
          ownsNativeEvent,
          () => ({
            positionMs: latest.current.time * 1000,
            playing: slot.loaded && !slot.loadFailed && !latest.current.paused,
            buffering: nativeState.current.buffering,
          }),
        );
        setItem({ owner: itemOwner, canvas: slot.canvas });
        onItemInitialized?.(slot.canvas.initial.enabled);
      }
      return true;
    };
    const danmakuCanvas = item?.owner === itemOwner ? item.canvas : null;
    const [fullscreenClearGeneration, setFullscreenClearGeneration] = useState(0);
    const fullscreenCanvas = useRef({ owner: itemOwner, value: Boolean(fullscreen) });
    useLayoutEffect(() => {
      const previous = fullscreenCanvas.current;
      const value = Boolean(fullscreen);
      fullscreenCanvas.current = { owner: itemOwner, value };
      // Source clears only the visible canvas on fullscreen changes. Pending
      // timed danmaku remain scheduled, and the media item is not replaced.
      if (previous.owner === itemOwner && previous.value !== value && slot.canvas)
        setFullscreenClearGeneration(generation => generation + 1);
    }, [fullscreen, itemOwner, slot]);
    const metered = useMeteredNetwork();
    const lowMemory = lowMemoryEnabled(settings.lowMemoryPolicy, metered, uri);
    const bufferPolicy = useMemo(
      () => playbackBufferPolicy(lowMemory),
      [lowMemory],
    );
    // RN Video applies source.bufferConfig through setSrc, which replaces the
    // native media item. Keep that initial config for this item so a network
    // or setting change does not restart playback; the next item picks it up.
    const itemBufferConfig = useMemo(
      () => bufferPolicy.bufferConfig,
      // The item identity intentionally owns this initial native configuration.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [itemOwner],
    );

    const pageDisableAnimations = useRef(
      disableAnimations ?? settings.playerDisableAnimations,
    ).current;
    const reduced = useReducedMotion();
    const lockToken = useMemo(
      () => ({ owner: itemOwner, fullscreen }),
      [itemOwner, fullscreen],
    );
    const currentLockToken = useRef(lockToken);
    currentLockToken.current = lockToken;
    const [lockState, setLockState] = useState<{
      token: typeof lockToken;
      locked: boolean;
    } | null>(null);
    const locked = lockState?.token === lockToken && lockState.locked;
    const lockedRef = useRef(locked);
    lockedRef.current = locked;
    const [, refreshSkip] = useState(0);
    const [feedback, setFeedback] = useState({ owner: itemOwner, pulse: 0 });
    const nativeTime = useRef(0);
    const video = useRef<VideoRef>(null);
    const surface = useRef<View>(null);
    const composerPointer = useRef<
      ((event: GestureResponderEvent) => boolean) | null
    >(null);
    const [paused, setPaused] = useState(!settings.autoPlay);
    const completed = useRef(false);
    const [visible, setVisible] = useState(true);
    const [ready, setReady] = useState(false);
    const [buffering, setBuffering] = useState(false);
    const [time, setTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [buffered, setBuffered] = useState(0);
    const [controlMenuOpen, setControlMenuOpen] = useState(false);
    const panelHeld = useRef(false);
    const toggleControls = () => {
      if (!panelHeld.current && isInteractivePage()) setVisible(value => !value);
    };
    const [seekGeneration, setSeekGeneration] = useState(0);
    const danmakuGeneration = useRef(0);
    // Loading and error controls replace the HUD but share its host capsule.
    const portraitEdge = useRef<PortraitEdge | null>(null);
    const [size, setSize] = useState({ width: 0, height: 0 });
    const [held, setHeld] = useState(false);
    const lastHeldRate = useRef<number | null>(null);
    const pendingPanAxis = useRef<boolean | null>(null);
    const panStartedInside = useRef<boolean | null>(null);
    const longPressRate =
      slot.gestures?.rate ?? settings.defaultShortcutForwardPlaySpeed;
    const brightnessVolumeGesture =
      slot.gestures?.enabled ?? settings.brightnessVolumeGesture;
    const hideMs =
      slot.gestures?.hideMs ?? settings.playerControllerLayerDisappearTime;
    const [adjustment, setAdjustment] = useState<{
      visible: boolean;
      type: 'brightness' | 'volume';
    }>({ visible: false, type: 'brightness' });
    const adjustmentTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const cancelAdjustmentHide = useCallback(() => {
      if (adjustmentTimer.current !== null)
        clearTimeout(adjustmentTimer.current);
      adjustmentTimer.current = null;
    }, []);
    const showAdjustment = useCallback(
      (type: 'brightness' | 'volume') => {
        cancelAdjustmentHide();
        setAdjustment({ visible: true, type });
      },
      [cancelAdjustmentHide],
    );
    const scheduleAdjustmentHide = useCallback(
      (delay: number) => {
        cancelAdjustmentHide();
        adjustmentTimer.current = setTimeout(() => {
          adjustmentTimer.current = null;
          if (ownsNativeEvent()) setAdjustment(value => ({ ...value, visible: false }));
        }, delay);
      },
      [cancelAdjustmentHide, ownsNativeEvent],
    );
    const onExternalVolume = () => {
      if (Platform.OS === 'android' || !slot.loaded || !ownsNativeEvent()) return;
      showAdjustment('volume');
      scheduleAdjustmentHide(1000);
    };
    const {
      volume,
      volumePercent,
      brightness,
      changeBrightness,
      volumeGesture,
      readBrightness,
      applyReadBrightness,
    } = usePlayerAdjustments(showSourceMessage, onExternalVolume);
    const viewport = useWindowDimensions();
    const [nativePosition, setNativePosition] = useState(0);
    const nativeState = useRef({ buffering: false, buffered: 0 });
    const periodic = useRef<SourcePlayerPeriodic | null>(null);
    const [timerRunning, setTimerRunning] = useState(true),
      [timerEpoch, setTimerEpoch] = useState(0);
    const pausePlayerTimer = () => {
      periodic.current?.pause();
      setTimerRunning(false);
    };
    const [seekHud, setSeekHud] = useState({
      visible: false,
      direction: 0,
      cancelPending: false,
    });
    const seekToken = useRef(0);
    const latest = useRef({ time, duration, volume, brightness, paused });
    latest.current = { time, duration, volume, brightness, paused };
    const gesture = useRef({
      active: false,
      time: 0,
      volume: 0,
      brightness: 0,
      horizontal: false,
      cancelled: false,
      lastDx: 0,
      lastDy: 0,
      token: 0,
      volumeSeeking: false,
      brightnessSeeking: false,
    });
    const tapDown = useRef<{
      x: number;
      y: number;
      at: number;
      nativeDown?: number;
      nativeUp?: number;
      second: boolean;
      invalid: boolean;
    } | null>(null);
    const lastTap = useRef<typeof tapDown.current>(null);
    const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const tapCancelTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const cancelPendingTap = useCallback(() => {
      if (tapTimer.current !== null) clearTimeout(tapTimer.current);
      if (tapCancelTimer.current !== null) clearTimeout(tapCancelTimer.current);
      tapTimer.current = null;
      tapCancelTimer.current = null;
      lastTap.current = null;
      tapDown.current = null;
    }, []);
    const changePanelHold = useCallback((open: boolean) => {
      if (open !== panelHeld.current) cancelPendingTap();
      panelHeld.current = open;
      setControlMenuOpen(open);
      if (open) setVisible(true);
    }, [cancelPendingTap]);
    const rejectActiveTap = () => {
      const down = tapDown.current;
      if (!down || down.invalid || !ownsNativeEvent()) return;
      if (down.second) {
        cancelPendingTap();
        toggleControls();
      }
      tapDown.current = { ...down, second: false, invalid: true };
    };
    useLayoutEffect(
      () => () => {
        cancelPendingTap();
        pendingPanAxis.current = null;
        panStartedInside.current = null;
      },
      [cancelPendingTap, lockToken],
    );
    const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const bridge = useMemo(() => {
      const owner = slot.owner;
      return new PlayerSeekBridge(
        seconds => {
          if (activeOwner.current !== owner || !video.current)
            throw new Error('Playback disposed');
          return video.current.seek(seconds);
        },
        Platform.OS === 'ios'
          ? () =>
              video.current?.getCurrentPosition?.() ??
              Promise.reject(new Error('Native position unavailable'))
          : undefined,
      );
    }, [slot]);
    const seeking = useMemo(() => {
      const playback = {
        get mediaPlayer() {
          return ownsNativeEvent() && uri ? bridge : null;
        },
        get currentPosition() {
          return latest.current.time * 1000;
        },
        set currentPosition(ms: number) {
          latest.current.time = ms / 1000;
          setTime(ms / 1000);
        },
        get duration() {
          return latest.current.duration * 1000;
        },
        get playerPlaying() {
          return !latest.current.paused;
        },
        isCurrentPlayer(candidate: unknown) {
          return ownsNativeEvent() && candidate === bridge;
        },
      };
      return new SourcePlayerSeekController({
        playback,
        clearDanmaku: () => {
          completed.current = false;
          setSeekGeneration(++danmakuGeneration.current);
          slot.canvas?.invalidate();
        },
        pause: async () => {
          if (ownsNativeEvent()) {
            latest.current.paused = true;
            setPaused(true);
          }
        },
        play: async () => {
          if (ownsNativeEvent()) {
            latest.current.paused = false;
            setPaused(false);
          }
        },
        onSeekCompleted: async enableSync => {
          // Only bootstrap passes false. Source invokes this port after a
          // successful current-player native seek, never after its caught error.
          if (!enableSync) slot.bootstrapSeekCompleted = true;
        },
        warn: e =>
          log(
            `PlayerSeekController: seek completion failed ${String(e)}`,
            'warning',
          ),
      });
      // This controller owns one native URI/session, including its late events.
    }, [bridge, slot, ownsNativeEvent, uri]);
    useLayoutEffect(() => {
      bridge.activate();
      return () => {
        seeking.invalidateInteractiveSeek();
        bridge.dispose();
      };
    }, [seeking, bridge]);
    useEffect(() => cancelAdjustmentHide, [cancelAdjustmentHide]);
    const seek = useCallback(
      (seconds: number) => {
        if (!ownsNativeEvent()) return;
        ++slot.directSeeks;
        pausePlayerTimer();
        void seeking.seekTo(seconds * 1000).finally(() => {
          --slot.directSeeks;
          if (
            !ownsNativeEvent() ||
            slot.directSeeks ||
            seeking.hasActiveInteractiveSeek
          )
            return;
          setTimerRunning(true);
          setTimerEpoch(value => value + 1);
        });
      },
      [ownsNativeEvent, seeking, slot],
    );
    const resume = useCallback(() => {
      // AVPlayer needs an explicit seek to restart a completed file.
      if (completed.current) seek(0);
      setPaused(false);
    }, [seek]);
    const togglePlayPause = useCallback(() => {
      if (paused) resume();
      else setPaused(true);
    }, [paused, resume]);
    useLayoutEffect(() => {
      // A clip can be replaced before the recognizer reports release or cancel.
      // Reset both sides before the new item's periodic reads start.
      gesture.current.active = false;
      gesture.current.brightnessSeeking = false;
      gesture.current.volumeSeeking = false;
      return () => volumeGesture.cancelPendingSync();
    }, [slot, volumeGesture]);
    const beginSeek = useCallback(() => {
      if (!ownsNativeEvent()) return -1;
      pausePlayerTimer();
      seeking.beginInteractiveSeek();
      return ++seekToken.current;
    }, [ownsNativeEvent, seeking]);
    const updateSeek = useCallback(
      (seconds: number, token: number) => {
        if (ownsNativeEvent() && token === seekToken.current)
          seeking.updateInteractiveSeek(seconds * 1000);
      },
      [ownsNativeEvent, seeking],
    );
    const finishSeek = useCallback(
      async (cancelled: boolean, token: number) => {
        if (!ownsNativeEvent() || token !== seekToken.current) return;
        try {
          await seeking.finishInteractiveSeek(cancelled);
        } catch (e) {
          log(
            `PlayerController: interactive seek failed ${String(e)}`,
            'error',
          );
        }
        if (
          !ownsNativeEvent() ||
          token !== seekToken.current ||
          seeking.hasActiveInteractiveSeek ||
          slot.directSeeks > 0
        )
          return;
        setTimerRunning(true);
        setTimerEpoch(v => v + 1);
      },
      [ownsNativeEvent, seeking, slot],
    );
    const finishAdjustment = useCallback(() => {
      gesture.current.brightnessSeeking = false;
      if (gesture.current.volumeSeeking) {
        gesture.current.volumeSeeking = false;
        void volumeGesture.finish();
      }
      scheduleAdjustmentHide(650);
    }, [scheduleAdjustmentHide, volumeGesture]);
    const finishPan = useCallback(
      (cancelled: boolean) => {
        if (!ownsNativeEvent() || !gesture.current.active) return;
        const current = gesture.current;
        current.active = false;
        if (current.horizontal) {
          void finishSeek(cancelled || current.cancelled, current.token);
          setSeekHud({ visible: false, direction: 0, cancelPending: false });
        } else if (brightnessVolumeGesture) {
          finishAdjustment();
        }
      },
      [brightnessVolumeGesture, finishAdjustment, finishSeek, ownsNativeEvent],
    );
    const finishHeld = useCallback(() => {
      if (lockedRef.current || !ownsNativeEvent() || lastHeldRate.current === null) return;
      const previous = lastHeldRate.current;
      lastHeldRate.current = null;
      setHeld(false);
      onRateChange?.(previous);
    }, [ownsNativeEvent, onRateChange]);
    const interruptGesture = useCallback(() => {
      if (!ownsNativeEvent()) return;
      panStartedInside.current = false;
      pendingPanAxis.current = null;
      cancelPendingTap();
      finishPan(true);
      finishHeld();
    }, [cancelPendingTap, finishHeld, finishPan, ownsNativeEvent]);
    useLayoutEffect(() => sourceDialogRoutes.subscribeToOpen(interruptGesture), [interruptGesture]);
    const landscapeViewport = viewport.width > viewport.height;
    const previousLandscape = useRef(landscapeViewport);
    useLayoutEffect(() => {
      if (previousLandscape.current === landscapeViewport) return;
      previousLandscape.current = landscapeViewport;
      interruptGesture();
    }, [interruptGesture, landscapeViewport]);
    const timerCallbacks = useRef({
      onHistoryTick,
      canRecordHistory,
      onAutoNext,
      hasNext,
      nextEpisodeTitle,
      resolving,
    });
    timerCallbacks.current = {
      onHistoryTick,
      canRecordHistory,
      onAutoNext,
      hasNext,
      nextEpisodeTitle,
      resolving,
    };
    useLayoutEffect(() => {
      if (!danmakuCanvas) return;
      const owner = new SourcePlayerPeriodic({
        isCurrent: ownsNativeEvent,
        syncPlaybackState: () => {
          latest.current.time = nativeTime.current;
          setTime(nativeTime.current);
          setBuffered(nativeState.current.buffered);
          setBuffering(nativeState.current.buffering);
        },
        // TODO(htyf-native N7/N1): PiP action slots,AudioService queue/session
        // and Syncplay position transport have no complete host port yet.
        read: () => ({
          desktop: false,
          volumeSeeking: gesture.current.volumeSeeking,
          brightnessSeeking: gesture.current.brightnessSeeking,
          playing: slot.loaded && !slot.loadFailed && !latest.current.paused,
          loading: timerCallbacks.current.resolving,
          hasHistory: Boolean(timerCallbacks.current.onHistoryTick),
          canRecord: timerCallbacks.current.canRecordHistory?.() ?? false,
          positionMs: nativeTime.current * 1000,
          durationMs: latest.current.duration * 1000,
          completed: completed.current || slot.eofBootstrapFallback,
          nearEnd: sourceResumedNearEnd(
            slot.resumeOffsetMs,
            latest.current.duration * 1000,
          ),
          hasNext: timerCallbacks.current.hasNext,
          autoPlayNext: slot.gestures?.autoNext ?? false,
        }),
        readBrightness,
        applyBrightness: applyReadBrightness,
        updateHistory: (ms, durationMs) =>
          timerCallbacks.current.onHistoryTick?.(ms, durationMs),
        restartFromBeginning: async () => {
          const player = video.current;
          if (!player) return;
          try {
            await bridge.seek(0);
            // VideoRef is a public facade that can be replaced on a render
            // while the same keyed native player remains mounted. The slot
            // token, rather than facade object identity, owns this operation.
            if (!ownsNativeEvent()) return;
            // Runtime resume returns native command fulfillment despite its
            // public void typing. Physical playing completion remains N7.
            await Promise.resolve(player.resume());
            if (!ownsNativeEvent()) return;
            latest.current.paused = false;
            setPaused(false);
            completed.current = false;
            slot.eofBootstrapFallback = false;
            slot.resumeOffsetMs = 0;
          } catch (error) {
            log(
              `PlayerController: failed to restart from beginning ${String(error)}`,
              'warning',
            );
          }
        },
        nextTitle: () => timerCallbacks.current.nextEpisodeTitle,
        toast: showSourceMessage,
        onCancelForNext: () => setTimerRunning(false),
        changeEpisode: () => timerCallbacks.current.onAutoNext?.(),
        onAsyncError: error =>
          log(
            `PlayerController: brightness read failed ${String(error)}`,
            'warning',
          ),
      });
      periodic.current = owner;
      owner.restart();
      return () => {
        owner.dispose();
        if (periodic.current === owner) periodic.current = null;
      };
    }, [
      danmakuCanvas,
      ownsNativeEvent,
      slot,
      bridge,
      readBrightness,
      applyReadBrightness,
    ]);
    useLayoutEffect(() => {
      const owner = periodic.current;
      if (!timerRunning) owner?.pause();
      else if (owner && !owner.running) owner.restart();
    }, [timerRunning, timerEpoch, danmakuCanvas]);
    useImperativeHandle(
      ref,
      () => ({
        seek,
        pause: () => setPaused(true),
        resume,
        pictureInPicture: () => video.current?.enterPictureInPicture(),
        openDanmakuSettings: () => {
          if (slot.canvas?.isCurrent()) {
            const { showPlayerDanmakuSettings } =
              require('./PlayerDanmakuSettingsSheet') as typeof import('./PlayerDanmakuSettingsSheet');
            void showPlayerDanmakuSettings(slot.canvas);
          }
        },
      }),
      [seek, resume, slot],
    );
    useEffect(() => {
      setReady(false);
      completed.current = false;
      setBuffering(false);
      setPaused(!slot.autoPlay);
      setVisible(true);
      setTime(slot.initialPositionMs / 1000);
      setDuration(0);
      nativeTime.current = 0;
      nativeState.current = { buffering: false, buffered: 0 };
      setNativePosition(slot.initialPositionMs / 1000);
      setTimerRunning(true);
      setSeekHud({ visible: false, direction: 0, cancelPending: false });
      setAdjustment({ visible: false, type: 'brightness' });
      cancelAdjustmentHide();
      setHeld(false);
      lastHeldRate.current = null;
    }, [itemOwner, slot, cancelAdjustmentHide]);
    const explicitFullscreen = Boolean(fullscreen);
    useEffect(() => {
      if (hideTimer.current) {
        clearTimeout(hideTimer.current);
      }
      if (visible && ready && !error && !controlMenuOpen) {
        hideTimer.current = setTimeout(() => {
          if (!panelHeld.current) setVisible(false);
        }, hideMs);
      }
      return () => {
        if (hideTimer.current) {
          clearTimeout(hideTimer.current);
        }
      };
    }, [visible, ready, error, hideMs, controlMenuOpen, explicitFullscreen]);
    useEffect(() => {
      const subscription = AppState.addEventListener('change', state => {
        if (state === 'active' || !ownsNativeEvent()) return;
        if (state === 'background' && !settings.backgroundPlayback) {
          seeking.preventInteractiveResume();
          latest.current.paused = true;
          setPaused(true);
        }
        interruptGesture();
      });
      return () => subscription.remove();
    }, [interruptGesture, ownsNativeEvent, seeking, settings.backgroundPlayback]);
    const pan = useMemo(
      () => {
        const gestureInsetLeft = 16;
        const gestureInsetTop = 25;
        // Flutter's hit test includes the leading edges; its active drag
        // cancellation treats contact with either edge as outside.
        const hitsGestureRegion = (x: number, y: number) =>
          x >= gestureInsetLeft && y >= gestureInsetTop &&
          x < size.width - 15 && y < size.height - 15;
        const isAtEdge = (x: number, y: number) =>
          !hitsGestureRegion(x, y) || x === gestureInsetLeft || y === gestureInsetTop;
        return PanResponder.create({
          onStartShouldSetPanResponderCapture: event => {
            const { locationX, locationY } = event.nativeEvent;
            panStartedInside.current = hitsGestureRegion(locationX, locationY);
            pendingPanAxis.current = null;
            return false;
          },
          onMoveShouldSetPanResponderCapture: (e, g) => {
            if (
              lockedRef.current ||
              lastHeldRate.current !== null ||
              !ownsNativeEvent() ||
              !isInteractivePage()
            )
              return false;
            const { locationX, locationY } = e.nativeEvent;
            const accepted =
              (panStartedInside.current ?? hitsGestureRegion(locationX, locationY)) &&
              Math.max(Math.abs(g.dx), Math.abs(g.dy)) > 18;
            if (accepted)
              pendingPanAxis.current = Math.abs(g.dx) > Math.abs(g.dy);
            return accepted;
          },
          onPanResponderGrant: (event, g) => {
            if (
              panStartedInside.current === false || lockedRef.current ||
              lastHeldRate.current !== null ||
              !ownsNativeEvent() || !isInteractivePage()
            ) return;
            gesture.current = {
              active: true,
              time: latest.current.time,
              volume: latest.current.volume,
              brightness: latest.current.brightness,
              // PanResponder zeroes dx/dy before calling Grant. Capture the
              // winning axis during negotiation, before that native reset.
              horizontal:
                pendingPanAxis.current ?? Math.abs(g.dx) > Math.abs(g.dy),
              cancelled: false,
              lastDx: g.dx,
              lastDy: g.dy,
              token: -1,
              volumeSeeking: false,
              brightnessSeeking: false,
            };
            pendingPanAxis.current = null;
            if (!ownsNativeEvent()) return;
            if (gesture.current.horizontal) {
              gesture.current.token = beginSeek();
              gesture.current.cancelled = isAtEdge(
                event.nativeEvent.locationX,
                event.nativeEvent.locationY,
              );
              setSeekHud({
                visible: false,
                direction: 0,
                cancelPending: false,
              });
            }
            cancelPendingTap();
          },
          onPanResponderMove: (event, g) => {
            if (lockedRef.current || !ownsNativeEvent()) return;
            const current = gesture.current;
            if (!current.active) return;
            if (!isInteractivePage()) {
              finishPan(true);
              return;
            }
            if (current.horizontal) {
              const { locationX: x, locationY: y } = event.nativeEvent;
              const cancelled = isAtEdge(x, y);
              const delta =
                cancelled || current.cancelled ? 0 : g.dx - current.lastDx;
              if (delta !== 0) {
                const scaled = (delta * 180000) / Math.max(viewport.width, 1);
                const ms =
                  scaled < 0
                    ? -Math.floor(-scaled + 0.5)
                    : Math.floor(scaled + 0.5);
                updateSeek(latest.current.time + ms / 1000, current.token);
                current.time = latest.current.time;
              }
              current.lastDx = g.dx;
              current.cancelled = cancelled;
              setSeekHud(old => ({
                visible: true,
                cancelPending: cancelled,
                direction: delta === 0 ? old.direction : delta > 0 ? 1 : -1,
              }));
            } else if (brightnessVolumeGesture) {
              const dy = g.dy - current.lastDy;
              current.lastDy = g.dy;
              // Flutter measures localPosition inside the inset recognizer.
              if (event.nativeEvent.locationX - gestureInsetLeft >= viewport.width / 2) {
                if (!current.volumeSeeking) {
                  current.volumeSeeking = true;
                  volumeGesture.begin();
                }
                volumeGesture.update(dy, viewport.height);
                showAdjustment('volume');
              } else {
                current.brightnessSeeking = true;
                const value = Math.max(
                  0,
                  Math.min(
                    1,
                    latest.current.brightness -
                      dy / (Math.max(viewport.height, 1) * 2),
                  ),
                );
                latest.current.brightness = value;
                changeBrightness(value);
                showAdjustment('brightness');
              }
            }
          },
          onPanResponderRelease: () => finishPan(!isInteractivePage()),
          onPanResponderTerminate: () => {
            if (!ownsNativeEvent()) return;
            panStartedInside.current = false;
            pendingPanAxis.current = null;
            finishPan(true);
            finishHeld();
          },
        });
      },
      [
        size.width,
        size.height,
        viewport.width,
        viewport.height,
        brightnessVolumeGesture,
        volumeGesture,
        changeBrightness,
        beginSeek,
        cancelPendingTap,
        updateSeek,
        finishPan,
        finishHeld,
        showAdjustment,
        ownsNativeEvent,
        isInteractivePage,
      ],
    );
    useEffect(() => {
      onPlayingChange?.(!paused && ready && !error && !resolving);
    }, [paused, ready, error, resolving, onPlayingChange]);
    const loading = resolving || (Boolean(uri) && !ready);
    // A terminal error takes focus once. Keep the attempt's lines available for inspection.
    useLayoutEffect(() => {
      if (error && consoleModel.getSnapshot().visible) consoleModel.toggle();
    }, [consoleModel, error]);
    const logUnavailable = Boolean(error) && resolver.lines.length === 0;
    const showResolverLog = (loading || Boolean(error)) && !logUnavailable && resolver.visible;
    const source = useMemo(
      () => ({
        uri: uri.trim(),
        headers,
        ...(sourceFormat === 'hls' ? { type: 'm3u8' } : {}),
        minLoadRetryCount: 3,
        bufferConfig: itemBufferConfig,
      }),
      [uri, headers, itemBufferConfig, sourceFormat],
    );
    const captureCurrentImage = () =>
      saveSourcePlayerScreenshot({
        release: releaseVideoFrame,
        isCurrent: ownsNativeEvent,
        feedback: () => {
          if (!pageDisableAnimations && !reduced)
            setFeedback(previous => ({
              owner: itemOwner,
              pulse: previous.pulse + 1,
            }));
        },
        capture: async () => {
          const player = video.current;
          let position = nativeTime.current;
          let positionTimeout: ReturnType<typeof setTimeout> | undefined;
          try {
            if (player?.getCurrentPosition) {
              const current = await Promise.race([
                player.getCurrentPosition(),
                // Some host views never settle this native lookup. Keep the
                // progress sample taken at the time of the screenshot tap.
                new Promise<undefined>(resolve => {
                  positionTimeout = setTimeout(resolve, 250);
                }),
              ]);
              if (current !== undefined && Number.isFinite(current))
                position = current;
            }
          } catch {
            // A failed lookup also uses the captured progress sample.
          } finally {
            if (positionTimeout !== undefined) clearTimeout(positionTimeout);
          }
          if (!ownsNativeEvent() || video.current !== player) return null;
          return captureVideoFrame(uri, position, headers);
        },
        save: async image => ({
          isSuccess: await saveLocalPhotoToAlbum(image, ownsNativeEvent),
        }),
        toast: showSourceMessage,
      });
    const reportPlaybackError = (message: string) => {
      if (!finishItemInitialization()) return;
      slot.loadFailed = true;
      bridge.fail(message);
      debug.appendNativeLog(message);
      log(`PlayerController: Player intent error ${uri}: ${message}`, 'error');
      const notice = playbackErrorNotice(
        message,
        buffering,
        settings.showPlayerError,
        uri,
      );
      if (notice.message) showSourceToast(notice);
      onError?.(message);
    };
    const hud = (
      <PlayerHudLayer
        origin={playerOrigin}
        width={playerWidth ?? size.width}
        height={size.height}
      >
        <PlayerSeekHud
          disableAnimations={pageDisableAnimations}
          visible={seekHud.visible}
          current={seekHud.visible ? time * 1000 : 0}
          player={seekHud.visible ? nativePosition * 1000 : 0}
          duration={seekHud.visible ? duration * 1000 : 0}
          direction={seekHud.direction}
          cancelPending={seekHud.cancelPending}
        />
        <PlayerSpeedHud
          disableAnimations={pageDisableAnimations}
          visible={held}
          speed={held ? longPressRate : rate}
        />
        <PlayerAdjustmentHud
          disableAnimations={pageDisableAnimations}
          visible={adjustment.visible}
          type={adjustment.type}
          value={adjustment.type === 'volume' ? volumePercent : brightness}
        />
      </PlayerHudLayer>
    );
    const cancelSurfaceGesture = () => {
      panStartedInside.current = false;
      pendingPanAxis.current = null;
      rejectActiveTap();
      finishPan(true);
      finishHeld();
    };
    return (
      <View
        ref={surface}
        onStartShouldSetResponderCapture={event =>
          composerPointer.current?.(event) ?? false
        }
        collapsable={false}
        style={fillsWindow ? styles.full : styles.container}
        onLayout={e =>
          setSize({
            width: e.nativeEvent.layout.width,
            height: e.nativeEvent.layout.height,
          })
        }
        accessibilityLabel="视频播放器"
      >
        {uri ? (
          <Video
            ref={video}
            key={`${playbackSession}:${uri}`}
            source={source}
            style={
              aspectMode === 4 && size.width > 0 && size.height > 0
                ? {
                    position: 'absolute',
                    width: Math.min(size.width, (size.height * 4) / 3),
                    height: Math.min(size.height, (size.width * 3) / 4),
                    left:
                      (size.width -
                        Math.min(size.width, (size.height * 4) / 3)) /
                      2,
                    top:
                      (size.height -
                        Math.min(size.height, (size.width * 3) / 4)) /
                      2,
                  }
                : StyleSheet.absoluteFill
            }
            controls={false}
            resizeMode={sourceAspectResizeMode(aspectMode)}
            preferredForwardBufferDuration={
              bufferPolicy.preferredForwardBufferDuration
            }
            viewType={ViewType.TEXTURE}
            paused={paused || !slot.loaded || Boolean(error) || resolving}
            rate={held ? longPressRate : rate}
            volume={1}
            muted={settings.playerMuted}
            ignoreSilentSwitch="ignore"
            playInBackground={settings.backgroundPlayback}
            playWhenInactive
            allowsExternalPlayback
            progressUpdateInterval={100}
            selectedAudioTrack={audioTrack}
            selectedVideoTrack={videoTrack}
            selectedTextTrack={textTrack}
            onLoadStart={() => {
              if (ownsNativeEvent()) setReady(false);
            }}
            onLoad={event => {
              if (!ownsNativeEvent()) return;
              if (slot.loadStarted) {
                // A native reload can finish without another display event.
                // Clear the overlay without reinitializing the item or seek.
                if (slot.loaded && !slot.loadFailed) {
                  setReady(true);
                  setBuffering(false);
                }
                return;
              }
              slot.loadStarted = true;
              if (event.naturalSize)
                debug.resolution(
                  event.naturalSize.width,
                  event.naturalSize.height,
                );
              latest.current.duration = event.duration;
              setDuration(event.duration);
              const finish = () => {
                if (slot.loadFailed) return;
                if (!finishItemInitialization()) return;
                slot.loaded = true;
                // RNVideo may omit onEnd after a successful bootstrap at EOF.
                // Preserve the old adapter fallback, but deliver it through the
                // Source timer; actual Native EOF/seek equivalence stays N7.
                slot.eofBootstrapFallback =
                  slot.initialPositionMs > 0 &&
                  event.duration > 0 &&
                  slot.initialPositionMs >= event.duration * 1000;
                setReady(true);
                setBuffering(false);
                onLoad?.(event);
              };
              // Do not pass source.startPosition: iOS starts an untracked async
              // seek that can emit the same target as a later user operation.
              // Own the nonzero bootstrap seek before exposing controls/load.
              if (slot.initialPositionMs > 0) {
                ++slot.directSeeks;
                pausePlayerTimer();
                void seeking
                  .seekTo(slot.initialPositionMs, false)
                  .finally(() => {
                    --slot.directSeeks;
                    if (!ownsNativeEvent() || slot.loadFailed) return;
                    if (!slot.bootstrapSeekCompleted) {
                      reportPlaybackError(
                        bridge.lastFailure?.message ?? '视频初始定位失败',
                      );
                      return;
                    }
                    setTimerRunning(true);
                    setTimerEpoch(v => v + 1);
                    finish();
                  });
              } else finish();
            }}
            onAspectRatio={event => {
              if (ownsNativeEvent())
                debug.resolution(event.width, event.height);
            }}
            onReadyForDisplay={() => {
              if (!ownsNativeEvent() || !slot.loaded) return;
              setReady(true);
              setBuffering(false);
            }}
            onBuffer={event => {
              if (ownsNativeEvent())
                nativeState.current.buffering = event.isBuffering;
            }}
            onProgress={event => {
              if (!ownsNativeEvent()) return;
              nativeTime.current = event.currentTime;
              setNativePosition(event.currentTime);
              const polling =
                slot.loaded &&
                slot.directSeeks === 0 &&
                !seeking.hasActiveInteractiveSeek;
              nativeState.current.buffered = event.playableDuration ?? 0;
              const playbackRate = lastHeldRate.current === null ? rate : longPressRate;
              danmakuCanvas?.updatePosition(
                event.currentTime,
                playbackRate,
                polling && !latest.current.paused && !nativeState.current.buffering,
                !polling,
              );
              if (polling)
                onProgressMs?.(event.currentTime * 1000, duration * 1000);
            }}
            onSeek={event => {
              if (ownsNativeEvent()) {
                if (Number.isFinite(event.currentTime)) {
                  nativeTime.current = event.currentTime;
                  setNativePosition(event.currentTime);
                  danmakuCanvas?.updatePosition(event.currentTime, rate, false, true);
                }
                bridge.acknowledge(event.seekTime);
              }
            }}
            onEnd={() => {
              if (!ownsNativeEvent()) return;
              completed.current = true;
              setReady(true);
              setBuffering(false);
              setPaused(true);
              onEnd?.();
            }}
            onError={event =>
              reportPlaybackError(nativePlaybackErrorMessage(event.error))
            }
            onPictureInPictureStatusChanged={({ isActive }) => {
              if (ownsNativeEvent()) onPictureInPictureChange?.(isActive);
            }}
            onRestoreUserInterfaceForPictureInPictureStop={() => {
              if (ownsNativeEvent())
                video.current?.restoreUserInterfaceForPictureInPictureStopCompleted(
                  true,
                );
            }}
          />
        ) : null}

        {uri && danmakuCanvas !== null ? (
          <DanmakuLayer
            enabled={Boolean(danmakuEnabled)}
            useSystemFont={danmakuCanvas.initial.system}
            canvas={danmakuCanvas}
            canvasClearGeneration={canvasClearGeneration}
            fullscreenClearGeneration={fullscreenClearGeneration}
            entries={danmaku}
            externalPeriodic
            timerRunning={timerRunning}
            timerEpoch={timerEpoch}
            seekGeneration={seekGeneration}
            time={time}
            width={size.width}
            height={size.height}
            paused={paused || resolving || Boolean(error)}
            buffering={buffering}
            isCurrent={ownsNativeEvent}
            getGeneration={() => danmakuGeneration.current}
            rate={held ? longPressRate : rate}
          />
        ) : null}
        <SourceScreenshotFeedback
          key={`capture:${playbackSession}:${uri}`}
          pulse={feedback.owner === itemOwner ? feedback.pulse : 0}
          width={size.width}
          height={size.height}
        />
        <View
          key={`gestures:${playbackSession}:${uri}`}
          {...pan.panHandlers}
          testID="player-gesture-surface"
          style={StyleSheet.absoluteFill}
          onTouchStart={({ nativeEvent }) => {
            const { pageX: x, pageY: y } = nativeEvent;
            if (!ownsNativeEvent() || !isInteractivePage() ||
                !Number.isFinite(x) || !Number.isFinite(y)) {
              tapDown.current = null;
              return;
            }
            const previous = lastTap.current;
            const at = Date.now();
            // Native events can arrive together after a busy JS frame. Flutter
            // measures the minimum from down and the timeout from release.
            const nativeDown = Number.isFinite(nativeEvent.timestamp)
              ? nativeEvent.timestamp : undefined;
            const spacing = previous && previous.nativeDown !== undefined &&
              nativeDown !== undefined && nativeDown >= previous.nativeDown
              ? nativeDown - previous.nativeDown
              : previous ? at - previous.at : 0;
            if (previous?.nativeUp !== undefined && nativeDown !== undefined &&
                nativeDown - previous.nativeUp >= 300 && tapTimer.current !== null) {
              cancelPendingTap();
              toggleControls();
            }
            const second =
              tapTimer.current !== null &&
              previous !== null &&
              spacing >= 40 &&
              Math.hypot(x - previous.x, y - previous.y) <= 100;
            if (second && tapTimer.current !== null) {
              clearTimeout(tapTimer.current);
              tapTimer.current = null;
            }
            tapDown.current = { x, y, at, nativeDown, second, invalid: false };
          }}
          onTouchMove={({ nativeEvent }) => {
            const down = tapDown.current;
            if (!down || down.invalid || !ownsNativeEvent()) return;
            const { pageX: x, pageY: y } = nativeEvent;
            if (Math.hypot(x - down.x, y - down.y) <= 18) return;
            rejectActiveTap();
          }}
          onTouchEnd={event => {
            if (event.nativeEvent.touches.length === 0) finishHeld();
          }}
          onTouchCancel={cancelSurfaceGesture}
          onPointerCancel={cancelSurfaceGesture}
        >
          <Pressable
            testID="player-tap-surface"
            accessible
            accessibilityRole="button"
            accessibilityLabel="点击显隐控件，双击播放或暂停，长按倍速"
            cancelable={!held}
            style={StyleSheet.absoluteFill}
            onLongPress={() => {
              const down = tapDown.current;
              if (
                !down || down.invalid ||
                lockedRef.current ||
                gesture.current.active ||
                !ownsNativeEvent() ||
                !isInteractivePage() ||
                lastHeldRate.current !== null
              )
                return;
              cancelPendingTap();
              panStartedInside.current = false;
              pendingPanAxis.current = null;
              lastHeldRate.current = rate;
              setHeld(true);
              onRateChange?.(longPressRate);
            }}
            delayLongPress={500}
            onPressOut={() => {
              // Pressability dispatches PressOut before Press on a valid release.
              // Wait for Press before resolving the first tap on cancellation.
              const currentTap = tapDown.current;
              if (!currentTap?.second || tapCancelTimer.current !== null) return;
              tapCancelTimer.current = setTimeout(() => {
                tapCancelTimer.current = null;
                if (tapDown.current !== currentTap) return;
                cancelPendingTap();
                if (ownsNativeEvent()) toggleControls();
              }, 0);
            }}
            onPress={event => {
              if (!ownsNativeEvent()) return;
              if (!isInteractivePage()) {
                cancelPendingTap();
                return;
              }
              // Native accessibility clicks do not start a touch gesture.
              const accessibilityClick =
                event && !Number.isFinite(event.nativeEvent.pageX);
              const currentTap = tapDown.current;
              tapDown.current = null;
              // A dialog or rotation may invalidate the touch before
              // Pressability delivers its final press.
              if (currentTap?.invalid || (event && !accessibilityClick && !currentTap))
                return;
              if (lockedRef.current || accessibilityClick) {
                cancelPendingTap();
                toggleControls();
                return;
              }
              if (currentTap?.second) {
                cancelPendingTap();
                togglePlayPause();
                return;
              }
              const previous = lastTap.current;
              if (tapTimer.current !== null) {
                if (previous && currentTap) {
                  const distance = Math.hypot(
                    currentTap.x - previous.x,
                    currentTap.y - previous.y,
                  );
                  if (distance > 100) {
                    // Flutter excludes this pointer from the pending double tap.
                    toggleControls();
                    return;
                  }
                }
                cancelPendingTap();
                toggleControls();
              }
              const nativeUp = event?.nativeEvent.timestamp;
              if (currentTap && currentTap.nativeDown !== undefined &&
                  Number.isFinite(nativeUp) && nativeUp >= currentTap.nativeDown)
                currentTap.nativeUp = nativeUp;
              lastTap.current = currentTap;
              tapTimer.current = setTimeout(() => {
                tapTimer.current = null;
                lastTap.current = null;
                if (ownsNativeEvent()) toggleControls();
              }, 300);
            }}
          />
        </View>
        {!loading && !error && uri && !(Platform.OS === 'android' && isPip) ? (
          <PlayerVideoControls
            key={`controls:${playbackSession}:${uri}`}
            visible={visible}
            hud={hud}
            locked={locked}
            skipSeconds={slot.skipSeconds}
            onSkipForward={() => {
              // seekTo updates the position synchronously, before React paints
              // the next HUD frame or the native player acknowledges the seek.
              if (ownsNativeEvent())
                seek(sourceSkipTargetSeconds(latest.current.time, slot.skipSeconds));
            }}
            onSkipSecondsChange={(value: SourceSkipSeconds) => {
              if (!ownsNativeEvent()) return;
              slot.skipSeconds = value;
              refreshSkip(n => n + 1);
              useSettingsStore.getState().set('buttonSkipTime', value);
            }}
            onToggleLock={() => {
              if (!ownsNativeEvent() || currentLockToken.current !== lockToken)
                return;
              cancelPendingTap();
              if (!lockedRef.current) {
                panStartedInside.current = false;
                pendingPanAxis.current = null;
                finishPan(true);
              }
              setLockState(previous => ({
                token: lockToken,
                locked: previous?.token === lockToken ? !previous.locked : true,
              }));
            }}
            onCapture={captureCurrentImage}
            composerPlayback={{
              playing: () => !latest.current.paused,
              pause: () => {
                if (ownsNativeEvent()) setPaused(true);
              },
              play: () => {
                if (ownsNativeEvent()) resume();
              },
              hasData: () => danmaku.length > 0,
              routeCurrent: isInteractivePage,
              // TODO(htyf-native): real Syncplay TCP/STARTTLS session is N1 in
              // docs/htyf-migration-gaps.md; no room or transport is fabricated.
              hasSession: () => syncplay?.getSnapshot().hasSession ?? false,
              room: () => syncplay?.getSnapshot().room ?? '',
              username: () => syncplay?.getSnapshot().username,
              sendChat: async message => {
                if (!syncplay)
                  throw new Error('Syncplay transport unavailable');
                await syncplay.sendChatMessage(message);
              },
              addCanvas: content => {
                if (ownsNativeEvent()) slot.canvas?.addDanmaku(content);
              },
            }}
            registerComposerPointer={handler => {
              composerPointer.current = handler;
              return () => {
                if (composerPointer.current === handler)
                  composerPointer.current = null;
              };
            }}
            time={time}
            buffered={buffered}
            duration={duration}
            paused={paused}
            title={title}
            fullscreen={fullscreen}
            fillsWindow={fillsWindow}
            portraitEdge={portraitEdge}
            playerOrigin={playerOrigin}
            isPip={isPip}
            onPictureInPicture={() => {
              if (ownsNativeEvent()) video.current?.enterPictureInPicture();
            }}
            disableAnimations={pageDisableAnimations}
            onToggleSidePanel={onToggleSidePanel}
            danmakuEnabled={danmakuEnabled}
            danmakuLoading={danmakuLoading}
            collectType={collectType}
            onSeek={seek}
            onSeekStart={beginSeek}
            onSeekUpdate={updateSeek}
            onSeekEnd={(cancelled, token) => void finishSeek(cancelled, token)}
            onPlayPause={togglePlayPause}
            onBack={onBack}
            onNext={onNext}
            onFullscreen={onFullscreen}
            onTools={onTools}
            viewportWidth={playerWidth ?? (size.width || undefined)}
            aspectMode={aspectMode}
            rate={held ? longPressRate : rate}
            onAspectChange={value => {
              if (ownsNativeEvent())
                setAspectChoice({ owner: itemOwner, value });
            }}
            onRateChange={value => {
              if (ownsNativeEvent()) onRateChange?.(value);
            }}
            onMoreAction={action => {
              if (!ownsNativeEvent()) return;
              if (action === 'info') {
                const { showPlayerVideoDetails } =
                  require('./PlayerVideoDetailsSheet') as typeof import('./PlayerVideoDetailsSheet');
                void showPlayerVideoDetails(debug);
              } else if (action === 'settings') {
                if (slot.canvas?.isCurrent()) {
                  const { showPlayerDanmakuSettings } =
                    require('./PlayerDanmakuSettingsSheet') as typeof import('./PlayerDanmakuSettingsSheet');
                  void showPlayerDanmakuSettings(slot.canvas);
                }
              } else if (onMoreAction) onMoreAction(action);
              else onTools?.();
            }}
            onTimerExpired={
              onTimerExpired ?? (() => {
                if (pageAlive.current) setPaused(true);
              })
            }
            isCurrent={() => ownsNativeEvent() && isInteractivePage()}
            isTimerOwnerCurrent={isTimerOwnerCurrent ?? (() => pageAlive.current)}
            onToggleDanmaku={onToggleDanmaku}
            onCollect={onCollect}
            onMenuVisibleChange={changePanelHold}
          />
        ) : hud}
        {loading || error ? (
          <View
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              zIndex: 10,
              // Keep the scrolling viewport below the actual capsule row at every text scale.
              ...(showResolverLog || error ? { bottom: 0, backgroundColor: '#000' } : {}),
            }}
          >
            <CapsuleRow
              fullscreen={fillsWindow}
              portraitEdge={portraitEdge}
              playerOrigin={playerOrigin}
              style={{ flexDirection: 'row' }}
            >
              <PlayerIconButton
                label="返回"
                icon="back"
                onPress={() => onBack?.()}
              />
              <View style={{ flex: 1 }} />
              <PlayerIconButton
                label="重新加载"
                icon="refreshOutlined"
                onPress={() => onRetry?.()}
              />
              {onToggleSidePanel ? (
                <PlayerIconButton
                  label="播放列表"
                  icon="menuOpenRounded"
                  onPress={onToggleSidePanel}
                />
              ) : null}
              <PlayerIconButton
                label="解析日志"
                disabled={logUnavailable}
                icon={showResolverLog ? 'bugPlain' : 'bugOutlined'}
                onPress={() => consoleModel.toggle()}
              />
            </CapsuleRow>
            {showResolverLog ? (
              <FlatList
                testID="source-resolver-console"
                data={resolver.lines}
                style={{ flex: 1 }}
                contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
                contentInsetAdjustmentBehavior="never"
                keyExtractor={(_, index) => String(index)}
                renderItem={renderResolverLine}
              />
            ) : error ? <SourceMediaError message={error} /> : null}
          </View>
        ) : null}
        {loading && !error && !showResolverLog ? (
          <View style={styles.mask}>
            <FlutterLoadingIndicator color={palette.tertiaryContainer} />
            <Text style={[materialText.bodyMedium, styles.loadingText]}>
              {resolving ? '视频资源解析中' : '视频资源解析成功, 播放器加载中'}
            </Text>
          </View>
        ) : null}
      </View>
    );
  },
);
function renderResolverLine({ item }: { item: string }) {
  return (
    <FlutterText showWhileMeasuring variant="bodyMedium" style={{ color: '#fff', textAlign: 'center' }}>
      {item}
    </FlutterText>
  );
}

const useStyles = () =>
  StyleSheet.create({
    container: {
      width: '100%',
      aspectRatio: 16 / 9,
      backgroundColor: '#000',
      overflow: 'hidden',
    },
    full: { flex: 1, backgroundColor: '#000', overflow: 'hidden' },
    controls: {
      justifyContent: 'space-between',
      padding: 12,
      backgroundColor: 'rgba(0,0,0,.25)',
    },
    topRow: { flexDirection: 'row', justifyContent: 'space-between' },
    transport: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 24,
    },
    bottomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    loadingText: { color: '#fff', textAlign: 'center', marginTop: 10 },
    track: {
      height: 4,
      backgroundColor: 'rgba(255,255,255,.4)',
      borderRadius: 2,
      overflow: 'hidden',
    },
    mask: {
      ...StyleSheet.absoluteFill,
      backgroundColor: '#000',
      alignItems: 'center',
      justifyContent: 'center',
    },
    hud: {
      position: 'absolute',
      alignSelf: 'center',
      top: '35%',
      padding: 16,
      borderRadius: 12,
      backgroundColor: 'rgba(0,0,0,.65)',
    },
  });
