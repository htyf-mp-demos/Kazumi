import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { addNativeNetworkListener, getNativeNetworkState } from './native-network';
import type { AppSettings } from '@/stores/settings-store';

export type LowMemoryPolicy = AppSettings['lowMemoryPolicy'];
/** Source VideoPage restores Duration.inSeconds, not a fractional/end-of-file seek. */
/** Source HistoryRepository treats the final five seconds as watched. Unknown duration stays resumable. */
export function sourceSavedProgressMs(progressMs: number, durationMs = 0) {
  const progress = Number.isFinite(progressMs)
    ? Math.max(0, Math.round(progressMs))
    : 0;
  return durationMs > 0 && progress >= durationMs - 5000 ? 0 : progress;
}
export function sourceResumedNearEnd(startMs: number, durationMs: number) {
  return startMs > 0 && durationMs > 0 && startMs >= durationMs - 5000;
}
export function sourceResumeMs(progressMs: number) {
  return Number.isFinite(progressMs)
    ? Math.max(0, Math.floor(progressMs / 1000) * 1000)
    : 0;
}
export const memoryModes = [
  {
    value: 'auto',
    label: '跟随网络',
    description: '移动数据自动开启，WLAN / 有线网络自动关闭',
  },
  {
    value: 'always',
    label: '始终开启',
    description: '所有网络均减少缓存，降低内存占用',
  },
  {
    value: 'never',
    label: '始终关闭',
    description: '使用完整缓存，移动数据下也不自动开启',
  },
] as const;

/** Unknown / disconnected observations retain the last known network policy. */
export function meteredNetwork(type: string, previous: boolean): boolean {
  if (type === 'wifi' || type === 'ethernet') return false;
  if (type === 'cellular' || type === 'mobile') return true;
  return previous;
}
let lastMetered = false;
export function useMeteredNetwork() {
  const [metered, setMetered] = useState(lastMetered);
  useEffect(() => {
    let live = true,
      revision = 0;
    const update = (state: { type: string }) => {
      if (!live) return;
      lastMetered = meteredNetwork(state.type, lastMetered);
      setMetered(lastMetered);
    };
    const refresh = () => {
      const request = ++revision;
      const timer = setTimeout(() => {
        if (revision === request) revision++;
      }, 3000);
      void getNativeNetworkState()
        .then(state => {
          if (request === revision) update(state);
        })
        .catch(() => undefined)
        .finally(() => clearTimeout(timer));
    };
    const off = addNativeNetworkListener(state => {
      revision++;
      update(state);
    });
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    refresh();
    return () => {
      live = false;
      off();
      subscription.remove();
    };
  }, []);
  return metered;
}
export function lowMemoryEnabled(
  policy: LowMemoryPolicy,
  metered: boolean,
  uri = '',
) {
  return (
    policy === 'always' ||
    (policy === 'auto' && metered && !/^(file|content|asset):/i.test(uri))
  );
}
export function memoryStatus(policy: LowMemoryPolicy, metered: boolean) {
  if (policy === 'always') return '已手动开启 · 所有网络均减少缓存';
  if (policy === 'never')
    return metered
      ? '已手动关闭 · 移动数据使用完整缓存'
      : '已手动关闭 · 使用完整缓存';
  return metered
    ? '已自动开启 · 移动数据下减少缓存'
    : '已自动关闭 · 非移动网络使用完整缓存';
}

/** AVPlayer/ExoPlayer expose time budgets, rather than mpv's byte cache limits.
 * TODO(htyf-native): exact 2 MiB / 1500 MiB demuxer budgets require host support;
 * this time-budget adaptation is recorded in docs/htyf-migration-gaps.md. */
export function playbackBufferPolicy(lowMemory: boolean) {
  return {
    preferredForwardBufferDuration: lowMemory ? 5 : 0,
    bufferConfig: {
      minBufferMs: lowMemory ? 1000 : 15000,
      maxBufferMs: lowMemory ? 5000 : 50000,
      bufferForPlaybackMs: lowMemory ? 500 : 2500,
      bufferForPlaybackAfterRebufferMs: lowMemory ? 1000 : 5000,
      backBufferDurationMs: lowMemory ? 0 : 120000,
    },
  };
}

/** RN Video reports Android and iOS errors with different shapes. */
export function nativePlaybackErrorMessage(error: unknown): string {
  if (typeof error === 'string' && error.trim()) return error;
  if (error && typeof error === 'object') {
    const fields = error as Record<string, unknown>;
    for (const key of [
      'errorString',
      'localizedDescription',
      'localizedFailureReason',
      'errorException',
      'error',
    ]) {
      const value = fields[key];
      if (typeof value === 'string' && value.trim()) return value;
    }
  }
  return '视频加载失败';
}

/** Source PlayerErrorMapper; raw diagnostics are opt-in, actionable errors are not. */
export function playbackErrorNotice(
  message: string,
  isBuffering: boolean,
  showRaw: boolean,
  uri: string,
) {
  if (
    message.includes('Failed to recognize file format') ||
    (isBuffering && message.includes('Failed to open'))
  )
    return {
      message: '加载失败, 请尝试更换其他视频来源',
      duration: 2000,
      actionLabel: 'Dismiss',
    };
  if (showRaw)
    return {
      message: `播放器内部错误 ${message} ${uri}`,
      duration: 5000,
      actionLabel: 'Dismiss',
    };
  return { message: '', duration: 2000 };
}
