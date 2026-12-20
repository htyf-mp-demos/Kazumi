import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Brightness from 'expo-brightness';
import { SourceVolumeGesture } from './source-volume-gesture';
import { addNativeVolumeListener, getNativeVolume, setNativeVolume, retainNativeVolumeUI } from './native-volume';

/** App-scoped screen brightness and system volume, matching the mobile source.
 * No system-brightness permission or global Android setting is requested. */
export function usePlayerAdjustments(
  onError: (message: string) => void,
  onExternalVolume?: () => void,
) {
  const [volumePercent, setVolumePercent] = useState(-1),
    [brightness, setBrightness] = useState(0);
  const failure = useRef(onError);
  failure.current = onError;
  const external = useRef(onExternalVolume);
  external.current = onExternalVolume;
  const revision = useRef({ volume: 0, brightness: 0 });
  const pendingBrightness = useRef(Promise.resolve());
  const brightnessSamples = useRef({ issued: 0, accepted: 0 });
  const pendingVolume = useRef(Promise.resolve());
  const active = useRef(true);
  const volumeValue = useRef(-1);
  const volumeGesture = useMemo(
    () =>
      new SourceVolumeGesture({
        getVolume: () => volumeValue.current,
        setVolume: percent => {
          revision.current.volume++;
          volumeValue.current = percent;
          if (active.current) setVolumePercent(percent);
        },
        sync: async percent => {
          if (active.current) {
            try {
              await setNativeVolume(percent / 100);
            } catch {}
          }
        },
      }),
    [],
  );
  useEffect(() => {
    active.current = true;
    let subscribed = true;
    volumeGesture.activate();
    // Source hides the system HUD during playback and restores it on exit.
    // On Android the shared module also replaces the Activity's key listener,
    // so leave that global behavior untouched until it can be isolated.
    const releaseVolumeUI = Platform.OS === 'ios' ? retainNativeVolumeUI() : () => {};
    let originalBrightness: number | undefined;
    const brightnessRevision = revision.current.brightness;
    pendingBrightness.current = Brightness.getBrightnessAsync()
      .then(value => {
        originalBrightness = value;
        if (
          subscribed &&
          revision.current.brightness === brightnessRevision
        )
          setBrightness(value);
      })
      .catch(() => undefined);
    const volumeRevision = revision.current.volume;
    void getNativeVolume()
      .then(value => {
        if (subscribed && revision.current.volume === volumeRevision) {
          volumeValue.current = value * 100;
          setVolumePercent(value * 100);
        }
      })
      .catch(() => undefined);
    const off = addNativeVolumeListener(value => {
      if (!subscribed || volumeGesture.isSeeking) return;
      revision.current.volume++;
      volumeGesture.externalChanged();
      volumeValue.current = value * 100;
      setVolumePercent(value * 100);
      external.current?.();
    });
    return () => {
      subscribed = false;
      active.current = false;
      volumeGesture.dispose();
      off();
      releaseVolumeUI();
      // This shared host must not retain another mini-program's brightness override.
      pendingBrightness.current = pendingBrightness.current
        .then(async () => {
          if (Platform.OS === 'android')
            await Brightness.restoreSystemBrightnessAsync();
          else if (originalBrightness !== undefined)
            await Brightness.setBrightnessAsync(originalBrightness);
        })
        .catch(() => undefined);
    };
  }, [volumeGesture]);
  const changeBrightness = useCallback((value: number) => {
    const next = Math.max(0, Math.min(1, value)),
      request = ++revision.current.brightness;
    setBrightness(next);
    pendingBrightness.current = pendingBrightness.current.then(async () => {
      if (!active.current || request !== revision.current.brightness) return;
      try {
        await Brightness.setBrightnessAsync(next);
      } catch {
        if (active.current) failure.current('此设备暂时无法调节屏幕亮度');
      }
    });
  }, []);
  // Source's periodic read updates the panel only; it is not a new brightness
  // command and does not revise/reorder in-flight gesture writes.
  const readBrightness = useCallback(async () => {
    const request = revision.current.brightness;
    await pendingBrightness.current;
    if (!active.current || request !== revision.current.brightness) return;
    const samples = brightnessSamples.current;
    const sample = ++samples.issued;
    const value = await Brightness.getBrightnessAsync();
    if (!active.current || request !== revision.current.brightness ||
        sample <= samples.accepted) return;
    samples.accepted = sample;
    return value;
  }, []);
  const applyReadBrightness = useCallback((value: number) => {
    if (active.current) setBrightness(value);
  }, []);
  const changeVolume = useCallback((value: number) => {
    const next = Math.max(0, Math.min(1, value));
    revision.current.volume++;
    volumeValue.current = next * 100;
    setVolumePercent(next * 100);
    pendingVolume.current = pendingVolume.current.then(async () => {
      if (!active.current) return;
      try {
        await setNativeVolume(next);
      } catch {
        if (active.current) failure.current('此设备暂时无法调节系统音量');
      }
    });
  }, []);
  return {
    volume: volumePercent / 100,
    volumePercent,
    brightness,
    changeBrightness,
    changeVolume,
    volumeGesture,
    readBrightness,
    applyReadBrightness,
  };
}
