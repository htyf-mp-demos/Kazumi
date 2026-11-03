import React, {useEffect, useMemo, useRef} from 'react';
import {View} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {SourceThemeProvider} from '@/theme/SourceThemeProvider';
import {CollectorProvider, useCollector} from '@/collector/CollectorProvider';
import {createEmptyPluginRule} from '@/collector/models/plugin-rule';
import {createDefaultDrpy3Runtime} from '@/collector/script/drpy3-assets-default';
import type {ScriptHostRequest} from '@/collector/script/script-worker-session';

const code = String.raw`import {defineSource} from 'dr\x70y3'; import {lazy} from './\u0064ir/parent.js'; export default defineSource({meta:{title:'escaped fixture',host:'https://fixture.test'},async search(){const text=await import('./v\u0061lue.js'); const e=await import('drpy\u0033'); return {list:[{vod_id:'ok',vod_name:text.value+'|'+await lazy()+'|'+typeof e.defineSource}]};}});`;
const rule = {...createEmptyPluginRule(),name:'escaped350',baseUrl:'https://fixture.test',scriptSource:{format:'drpy3' as const,code,sourceUrl:'https://fixture.test/main.js'}};
const report = (value:object) => fetch('http://127.0.0.1:55884/report?result='+encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
function Runner({requests}:{requests:React.MutableRefObject<string[]>}) {
  const {getRuleEngine} = useCollector();
  useEffect(() => {
    let alive=true, sent=false;
    const finish=(value:object) => {if(alive && !sent) {sent=true; void report(value);}};
    const timer=setTimeout(() => finish({pass:false,stage:'timeout',requests:requests.current}),45000);
    void getRuleEngine().search(rule,'query').then(result => finish({pass:result.data[0]?.name==='one|sub:child|function',result,requests:requests.current}))
      .catch(error => finish({pass:false,error:String(error),requests:requests.current}));
    return () => {alive=false; clearTimeout(timer);};
  },[getRuleEngine,requests]);
  return <View />;
}
export function ScriptEscapedImportProbe350() {
  const requests=useRef<string[]>([]);
  const config=useMemo(() => createDefaultDrpy3Runtime(():ScriptHostRequest => async (operation,args) => {
    if(operation!=='request' || !args || typeof args!=='object' || !('url' in args)) throw Error('unexpected request');
    const url=String(args.url); requests.current.push(url);
    const contents:Record<string,string>={
      'https://fixture.test/dir/parent.js':"export async function lazy(){return `sub:${(await import('./child.js')).value}`;}",
      'https://fixture.test/value.js':"export const value='one';",
      'https://fixture.test/name.js':"export const name='result';",
      'https://fixture.test/result.js':"export const value='two';",
      'https://fixture.test/dir/child.js':"export const value='child';",
    };
    if (!(url in contents)) throw Error('unexpected URL '+url);
    return {content:contents[url],headers:{status:'HTTP 200'}};
  }),[]);
  return <GestureHandlerRootView style={{flex:1}}><SafeAreaProvider><SourceThemeProvider>
    <CollectorProvider scriptRuntime={config}><Runner requests={requests}/></CollectorProvider>
  </SourceThemeProvider></SafeAreaProvider></GestureHandlerRootView>;
}
