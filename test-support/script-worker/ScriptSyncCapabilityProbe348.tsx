import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { ScriptWorkerHost } from '@/collector/script/ScriptWorkerHost';
import type { ScriptWorkerSession } from '@/collector/script/script-worker-session';

const code = `export default { async info() {
  let wait = false;
  try {
    if (typeof SharedArrayBuffer === 'function' && typeof Atomics.wait === 'function') {
      const cell = new Int32Array(new SharedArrayBuffer(4));
      wait = Atomics.wait(cell,0,0,0) === 'timed-out';
    }
  } catch (_) {}
  return {sharedArrayBuffer:typeof SharedArrayBuffer === 'function',
    crossOriginIsolated:globalThis.crossOriginIsolated === true, atomicsWait:wait};
}};`;
const report = (result:object) => fetch('http://127.0.0.1:55167/report?result=' + encodeURIComponent(JSON.stringify(result))).catch(() => undefined);
export function ScriptSyncCapabilityProbe348() {
  const worker = useRef<ScriptWorkerSession>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        await worker.current!.load(code);
        const result = await worker.current!.call('info', []);
        if (alive) await report({pass:true,result});
      } catch (error) {if (alive) await report({pass:false,error:String(error)});}
    })();
    return () => {alive=false;};
  }, []);
  return <View style={{flex:1}}><ScriptWorkerHost ref={worker} /></View>;
}
