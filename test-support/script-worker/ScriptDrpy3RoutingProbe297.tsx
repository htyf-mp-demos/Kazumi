import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { ScriptWorkerHost } from '@/collector/script/ScriptWorkerHost';
import { ScriptWorkerSession } from '@/collector/script/script-worker-session';
import { createScriptHttpHost } from '@/collector/script/script-http-host';
import { buildDrpy3Bootstrap } from '@/collector/script/drpy3-bootstrap';
import { DrpySourceDriver } from '@/collector/script/drpy-source-driver';
import { resolveDrpyPlayback, DrpyPlaybackError } from '@/collector/script/drpy-playback-resolver';
import { distribution, exampleSource } from './Drpy3ProbeAssets296';

const request = createScriptHttpHost({authorize: (url, method) => method === 'GET' && (
  url.startsWith('https://api.cntv.cn/lanmu/columnSearch?') || url.startsWith('https://search.cctv.com/search.php?') ||
  url.startsWith('https://api.cntv.cn/video/videoinfoByGuid?') || url.startsWith('https://api.cntv.cn/NewVideo/getVideoListByColumn?') ||
  url.startsWith('https://vdn.apps.cntv.cn/api/getHttpVideoInfo.do?'))});
export function ScriptDrpy3RoutingProbe297() {
  const host = useRef<ScriptWorkerSession>(null), count = useRef(0), statuses = useRef<string[]>([]);
  const [status, setStatus] = useState('CCTV rule loading');
  useEffect(() => {
    let alive = true;
    const session = host.current!;
    void (async () => {
      try {
        await session.load(buildDrpy3Bootstrap(distribution, exampleSource, 'cctv'));
        const driver = new DrpySourceDriver('cctv', {
          search: (word, quick, page) => session.call('search', [word, quick, page]),
          detail: id => session.call('detail', [id]),
          play: (flag, id, flags) => session.call('play', [flag, id, flags]),
        });
        const result = await driver.search('新闻');
        if (!result.data.length) throw Error('no search result');
        const roads = await driver.fetchRoads(result.data[0].src);
        if (!roads[0]?.data.length) throw Error('no episodes');
        const play = await driver.play(roads, 0, 0);
        let proxyBlocked = false;
        try { await resolveDrpyPlayback(play, 0, {}); } catch (e) { proxyBlocked = e instanceof DrpyPlaybackError && e.code === 'proxyUnavailable'; }
        const direct = await resolveDrpyPlayback(play, 1, {offset:3});
        if (!proxyBlocked || direct.offset !== 3 || direct.type !== 'online' || direct.url !== play.candidates[1].url) throw Error('incorrect playback routing');
        if (alive) setStatus('ROUTING PASS proxy blocked 850 direct; CCTV LIVE ' + result.data.length + ' results ' + result.data[0].name + ' episodes: ' + roads[0].data.length + ' plans: ' + play.candidates.map(item => item.name).join(',') + ' HTTP: ' + statuses.current.join(','));
      } catch (error) { if (alive) setStatus('FAIL after ' + count.current + ' requests: ' + String(error)); }
    })();
    return () => { alive = false; };
  }, []);
  return <View style={{flex:1,paddingTop:100}}><Text>{status}</Text><ScriptWorkerHost timeoutMs={45000} ref={host} onHostRequest={async (op,args,signal) => {
    count.current++;
    setStatus('CCTV request ' + count.current);
    const result = await request(op,args,signal) as {headers?:Record<string,string>};
    statuses.current.push(result.headers?.status ?? result.headers?.error ?? 'unknown');
    return result;
  }} /></View>;
}
