import React, { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { ScriptWorkerHost } from '@/collector/script/ScriptWorkerHost';
import { ScriptWorkerSession } from '@/collector/script/script-worker-session';
import { createScriptHttpHost } from '@/collector/script/script-http-host';
import { createScriptNitroClient } from '@/collector/script/script-nitro-client';

const base = 'http://127.0.0.1:55135';
const source = `export default {
  async upload() {
    const bytes = new Uint8Array([42, 0, 128, 255, 43]);
    return await KazumiHost.request({url:'http://127.0.0.1:55135/start',
      options:{method:'POST', body:bytes.subarray(1,4)}});
  }
};`;
function report(value: object) {
  return fetch(base + '/report?result=' + encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
}
/** Isolated development probe, never an application entry. */
export function ScriptBinaryRequestProbe315() {
  const worker = useRef<ScriptWorkerSession>(null);
  const request = useMemo(() => createScriptHttpHost({
    redirectClient:createScriptNitroClient(), authorize:url => url.startsWith(base + '/'),
  }), []);
  useEffect(() => {
    let alive = true, stage = 'load';
    void (async () => {
      try {
        await worker.current!.load(source);
        stage = 'upload';
        const response = await worker.current!.call('upload', []) as { content:string };
        const result = JSON.parse(response.content) as { first:string; final:string };
        if (result.first !== '0080ff' || result.final !== '0080ff') throw Error('incorrect bytes');
        if (alive) await report({ pass:true, first:result.first, final:result.final });
      } catch (error) { if (alive) await report({ pass:false, stage, error:String(error) }); }
    })();
    return () => { alive = false; };
  }, []);
  return <View><ScriptWorkerHost ref={worker} onHostRequest={request} timeoutMs={15000} /></View>;
}
