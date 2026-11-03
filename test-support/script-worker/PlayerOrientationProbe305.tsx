import React, { useEffect, useRef, useState } from 'react';
import { Dimensions, NativeModules, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { SourceThemeProvider } from '@/theme/SourceThemeProvider';
import { SourceVideoPageLayout } from '@/components/SourceVideoPageLayout';
import { VideoPlayer } from '@/components/VideoPlayer';
import { lockPlayerLandscape, restorePlayerPortrait, unlockPlayerOrientations } from '@/services/player-orientation';
import { useSettingsStore } from '@/stores/settings-store';

const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
const size = () => {
  const { width, height } = Dimensions.get('window');
  return { width, height };
};
async function until(test: () => boolean, failure: () => string, max = 100) {
  for (let i = 0; i < max; i++) {
    if (test()) return;
    await wait(100);
  }
  throw Error(failure());
}

/** Local media fixture; verifies native playback continuity, not rule parsing. */
export function PlayerOrientationProbe305() {
  const [fullscreen, setFullscreen] = useState(false);
  const [status, setStatus] = useState('local player probe loading');
  const progress = useRef(0), loads = useRef(0), error = useRef('');
  useEffect(() => {
    let live = true, stage = 'module';
    useSettingsStore.getState().set('autoPlay', true);
    void (async () => {
      try {
        if (!NativeModules.Orientation) throw Error('Orientation native module unavailable');
        stage = 'initial playback';
        await until(() => progress.current >= 1000 || Boolean(error.current), () => 'initial playback timed out');
        if (error.current) throw Error(error.current);
        const before = progress.current;
        stage = 'landscape playback';
        setFullscreen(true);
        await lockPlayerLandscape();
        await until(() => size().width > size().height, () => 'landscape unavailable');
        await until(() => progress.current >= before + 1000 || Boolean(error.current), () => 'landscape playback stalled');
        if (error.current) throw Error(error.current);
        const during = progress.current;
        stage = 'portrait playback';
        setFullscreen(false);
        await restorePlayerPortrait();
        await until(() => size().height > size().width, () => 'portrait unavailable');
        await until(() => progress.current >= during + 1000 || Boolean(error.current), () => 'portrait playback stalled');
        if (error.current) throw Error(error.current);
        const after = progress.current;
        if (loads.current !== 1) throw Error('native player loaded ' + loads.current + ' times');
        const result = JSON.stringify({ pass: true, before, during, after, loads: loads.current, size: size() });
        if (live) setStatus(result);
        await fetch('http://127.0.0.1:55125/report?result=' + encodeURIComponent(result));
      } catch (failure) {
        const result = JSON.stringify({ pass: false, stage, progress: progress.current,
          loads: loads.current, size: size(), error: String(failure) });
        if (live) setStatus(result);
        await fetch('http://127.0.0.1:55125/report?result=' + encodeURIComponent(result)).catch(() => {});
      } finally { await unlockPlayerOrientations().catch(() => {}); }
    })();
    return () => { live = false; };
  }, []);
  return <SourceThemeProvider><SafeAreaProvider><GestureHandlerRootView style={{ flex: 1 }}>
    <BottomSheetModalProvider><SourceVideoPageLayout fullscreen={fullscreen} disableAnimations
      tabs={<View><Text>{status}</Text></View>} renderPlayer={layout => <VideoPlayer
        uri="http://127.0.0.1:55125/video.mp4" playbackSession={1} fullscreen={fullscreen}
        fillsWindow={layout.fillsWindow} disableAnimations onLoad={() => { loads.current++; }}
        onProgressMs={value => { progress.current = value; }} onError={message => { error.current = message; }}
      />} /></BottomSheetModalProvider>
  </GestureHandlerRootView></SafeAreaProvider></SourceThemeProvider>;
}
