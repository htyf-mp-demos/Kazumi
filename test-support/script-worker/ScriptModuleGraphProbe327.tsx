import React, { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { ScriptRuntimeHost } from '@/collector/script/ScriptRuntimeHost';
import { createScriptHttpHost } from '@/collector/script/script-http-host';
import { createScriptNitroClient } from '@/collector/script/script-nitro-client';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import type { ScriptDriverFactory } from '@/collector/engine/rule-engine';
import { distribution } from './Drpy3GraphAssets327';

const base = 'http://127.0.0.1:55147';
const code = `import {format} from './lib/a.js';
  export default {meta:{title:'graph fixture'}, async search() {return {list:[{vod_id:'result',vod_name:format()}]};}};`;
const report = (value:object) => fetch(base+'/report?result='+encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
/** Dedicated simulator only: dependency graph is served by the loopback fixture. */
export function ScriptModuleGraphProbe327() {
  const runtime = useRef<{driver:ScriptDriverFactory}>(null), count = useRef(0);
  const config = useMemo(() => ({distribution, timeoutMs:45000, requestForSource:() => {
    const network = createScriptHttpHost({redirectClient:createScriptNitroClient(), authorize:url => url.startsWith(base+'/')});
    return async (op:string, input:unknown, signal:AbortSignal) => {count.current++; return network(op,input,signal);};
  }}), []);
  useEffect(() => {
    let alive = true, stage = 'load';
    void (async () => {
      try {
        const rule = {...createEmptyPluginRule(),name:'graph-probe',scriptSource:{format:'drpy3' as const,code,sourceUrl:base+'/main.js'}};
        const driver = await runtime.current!.driver(rule);
        const one = await driver.search('one'), two = await driver.search('two');
        if (one.data[0]?.name !== '测试128' || two.data[0]?.name !== '测试128' || count.current !== 4)
          throw Error('module result or request count incorrect');
        stage = 'missing base';
        const local = await runtime.current!.driver({...rule,name:'graph-local',scriptSource:{format:'drpy3' as const,code}});
        let error = '';
        try { await local.search('x'); } catch (caught) {error=String(caught);}
        if (!error.includes('来源')) throw Error('missing base was not rejected');
        if (alive) await report({pass:true,redirect:true,nested:true,bytes:true,reused:true,missingBase:true,requests:count.current});
      } catch(error) {if (alive) await report({pass:false,stage,error:String(error).slice(0,250)});}
    })();
    return () => {alive=false;};
  }, []);
  return <View style={{flex:1}}><ScriptRuntimeHost ref={runtime} config={config} /></View>;
}
