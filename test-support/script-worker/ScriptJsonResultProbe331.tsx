import React, {useEffect, useMemo, useRef} from 'react';
import {View} from 'react-native';
import {ScriptRuntimeHost} from '@/collector/script/ScriptRuntimeHost';
import {createRuleEngine, type ScriptDriverFactory} from '@/collector/engine/rule-engine';
import {createEmptyPluginRule} from '@/collector/models/plugin-rule';
import {distribution} from './Drpy3JsonResultAssets331';

const code = `export default {
  meta:{title:'serialized result probe'},
  async search(ctx, word) {return JSON.stringify({list:[{vod_id:'opaque$id',vod_name:word}]});},
  async detail(ctx, id) {return JSON.stringify({list:[{vod_play_from:'source',vod_play_url:'第一集$'+id}]});},
  async play(ctx, flag, id) {return JSON.stringify({parse:0,url:'https://media.test/'+encodeURIComponent(id),header:{Referer:'https://media.test/'}});},
  async proxy(ctx, params) {return JSON.stringify([302,'text/plain','',{Location:'https://media.test/video.m3u8'}]);},
};`;
const report = (value:object) => fetch('http://127.0.0.1:55151/report?result='+encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
export function ScriptJsonResultProbe331() {
  const runtime = useRef<{driver:ScriptDriverFactory}>(null);
  const config = useMemo(() => ({distribution,timeoutMs:45000,requestForSource:() => async () => {throw Error('unexpected remote request');}}), []);
  useEffect(() => {
    let alive = true, stage = 'search';
    void (async () => {
      try {
        const rule = {...createEmptyPluginRule(),name:'json-result-probe',scriptSource:{format:'drpy3' as const,code}};
        const engine = createRuleEngine(undefined, (...args) => runtime.current!.driver(...args));
        const search = await engine.search(rule, '测试');
        if (search.data[0]?.src !== 'opaque$id') throw Error('search mismatch');
        stage = 'detail';
        const roads = await engine.fetchRoads(rule, search.data[0].src);
        if (roads[0]?.data[0] !== 'opaque$id') throw Error('episode mismatch');
        stage = 'play';
        const media = await engine.resolveVideo(rule, roads[0].data[0], {scriptSelection:{roads,roadIndex:0,episodeIndex:0}});
        if (media.url !== 'https://media.test/opaque%24id' || media.headers?.Referer !== 'https://media.test/') throw Error('play mismatch');
        stage = 'proxy';
        const proxy = await (await runtime.current!.driver(rule)).proxy({do:'js'});
        if (!Array.isArray(proxy) || proxy[0] !== 302) throw Error('proxy mismatch');
        if (alive) await report({pass:true,search:true,detail:true,play:true,proxy:true});
      } catch (error) {if (alive) await report({pass:false,stage,error:String(error).slice(0,300)});}
    })();
    return () => {alive = false;};
  }, []);
  return <View style={{flex:1}}><ScriptRuntimeHost ref={runtime} config={config}/></View>;
}
