import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { ScriptWorkerHost } from '@/collector/script/ScriptWorkerHost';
import { ScriptWorkerSession, type ScriptHostRequest } from '@/collector/script/script-worker-session';
import { createScriptHttpHost } from '@/collector/script/script-http-host';
import { createScriptNitroClient } from '@/collector/script/script-nitro-client';
import { buildDrpy3Bootstrap } from '@/collector/script/drpy3-bootstrap';
import { DrpySourceDriver, drpySourceFromWorker } from '@/collector/script/drpy-source-driver';
import { createRuleEngine } from '@/collector/engine/rule-engine';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { distribution, exampleSource } from './Drpy3ProbeAssets303';

const allowed = [
  'https://api.cntv.cn/lanmu/columnSearch?',
  'https://search.cctv.com/search.php?',
  'https://api.cntv.cn/video/videoinfoByGuid?',
  'https://api.cntv.cn/NewVideo/getVideoListByColumn?',
  'https://vdn.apps.cntv.cn/api/getHttpVideoInfo.do?',
];

/** Local-development probe only; imports neither a rule nor an engine into the app. */
export function ScriptRuleEngineProbe307() {
  const host = useRef<ScriptWorkerSession>(null);
  const request = useRef<ScriptHostRequest | null>(null);
  useEffect(() => {
    let active = true, stage = 'create';
    const report = (value: object) => fetch(
      'http://127.0.0.1:55126/report?result=' + encodeURIComponent(JSON.stringify(value)),
    ).catch(() => undefined);
    void (async () => {
      try {
        request.current = createScriptHttpHost({
          redirectClient: createScriptNitroClient(),
          authorize: (url, method) => method === 'GET' && allowed.some(prefix => url.startsWith(prefix)),
        });
        const session = host.current!;
        stage = 'init';
        await session.load(buildDrpy3Bootstrap(distribution, exampleSource, 'cctv'));
        if (!active) return;
        const driver = new DrpySourceDriver('cctv', drpySourceFromWorker(session));
        const engine = createRuleEngine(undefined, async () => driver);
        const rule = { ...createEmptyPluginRule(), name:'cctv', scriptSource:{ format:'drpy3' as const, code:exampleSource } };
        stage = 'search';
        const search = await engine.search(rule, '新闻');
        if (!search.data.length) throw Error('no results');
        stage = 'detail';
        const roads = await engine.fetchRoads(rule, search.data[0].src);
        if (!roads[0]?.data.length) throw Error('no episodes');
        stage = 'play';
        const media = await engine.resolveVideo(rule, roads[0].data[0], {
          scriptSelection: { roads, roadIndex:0, episodeIndex:0, candidateIndex:1 },
        });
        if (!/^https?:\/\//.test(media.url)) throw Error('invalid media URL');
        if (active) await report({ pass:true, results:search.data.length, episodes:roads[0].data.length, media:true });
      } catch (error) {
        if (active) await report({ pass:false, stage, error:String(error) });
      }
    })();
    return () => { active = false; request.current = null; };
  }, []);
  return <View><ScriptWorkerHost timeoutMs={45000} ref={host} onHostRequest={(operation, args, signal) => {
    if (!request.current) throw Error('request bridge unavailable');
    return request.current(operation, args, signal);
  }} /></View>;
}
