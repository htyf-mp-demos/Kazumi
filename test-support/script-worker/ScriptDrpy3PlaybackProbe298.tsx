import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SourceThemeProvider } from '@/theme/SourceThemeProvider';
import { VideoPlayer, type PlayerHandle } from '@/components/VideoPlayer';
import type { VideoSource } from '@/collector/models/video-source';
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
function ProbeContent() {
  const host = useRef<ScriptWorkerSession>(null), count = useRef(0), statuses = useRef<string[]>([]);
  const [status, setStatus] = useState('CCTV rule loading');
  const [media, setMedia] = useState<VideoSource | null>(null);
  const player = useRef<PlayerHandle>(null);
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
        const direct = await resolveDrpyPlayback(play, 1, {offset:0});
        if (!proxyBlocked || direct.offset !== 0 || direct.type !== 'online' || direct.url !== play.candidates[1].url) throw Error('incorrect playback routing');
        if (alive) { setMedia(direct); setStatus('VIDEO loading 850'); }
      } catch (error) { if (alive) setStatus('FAIL after ' + count.current + ' requests: ' + String(error)); }
    })();
    return () => { alive = false; };
  }, []);
  return <View style={{flex:1,paddingTop:100}}><Text>{status}</Text>{media && <View style={{height:220}}><VideoPlayer ref={player} uri={media.url} headers={media.headers} startPositionMs={0} title="央视规则视频验证" onLoad={() => { setStatus('VIDEO loaded'); player.current?.resume(); }} onProgressMs={ms => { if (ms >= 1000) setStatus('VIDEO progress ' + Math.floor(ms / 1000) + 's'); }} onError={message => setStatus('VIDEO error ' + message)} /></View>}<ScriptWorkerHost timeoutMs={45000} ref={host} onHostRequest={async (op,args,signal) => {
    count.current++;
    setStatus('CCTV request ' + count.current);
    const result = await request(op,args,signal) as {headers?:Record<string,string>};
    statuses.current.push(result.headers?.status ?? result.headers?.error ?? 'unknown');
    return result;
  }} /></View>;
}

export function ScriptDrpy3PlaybackProbe298() {
  return <GestureHandlerRootView style={{flex:1}}><SafeAreaProvider><SourceThemeProvider><ProbeContent /></SourceThemeProvider></SafeAreaProvider></GestureHandlerRootView>;
}
