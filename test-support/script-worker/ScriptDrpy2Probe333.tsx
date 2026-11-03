import React, {useEffect, useMemo, useRef} from 'react';
import {View} from 'react-native';
import {ScriptRuntimeHost} from '@/collector/script/ScriptRuntimeHost';
import {createRuleEngine, type ScriptDriverFactory} from '@/collector/engine/rule-engine';
import {createDrpyRuleFromFile} from '@/services/script-rule-import';
import {distribution} from './Drpy3LegacyAssets333';
import {legacySource} from './Drpy2Example333';

const code = `var rule={title:'声明式规则',host:'https://site.test',
  searchUrl:'https://site.test/search?q=**',detailUrl:'https://site.test/item/fyid',
  搜索:'json:data.items;title;img;desc;id',二级:'*'};`;
const report = (value:object) => fetch('http://127.0.0.1:55153/report?result='+encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
export function ScriptDrpy2Probe333() {
  const runtime = useRef<{driver:ScriptDriverFactory}>(null), requests = useRef(0);
  const config = useMemo(() => ({distribution,timeoutMs:45000,requestForSource:() => async (_op:string,input:unknown) => {
    requests.current++;
    const url = (input as {url:string}).url;
    if (!url.startsWith('https://site.test/search?')) throw Error('unexpected request');
    return {content:JSON.stringify({data:{items:[{id:'123',title:'测试番剧',img:'/a.jpg',desc:'更新'}]}}),headers:{status:'HTTP 200'}};
  }}), []);
  useEffect(() => {
    let alive = true, stage = 'declarative';
    void (async () => {
      try {
        const rule = createDrpyRuleFromFile('legacy.js', code);
        const engine = createRuleEngine(undefined, (...args) => runtime.current!.driver(...args));
        const search = await engine.search(rule, '测试');
        if (search.data[0]?.src !== '123' || search.data[0]?.name !== '测试番剧') throw Error('search mismatch');
        const roads = await engine.fetchRoads(rule, '123');
        if (roads[0]?.data[0] !== '123') throw Error('detail mismatch');
        stage = 'sync-request';
        const original = createDrpyRuleFromFile('upstream-dr2.js', legacySource);
        let message = '';
        try { await (await runtime.current!.driver(original)).search('测试'); }
        catch (error) { message = String(error); }
        if (!message.includes('同步网络请求')) throw Error('missing sync request diagnostic: '+message.slice(0, 150));
        if (requests.current !== 1) throw Error('unexpected network request');
        if (alive) await report({pass:true,search:true,detail:true,originalDr2Loaded:true,syncDiagnostic:true,requests:requests.current});
      } catch (error) {if (alive) await report({pass:false,stage,error:String(error).slice(0,300)});}
    })();
    return () => {alive = false;};
  }, []);
  return <View style={{flex:1}}><ScriptRuntimeHost ref={runtime} config={config}/></View>;
}
