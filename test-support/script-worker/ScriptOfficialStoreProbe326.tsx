import React, { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { ScriptRuntimeHost } from '@/collector/script/ScriptRuntimeHost';
import { createDefaultDrpy3Runtime } from '@/collector/script/drpy3-assets-default';
import { createScriptRuleStore } from '@/collector/script/script-rule-store';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { storage } from '@/services/storage';
import type { ScriptDriverFactory } from '@/collector/engine/rule-engine';
import { distribution, exampleSource } from './Drpy3OfficialAssets326';

const name = 'official-store-probe-326';
const fixture = JSON.stringify({data:{contents:[{type:'media',data:[{source:'imgo',rpt:'idx=42&x=1',url:'/vod/123.html',title:'<B>测试</B>',img:'https://fixture.test/a.png',desc:['完结']}]}]}});
const report = (value:object) => fetch('http://127.0.0.1:55146/report?result='+encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
/** Pinned official source with a controlled search response, dedicated simulator only. */
export function ScriptOfficialStoreProbe326() {
  const runtime = useRef<{driver:ScriptDriverFactory}>(null), requests = useRef(0);
  const config = useMemo(() => ({...createDefaultDrpy3Runtime(() => async (_op, input) => {
    if (!(input as {url:string}).url.startsWith('https://mobileso.bz.mgtv.com/msite/search/v2?')) throw Error('unexpected request');
    requests.current++;
    return {content:fixture,headers:{status:'HTTP 200'}};
  }), distribution}), []);
  useEffect(() => {
    let alive = true, stage = 'load';
    void (async () => {
      try {
        const store = createScriptRuleStore(storage, name);
        const before = store.load().some(([key]) => key === 'lastInit');
        const rule = {...createEmptyPluginRule(),name,scriptSource:{format:'drpy3' as const,code:exampleSource}};
        const driver = await runtime.current!.driver(rule);
        stage = 'search';
        const one = await driver.search('测试'), two = await driver.search('测试');
        if (one.data[0]?.src !== '42$123' || two.data[0]?.name !== '测试' || requests.current !== 1) throw Error('search/cache mismatch');
        const last = store.load().find(([key]) => key === 'lastInit');
        if (!last || typeof last[1] !== 'string' || !/^\d+$/.test(JSON.parse(last[1]))) throw Error('init not persisted');
        stage = 'dynamic import';
        const dynamicCode = `export default {meta:{title:'dynamic'}, async search() {
          const mod = await import('drpy3'); return {list:[{vod_id:'ok',vod_name:typeof mod.defineSource}]};
        }};`;
        const dynamic = await runtime.current!.driver({...rule,name:'dynamic-probe-326',scriptSource:{format:'drpy3' as const,code:dynamicCode}});
        if ((await dynamic.search('probe')).data[0]?.name !== 'function') throw Error('dynamic import failed');
        if (alive) await report({pass:true,before,stored:true,search:true,cache:true,dynamic:true,requests:requests.current});
      } catch(error) { if (alive) await report({pass:false,stage,error:String(error).slice(0,250)}); }
    })();
    return () => { alive = false; };
  }, []);
  return <View style={{flex:1}}><ScriptRuntimeHost ref={runtime} config={config} /></View>;
}
