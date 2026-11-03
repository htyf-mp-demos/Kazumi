import React, {useEffect, useMemo, useRef} from 'react';
import {View} from 'react-native';
import {ScriptWorkerHost} from '@/collector/script/ScriptWorkerHost';
import {ScriptWorkerSession} from '@/collector/script/script-worker-session';
import {createScriptHttpHost} from '@/collector/script/script-http-host';
import {createScriptNitroClient} from '@/collector/script/script-nitro-client';

const base = 'http://127.0.0.1:55157';
const source = `export default { async read() {
  const graph=await KazumiHost.module({specifier:'fixture',parent:'fixture'});
  const store=await KazumiHost.storage({action:'load'});
  const response=await KazumiHost.request({url:'http://127.0.0.1:55157/large',options:{}});
  const code=graph.modules[0].code, value=store[0][1];
  return {module:code.length===700003 && code.endsWith('😀\\ud800'),
    store:value.length===700002 && value.startsWith('\\ufeff') && value.charCodeAt(value.length-1)===0xd800,
    network:response.content.length===700004 && response.content.endsWith('你好😀')};
}};`;
const report = (value:object) => fetch(base + '/report?result=' + encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
export function ScriptPackedBridgeProbe338() {
  const worker = useRef<ScriptWorkerSession>(null);
  const request = useMemo(() => {
    const network = createScriptHttpHost({redirectClient:createScriptNitroClient(),
      authorize:url => url.startsWith(base + '/'),maxBytes:3_000_000});
    return async (op:string,args:unknown,signal:AbortSignal) => {
      if (op === 'module') return {modules:[{code:'<'.repeat(700000)+'😀\ud800'}],root:[]};
      if (op === 'store') return [['key','\ufeff'+'<'.repeat(700000)+'\ud800']];
      return network(op,args,signal);
    };
  }, []);
  useEffect(() => {
    let active = true, stage = 'load';
    void (async () => {
      try {
        await worker.current!.load(source);
        stage = 'request';
        const result = await worker.current!.call('read',[]) as {module:boolean;store:boolean;network:boolean};
        if (active) await report({pass:result.module && result.store && result.network,...result});
      } catch (error) {if (active) await report({pass:false,stage,error:String(error)});}
    })();
    return () => {active = false;};
  }, [request]);
  return <View><ScriptWorkerHost ref={worker} onHostRequest={request} timeoutMs={60000}/></View>;
}
