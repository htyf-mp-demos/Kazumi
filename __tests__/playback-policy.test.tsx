import React from 'react';
import Renderer from 'react-test-renderer';
import * as network from '@/services/native-network';
import {
  lowMemoryEnabled,
  meteredNetwork,
  useMeteredNetwork,
  playbackErrorNotice,
  sourceResumeMs,
} from '@/services/playback-policy';
import { defaultSettings, useSettingsStore } from '@/stores/settings-store';

afterEach(() => {
  jest.restoreAllMocks();
  useSettingsStore.getState().reset();
});
it('restores the source whole-second offset so the final fractional frame is not an initial EOF seek', () => {
  expect(sourceResumeMs(7958)).toBe(7000);
  expect(sourceResumeMs(12999)).toBe(12000);
  expect(sourceResumeMs(999)).toBe(0);
  expect(sourceResumeMs(-1)).toBe(0);
  expect(sourceResumeMs(NaN)).toBe(0);
});

it('shows source actionable errors independently of optional raw diagnostics', () => {
  expect(
    playbackErrorNotice('Failed to open video', false, false, 'url').message,
  ).toBe('');
  expect(
    playbackErrorNotice('Failed to open video', true, false, 'url'),
  ).toMatchObject({
    message: '加载失败, 请尝试更换其他视频来源',
    duration: 2000,
    actionLabel: 'Dismiss',
  });
  expect(
    playbackErrorNotice(
      'unknown error',
      false,
      true,
      'https://video.test/movie',
    ),
  ).toMatchObject({
    message: '播放器内部错误 unknown error https://video.test/movie',
    duration: 5000,
    actionLabel: 'Dismiss',
  });
});

it('does not apply the automatic mobile-data cache limit to local playback', () => {
  const cellular = meteredNetwork('cellular', false);
  expect(lowMemoryEnabled('auto', cellular, 'https://cdn.test/stream')).toBe(
    true,
  );
  expect(
    lowMemoryEnabled('auto', cellular, 'file:///Documents/video.m3u8'),
  ).toBe(false);
  expect(
    lowMemoryEnabled('always', false, 'file:///Documents/video.m3u8'),
  ).toBe(true);
  expect(lowMemoryEnabled('never', cellular, 'https://cdn.test/stream')).toBe(
    false,
  );
  expect(meteredNetwork('unknown', cellular)).toBe(true);
  expect(meteredNetwork('wifi', cellular)).toBe(false);
});

it('ignores a stale network fetch after a newer subscription observation and cleans up', async () => {
  let resolve!: (
    value: Awaited<ReturnType<typeof network.getNativeNetworkState>>,
  ) => void;
  let listener!: Parameters<typeof network.addNativeNetworkListener>[0];
  const off = jest.fn();
  jest.spyOn(network, 'getNativeNetworkState').mockImplementation(
    () =>
      new Promise(done => {
        resolve = done;
      }),
  );
  jest.spyOn(network, 'addNativeNetworkListener').mockImplementation(callback => {
    listener = callback;
    return off;
  });
  let current = false;
  function Probe() {
    current = useMeteredNetwork();
    return null;
  }
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(<Probe />);
  });
  await Renderer.act(async () => {
    listener({
      type: 'cellular',
      isConnected: true,
      isInternetReachable: true,
    });
  });
  expect(current).toBe(true);
  await Renderer.act(async () => {
    resolve({ type: 'wifi', isConnected: true, isInternetReachable: true });
  });
  expect(current).toBe(true);
  await Renderer.act(async () => {
    listener({ type: 'wifi', isConnected: true, isInternetReachable: true });
  });
  expect(current).toBe(false);
  await Renderer.act(async () => tree.unmount());
  expect(off).toHaveBeenCalledTimes(1);
});

it('resets playback in one storage transition while preserving unrelated preferences', () => {
  const store = useSettingsStore.getState();
  store.set('themeMode', 'dark');
  store.set('defaultPlaySpeed', 2.75);
  store.set('lowMemoryPolicy', 'always');
  store.set('brightnessVolumeGesture', false);
  store.set('defaultAspectRatioType', '4:3');
  store.set('forceAdBlocker', true);
  const changed = jest.fn(),
    off = useSettingsStore.subscribe(changed);
  store.resetPlayer();
  off();
  expect(changed).toHaveBeenCalledTimes(1);
  expect(useSettingsStore.getState().settings).toMatchObject({
    defaultPlaySpeed: defaultSettings.defaultPlaySpeed,
    lowMemoryPolicy: 'auto',
    brightnessVolumeGesture: true,
    defaultAspectRatioType: 'contain',
    forceAdBlocker: false,
    themeMode: 'dark',
  });
});
