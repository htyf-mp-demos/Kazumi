import type { SourceSyncplayUiController } from '@/services/source-syncplay-ui-controller';
import { SourcePlayerPeriodic } from '@/services/source-player-periodic';
import { sourceResumedNearEnd } from '@/services/playback-policy';
import { SourcePlayerDebug } from '@/services/source-player-debug';
import { SourceResolverConsole } from '@/utils/source-player-details';
import { FlutterLoadingIndicator } from './FlutterLoadingIndicator';
import { FlutterText } from './FlutterText';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import type { GestureResponderEvent } from 'react-native';
import jssdk from '@htyf-mp/js-sdk';
import { saveSourcePlayerScreenshot } from '@/services/source-player-screenshot';
import { SourceScreenshotFeedback } from './SourceScreenshotFeedback';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { SourceSkipSeconds } from '@/utils/source-player-panel';
import { showSourceToast, showSourceMessage } from '@/services/source-toast';
/** TODO(htyf-native): PiP、锁屏后台媒体会话与方向恢复需要宿主双平台验收，见 docs/htyf-migration-gaps.md。 */
import { useThemeColors } from '@/theme/colors';
import { AppText as Text } from '@/components/AppText';
import {
  forwardRef,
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
  ScrollView,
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
import { captureVideoFrame } from '@/services/video-frame';
import { CapsuleRow } from '@/components/CapsuleRow';
import { AppIcon } from '@/components/AppIcon';
import type { CollectTypeValue } from '@/types/bangumi';
import { DanmakuLayer } from '@/components/DanmakuLayer';
import {
  sourceAspectFromSetting,
  sourceAspectResizeMode,
  type SourceAspectMode,
  type PlayerMenuDestination,
  type SourceSuperResolutionMode,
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
  capture: () => Promise<string>;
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
  isPip?: boolean;
  onPictureInPictureChange?: (active: boolean) => void;
  disableAnimations?: boolean;
  onToggleSidePanel?: () => void;
  isPageCurrent?: () => boolean;
  onFullscreen?: () => void;
  onTools?: () => void;
  onMoreAction?: (action: PlayerMenuDestination) => void;
  onSuperResolutionChange?: (mode: SourceSuperResolutionMode) => void;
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
  canvasClearGeneration?: number;
};
/** 播放器只在应用树内切换全屏。时长/seek 单位秒，历史回调单位毫秒。 */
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
      isPip = false,
      onPictureInPictureChange,
      disableAnimations,
      onToggleSidePanel,
      isPageCurrent,
      onFullscreen,
      onTools,
      onMoreAction,
      onSuperResolutionChange,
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
      debug.setUrl(uri);
      if (!resolverConsole) localConsole.begin();
    }, [debug, uri, playbackSession, localConsole, resolverConsole]);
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
    const [seekGeneration, setSeekGeneration] = useState(0);
    const danmakuGeneration = useRef(0);
    const [size, setSize] = useState({ width: 0, height: 0 });
    const [held, setHeld] = useState(false);
    const lastHeldRate = useRef<number | null>(null);
    const pendingPanAxis = useRef<boolean | null>(null);
    const longPressRate =
      slot.gestures?.rate ?? settings.defaultShortcutForwardPlaySpeed;
    const brightnessVolumeGesture =
      slot.gestures?.enabled ?? settings.brightnessVolumeGesture;
    const hideMs =
      slot.gestures?.hideMs ?? settings.playerControllerLayerDisappearTime;
    const {
      volume,
      volumePercent,
      brightness,
      changeBrightness,
      volumeGesture,
      readBrightness,
      applyReadBrightness,
    } = usePlayerAdjustments(showSourceMessage);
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
    const [adjustment, setAdjustment] = useState<{
      visible: boolean;
      type: 'brightness' | 'volume';
    }>({ visible: false, type: 'brightness' });
    const adjustmentTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const seekToken = useRef(0);
    const latest = useRef({ time, duration, volume, brightness, paused });
    latest.current = { time, duration, volume, brightness, paused };
    const gesture = useRef({
      time: 0,
      volume: 0,
      brightness: 0,
      horizontal: false,
      cancelled: false,
      lastDx: 0,
      lastDy: 0,
      token: 0,
      right: false,
      volumeSeeking: false,
      brightnessSeeking: false,
    });
    const lastTap = useRef(0);
    const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(
      () => () => {
        if (tapTimer.current) clearTimeout(tapTimer.current);
      },
      [],
    );
    useLayoutEffect(
      () => () => {
        if (tapTimer.current) clearTimeout(tapTimer.current);
        tapTimer.current = null;
        lastTap.current = 0;
        pendingPanAxis.current = null;
      },
      [itemOwner],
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
    useEffect(
      () => () => {
        if (adjustmentTimer.current) clearTimeout(adjustmentTimer.current);
      },
      [],
    );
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
    useLayoutEffect(
      () => () => volumeGesture.cancelPendingSync(),
      [slot, volumeGesture],
    );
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
      if (adjustmentTimer.current) clearTimeout(adjustmentTimer.current);
      adjustmentTimer.current = setTimeout(() => {
        if (ownsNativeEvent()) setAdjustment(v => ({ ...v, visible: false }));
        adjustmentTimer.current = null;
      }, 650);
    }, [ownsNativeEvent, volumeGesture]);
    const finishHeld = useCallback(() => {
      if (
        lockedRef.current ||
        !ownsNativeEvent() ||
        lastHeldRate.current === null
      )
        return;
      const previous = lastHeldRate.current;
      lastHeldRate.current = null;
      setHeld(false);
      onRateChange?.(previous);
    }, [ownsNativeEvent, onRateChange]);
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
        emitDanmaku: () => danmakuCanvas.emitPeriodic(),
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
        capture: async () => {
          setPaused(true);
          setVisible(false);
          return captureVideoFrame(uri, latest.current.time, headers);
        },
      }),
      [seek, resume, uri, headers, slot],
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
      setHeld(false);
      lastHeldRate.current = null;
      if (adjustmentTimer.current) clearTimeout(adjustmentTimer.current);
    }, [itemOwner, slot]);
    const explicitFullscreen = Boolean(fullscreen);
    useEffect(() => {
      if (hideTimer.current) {
        clearTimeout(hideTimer.current);
      }
      if (visible && ready && !error && !controlMenuOpen) {
        hideTimer.current = setTimeout(() => setVisible(false), hideMs);
      }
      return () => {
        if (hideTimer.current) {
          clearTimeout(hideTimer.current);
        }
      };
    }, [visible, paused, ready, error, hideMs, controlMenuOpen, explicitFullscreen]);
    useEffect(() => {
      const subscription = AppState.addEventListener('change', state => {
        if (state === 'background' && !settings.backgroundPlayback) {
          setPaused(true);
        }
      });
      return () => subscription.remove();
    }, [settings.backgroundPlayback]);
    const pan = useMemo(
      () =>
        PanResponder.create({
          onMoveShouldSetPanResponderCapture: (e, g) => {
            if (
              lockedRef.current ||
              lastHeldRate.current !== null ||
              !ownsNativeEvent()
            )
              return false;
            const accepted =
              e.nativeEvent.locationX > 16 &&
              e.nativeEvent.locationY > 25 &&
              e.nativeEvent.locationX < size.width - 15 &&
              e.nativeEvent.locationY < size.height - 15 &&
              (Math.abs(g.dx) > 18 ||
                (brightnessVolumeGesture && Math.abs(g.dy) > 18));
            if (accepted)
              pendingPanAxis.current = Math.abs(g.dx) > Math.abs(g.dy);
            return accepted;
          },
          onPanResponderGrant: (event, g) => {
            if (lockedRef.current || !ownsNativeEvent()) return;
            gesture.current = {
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
              right: event.nativeEvent.locationX > viewport.width / 2,
              volumeSeeking: false,
              brightnessSeeking: false,
            };
            pendingPanAxis.current = null;
            if (!ownsNativeEvent()) return;
            if (gesture.current.horizontal) {
              gesture.current.token = beginSeek();
              gesture.current.cancelled =
                event.nativeEvent.locationX <= 16 ||
                event.nativeEvent.locationY <= 25 ||
                event.nativeEvent.locationX >= size.width - 15 ||
                event.nativeEvent.locationY >= size.height - 15;
              setSeekHud({
                visible: false,
                direction: 0,
                cancelPending: false,
              });
            }
            if (tapTimer.current) clearTimeout(tapTimer.current);
            setHeld(false);
          },
          onPanResponderMove: (event, g) => {
            if (lockedRef.current || !ownsNativeEvent()) return;
            const current = gesture.current;
            if (current.horizontal) {
              const { locationX: x, locationY: y } = event.nativeEvent;
              const cancelled =
                x <= 16 ||
                y <= 25 ||
                x >= size.width - 15 ||
                y >= size.height - 15;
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
              if (event.nativeEvent.locationX - 16 >= viewport.width / 2) {
                if (!current.volumeSeeking) {
                  current.volumeSeeking = true;
                  volumeGesture.begin();
                }
                volumeGesture.update(dy, viewport.height);
                if (adjustmentTimer.current)
                  clearTimeout(adjustmentTimer.current);
                setAdjustment({ visible: true, type: 'volume' });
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
                if (adjustmentTimer.current)
                  clearTimeout(adjustmentTimer.current);
                setAdjustment({ visible: true, type: 'brightness' });
              }
            }
          },
          onPanResponderRelease: () => {
            if (!ownsNativeEvent()) return;
            if (gesture.current.horizontal) {
              void finishSeek(gesture.current.cancelled, gesture.current.token);
              setSeekHud({
                visible: false,
                direction: 0,
                cancelPending: false,
              });
            } else if (brightnessVolumeGesture) finishAdjustment();
          },
          onPanResponderTerminate: () => {
            if (!ownsNativeEvent()) return;
            if (gesture.current.horizontal) {
              void finishSeek(true, gesture.current.token);
              setSeekHud({
                visible: false,
                direction: 0,
                cancelPending: false,
              });
            } else if (brightnessVolumeGesture) finishAdjustment();
            setHeld(false);
          },
        }),
      [
        size.width,
        size.height,
        viewport.width,
        viewport.height,
        brightnessVolumeGesture,
        volumeGesture,
        changeBrightness,
        beginSeek,
        finishSeek,
        updateSeek,
        finishAdjustment,
        ownsNativeEvent,
      ],
    );
    useEffect(() => {
      onPlayingChange?.(!paused && ready && !error && !resolving);
    }, [paused, ready, error, resolving, onPlayingChange]);
    const loading = resolving || (Boolean(uri) && !ready);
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
          try {
            const current = await player?.getCurrentPosition?.();
            if (current !== undefined && Number.isFinite(current))
              position = current;
          } catch {}
          return captureVideoFrame(uri, position, headers);
        },
        save: async image => ({
          isSuccess: await jssdk.saveImageToAlbum(image),
          // The SDK exposes only a boolean; preserve Source's null error text.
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
              if (polling)
                onProgressMs?.(event.currentTime * 1000, duration * 1000);
            }}
            onSeek={event => {
              if (ownsNativeEvent()) {
                if (Number.isFinite(event.currentTime)) {
                  nativeTime.current = event.currentTime;
                  setNativePosition(event.currentTime);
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
              setVisible(true);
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
          onTouchEnd={event => {
            if (event.nativeEvent.touches.length === 0) finishHeld();
          }}
          onTouchCancel={finishHeld}
        >
          <Pressable
            testID="player-tap-surface"
            accessible
            accessibilityRole="button"
            accessibilityLabel="点击显隐控件，双击播放或暂停，长按倍速"
            cancelable={!held}
            style={StyleSheet.absoluteFill}
            onLongPress={() => {
              if (
                lockedRef.current ||
                !ownsNativeEvent() ||
                lastHeldRate.current !== null
              )
                return;
              lastHeldRate.current = rate;
              setHeld(true);
              onRateChange?.(longPressRate);
            }}
            delayLongPress={500}
            onPressOut={() => {
              // Pressability also sends PressOut when leaving its press rect.
              // Source accepted long presses have no post-accept movement limit;
              // only the outer native touch end/cancel releases the held speed.
            }}
            onPress={() => {
              if (!ownsNativeEvent()) return;
              if (lockedRef.current) {
                if (tapTimer.current) clearTimeout(tapTimer.current);
                tapTimer.current = null;
                lastTap.current = 0;
                setVisible(value => !value);
                return;
              }
              const now = Date.now();
              if (tapTimer.current && now - lastTap.current < 300) {
                clearTimeout(tapTimer.current);
                tapTimer.current = null;
                togglePlayPause();
                lastTap.current = 0;
              } else {
                lastTap.current = now;
                tapTimer.current = setTimeout(() => {
                  tapTimer.current = null;
                  setVisible(v => !v);
                }, 300);
              }
            }}
          />
        </View>
        {!loading && !error && uri && !(Platform.OS === 'android' && isPip) ? (
          <PlayerVideoControls
            key={`controls:${playbackSession}:${uri}`}
            visible={visible}
            locked={locked}
            skipSeconds={slot.skipSeconds}
            onSkipSecondsChange={(value: SourceSkipSeconds) => {
              if (!ownsNativeEvent()) return;
              slot.skipSeconds = value;
              refreshSkip(n => n + 1);
              useSettingsStore.getState().set('buttonSkipTime', value);
            }}
            onToggleLock={() => {
              if (!ownsNativeEvent() || currentLockToken.current !== lockToken)
                return;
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
              routeCurrent: () =>
                !sourceDialogRoutes.current && (isPageCurrent?.() ?? true),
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
            isPip={isPip}
            onPictureInPicture={() => {
              if (ownsNativeEvent()) video.current?.enterPictureInPicture();
            }}
            disableAnimations={pageDisableAnimations}
            onToggleSidePanel={onToggleSidePanel}
            danmakuEnabled={danmakuEnabled}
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
            viewportWidth={size.width || undefined}
            aspectMode={aspectMode}
            rate={held ? longPressRate : rate}
            onAspectChange={value => {
              if (ownsNativeEvent())
                setAspectChoice({ owner: itemOwner, value });
            }}
            onRateChange={value => {
              if (ownsNativeEvent()) onRateChange?.(value);
            }}
            onSuperResolutionChange={mode => {
              if (ownsNativeEvent()) onSuperResolutionChange?.(mode);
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
            onTimerExpired={() => {
              if (pageAlive.current) setPaused(true);
            }}
            isCurrent={ownsNativeEvent}
            isTimerOwnerCurrent={() => pageAlive.current}
            onToggleDanmaku={onToggleDanmaku}
            onCollect={onCollect}
            onMenuVisibleChange={open => {
              setControlMenuOpen(open);
              if (open) setVisible(true);
            }}
          />
        ) : null}
        {loading || error ? (
          <View
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              zIndex: 10,
            }}
          >
            <CapsuleRow
              fullscreen={fullscreen}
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
                icon={resolver.visible ? 'bugPlain' : 'bugOutlined'}
                onPress={() => consoleModel.toggle()}
              />
            </CapsuleRow>
          </View>
        ) : null}
        {loading && !error ? (
          <View style={[styles.mask, { gap: 0 }]}>
            <FlutterLoadingIndicator color={palette.tertiaryContainer} />
            <Text style={[styles.white, { marginTop: 10 }]}>
              {resolving ? '视频资源解析中' : '视频资源解析成功, 播放器加载中'}
            </Text>
          </View>
        ) : null}
        {error ? (
          <View style={styles.mask}>
            <Text style={[styles.white, { fontSize: 18, fontWeight: '600' }]}>
              暂时无法播放
            </Text>
            <Text style={styles.white} numberOfLines={4}>
              {error}
            </Text>
            {onRetry ? (
              <PlayerButton label="重新解析" onPress={onRetry} />
            ) : null}
          </View>
        ) : null}
        {loading && resolver.visible ? (
          <View
            testID="source-resolver-console"
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: '#000', justifyContent: 'center' },
            ]}
          >
            <ScrollView
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
            >
              {resolver.lines.map((line, index) => (
                <FlutterText
                  key={index}
                  variant="bodyMedium"
                  style={{ color: '#fff', textAlign: 'center' }}
                >
                  {line}
                </FlutterText>
              ))}
            </ScrollView>
          </View>
        ) : null}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 25,
            left: 0,
            right: 0,
            alignItems: 'center',
          }}
        >
          <View style={{ position: 'absolute' }}>
            <SourcePlayerSeekHud
              disableAnimations={pageDisableAnimations}
              visible={seekHud.visible}
              current={time * 1000}
              player={nativePosition * 1000}
              duration={duration * 1000}
              direction={seekHud.direction}
              cancelPending={seekHud.cancelPending}
            />
          </View>
          <View style={{ position: 'absolute' }}>
            <SourcePlayerSpeedHud
              disableAnimations={pageDisableAnimations}
              visible={held}
              speed={held ? longPressRate : rate}
            />
          </View>
          <View style={{ position: 'absolute' }}>
            <SourcePlayerAdjustmentHud
              disableAnimations={pageDisableAnimations}
              visible={adjustment.visible}
              type={adjustment.type}
              value={adjustment.type === 'volume' ? volumePercent : brightness}
            />
          </View>
        </View>
      </View>
    );
  },
);
/** 播放器按钮始终至少 44 点，白色不随深色/浅色 onPrimary 变化。 */
function PlayerButton({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon?: 'play' | 'pause' | 'rewind' | 'forward' | 'fullscreen';
  onPress: () => void;
}) {
  useThemeColors();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        minWidth: 44,
        minHeight: 44,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 12,
        borderRadius: 24,
        backgroundColor: pressed ? 'rgba(255,255,255,.3)' : 'rgba(0,0,0,.35)',
      })}
    >
      {icon ? (
        <AppIcon name={icon} color="#ffffff" size={24} />
      ) : (
        <Text style={styles.white}>{label}</Text>
      )}
    </Pressable>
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
    white: { color: '#fff', fontSize: 13, lineHeight: 20 },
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
      padding: 24,
      gap: 12,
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
