import React, { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { ScriptRuntimeHost } from '@/collector/script/ScriptRuntimeHost';
import { createScriptHttpHost } from '@/collector/script/script-http-host';
import { createScriptNitroClient } from '@/collector/script/script-nitro-client';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import type { ScriptDriverFactory } from '@/collector/engine/rule-engine';
import { distribution } from './Drpy3DynamicAssets328';

const base = 'http://127.0.0.1:55148';
const code = `import {getValue} from './lib/parent.js';
  export const token={}; export default {meta:{title:'lazy fixture'}, async search(ctx, word) {
    if (word === 'skip') return {list:[{vod_id:'skip',vod_name:'skipped'}]};
    if (word === 'deny') {await import('http://other.test/module.js'); return {list:[]};}
    if (word === 'slow') {await import('./slow.js'); return {list:[]};}
    const self = await import('./main.js');
    return {list:[{vod_id:'result',vod_name:await getValue()+'|'+String(self.token===token)}]};
  }};`;
const report = (value:object) => fetch(base+'/report?result='+encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
/** Dedicated simulator only: lazy module graph served by loopback fixture. */
export function ScriptDynamicModuleProbe328() {
  const runtime=useRef<{driver:ScriptDriverFactory}>(null), count=useRef(0);
  const config=useMemo(() => ({distribution,timeoutMs:45000,requestForSource:() => {
    const network=createScriptHttpHost({redirectClient:createScriptNitroClient(),authorize:url=>url.startsWith(base+'/')});
    return async (op:string,input:unknown,signal:AbortSignal) => {count.current++;return network(op,input,signal);};
  }}), []);
  useEffect(() => {
    const getCount = () => count.current;
    let alive=true,stage='initial';
    void (async () => {
      try {
        const rule={...createEmptyPluginRule(),name:'lazy-probe',scriptSource:{format:'drpy3' as const,code,sourceUrl:base+'/main.js'}};
        const driver=await runtime.current!.driver(rule);
        if ((await driver.search('skip')).data[0]?.name !== 'skipped' || getCount() !== 2) throw Error('lazy module loaded early');
        stage='lazy';
        if ((await driver.search('load')).data[0]?.name !== '测试128|true' || getCount() !== 5) throw Error('lazy result incorrect');
        if ((await driver.search('load')).data[0]?.name !== '测试128|true' || getCount() !== 5) throw Error('lazy module not reused');
        stage='origin';
        let denied='';try {await driver.search('deny');} catch(error) {denied=String(error);}
        if (!denied.includes('同源') || getCount() !== 5) throw Error('cross-origin request was not rejected');
        stage='cancel';
        const control=new AbortController(), pending=driver.search('slow',control.signal);
        pending.catch(() => {}); setTimeout(() => control.abort(),300);
        let cancelled=false;try {await pending;} catch {cancelled=true;}
        if (!cancelled || (await driver.search('skip')).data[0]?.name !== 'skipped' || getCount() !== 8) throw Error('cancel/restart failed: '+getCount());
        if (alive) await report({pass:true,lazy:true,nested:true,bytes:true,identity:true,reused:true,origin:true,cancelled:true,restarted:true,requests:count.current});
      } catch(error) {if (alive) await report({pass:false,stage,error:String(error).slice(0,250)});}
    })();
    return () => {alive=false;};
  }, []);
  return <View style={{flex:1}}><ScriptRuntimeHost ref={runtime} config={config} /></View>;
}
