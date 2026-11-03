import React, {useRef} from 'react';
import {View} from 'react-native';
import WebView from 'react-native-webview';

const html = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; connect-src 'none'"></head><body><script>
(function(){
 let finished=false;
 function report(result){if(!finished){finished=true;window.ReactNativeWebView.postMessage(JSON.stringify(result));}}
 const result={parentShared:typeof SharedArrayBuffer,parentAtomics:typeof Atomics,isolated:globalThis.crossOriginIsolated,domParser:typeof DOMParser};
 const program=\`onmessage=e=>{let o={workerShared:typeof SharedArrayBuffer,workerAtomics:typeof Atomics,workerDomParser:typeof DOMParser,isolated:self.crossOriginIsolated};try{if(typeof SharedArrayBuffer==='function'){let b=new SharedArrayBuffer(4);let a=new Int32Array(b);postMessage({o,b});o.wait=Atomics.wait(a,0,0,3000);o.answer=a[0];postMessage({done:o});}else postMessage({done:o});}catch(e){o.error=String(e);postMessage({done:o});}}\`;
 try{const url=URL.createObjectURL(new Blob([program],{type:'text/javascript'}));const worker=new Worker(url);
 worker.onmessage=e=>{if(e.data.b){let doc=new DOMParser().parseFromString('<div><span>42</span></div>','text/html');let a=new Int32Array(e.data.b);a[0]=Number(doc.querySelector('span').textContent);Atomics.notify(a,0);}else if(e.data.done){Object.assign(result,e.data.done);worker.terminate();URL.revokeObjectURL(url);report(result);}};
 worker.onerror=e=>report({...result,error:e.message});worker.postMessage(1);setTimeout(()=>report({...result,error:'timeout'}),6000);
 }catch(e){report({...result,error:String(e)});}
})();
</script></body></html>`;
export default function SharedHtmlProbe314(){
 const sent=useRef(false);
 return <View style={{flex:1}}><WebView originWhitelist={['*']} source={{html}} onMessage={event=>{if(!sent.current){sent.current=true;fetch('http://127.0.0.1:55134/report?result='+encodeURIComponent(event.nativeEvent.data)).catch(()=>{});}}} /></View>;
}
