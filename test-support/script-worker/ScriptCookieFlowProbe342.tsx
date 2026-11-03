import React, {useEffect, useMemo, useRef} from 'react';
import {View} from 'react-native';
import {createScriptNitroClient} from '@/collector/script/script-nitro-client';
import {createScriptHttpHost} from '@/collector/script/script-http-host';
import {ScriptRuntimeHost} from '@/collector/script/ScriptRuntimeHost';
import {createEmptyPluginRule} from '@/collector/models/plugin-rule';
import type {ScriptDriverFactory} from '@/collector/engine/rule-engine';
import {distribution} from './Drpy3ProbeAssets294';
const base='http://127.0.0.1:55161';
const source=`export default {meta:{title:'cookie'},async search(ctx){
  const {cookie}=await ctx.lib.net.reqCookie('http://127.0.0.1:55161/cookies');
  const r=await ctx.lib.net.req('http://127.0.0.1:55161/search',{headers:{Cookie:cookie}});
  return JSON.parse(r.content);
}};`;
const report=(value:object) => fetch(base+'/report?result='+encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
export function ScriptCookieFlowProbe342() {
  const runtime=useRef<{driver:ScriptDriverFactory}>(null);
  const config=useMemo(() => ({distribution,timeoutMs:45000,requestForSource:() => createScriptHttpHost({redirectClient:createScriptNitroClient(),authorize:url => url.startsWith(base+'/')})}),[]);
  useEffect(() => {
    let active=true;
    void (async () => {
      try {
        const rule={...createEmptyPluginRule(),name:'cookie-fixture',scriptSource:{format:'drpy3' as const,code:source}};
        const result=await (await runtime.current!.driver(rule)).search('test');
        const broken=`export default {meta:{title:'blocked'},async search(ctx){const r=await ctx.lib.net.req('http://127.0.0.1:55161/blocked');return JSON.parse(r.content);}};`;
        const failing={...rule,name:'blocked-fixture',scriptSource:{format:'drpy3' as const,code:broken}};
        let diagnostic='';
        try {await (await runtime.current!.driver(failing)).search('test');} catch(error) {diagnostic=String(error);}
        const search=result.data[0]?.name==='测试结果', http403=diagnostic.includes('规则请求失败：HTTP 403');
        if(active) await report({pass:search && http403,search,http403,diagnostic});
      } catch(error) {if(active) await report({pass:false,error:String(error).slice(0,300)});}
    })();
    return () => {active=false;};
  }, [config]);
  return <View style={{flex:1}}><ScriptRuntimeHost ref={runtime} config={config}/></View>;
}
