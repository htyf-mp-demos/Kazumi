import React, { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { ScriptWorkerHost } from '@/collector/script/ScriptWorkerHost';
import { ScriptWorkerSession } from '@/collector/script/script-worker-session';
import { createScriptHttpHost } from '@/collector/script/script-http-host';
import { createScriptNitroClient } from '@/collector/script/script-nitro-client';

const base = 'http://127.0.0.1:55142';
const source = `export default { async upload() {
  const array = await KazumiHost.request({url:'${base}/echo', options:{method:'POST',
    headers:{'content-type':'application/json'}, data:[{id:1},{id:2}]}});
  const explicit = await KazumiHost.request({url:'${base}/echo', options:{method:'POST', body:'raw', data:'ignored'}});
  return [array.content, explicit.content];
}};`;
const report = (value: object) => fetch(base + '/report?result=' + encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
/** Dedicated simulator only, with a loopback fixture rather than a real source. */
export function ScriptJsonRequestProbe322() {
  const worker = useRef<ScriptWorkerSession>(null);
  const request = useMemo(() => createScriptHttpHost({
    redirectClient:createScriptNitroClient(), authorize:url => url.startsWith(base + '/'),
  }), []);
  useEffect(() => {
    let alive = true, stage = 'load';
    void (async () => {
      try {
        await worker.current!.load(source);
        stage = 'post';
        const result = await worker.current!.call('upload', []) as string[];
        if (result[0] !== '[{"id":1},{"id":2}]' || result[1] !== 'raw') throw Error('incorrect body');
        if (alive) await report({pass:true, array:true, explicitBody:true});
      } catch (error) { if (alive) await report({pass:false, stage, error:String(error)}); }
    })();
    return () => { alive = false; };
  }, []);
  return <View><ScriptWorkerHost ref={worker} onHostRequest={request} timeoutMs={15000} /></View>;
}
