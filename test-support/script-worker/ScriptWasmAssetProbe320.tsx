import React, { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { ScriptRuntimeHost } from '@/collector/script/ScriptRuntimeHost';
import { createDefaultDrpy3Runtime } from '@/collector/script/drpy3-assets-default';
import { createDefaultScriptNetworkHost } from '@/collector/script/script-network-policy';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { encodeBase64Bytes } from '@/utils/base64';
import { downloadDrpyRule, drpyRuleUrl } from '@/services/script-rule-import';
import { sourcePluginController } from '@/stores/plugin-catalog-store';
import { usePluginStore } from '@/stores/plugin-store';
import type { ScriptDriverFactory } from '@/collector/engine/rule-engine';

const sourceUrl = 'https://raw.githubusercontent.com/hjdhnx/drpy3/e5b89fd779de2a7552feec74d5bd020962ccd2f2/docs/央视频-dr3.js';
const code = `export default {meta:{title:'wasm fixture',host:'https://api.cntv.cn'},
  async search(ctx) { const mod = await ctx.lib.wasm.load('./_lib.cctv.worker.new.js');
    let blocked=false; try { await fetch('data:text/plain,fixture'); } catch (_) { blocked=true; }
    return {list:[{vod_id:'result',vod_name:typeof mod._jsmalloc+'|'+blocked}]}; }
};`;
const spinCode = `export default {meta:{title:'spin'},
  async search() { return {list:[{vod_id:'ok',vod_name:'ok'}]}; },
  async proxy(ctx) { await ctx.req('https://fixture.test/spin'); while(true) {} }
};`;
const report = (value:object) => fetch('http://127.0.0.1:55139/report?result='+encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
/** Development-only: loads the pinned CCTV glue through the real Worker. */
export function ScriptWasmAssetProbe320() {
  const runtime = useRef<{driver:ScriptDriverFactory}>(null);
  const spinning = useRef<AbortController | null>(null);
  const config = useMemo(() => createDefaultDrpy3Runtime(source => {
    const network = createDefaultScriptNetworkHost();
    return async (op, input, signal) => {
      const url = (input as {url:string}).url;
      if (source.name === 'spin' && url === 'https://fixture.test/spin') {
        setTimeout(() => spinning.current?.abort(), 300);
        return {content:'started',headers:{status:'HTTP 200'}};
      }
      if (source.name === 'cctv' && url.startsWith('https://api.cntv.cn/lanmu/columnSearch?'))
        return {content:'{"response":{"docs":[]}}',headers:{status:'HTTP 200'}};
      if (source.name === 'cctv' && url === 'https://fixture.test/segment.ts') {
        const bytes = new Uint8Array(188); bytes[0] = 0x47;
        return {content:encodeBase64Bytes(bytes),headers:{status:'HTTP 200'},__kazumiBytes:true};
      }
      return network(op, input, signal);
    };
  }), []);
  useEffect(() => {
    let alive = true, stage = 'wasm';
    const timer = setTimeout(() => { if (alive) void report({pass:false,stage:'timeout'}); }, 120000);
    void (async () => {
      try {
        const factory = runtime.current!.driver;
        const rule = {...createEmptyPluginRule(),name:'wasm-fixture',scriptSource:{format:'drpy3' as const,code,sourceUrl}};
        const result = await (await factory(rule)).search('probe');
        if (result.data[0]?.name !== 'function|true') throw Error('wasm or network restriction failed');
        stage = 'import';
        const input = drpyRuleUrl(sourceUrl);
        if (!input) throw Error('source URL not recognized');
        const imported = await downloadDrpyRule(input, new AbortController().signal);
        await sourcePluginController.updatePlugins([{...imported,name:'cctv'}]);
        const cctv = usePluginStore.getState().installedRules.find(item => item.name === 'cctv');
        if (!cctv?.scriptSource?.sourceUrl?.includes('/docs/')) throw Error('source URL not persisted');
        stage = 'cctv';
        const response = await (await factory(cctv)).proxy({url:'https://fixture.test/segment.ts'}) as unknown[];
        const bytes = new Uint8Array(188); bytes[0] = 0x47;
        if (response[0] !== 200 || response[2] !== encodeBase64Bytes(bytes) || response[4] !== 1)
          throw Error('CCTV proxy fixture did not preserve bytes');
        stage = 'cancel';
        const spinRule = {...createEmptyPluginRule(),name:'spin',scriptSource:{format:'drpy3' as const,code:spinCode}};
        const spin = await factory(spinRule);
        await spin.search('first');
        const control = new AbortController();
        spinning.current = control;
        const pending = spin.proxy({}, control.signal); pending.catch(() => {});
        let cancelled = false;
        try { await pending; } catch { cancelled = true; }
        const after = await spin.search('again');
        if (!cancelled || after.data[0]?.name !== 'ok') throw Error('Worker cancellation failed');
        if (alive) { clearTimeout(timer); await report({pass:true,wasm:true,networkBlocked:true,imported:true,cctvProxy:true,cancelled:true,restarted:true}); }
      } catch(error) { if (alive) { clearTimeout(timer); await report({pass:false,stage,error:String(error)}); } }
    })();
    return () => { alive = false; clearTimeout(timer); };
  }, []);
  return <View style={{flex:1}}><ScriptRuntimeHost ref={runtime} config={config} /></View>;
}
