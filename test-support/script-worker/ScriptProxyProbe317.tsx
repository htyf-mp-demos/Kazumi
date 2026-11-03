import React, { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { RuleEngine } from '@/collector/engine/rule-engine';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { ScriptRuntimeHost, type ScriptRuntimeConfig } from '@/collector/script/ScriptRuntimeHost';
import { createDefaultDrpy3Runtime } from '@/collector/script/drpy3-assets-default';
import type { ScriptDriverFactory } from '@/collector/engine/rule-engine';
import { exampleSource } from './ScriptCctvSource310';

const authored = `export default {
  meta:{title:'redirect fixture',host:'https://fixture.test'},
  async play(ctx, flag, id) { return {parse:0,url:'http://127.0.0.1:9978/proxy?do=js&url='+encodeURIComponent(id)}; },
  async proxy(ctx, params) { return [302,'text/plain','',{Location:params.url}]; }
};`;
const report = (value:object) => fetch('http://127.0.0.1:55137/report?result=' + encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
/** Real Worker and upstream engine; all rule-site data are controlled fixtures. */
export function ScriptProxyProbe317() {
  const runtime = useRef<{driver:ScriptDriverFactory}>(null);
  const config = useMemo<ScriptRuntimeConfig>(() => createDefaultDrpy3Runtime(() => async (_op, args) => {
    const url = (args as {url:string}).url;
    if (url.startsWith('https://api.cntv.cn/lanmu/columnSearch?'))
      return {content:'{"response":{"docs":[]}}', headers:{status:'HTTP 200'}};
    if (url === 'https://media.test/path/main.m3u8')
      return {content:'#EXTM3U\nsegment.ts\nchild.m3u8', headers:{status:'HTTP 200'}};
    throw Error('unexpected fixture URL');
  }), []);
  useEffect(() => {
    let active = true, stage = 'cctv';
    void (async () => {
      try {
        const factory = runtime.current!.driver;
        const cctv = { ...createEmptyPluginRule(), name:'cctv', scriptSource:{format:'drpy3' as const, code:exampleSource} };
        const cctvDriver = await factory(cctv);
        const response = await cctvDriver.proxy({url:'https://media.test/path/main.m3u8', _type:'m3u8'}) as unknown[];
        const playlist = typeof response[2] === 'string' ? response[2] : '';
        if (response[0] !== 200 || !playlist.includes('media.test%2Fpath%2Fsegment.ts') ||
            !playlist.includes('media.test%2Fpath%2Fchild.m3u8')) throw Error('incorrect playlist callback');
        stage = 'redirect';
        const redirect = { ...createEmptyPluginRule(), name:'redirect', scriptSource:{format:'drpy3' as const, code:authored} };
        const engine = new RuleEngine(undefined, undefined, undefined, undefined, factory);
        const roads = [{name:'line',playFlag:'line',data:['https://cdn.test/fixture.mp4'],identifier:['1']}];
        const media = await engine.resolveVideo(redirect, roads[0].data[0], {scriptSelection:{roads,roadIndex:0,episodeIndex:0}});
        if (media.url !== 'https://cdn.test/fixture.mp4') throw Error('incorrect redirect');
        if (active) await report({pass:true, cctvPlaylist:true, redirect:media.url});
      } catch (error) { if (active) await report({pass:false, stage, error:String(error)}); }
    })();
    return () => { active = false; };
  }, []);
  return <View style={{flex:1}}><ScriptRuntimeHost ref={runtime} config={config} /></View>;
}
