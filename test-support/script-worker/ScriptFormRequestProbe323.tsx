import React, { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { ScriptWorkerHost } from '@/collector/script/ScriptWorkerHost';
import { ScriptWorkerSession } from '@/collector/script/script-worker-session';
import { createScriptHttpHost } from '@/collector/script/script-http-host';
import { createScriptNitroClient } from '@/collector/script/script-nitro-client';

const base = 'http://127.0.0.1:55143';
const source = `export default { async run() {
  const stringForm = await KazumiHost.request({url:'${base}/echo', options:{method:'POST', data:'?q=%FF%EF%BB%BF&x=a=b&&flag'}});
  const pairs = await KazumiHost.request({url:'${base}/echo', options:{method:'POST', data:[['a',1],['b',2],['a',3]]}});
  const query = await KazumiHost.request({url:'${base}/echo?q=old&token=%7e&q=duplicate&x', options:{data:{q:'new value'}}});
  return [stringForm.content, pairs.content, query.content];
}};`;
const report = (value: object) => fetch(base + '/report?result=' + encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
/** Dedicated simulator only, with a loopback fixture rather than a real source. */
export function ScriptFormRequestProbe323() {
  const worker = useRef<ScriptWorkerSession>(null);
  const request = useMemo(() => createScriptHttpHost({
    redirectClient:createScriptNitroClient(), authorize:url => url.startsWith(base + '/'),
  }), []);
  useEffect(() => {
    let alive = true, stage = 'load';
    void (async () => {
      try {
        await worker.current!.load(source);
        stage = 'request';
        const result = await worker.current!.call('run', []) as string[];
        if (result[0] !== 'q=%EF%BF%BD%EF%BB%BF&x=a%3Db&flag=' ||
            result[1] !== 'a=1&b=2&a=3' ||
            result[2] !== '/echo?q=new+value&token=%7E&x=') throw Error('incorrect request: ' + JSON.stringify(result));
        if (alive) await report({pass:true, stringForm:true, repeatedPairs:true, query:true});
      } catch (error) { if (alive) await report({pass:false, stage, error:String(error)}); }
    })();
    return () => { alive = false; };
  }, []);
  return <View><ScriptWorkerHost ref={worker} onHostRequest={request} timeoutMs={15000} /></View>;
}
