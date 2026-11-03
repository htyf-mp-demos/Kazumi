import React, {useEffect, useMemo, useRef} from 'react';
import {View} from 'react-native';
import {CryptoDigestAlgorithm,digestStringAsync} from 'expo-crypto';
import {DRPY3_ASSETS} from '@/collector/script/drpy3-assets-default';
import {createDrpy3AssetLoader} from '@/collector/script/drpy3-assets';
import {requestSourceRulesRepoText} from '@/collector/http/source-rules-repo-client';
import {ScriptRuntimeHost} from '@/collector/script/ScriptRuntimeHost';
import type {ScriptDriverFactory} from '@/collector/engine/rule-engine';
import {createEmptyPluginRule} from '@/collector/models/plugin-rule';

const base = 'http://127.0.0.1:55159';
const code = `export default {meta:{title:'fixture'},async search(){return {list:[{vod_id:'1',vod_name:'镜像成功'}]};}};`;
const report = (value:object) => fetch(base + '/report?result=' + encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
export function ScriptMirrorAssetsProbe340() {
  const runtime = useRef<{driver:ScriptDriverFactory}>(null);
  const cache = useRef<string | undefined>(undefined), good = useRef(0), bad = useRef(0), direct = useRef(0);
  const config = useMemo(() => {
    const loader = createDrpy3AssetLoader({manifest:DRPY3_ASSETS,read:() => cache.current,
      write:value => {cache.current=value;}, digest:text => digestStringAsync(CryptoDigestAlgorithm.SHA256,text),
      candidates:url => [base+'/bad/'+url.split('/').pop(),base+'/good/'+url.split('/').pop()],
      fetchText:(url,signal) => {
        if (url.startsWith(base+'/good/')) {good.current++; return requestSourceRulesRepoText(url,signal);}
        if (url.startsWith(base+'/bad/')) {bad.current++; return requestSourceRulesRepoText(url,signal);}
        direct.current++; return Promise.reject(Error('fixture direct unavailable'));
      },
    });
    return {distribution:async (signal:AbortSignal) => (await loader.load(signal)).distribution,
      timeoutMs:60000,requestForSource:() => {throw Error('unexpected source network');}};
  }, []);
  useEffect(() => {
    let active=true;
    void (async () => {
      try {
        const rule={...createEmptyPluginRule(),name:'mirror-fixture',scriptSource:{format:'drpy3' as const,code}};
        const result=await (await runtime.current!.driver(rule)).search('test');
        if (active) await report({pass:result.data[0]?.name==='镜像成功' && !!cache.current && good.current===4 && bad.current===4,
          search:result.data[0]?.name==='镜像成功',cached:!!cache.current,direct:direct.current,bad:bad.current,good:good.current});
      } catch(error) {if(active) await report({pass:false,error:String(error).slice(0,250)});}
    })();
    return () => {active=false;};
  }, [config]);
  return <View style={{flex:1}}><ScriptRuntimeHost ref={runtime} config={config}/></View>;
}
