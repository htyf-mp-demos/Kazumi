import React, {useEffect, useMemo, useRef} from 'react';
import {View} from 'react-native';
import {ScriptRuntimeHost} from '@/collector/script/ScriptRuntimeHost';
import {createDefaultDrpy3Runtime} from '@/collector/script/drpy3-assets-default';
import {createEmptyPluginRule} from '@/collector/models/plugin-rule';
import type {ScriptDriverFactory} from '@/collector/engine/rule-engine';
import {officialSource} from './Drpy3ConcurrentSource351';

const report=(value:object) => fetch('http://127.0.0.1:55885/report?result='+encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
export function ScriptConcurrentPagesProbe351() {
  const runtime=useRef<{driver:ScriptDriverFactory}>(null), metrics=useRef({active:0,peak:0,requests:[] as string[]});
  const config=useMemo(() => createDefaultDrpy3Runtime(() => async (operation,input) => {
    if(operation!=='request' || !input || typeof input!=='object' || !('url' in input)) throw Error('unexpected request');
    const url=String(input.url); metrics.current.requests.push(url);
    metrics.current.active++; metrics.current.peak=Math.max(metrics.current.peak,metrics.current.active);
    try {
      await new Promise(resolve => setTimeout(resolve, 200));
      const match=/episode\/list\?page=(\d+)/.exec(url);
      if(match) {
        const page=Number(match[1]);
        return {content:JSON.stringify({data:{total_page:36,list:[{url:`/video/${page}.html`,t4:`第${page}集`,isIntact:'1'}],series:[]}}),headers:{status:'HTTP 200'}};
      }
      if(url==='https://www.mgtv.com/video/1.html')
        return {content:'<html><div class="vt-txt">测试番剧</div><div class="desc">简介：测试</div></html>',headers:{status:'HTTP 200'}};
      throw Error('unexpected URL '+url);
    } finally {metrics.current.active--;}
  }),[]);
  useEffect(() => {
    let alive=true, sent=false;
    const finish=(value:object) => {if(alive && !sent) {sent=true; void report(value);}};
    const timer=setTimeout(() => finish({pass:false,stage:'timeout',metrics:metrics.current}),45000);
    void (async () => {
      try {
        const rule={...createEmptyPluginRule(),name:'official-pages351',scriptSource:{format:'drpy3' as const,code:officialSource}};
        const driver=await runtime.current!.driver(rule);
        const roads=await driver.fetchRoads('42$123');
        const episodes=roads[0]?.identifier ?? [];
        finish({pass:roads.length===1 && episodes.length===36 && episodes[0]==='第1集' && episodes[35]==='第36集' && metrics.current.requests.length===37 && metrics.current.peak<=16,
          roads:roads.length,episodes:episodes.length,first:episodes[0],last:episodes[35],requests:metrics.current.requests.length,peak:metrics.current.peak});
      } catch(error) {finish({pass:false,error:String(error),metrics:metrics.current});}
    })();
    return () => {alive=false;clearTimeout(timer);};
  },[]);
  return <View style={{flex:1}}><ScriptRuntimeHost ref={runtime} config={config}/></View>;
}
