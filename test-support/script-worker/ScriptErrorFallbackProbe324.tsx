import React, { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { ScriptRuntimeHost } from '@/collector/script/ScriptRuntimeHost';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { createDefaultScriptNetworkHost } from '@/collector/script/script-network-policy';
import type { ScriptDriverFactory } from '@/collector/engine/rule-engine';
import { distribution } from './Drpy3FallbackAssets324';

const code = `export default {meta:{title:'fallback fixture',host:'https://fixture.test'},
  async search(ctx, word) {
    const first = await ctx.req('http://127.0.0.1/private');
    if (!first.headers.error) return {list:[{vod_id:'bad',vod_name:'unexpected'}]};
    const next = await ctx.req(word === 'all-fail' ? 'http://127.0.0.1/other' : 'https://fixture.test/ok');
    return {list:next.headers.error ? [] : [{vod_id:'fallback',vod_name:next.content}]};
  }
};`;
const report = (value: object) => fetch('http://127.0.0.1:55144/report?result=' + encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
/** Tests actual upstream runtime and network authorization using a constructed source. */
export function ScriptErrorFallbackProbe324() {
  const runtime = useRef<{driver:ScriptDriverFactory}>(null);
  const attempts = useRef(0);
  const config = useMemo(() => ({
    distribution, timeoutMs:45000,
    requestForSource: () => {
      const network = createDefaultScriptNetworkHost();
      return async (op: string, input: unknown, signal: AbortSignal) => {
        const url = (input as {url:string}).url;
        if (url === 'https://fixture.test/ok') { attempts.current++; return {content:'fallback',headers:{status:'HTTP 200'}}; }
        return network(op, input, signal);
      };
    },
  }), []);
  useEffect(() => {
    let alive = true, stage = 'load';
    void (async () => {
      try {
        const rule = {...createEmptyPluginRule(),name:'fallback',scriptSource:{format:'drpy3' as const,code}};
        const driver = await runtime.current!.driver(rule);
        stage = 'fallback';
        const found = await driver.search('ok');
        if (found.data[0]?.name !== 'fallback' || attempts.current !== 1) throw Error('fallback failed');
        stage = 'diagnostic';
        let error = '';
        try { await driver.search('all-fail'); } catch (caught) { error = String(caught); }
        if (!error.includes('规则请求失败')) throw Error('failure diagnostic missing: ' + error);
        if (alive) await report({pass:true,fallback:true,policy:true,diagnostic:true});
      } catch (error) { if (alive) await report({pass:false,stage,error:String(error).slice(0,250)}); }
    })();
    return () => { alive = false; };
  }, []);
  return <View style={{flex:1}}><ScriptRuntimeHost ref={runtime} config={config} /></View>;
}
