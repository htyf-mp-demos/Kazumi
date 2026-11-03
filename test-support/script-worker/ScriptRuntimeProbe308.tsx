import React, { useEffect, useMemo, useRef } from 'react';
import { CollectorProvider, useCollector } from '@/collector/CollectorProvider';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { createScriptHttpHost } from '@/collector/script/script-http-host';
import { createScriptNitroClient } from '@/collector/script/script-nitro-client';
import type { ScriptRuntimeConfig } from '@/collector/script/ScriptRuntimeHost';
import { distribution, exampleSource } from './Drpy3ProbeAssets303';

const allowed = [
  'https://api.cntv.cn/lanmu/columnSearch?', 'https://search.cctv.com/search.php?',
  'https://api.cntv.cn/video/videoinfoByGuid?', 'https://api.cntv.cn/NewVideo/getVideoListByColumn?',
  'https://vdn.apps.cntv.cn/api/getHttpVideoInfo.do?',
];
type Control = { cancel: AbortController | null; opened: number };
function Runner({ control }: { control: Control }) {
  const { getRuleEngine } = useCollector();
  useEffect(() => {
    let active = true, stage = 'search';
    const report = (value: object) => fetch(
      'http://127.0.0.1:55127/report?result=' + encodeURIComponent(JSON.stringify(value)),
    ).catch(() => undefined);
    void (async () => {
      try {
        const engine = getRuleEngine();
        const rule = { ...createEmptyPluginRule(), name:'cctv', scriptSource:{ format:'drpy3' as const, code:exampleSource } };
        const search = await engine.search(rule, '新闻');
        stage = 'detail';
        const roads = await engine.fetchRoads(rule, search.data[0].src);
        stage = 'play';
        const media = await engine.resolveVideo(rule, roads[0].data[0], {
          scriptSelection: { roads, roadIndex:0, episodeIndex:0, candidateIndex:1 },
        });
        if (!/^https?:\/\//.test(media.url) || control.opened !== 1) throw Error('initial session not reused');
        stage = 'cancel';
        const cancel = new AbortController();
        control.cancel = cancel;
        let cancelled = false;
        try { await engine.search(rule, '新闻', cancel.signal); } catch { cancelled = cancel.signal.aborted; }
        if (!cancelled) throw Error('active request not cancelled');
        stage = 'reopen';
        const again = await engine.search(rule, '新闻');
        if (!again.data.length || Number(control.opened) !== 2) throw Error('session not recreated');
        if (active) await report({ pass:true, results:search.data.length, episodes:roads[0].data.length, cancelled, opened:control.opened, repeated:again.data.length });
      } catch (error) {
        if (active) await report({ pass:false, stage, error:String(error), opened:control.opened });
      }
    })();
    return () => { active = false; };
  }, [control, getRuleEngine]);
  return null;
}

/** Dedicated simulator probe with a narrowly scoped test network policy. */
export function ScriptRuntimeProbe308() {
  const control = useRef<Control>({ cancel:null, opened:0 }).current;
  const config = useMemo<ScriptRuntimeConfig>(() => ({
    distribution, timeoutMs:45000,
    requestForSource: () => {
      control.opened++;
      const request = createScriptHttpHost({ redirectClient:createScriptNitroClient(),
        authorize:(url, method) => method === 'GET' && allowed.some(prefix => url.startsWith(prefix)) });
      return async (operation, args, signal) => {
        if (control.cancel && args && typeof args === 'object' && 'url' in args &&
            typeof args.url === 'string' && args.url.startsWith('https://search.cctv.com/search.php?')) {
          const target = control.cancel;
          control.cancel = null;
          target.abort('probe cancellation');
          throw Error('probe cancellation');
        }
        return request(operation, args, signal);
      };
    },
  }), [control]);
  return <CollectorProvider scriptRuntime={config}><Runner control={control} /></CollectorProvider>;
}
