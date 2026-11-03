import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SourceThemeProvider } from '@/theme/SourceThemeProvider';
import { CollectorProvider, useCollector } from '@/collector/CollectorProvider';
import { createDefaultDrpy3Runtime } from '@/collector/script/drpy3-assets-default';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { VideoPlayer, type PlayerHandle } from '@/components/VideoPlayer';
import type { VideoSource } from '@/collector/models/video-source';

const code = `export default {
  meta:{title:'candidate fixture',host:'https://fixture.test'},
  async play() { return {parse:0,urls:['empty','','video','http://127.0.0.1:55138/video.mp4']}; }
};`;
const report = (value:object) => fetch('http://127.0.0.1:55138/report?result=' + encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
function Runner() {
  const { getRuleEngine } = useCollector();
  const [media, setMedia] = useState<VideoSource | null>(null);
  const player = useRef<PlayerHandle>(null), sent = useRef(false), loads = useRef(0);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => { if (active && !sent.current) { sent.current = true; void report({pass:false,stage:'timeout'}); } }, 90000);
    void (async () => {
      try {
        const rule = {...createEmptyPluginRule(),name:'candidate',scriptSource:{format:'drpy3' as const,code}};
        const roads = [{name:'line',playFlag:'line',data:['episode'],identifier:['1']}];
        const result = await getRuleEngine().resolveVideo(rule, 'episode', {scriptSelection:{roads,roadIndex:0,episodeIndex:0}});
        if (active) setMedia(result);
      } catch (error) { if (active && !sent.current) { sent.current = true; await report({pass:false,stage:'resolve',error:String(error)}); } }
    })();
    return () => { active = false; clearTimeout(timer); };
  }, [getRuleEngine]);
  return <View style={{flex:1,paddingTop:100}}>{media ? <View style={{height:220}}>
    <VideoPlayer ref={player} uri={media.url} headers={media.headers} title="候选播放验证" startPositionMs={0}
      onLoad={() => { loads.current++; player.current?.resume(); }}
      onProgressMs={ms => { if (ms >= 3000 && !sent.current) { sent.current = true; void report({pass:true,progressMs:Math.floor(ms),loads:loads.current}); } }}
      onError={error => { if (!sent.current) { sent.current = true; void report({pass:false,stage:'video',error}); } }} />
  </View> : null}</View>;
}
/** Development-only integration probe; the source and video are local fixtures. */
export function ScriptCandidatePlaybackProbe318() {
  const config = useMemo(() => createDefaultDrpy3Runtime(() => async () => { throw Error('unexpected network'); }), []);
  return <GestureHandlerRootView style={{flex:1}}><SafeAreaProvider><SourceThemeProvider>
    <CollectorProvider scriptRuntime={config}><Runner /></CollectorProvider>
  </SourceThemeProvider></SafeAreaProvider></GestureHandlerRootView>;
}
