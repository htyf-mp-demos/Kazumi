import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { CollectorProvider, useCollector } from '@/collector/CollectorProvider';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { defaultDrpy3AssetLoader, DRPY3_CACHE_KEY } from '@/collector/script/drpy3-assets-default';
import type { Drpy3AssetsResult } from '@/collector/script/drpy3-assets';
import { createScriptHttpHost } from '@/collector/script/script-http-host';
import { createScriptNitroClient } from '@/collector/script/script-nitro-client';
import type { ScriptRuntimeConfig } from '@/collector/script/ScriptRuntimeHost';
import { storage } from '@/services/storage';
import { exampleSource } from './ScriptCctvSource310';

const allowed = [
  'https://api.cntv.cn/lanmu/columnSearch?', 'https://search.cctv.com/search.php?',
  'https://api.cntv.cn/video/videoinfoByGuid?', 'https://api.cntv.cn/NewVideo/getVideoListByColumn?',
  'https://vdn.apps.cntv.cn/api/getHttpVideoInfo.do?',
];
const report = (value: object) => fetch(
  'http://127.0.0.1:55129/report?result=' + encodeURIComponent(JSON.stringify(value)),
).catch(() => undefined);

function Runner({ assets }: { assets: Drpy3AssetsResult }) {
  const { getRuleEngine } = useCollector();
  useEffect(() => {
    let active = true, stage = 'search';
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
        if (active) await report({ pass:true, source:assets.source, persisted:assets.persisted,
          results:search.data.length, episodes:roads[0].data.length, media:true });
      } catch (error) {
        if (active) await report({ pass:false, stage, source:assets.source, error:String(error) });
      }
    })();
    return () => { active = false; };
  }, [assets, getRuleEngine]);
  return null;
}

/** Fresh install: first launch downloads pinned files; second uses local cache. */
export function ScriptAssetsProbe310() {
  const [state, setState] = useState<{ assets:Drpy3AssetsResult; config:ScriptRuntimeConfig } | null>(null);
  useEffect(() => {
    let active = true;
    void defaultDrpy3AssetLoader.load().then(assets => {
      if (!active) return;
      const config: ScriptRuntimeConfig = {
        distribution:assets.distribution, timeoutMs:45000,
        requestForSource:() => createScriptHttpHost({ redirectClient:createScriptNitroClient(),
          authorize:(url, method) => method === 'GET' && allowed.some(prefix => url.startsWith(prefix)) }),
      };
      setState({ assets, config });
    }, error => { if (active) void report({ pass:false, stage:'assets', error:String(error), hasCache:!!storage.getString(DRPY3_CACHE_KEY) }); });
    return () => { active = false; };
  }, []);
  return state ? <CollectorProvider scriptRuntime={state.config}><Runner assets={state.assets} /></CollectorProvider> : <View />;
}
