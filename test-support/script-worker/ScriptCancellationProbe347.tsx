import React, { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SourceThemeProvider } from '@/theme/SourceThemeProvider';
import { CollectorProvider, useCollector } from '@/collector/CollectorProvider';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { createDefaultDrpy3Runtime } from '@/collector/script/drpy3-assets-default';
import type { ScriptHostRequest } from '@/collector/script/script-worker-session';

const code = `export default {
  meta:{title:'cancel fixture',host:'https://fixture.test'},
  async play(ctx,flag,id) {
    if(id==='first') {
      await ctx.req('https://fixture.test/started');
      await new Promise(resolve => setTimeout(resolve, 30000));
    }
    return {parse:0,url:'https://cdn.test/'+id+'.mp4'};
  }
};`;
const rule = {...createEmptyPluginRule(),name:'cancel347',scriptSource:{format:'drpy3' as const,code}};
const roads = [{name:'line',playFlag:'line',data:['first','second'],identifier:['1','2']}];
const report = (result:object) => fetch('http://127.0.0.1:55166/report?result=' + encodeURIComponent(JSON.stringify(result))).catch(() => undefined);

function Runner({control, started}: {control:AbortController; started:React.MutableRefObject<boolean>}) {
  const {getRuleEngine} = useCollector();
  useEffect(() => {
    let alive = true, sent = false;
    const finish = (value:object) => {if (alive && !sent) {sent=true; void report(value);}};
    const timeout = setTimeout(() => finish({pass:false,stage:'timeout'}), 90000);
    void (async () => {
      const engine = getRuleEngine();
      const first = engine.resolveVideo(rule,'first',{
        scriptSelection:{roads,roadIndex:0,episodeIndex:0},signal:control.signal,
      });
      const second = engine.resolveVideo(rule,'second',{
        scriptSelection:{roads,roadIndex:0,episodeIndex:1},
      });
      const [a,b] = await Promise.allSettled([first,second]);
      const success = b.status === 'fulfilled' && b.value.url === 'https://cdn.test/second.mp4';
      finish({pass:started.current && control.signal.aborted && a.status === 'rejected' && success,
        started:started.current, first:a.status, second:b.status,
        ...(b.status === 'rejected' ? {error:String(b.reason)} : {})});
    })().catch(error => finish({pass:false,stage:'probe',error:String(error)}));
    return () => {alive=false;clearTimeout(timeout);control.abort();};
  }, [control,getRuleEngine,started]);
  return <View />;
}

/** Two simultaneous requests share the real runtime; only the first is cancelled. */
export function ScriptCancellationProbe347() {
  const control = useMemo(() => new AbortController(), []), started = useRef(false);
  const config = useMemo(() => createDefaultDrpy3Runtime((): ScriptHostRequest => async operation => {
    if (operation !== 'request') throw Error('unexpected operation');
    started.current = true;
    setTimeout(() => control.abort(), 0);
    return {content:'ok',headers:{status:'HTTP 200'}};
  }), [control]);
  return <GestureHandlerRootView style={{flex:1}}><SafeAreaProvider><SourceThemeProvider>
    <CollectorProvider scriptRuntime={config}><Runner control={control} started={started} /></CollectorProvider>
  </SourceThemeProvider></SafeAreaProvider></GestureHandlerRootView>;
}
