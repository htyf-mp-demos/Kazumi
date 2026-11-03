import React, {useEffect, useMemo, useRef} from 'react';
import {View} from 'react-native';
import {ScriptWorkerHost} from '@/collector/script/ScriptWorkerHost';
import type {ScriptWorkerSession} from '@/collector/script/script-worker-session';
import {createScriptHttpHost} from '@/collector/script/script-http-host';
import type {ScriptRedirectClient} from '@/collector/script/script-redirect-transport';

const code=`export default {async search(){
 const header=await KazumiHost.request({url:'https://fixture.test/header'});
 const option=await KazumiHost.request({url:'https://fixture.test/option',options:{encoding:'unknown-fixture'}});
 const gbk=await KazumiHost.request({url:'https://fixture.test/gbk'});
 const binary=await KazumiHost.request({url:'https://fixture.test/header',options:{buffer:1}});
 return {header:header.content,option:option.content,gbk:gbk.content,binary:Array.from(binary.content)};
}};`;
const report=(value:object) => fetch('http://127.0.0.1:55886/report?result='+encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
export function ScriptUnknownCharsetProbe352() {
 const worker=useRef<ScriptWorkerSession>(null);
 const network=useMemo(() => {
   const client:ScriptRedirectClient={
     request:async request => {
       const gbk=request.url.endsWith('/gbk');
       const bytes=gbk ? [0xc4,0xe3,0xba,0xc3] : [0xef,0xbb,0xbf,0xe4,0xbd,0xa0,0xff];
       const type=request.url.endsWith('/header') ? 'text/html; charset=unknown-fixture' : gbk ? 'text/html; charset=gbk' : 'text/html';
       return {url:request.url,status:200,redirected:false,headers:[{key:'Content-Type',value:type}],bodyBytes:Uint8Array.from(bytes).buffer};
     }, cancelRequest:() => {},
   };
   return createScriptHttpHost({authorize:() => true,redirectClient:client});
 },[]);
 useEffect(() => {
   let alive=true, sent=false;
   const finish=(value:object) => {if(alive && !sent) {sent=true; void report(value);}};
   const timer=setTimeout(() => finish({pass:false,error:'timeout'}),15000);
   void (async () => {
     try {
       await worker.current!.load(code);
       const result=await worker.current!.call('search',[]) as {header:string;option:string;gbk:string;binary:number[]};
       finish({pass:result.header==='\ufeff你�' && result.option==='\ufeff你�' && result.gbk==='你好' && JSON.stringify(result.binary)==='[239,187,191,228,189,160,255]',result});
     } catch(error) {finish({pass:false,error:String(error)});}
   })();
   return () => {alive=false;clearTimeout(timer);};
 },[]);
 return <View style={{flex:1}}><ScriptWorkerHost ref={worker} onHostRequest={network}/></View>;
}
