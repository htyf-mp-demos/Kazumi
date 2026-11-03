import React, { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { ScriptRuntimeHost } from '@/collector/script/ScriptRuntimeHost';
import { createDefaultDrpy3Runtime } from '@/collector/script/drpy3-assets-default';
import { createDefaultScriptNetworkHost } from '@/collector/script/script-network-policy';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import type { ScriptDriverFactory } from '@/collector/engine/rule-engine';
import { cctvSource, realTsPrefix, cctvGlue } from './CctvRealFixture321';

const report = (value: object) => fetch('http://127.0.0.1:55141/report?result=' + encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
/** Isolated probe; fixture is generated locally and must not be committed. */
export function ScriptRealCctvPrefixProbe321() {
  const runtime = useRef<{ driver: ScriptDriverFactory }>(null);
  const config = useMemo(() => createDefaultDrpy3Runtime(() => {
    const network = createDefaultScriptNetworkHost();
    return async (op, input, signal) => {
      const url = (input as {url: string}).url;
      if (url.startsWith('https://api.cntv.cn/lanmu/columnSearch?'))
        return {content: '{"response":{"docs":[]}}', headers: {status: 'HTTP 200'}};
      if (url.endsWith('/_lib.cctv.worker.new.js'))
        return {content: cctvGlue, headers: {status: 'HTTP 200'}};
      if (url === 'https://fixture.test/segment.ts')
        return {content: realTsPrefix, headers: {status: 'HTTP 200'}, __kazumiBytes: true};
      return network(op, input, signal);
    };
  }), []);
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => { if (alive) void report({pass: false, stage: 'timeout'}); }, 120000);
    void (async () => {
      try {
        const rule = {...createEmptyPluginRule(), name: 'cctv-real-prefix', scriptSource: {
          format: 'drpy3' as const, code: cctvSource,
          sourceUrl: 'https://raw.githubusercontent.com/hjdhnx/drpy3/e5b89fd779de2a7552feec74d5bd020962ccd2f2/docs/央视频-dr3.js',
        }};
        const driver = await runtime.current!.driver(rule);
        let ruleError = '';
        try { await driver.proxy({url: 'https://fixture.test/segment.ts'}); }
        catch (error) { ruleError = String(error); }
        if (!/length/.test(ruleError)) throw Error('expected upstream argument error: ' + ruleError.slice(0, 100));
        const checkCode = `export default {meta:{title:'wasm check'}, async search(ctx) {
          const mod = await ctx.lib.wasm.load('./_lib.cctv.worker.new.js');
          if (!mod.calledRun) await Promise.race([
            new Promise(resolve => { mod.onRuntimeInitialized = resolve; }),
            new Promise((_, reject) => setTimeout(() => reject(Error('wasm not ready')), 10000))
          ]);
          const pointer = mod._jsmalloc(16); mod._jsfree(pointer);
          return {list:[{vod_id:'result',vod_name:String(mod.calledRun)+'|'+typeof mod._CNTV_jsdecVOD8+'|'+typeof mod._jsdecVOD}]};
        }};`;
        const checkRule = {...rule, name: 'cctv-wasm-check', scriptSource: {...rule.scriptSource, code: checkCode}};
        const check = await (await runtime.current!.driver(checkRule)).search('probe');
        const details = check.data[0]?.name;
        if (alive) await report({pass: details === 'true|function|undefined', stage: 'upstream-argument-error', wasm: details, error: ruleError.slice(0, 180)});
      } catch (error) {
        if (alive) await report({pass: false, stage: 'setup', error: String(error).slice(0, 250)});
      } finally { clearTimeout(timer); }
    })();
    return () => { alive = false; clearTimeout(timer); };
  }, []);
  return <View style={{flex: 1}}><ScriptRuntimeHost ref={runtime} config={config} /></View>;
}
