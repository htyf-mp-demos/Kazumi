import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { ScriptWorkerHost } from '@/collector/script/ScriptWorkerHost';
import { ScriptWorkerSession, type ScriptHostRequest } from '@/collector/script/script-worker-session';
import { createScriptHttpHost } from '@/collector/script/script-http-host';
import { createScriptNitroClient } from '@/collector/script/script-nitro-client';
import { buildDrpy3Bootstrap } from '@/collector/script/drpy3-bootstrap';
import { DrpySourceDriver } from '@/collector/script/drpy-source-driver';
import { distribution, exampleSource } from './Drpy3ProbeAssets303';

const allowed = [
  'https://api.cntv.cn/lanmu/columnSearch?',
  'https://search.cctv.com/search.php?',
  'https://api.cntv.cn/video/videoinfoByGuid?',
  'https://api.cntv.cn/NewVideo/getVideoListByColumn?',
  'https://vdn.apps.cntv.cn/api/getHttpVideoInfo.do?',
];
/** Development-only live-rule probe; the production rule entry remains closed. */
export function ScriptDrpyNitroProbe303() {
  const host = useRef<ScriptWorkerSession>(null);
  const request = useRef<ScriptHostRequest | null>(null);
  const statuses = useRef<string[]>([]);
  const urls = useRef<string[]>([]);
  const [status, setStatus] = useState('CCTV Nitro probe loading');
  useEffect(() => {
    let active = true, stage = 'create';
    const report = async (value: object) => {
      const text = JSON.stringify(value);
      if (active) setStatus(text);
      await fetch('http://127.0.0.1:55122/report?result=' + encodeURIComponent(text)).catch(() => {});
    };
    void (async () => {
      try {
        request.current = createScriptHttpHost({
          redirectClient: createScriptNitroClient(),
          authorize: (url, method) => method === 'GET' && allowed.some(prefix => url.startsWith(prefix)),
        });
        const session = host.current!;
        stage = 'init';
        await session.load(buildDrpy3Bootstrap(distribution, exampleSource, 'cctv'));
        const driver = new DrpySourceDriver('cctv', {
          search: (word, quick, page) => session.call('search', [word, quick, page]),
          detail: id => session.call('detail', [id]),
          play: (flag, id, flags) => session.call('play', [flag, id, flags]),
        });
        stage = 'search';
        const result = await driver.search('新闻');
        if (!result.data.length) throw Error('no search result');
        stage = 'detail';
        const roads = await driver.fetchRoads(result.data[0].src);
        if (!roads[0]?.data.length) throw Error('no episodes');
        stage = 'play';
        const plan = await driver.play(roads, 0, 0);
        await report({ pass: true, results: result.data.length, title: result.data[0].name,
          episodes: roads[0].data.length, candidates: plan.candidates.map(value => value.name), statuses: statuses.current });
      } catch (error) {
        await report({ pass: false, stage, error: String(error), statuses: statuses.current, lastUrl: urls.current.at(-1) });
      }
    })();
    return () => { active = false; request.current = null; };
  }, []);
  return <View style={{ flex: 1, paddingTop: 100 }}><Text>{status}</Text>
    <ScriptWorkerHost timeoutMs={45000} ref={host} onHostRequest={async (operation, args, signal) => {
      if (!request.current) throw Error('request bridge unavailable');
      if (args && typeof args === 'object' && 'url' in args && typeof args.url === 'string')
        urls.current.push(args.url);
      const result = await request.current(operation, args, signal) as { headers?: Record<string, string> };
      statuses.current.push(result.headers?.status ?? result.headers?.error ?? 'unknown');
      return result;
    }} />
  </View>;
}
