import React, { useEffect, useState } from 'react';
import { Dimensions, NativeModules, Text, View } from 'react-native';
import { lockPlayerLandscape, restorePlayerPortrait, unlockPlayerOrientations } from '@/services/player-orientation';

const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
const current = () => {
  const { width, height } = Dimensions.get('window');
  return { width, height };
};
async function waitFor(test: (size: ReturnType<typeof current>) => boolean) {
  for (let i = 0; i < 60; i++) {
    const size = current();
    if (test(size)) return size;
    await wait(100);
  }
  throw Error('orientation did not change: ' + JSON.stringify(current()));
}

/** Temporary local-only probe. It does not exercise the player or its UI. */
export function OrientationProbe305() {
  const [status, setStatus] = useState('orientation probe loading');
  useEffect(() => {
    let live = true, stage = 'module';
    void (async () => {
      try {
        if (!NativeModules.Orientation) throw Error('Orientation native module unavailable');
        stage = 'initial portrait';
        const initial = await waitFor(size => size.height > size.width);
        stage = 'landscape';
        await lockPlayerLandscape();
        const landscape = await waitFor(size => size.width > size.height);
        stage = 'portrait';
        await restorePlayerPortrait();
        const portrait = await waitFor(size => size.height > size.width);
        stage = 'rapid enter exit';
        const entering = lockPlayerLandscape();
        const exiting = restorePlayerPortrait();
        await Promise.all([entering, exiting]);
        await wait(1500);
        const rapid = current();
        if (rapid.height <= rapid.width) throw Error('rapid exit is still landscape');
        const result = JSON.stringify({ pass: true, initial, landscape, portrait, rapid });
        if (live) setStatus(result);
        await fetch('http://127.0.0.1:55124/report?result=' + encodeURIComponent(result));
      } catch (error) {
        const result = JSON.stringify({ pass: false, stage, size: current(), error: String(error) });
        if (live) setStatus(result);
        await fetch('http://127.0.0.1:55124/report?result=' + encodeURIComponent(result)).catch(() => {});
      } finally { await unlockPlayerOrientations().catch(() => {}); }
    })();
    return () => { live = false; };
  }, []);
  return <View style={{ flex: 1, paddingTop: 100 }}><Text>{status}</Text></View>;
}
