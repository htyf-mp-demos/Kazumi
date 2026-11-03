import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SourceThemeProvider } from '@/theme/SourceThemeProvider';
import { CollectorProvider, useCollector } from '@/collector/CollectorProvider';
import { createDefaultDrpy3Runtime } from '@/collector/script/drpy3-assets-default';
import { createDefaultScriptNetworkHost } from '@/collector/script/script-network-policy';
import { createDrpyRuleFromFile } from '@/services/script-rule-import';
import { sourcePluginController } from '@/stores/plugin-catalog-store';
import { usePluginStore } from '@/stores/plugin-store';
import { VideoPlayer, type PlayerHandle } from '@/components/VideoPlayer';
import type { VideoSource } from '@/collector/models/video-source';
import { exampleSource } from './ScriptCctvSource343';

const report = (value: object) => fetch(
  'http://127.0.0.1:55162/report?result=' + encodeURIComponent(JSON.stringify(value)),
).catch(() => undefined);
function Runner() {
  const { getRuleEngine } = useCollector();
  const [media, setMedia] = useState<VideoSource | null>(null);
  const player = useRef<PlayerHandle>(null), sent = useRef(false);
  const counts = useRef({ results:0, episodes:0 });
  const loads = useRef(0);
  useEffect(() => {
    let active = true, stage = 'install';
    const timeout = setTimeout(() => {
      if (active && !sent.current) { sent.current = true; void report({ pass:false, stage:'timeout' }); }
    }, 90000);
    void (async () => {
      try {
        const rule = createDrpyRuleFromFile('央视-dr3.js', exampleSource);
        await sourcePluginController.updatePlugins([rule]);
        const stored = usePluginStore.getState().installedRules.find(value => value.name === rule.name);
        if (!stored?.scriptSource) throw Error('script was not installed');
        const engine = getRuleEngine();
        stage = 'search';
        const search = await engine.search(stored, '新闻');
        if (!search.data.length) throw Error('no results');
        stage = 'detail';
        const roads = await engine.fetchRoads(stored, search.data[0].src);
        if (!roads[0]?.data.length) throw Error('no episodes');
        stage = 'resolve';
        const video = await engine.resolveVideo(stored, roads[0].data[0], {
          scriptSelection:{ roads, roadIndex:0, episodeIndex:0 },
        });
        counts.current = { results:search.data.length, episodes:roads[0].data.length };
        if (active) setMedia(video);
      } catch (error) {
        if (active && !sent.current) { sent.current = true; await report({ pass:false, stage, error:String(error) }); }
      }
    })();
    return () => { active = false; clearTimeout(timeout); };
  }, [getRuleEngine]);
  return <View style={{ flex:1, paddingTop:100 }}>{media ? <View style={{ height:220 }}>
    <VideoPlayer ref={player} uri={media.url} headers={media.headers} startPositionMs={0} title="脚本规则播放验证"
      onLoad={() => {loads.current++; player.current?.resume();}}
      onProgressMs={ms => { if (ms >= 3000 && !sent.current) {
        sent.current = true; void report({ pass:true, ...counts.current, progressMs:Math.floor(ms), loads:loads.current });
      } }}
      onError={message => { if (!sent.current) { sent.current = true; void report({ pass:false, stage:'video', error:message }); } }} />
  </View> : null}</View>;
}

/** Test App uses the same default runtime as App, with isolated test storage. */
export function ScriptLivePlaybackProbe343() {
  const config = useMemo(() => createDefaultDrpy3Runtime(() => createDefaultScriptNetworkHost()), []);
  return <GestureHandlerRootView style={{ flex:1 }}><SafeAreaProvider><SourceThemeProvider>
    <CollectorProvider scriptRuntime={config}><Runner /></CollectorProvider>
  </SourceThemeProvider></SafeAreaProvider></GestureHandlerRootView>;
}
