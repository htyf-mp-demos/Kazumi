import React, { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { ScriptWorkerHost } from '@/collector/script/ScriptWorkerHost';
import { ScriptWorkerSession } from '@/collector/script/script-worker-session';
import { createScriptHttpHost } from '@/collector/script/script-http-host';
import { createScriptNitroClient } from '@/collector/script/script-nitro-client';

const base = 'http://127.0.0.1:55136';
const source = `export default {
  async get(path) {
    try {
      const r = await KazumiHost.request({url:'http://127.0.0.1:55136/'+path, options:{buffer:1}});
      return { bytes:Array.from(r.content) };
    } catch (e) { return {error:String(e)}; }
  }
};`;
function report(value: object) {
  return fetch(base + '/report?result=' + encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
}
/** Development-only probe; the native app and server use only local fixtures. */
export function ScriptBinaryResponseProbe316() {
  const worker = useRef<ScriptWorkerSession>(null);
  const request = useMemo(() => createScriptHttpHost({
    redirectClient:createScriptNitroClient(), authorize:url => url.startsWith(base + '/'),
  }), []);
  useEffect(() => {
    let alive = true, stage = 'load';
    void (async () => {
      try {
        await worker.current!.load(source);
        stage = 'fetch';
        const read = (path: string) => worker.current!.call('get', [path]) as Promise<{bytes?:number[]; error?:string}>;
        const ascii = await read('ascii'), unicode = await read('unicode'), raw = await read('raw');
        const bom = await read('bom'), chunked = await read('chunked');
        const pass = JSON.stringify(ascii.bytes) === '[0,65,127]' &&
          JSON.stringify(unicode.bytes) === '[228,189,160,240,159,152,128]' &&
          JSON.stringify(raw.bytes) === '[0,128,255]' &&
          /原始字节/.test(bom.error ?? '') && /原始字节/.test(chunked.error ?? '');
        if (alive) await report({ pass, ascii, unicode, raw, bomRejected:!!bom.error, chunkedRejected:!!chunked.error });
      } catch (error) { if (alive) await report({ pass:false, stage, error:String(error) }); }
    })();
    return () => { alive = false; };
  }, []);
  return <View><ScriptWorkerHost ref={worker} onHostRequest={request} timeoutMs={15000} /></View>;
}
