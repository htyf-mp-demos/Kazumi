import React, { useState } from 'react';
import { Text, View } from 'react-native';
import WebView from 'react-native-webview';

const probeHtml = (allowData: boolean) => `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; connect-src ${allowData ? 'data:' : "'none'"}"></head><body><script>
(function () {
  let worker, url, done=false;
  function finish(value) { if(!done){done=true;window.ReactNativeWebView.postMessage(value);} }
  const code = 'onmessage=async function(e){if(e.data==="spin"){postMessage("started");while(true){}}else if(e.data==="network"){try{await fetch("data:text/plain,fixture");postMessage("network:allowed")}catch(e){postMessage("network:blocked")}}else{try{const b=new Blob(["export default { value: 42 };"],{type:"text/javascript"});const u=URL.createObjectURL(b);const m=await import(u);URL.revokeObjectURL(u);postMessage("module:"+m.default.value)}catch(e){postMessage("error:"+String(e))}}}';
  function create() { url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));return new Worker(url); }
  try {
    worker=create();
    worker.onerror=e=>finish('first worker error: '+e.message);
    let firstPhase='module';
    worker.onmessage=e=>{
      if(firstPhase==='module'){
        if(e.data!=='module:42'){finish('module failed: '+e.data);return;}
        firstPhase='network';worker.postMessage('network');return;
      }
      if(e.data!==${JSON.stringify(allowData ? 'network:allowed' : 'network:blocked')}){finish('network check failed: '+e.data);return;}
      worker.terminate();URL.revokeObjectURL(url);
      worker=create();
      worker.onerror=x=>finish('spin worker error: '+x.message);
      worker.onmessage=x=>{
        if(x.data!=='started'){finish('spin failed: '+x.data);return;}
        setTimeout(()=>{
          worker.terminate();URL.revokeObjectURL(url);
          worker=create();
          worker.onerror=z=>finish('restart worker error: '+z.message);
          worker.onmessage=z=>finish(z.data==='module:42'?${JSON.stringify(allowData ? 'PASS module + network control + terminate + restart' : 'PASS module + network block + terminate + restart')}:'restart failed: '+z.data);
          worker.postMessage('module');
        },300);
      };
      worker.postMessage('spin');
    };
    worker.postMessage('module');
    setTimeout(()=>finish('timeout'),7000);
  } catch(e) { finish('exception: '+String(e)); }
})();
</script></body></html>`;
export function WorkerProbe286({ allowData = false }: { allowData?: boolean }) {
  const [status, setStatus] = useState('Worker probe loading');
  return <View style={{ flex: 1, paddingTop: 100 }}><Text>{status}</Text><WebView originWhitelist={['*']} source={{ html: probeHtml(allowData) }} onMessage={event => setStatus(event.nativeEvent.data)} style={{ flex: 1 }} /></View>;
}
