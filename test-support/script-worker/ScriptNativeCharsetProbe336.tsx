import React, {useEffect, useMemo, useRef} from 'react';
import {View} from 'react-native';
import {ScriptWorkerHost} from '@/collector/script/ScriptWorkerHost';
import {ScriptWorkerSession} from '@/collector/script/script-worker-session';
import {createScriptHttpHost} from '@/collector/script/script-http-host';
import {createScriptNitroClient} from '@/collector/script/script-nitro-client';

const base = 'http://127.0.0.1:55156';
const source = `export default { async get(path, options) {
  try { const r = await KazumiHost.request({url:'http://127.0.0.1:55156/'+path, options}); return {content:r.content}; }
  catch (error) { return {error:String(error)}; }
}};`;
const report = (value:object) => fetch(base + '/report?result=' + encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
/** Exercise the actual Worker, HTTP bridge and native decoder with local fixtures. */
export function ScriptNativeCharsetProbe336() {
  const worker = useRef<ScriptWorkerSession>(null);
  const request = useMemo(() => createScriptHttpHost({redirectClient:createScriptNitroClient(),
    authorize:url => url.startsWith(base + '/')}), []);
  useEffect(() => {
    let active = true, stage = 'load';
    void (async () => {
      try {
        await worker.current!.load(source);
        const get = (path:string, options:object) => worker.current!.call('get',[path,options]) as Promise<{content?:string;error?:string}>;
        stage = 'request';
        const plain = await get('gbk',{}), withOption = await get('gbk',{encoding:'utf-8'}),
          extra = await get('extra',{}), binary = await get('gbk',{buffer:1}), fallback = await get('fallback',{});
        const pass = plain.content === '你好' && withOption.content === '你好' && extra.content === '你好' &&
          /原始字节/.test(binary.error ?? '') && fallback.content === '你';
        if (active) await report({pass,plain,withOption,extra,binaryRejected:!!binary.error,fallback});
      } catch (error) { if (active) await report({pass:false,stage,error:String(error)}); }
    })();
    return () => {active = false;};
  }, [request]);
  return <View><ScriptWorkerHost ref={worker} onHostRequest={request} timeoutMs={15000}/></View>;
}
