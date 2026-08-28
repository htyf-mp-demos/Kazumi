import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Video, { type VideoRef } from 'react-native-video';

import { AppIcon } from '@/components/AppIcon';
import { colors, radii, spacing } from '@/theme/colors';

type VideoPlayerProps = {
  uri: string;
  headers?: Record<string, string>;
  startPositionMs?: number;
  onProgressMs?: (progressMs: number) => void;
  onError?: (message: string) => void;
  resolving?: boolean;
  error?: string | null;
  onRetry?: () => void;
};

export function VideoPlayer({
  uri,
  headers,
  startPositionMs = 0,
  onProgressMs,
  onError,
  resolving = false,
  error,
  onRetry,
}: VideoPlayerProps) {
  const videoRef = useRef<VideoRef>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [buffering, setBuffering] = useState(false);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [progressWidth, setProgressWidth] = useState(0);
  const source = useMemo(
    () => ({
      uri: uri.trim(),
      headers,
      startPosition: Math.max(0, startPositionMs),
      minLoadRetryCount: 3,
    }),
    [headers, startPositionMs, uri],
  );

  useEffect(() => {
    setReady(false);
    setBuffering(false);
    setPaused(false);
    setControlsVisible(true);
    setCurrentTime(Math.max(0, startPositionMs / 1000));
  }, [source.uri, startPositionMs]);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleHide = useCallback(() => {
    clearHideTimer();
    if (!paused && ready && !error) {
      hideTimerRef.current = setTimeout(() => setControlsVisible(false), 3500);
    }
  }, [clearHideTimer, error, paused, ready]);

  useEffect(() => {
    if (controlsVisible) {
      scheduleHide();
    }
    return clearHideTimer;
  }, [clearHideTimer, controlsVisible, scheduleHide]);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    scheduleHide();
  }, [scheduleHide]);

  const seekTo = useCallback(
    (seconds: number) => {
      const target = Math.max(0, Math.min(duration || seconds, seconds));
      videoRef.current?.seek(target);
      setCurrentTime(target);
      revealControls();
    },
    [duration, revealControls],
  );

  const seekFromPress = useCallback(
    (event: GestureResponderEvent) => {
      if (!duration || !progressWidth) {
        return;
      }
      seekTo((event.nativeEvent.locationX / progressWidth) * duration);
    },
    [duration, progressWidth, seekTo],
  );

  const handleProgressLayout = useCallback((event: LayoutChangeEvent) => {
    setProgressWidth(event.nativeEvent.layout.width);
  }, []);

  const togglePaused = useCallback(() => {
    setPaused(value => !value);
    setControlsVisible(true);
  }, []);

  const formatTime = (seconds: number): string => {
    if (!Number.isFinite(seconds) || seconds < 0) {
      return '00:00';
    }
    const whole = Math.floor(seconds);
    const hours = Math.floor(whole / 3600);
    const minutes = Math.floor((whole % 3600) / 60);
    const remainder = whole % 60;
    return hours > 0
      ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
      : `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
  };

  const showLoading = resolving || (!!source.uri && (!ready || buffering));

  return (
    <View style={styles.container} accessibilityLabel="视频播放器">
      {source.uri ? (
        <Video
          ref={videoRef}
          key={source.uri}
          source={source}
          style={styles.player}
          controls={false}
          resizeMode="contain"
          paused={paused}
          ignoreSilentSwitch="ignore"
          playInBackground={false}
          playWhenInactive={false}
          onLoadStart={() => setReady(false)}
          onLoad={event => {
            setDuration(event.duration);
            setCurrentTime(event.currentTime);
          }}
          onReadyForDisplay={() => {
            setReady(true);
            setBuffering(false);
            scheduleHide();
          }}
          onBuffer={event => setBuffering(event.isBuffering)}
          onProgress={event => {
            setCurrentTime(event.currentTime);
            onProgressMs?.(event.currentTime * 1000);
          }}
          onEnd={() => {
            setPaused(true);
            setControlsVisible(true);
          }}
          onError={event =>
            onError?.(event.error?.errorString || '视频加载失败')
          }
        />
      ) : null}

      {source.uri && !error && !showLoading ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={controlsVisible ? '隐藏播放控件' : '显示播放控件'}
          style={styles.touchLayer}
          onPress={() =>
            controlsVisible ? setControlsVisible(false) : revealControls()
          }
        />
      ) : null}

      {source.uri && controlsVisible && !error && !showLoading ? (
        <View style={styles.controls} pointerEvents="box-none">
          <View style={styles.centerControls}>
            <ControlButton
              label="快退 10 秒"
              icon="rewind"
              onPress={() => seekTo(currentTime - 10)}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={paused ? '播放' : '暂停'}
              style={({ pressed }) => [
                styles.playButton,
                pressed && styles.controlPressed,
              ]}
              onPress={togglePaused}
            >
              <AppIcon
                name={paused ? 'play' : 'pause'}
                size={30}
                color={colors.onPrimary}
              />
            </Pressable>
            <ControlButton
              label="快进 10 秒"
              icon="forward"
              onPress={() => seekTo(currentTime + 10)}
            />
          </View>

          <View style={styles.bottomControls}>
            <Pressable
              accessibilityRole="adjustable"
              accessibilityLabel="播放进度"
              accessibilityValue={{
                min: 0,
                max: Math.round(duration),
                now: Math.round(currentTime),
                text: `${formatTime(currentTime)} / ${formatTime(duration)}`,
              }}
              style={styles.progressTouch}
              onLayout={handleProgressLayout}
              onPress={seekFromPress}
            >
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0}%`,
                    },
                  ]}
                />
              </View>
            </Pressable>
            <View style={styles.timeRow}>
              <Text style={styles.timeText}>
                {formatTime(currentTime)} / {formatTime(duration)}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="全屏播放"
                hitSlop={8}
                style={({ pressed }) => [
                  styles.fullscreenButton,
                  pressed && styles.controlPressed,
                ]}
                onPress={() => videoRef.current?.presentFullscreenPlayer()}
              >
                <AppIcon name="fullscreen" size={22} color={colors.onPrimary} />
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {showLoading && !error ? (
        <View style={styles.overlay} accessibilityRole="progressbar">
          <ActivityIndicator color={colors.onPrimary} size="large" />
          <Text style={styles.overlayText}>
            {resolving ? '正在解析播放地址…' : '正在缓冲…'}
          </Text>
        </View>
      ) : null}

      {error ? (
        <View style={styles.overlay} accessibilityRole="alert">
          <Text style={styles.errorTitle}>暂时无法播放</Text>
          <Text style={styles.errorMessage} numberOfLines={3}>
            {error}
          </Text>
          {onRetry ? (
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.retryButton,
                pressed && styles.retryPressed,
              ]}
              onPress={onRetry}
            >
              <Text style={styles.retryText}>重新解析</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function ControlButton({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: 'rewind' | 'forward';
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.controlButton,
        pressed && styles.controlPressed,
      ]}
      onPress={onPress}
    >
      <AppIcon name={icon} size={26} color={colors.onPrimary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    aspectRatio: 16 / 9,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  player: {
    flex: 1,
  },
  touchLayer: {
    ...StyleSheet.absoluteFill,
  },
  controls: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'space-between',
    padding: spacing.sm,
    backgroundColor: 'rgba(2, 6, 23, 0.48)',
  },
  centerControls: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
  },
  controlButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
  },
  playButton: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 30,
    backgroundColor: 'rgba(53, 106, 230, 0.92)',
  },
  controlPressed: { opacity: 0.68 },
  bottomControls: { gap: 2 },
  progressTouch: {
    height: 24,
    justifyContent: 'center',
  },
  progressTrack: {
    height: 4,
    overflow: 'hidden',
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: colors.primary,
  },
  timeRow: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timeText: {
    color: colors.onPrimary,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
  },
  fullscreenButton: {
    width: 40,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.sm,
    backgroundColor: 'rgba(3, 7, 18, 0.88)',
  },
  overlayText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  errorTitle: {
    color: colors.onPrimary,
    fontSize: 17,
    fontWeight: '700',
  },
  errorMessage: {
    color: '#cbd5e1',
    textAlign: 'center',
    fontSize: 13,
    lineHeight: 19,
  },
  retryButton: {
    minHeight: 44,
    marginTop: spacing.xxs,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    backgroundColor: colors.onPrimary,
  },
  retryPressed: { opacity: 0.72 },
  retryText: { color: colors.primary, fontWeight: '700' },
});
