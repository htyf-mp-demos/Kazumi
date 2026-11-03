import React, { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { ScriptRuntimeHost } from '@/collector/script/ScriptRuntimeHost';
import { createScriptHttpHost } from '@/collector/script/script-http-host';
import { createScriptNitroClient } from '@/collector/script/script-nitro-client';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import type { ScriptDriverFactory } from '@/collector/engine/rule-engine';
import { distribution } from './Drpy3ComputedAssets329';

const base='http://127.0.0.1:55149';
const code = "import {resolve} from './parent.js'; export default {meta:{title:'computed fixture'}, async search(ctx,word){" +
  "if(word==='skip') return {list:[{vod_id:'ok',vod_name:'skip'}]};" +
  "if(word==='error'){let n=0;const result=await import((()=>{n++;throw Error('fixture')})()).catch(()=> 'caught');return {list:[{vod_id:'ok',vod_name:result+'|'+n}]};}" +
  "if(word==='engine'){const p='drpy3';const m=await import(p);return {list:[{vod_id:'ok',vod_name:typeof m.defineSource}]};}" +
  "if(word==='deny'){const p='http://other.test/x.js';await import(p);return {list:[]};}" +
  "let n=0;const name='lazy';const [a,b]=await Promise.all([import(`./${name}.js`),import((n++,'./lazy.js'))]);" +
  "const m=await resolve('child');return {list:[{vod_id:'ok',vod_name:a.tag+m.number+'|'+String(a===b)+'|'+n}]};}};";
const report=(value:object)=>fetch(base+'/report?result='+encodeURIComponent(JSON.stringify(value))).catch(()=>undefined);
/** Dedicated simulator fixture for runtime-computed import expressions. */
export function ScriptComputedModuleProbe329() {
  const runtime=useRef<{driver:ScriptDriverFactory}>(null), count=useRef(0);
  const config=useMemo(()=>({distribution,timeoutMs:45000,requestForSource:()=>{
    const network=createScriptHttpHost({redirectClient:createScriptNitroClient(),authorize:url=>url.startsWith(base+'/')});
    return async (op:string,input:unknown,signal:AbortSignal)=>{count.current++;return network(op,input,signal);};
  }}),[]);
  useEffect(()=>{
    let alive=true,stage='initial'; const getCount=()=>count.current;
    void (async()=>{
      try {
        const rule={...createEmptyPluginRule(),name:'computed-probe',scriptSource:{format:'drpy3' as const,code,sourceUrl:base+'/main.js'}};
        const driver=await runtime.current!.driver(rule);
        if((await driver.search('skip')).data[0]?.name!=='skip' || getCount()!==1) throw Error('not lazy');
        stage='error';
        if((await driver.search('error')).data[0]?.name!=='caught|1' || getCount()!==1) throw Error('expression error mismatch');
        stage='engine';
        if((await driver.search('engine')).data[0]?.name!=='function' || getCount()!==1) throw Error('computed engine mismatch');
        stage='load';
        if((await driver.search('load')).data[0]?.name!=='测试128|true|1' || getCount()!==3) throw Error('computed import mismatch');
        if((await driver.search('load')).data[0]?.name!=='测试128|true|1' || getCount()!==3) throw Error('module reuse mismatch');
        stage='origin';
        let error='';try {await driver.search('deny');} catch(caught) {error=String(caught);}
        if(!error.includes('同源') || getCount()!==3) throw Error('cross-origin not rejected');
        if(alive) await report({pass:true,lazy:true,expression:true,error:true,engine:true,nested:true,reused:true,origin:true,requests:getCount()});
      } catch(error) {if(alive) await report({pass:false,stage,error:String(error).slice(0,250)});}
    })();
    return ()=>{alive=false;};
  },[]);
  return <View style={{flex:1}}><ScriptRuntimeHost ref={runtime} config={config}/></View>;
}
