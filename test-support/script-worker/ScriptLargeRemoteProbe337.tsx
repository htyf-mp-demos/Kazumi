import React, {useEffect, useMemo, useRef} from 'react';
import {View} from 'react-native';
import {ScriptWorkerHost} from '@/collector/script/ScriptWorkerHost';
import {ScriptWorkerSession} from '@/collector/script/script-worker-session';
import {createScriptHttpHost} from '@/collector/script/script-http-host';
import {createScriptNitroClient} from '@/collector/script/script-nitro-client';

const base = 'http://127.0.0.1:55157';
const source = `export default { async read() {
  const r=await KazumiHost.request({url:'http://127.0.0.1:55157/large',options:{}});
  return {length:r.content.length,start:r.content.startsWith('<'),end:r.content.endsWith('你好😀'),headers:r.headers.status};
}};`;
const report = (value:object) => fetch(base + '/report?result=' + encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
export function ScriptLargeRemoteProbe337() {
  const worker = useRef<ScriptWorkerSession>(null);
  const request = useMemo(() => createScriptHttpHost({redirectClient:createScriptNitroClient(),
    authorize:url => url.startsWith(base + '/'),maxBytes:3_000_000}), []);
  useEffect(() => {
    let active = true, stage = 'load';
    void (async () => {
      try {
        await worker.current!.load(source);
        stage = 'request';
        const result = await worker.current!.call('read',[]) as {length:number;start:boolean;end:boolean;headers:string};
        const pass = result.length === 700004 && result.start && result.end && result.headers === 'HTTP 200';
        if (active) await report({pass,...result});
      } catch (error) { if (active) await report({pass:false,stage,error:String(error)}); }
    })();
    return () => {active = false;};
  }, [request]);
  return <View><ScriptWorkerHost ref={worker} onHostRequest={request} timeoutMs={60000}/></View>;
}
