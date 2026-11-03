import React, {useEffect, useMemo, useRef} from 'react';
import {View} from 'react-native';
import {ScriptRuntimeHost} from '@/collector/script/ScriptRuntimeHost';
import type {ScriptDriverFactory} from '@/collector/engine/rule-engine';
import {createScriptHttpHost} from '@/collector/script/script-http-host';
import {createScriptNitroClient} from '@/collector/script/script-nitro-client';
import {drpyRuleUrl, downloadDrpyRule} from '@/services/script-rule-import';
import {distribution} from './Drpy3ProbeAssets294';
const base = 'http://127.0.0.1:55160';
const report = (value:object) => fetch(base+'/report?result='+encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
export function ScriptRuleImportProbe341() {
  const runtime=useRef<{driver:ScriptDriverFactory}>(null);
  const config=useMemo(() => ({distribution,timeoutMs:45000,requestForSource:() => createScriptHttpHost({
    redirectClient:createScriptNitroClient(),authorize:url => url.startsWith(base+'/'),
  })}), []);
  useEffect(() => {
    let active=true, stage='github';
    void (async () => {
      try {
        const github=drpyRuleUrl('https://github.com/example/rules/blob/main/%E6%B5%8B%E8%AF%95.js?ref=1');
        if (github?.url !== 'https://raw.githubusercontent.com/example/rules/main/%E6%B5%8B%E8%AF%95.js?ref=1' || github.filename !== '测试.js') throw Error('github normalization');
        stage='download';
        const input=drpyRuleUrl(base+'/import/main.js?version=1'); if (!input) throw Error('invalid link');
        const rule=await downloadDrpyRule(input,new AbortController().signal);
        if (rule.scriptSource?.sourceUrl !== base+'/rules/main.js') throw Error('final base URL missing');
        stage='search';
        const result=await (await runtime.current!.driver(rule)).search('test');
        if (result.data[0]?.name !== '规则导入成功') throw Error('unexpected search');
        stage='html';
        let error=''; try {await downloadDrpyRule({url:base+'/error.js',filename:'error.js'},new AbortController().signal);} catch (e) {error=String(e);}
        if (!error.includes('HTML')) throw Error('HTML page accepted');
        if(active) await report({pass:true,github:true,redirect:true,dependency:true,search:true,htmlRejected:true});
      } catch(error) {if(active) await report({pass:false,stage,error:String(error).slice(0,300)});}
    })();
    return () => {active=false;};
  }, [config]);
  return <View style={{flex:1}}><ScriptRuntimeHost ref={runtime} config={config}/></View>;
}
