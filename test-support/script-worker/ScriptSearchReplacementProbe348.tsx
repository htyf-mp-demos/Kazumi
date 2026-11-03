import React, { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SourceThemeProvider } from '@/theme/SourceThemeProvider';
import { CollectorProvider, useCollector } from '@/collector/CollectorProvider';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { createDefaultDrpy3Runtime } from '@/collector/script/drpy3-assets-default';
import type { ScriptHostRequest } from '@/collector/script/script-worker-session';
import { SourceSearchSession } from '@/services/source-search';

const code = `export default {
  meta:{title:'replacement fixture',host:'https://fixture.test'},
  async search(ctx, word) {
    if (word === 'old') {
      await ctx.req('https://fixture.test/started');
      await new Promise(resolve => setTimeout(resolve, 30000));
    }
    return {list:[{vod_id:word+'-id',vod_name:word+'-result'}]};
  }
};`;
const rule = {...createEmptyPluginRule(), name:'search348',scriptSource:{format:'drpy3' as const,code}};
const report = (value:object) => fetch('http://127.0.0.1:55168/report?result='+encodeURIComponent(JSON.stringify(value))).catch(() => undefined);

function Runner({started}: {started:React.MutableRefObject<(() => void) | null>}) {
  const {getRuleEngine} = useCollector();
  useEffect(() => {
    let alive = true, sent = false;
    const events:{keyword:string;status:string}[] = [];
    const finish = (value:object) => {if(alive && !sent) {sent=true; void report(value);}};
    const engine = getRuleEngine();
    const session = new SourceSearchSession((r,word,signal) => engine.search(r,word,signal), group => {
      events.push({keyword:group.keyword,status:group.status});
      if (group.keyword === 'new' && group.status !== 'pending') {
        finish({pass:group.status === 'success' && group.response?.data[0]?.src === 'new-id',events,
          result:'response' in group ? group.response : undefined});
      }
    }, {markSearchValid:() => {}});
    started.current = () => {void session.query(rule,'new');};
    const timeout = setTimeout(() => finish({pass:false,stage:'timeout',events}), 15000);
    void session.query(rule,'old');
    return () => {alive=false; started.current=null; clearTimeout(timeout); session.dispose();};
  },[getRuleEngine,started]);
  return <View />;
}
export function ScriptSearchReplacementProbe348() {
  const started = useRef<(() => void) | null>(null);
  const config = useMemo(() => createDefaultDrpy3Runtime((): ScriptHostRequest => async operation => {
    if (operation !== 'request') throw Error('unexpected operation');
    setTimeout(() => started.current?.(),0);
    return {content:'ok',headers:{status:'HTTP 200'}};
  }), []);
  return <GestureHandlerRootView style={{flex:1}}><SafeAreaProvider><SourceThemeProvider>
    <CollectorProvider scriptRuntime={config}><Runner started={started} /></CollectorProvider>
  </SourceThemeProvider></SafeAreaProvider></GestureHandlerRootView>;
}
