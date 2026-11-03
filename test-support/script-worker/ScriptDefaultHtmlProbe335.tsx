import React, {useEffect, useMemo, useRef} from 'react';
import {View} from 'react-native';
import {ScriptRuntimeHost} from '@/collector/script/ScriptRuntimeHost';
import {createRuleEngine, type ScriptDriverFactory} from '@/collector/engine/rule-engine';
import {createDrpyRuleFromFile} from '@/services/script-rule-import';
import {createDefaultDrpy3Runtime, defaultDrpy3AssetLoader} from '@/collector/script/drpy3-assets-default';
import {distribution, exampleSource} from './Drpy3ProbeAssets294';

const report = (value:object) => fetch('http://127.0.0.1:55155/report?result='+encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
export function ScriptDefaultHtmlProbe335() {
  const runtime = useRef<{driver:ScriptDriverFactory}>(null);
  const requests = useRef(0);
  const config = useMemo(() => {
    // Only the pinned engine is supplied locally; the production factory must
    // supply its own parser rather than using the probe distribution's parser.
    const {globals, core, peer, engine} = distribution;
    defaultDrpy3AssetLoader.load = async () => ({distribution:{globals,core,peer,engine},source:'cache',persisted:true});
    return createDefaultDrpy3Runtime(() => async (op:string, input:unknown) => {
      if (op !== 'request') throw Error('unexpected operation');
      requests.current++;
      const url = (input as {url:string}).url;
      let content:string;
      if (url.startsWith('https://mobileso.bz.mgtv.com/msite/search/v2?'))
        content = JSON.stringify({data:{contents:[{type:'media',data:[{source:'imgo',rpt:'idx=42&x=1',url:'/vod/123.html',title:'<B>测试</B>',desc:['完结']}]}]}});
      else if (url.startsWith('https://pcweb.api.mgtv.com/episode/list?page=2&'))
        content = JSON.stringify({data:{list:[{t4:'第2集',url:'/b/123/2.html',isIntact:'1'}]}});
      else if (url.startsWith('https://pcweb.api.mgtv.com/episode/list?page=1&'))
        content = JSON.stringify({data:{list:[{t4:'第1集',url:'/b/123/1.html',isIntact:'1'}],series:[],total_page:2}});
      else if (url === 'https://www.mgtv.com/b/123/1.html')
        content = '<html><body><div class="vt-txt">测试剧</div><p>动漫类型</p><p>中国</p><p>占位</p><p>导演</p><p>演员</p><div class="video-img"><img src="/covers/test.jpg"></div><div class="desc">简介：测试内容</div></body></html>';
      else throw Error('unexpected URL: '+url);
      return {content,headers:{status:'HTTP 200'}};
    });
  }, []);
  useEffect(() => {
    let alive = true, stage = 'search';
    void (async () => {
      try {
        const rule = createDrpyRuleFromFile('upstream.js', exampleSource);
        const engine = createRuleEngine(undefined, (...args) => runtime.current!.driver(...args));
        const search = await engine.search(rule, '测试');
        if (search.data[0]?.src !== '42$123') throw Error('search mismatch');
        stage = 'detail';
        const roads = await engine.fetchRoads(rule, search.data[0].src);
        if (roads[0]?.identifier.join(',') !== '第1集,第2集' || roads[0]?.data[1] !== 'https://www.mgtv.com/b/123/2.html') throw Error('episodes mismatch');
        stage = 'play';
        const scriptRoads = roads.map(road => {
          if (typeof road.playFlag !== 'string') throw Error('missing play flag');
          return {...road, playFlag:road.playFlag};
        });
        const play = await (await runtime.current!.driver(rule)).play(scriptRoads, 0, 1);
        if (play.parse !== 1 || play.candidates[0]?.url !== roads[0].data[1]) throw Error('play mismatch');
        if (alive) await report({pass:true,search:true,html:true,episodes:2,play:true,requests:requests.current});
      } catch (error) {if (alive) await report({pass:false,stage,error:String(error).slice(0,300)});}
    })();
    return () => {alive = false;};
  }, []);
  return <View style={{flex:1}}><ScriptRuntimeHost ref={runtime} config={config}/></View>;
}
