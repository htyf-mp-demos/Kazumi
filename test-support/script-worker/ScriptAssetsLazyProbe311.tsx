import React, { useEffect, useMemo } from 'react';
import { CollectorProvider, useCollector } from '@/collector/CollectorProvider';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { createDefaultDrpy3Runtime, DRPY3_CACHE_KEY } from '@/collector/script/drpy3-assets-default';
import { createScriptHttpHost } from '@/collector/script/script-http-host';
import { createScriptNitroClient } from '@/collector/script/script-nitro-client';
import { storage } from '@/services/storage';
import { exampleSource } from './ScriptCctvSource310';

const allowed = [
  'https://api.cntv.cn/lanmu/columnSearch?', 'https://search.cctv.com/search.php?',
  'https://api.cntv.cn/video/videoinfoByGuid?', 'https://api.cntv.cn/NewVideo/getVideoListByColumn?',
  'https://vdn.apps.cntv.cn/api/getHttpVideoInfo.do?',
];
function Runner() {
  const { getRuleEngine } = useCollector();
  useEffect(() => {
    let active = true, stage = 'search';
    const hadCache = Boolean(storage.getString(DRPY3_CACHE_KEY));
    const report = (value: object) => fetch(
      'http://127.0.0.1:55130/report?result=' + encodeURIComponent(JSON.stringify(value)),
    ).catch(() => undefined);
    void (async () => {
      try {
        const rule = { ...createEmptyPluginRule(), name:'cctv', scriptSource:{ format:'drpy3' as const, code:exampleSource } };
        const engine = getRuleEngine(), search = await engine.search(rule, '新闻');
        if (!search.data.length) throw Error('no results');
        stage = 'detail';
        const roads = await engine.fetchRoads(rule, search.data[0].src);
        if (!roads[0]?.data.length) throw Error('no episodes');
        stage = 'play';
        const media = await engine.resolveVideo(rule, roads[0].data[0], {
          scriptSelection:{ roads, roadIndex:0, episodeIndex:0, candidateIndex:1 },
        });
        if (!/^https?:\/\//.test(media.url)) throw Error('invalid media URL');
        if (active) await report({ pass:true, hadCache, hasCache:!!storage.getString(DRPY3_CACHE_KEY),
          results:search.data.length, episodes:roads[0].data.length, media:true });
      } catch (error) { if (active) await report({ pass:false, stage, error:String(error) }); }
    })();
    return () => { active = false; };
  }, [getRuleEngine]);
  return null;
}

/** Dedicated App: exercise on-demand assets through the actual Provider. */
export function ScriptAssetsLazyProbe311() {
  const config = useMemo(() => createDefaultDrpy3Runtime(() => createScriptHttpHost({
    redirectClient:createScriptNitroClient(),
    authorize:(url, method) => method === 'GET' && allowed.some(prefix => url.startsWith(prefix)),
  })), []);
  return <CollectorProvider scriptRuntime={config}><Runner /></CollectorProvider>;
}
