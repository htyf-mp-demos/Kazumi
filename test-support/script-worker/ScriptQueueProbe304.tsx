import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { ScriptWorkerHost } from '@/collector/script/ScriptWorkerHost';
import type { ScriptWorkerSession } from '@/collector/script/script-worker-session';
import { DrpySourceDriver, drpySourceFromWorker } from '@/collector/script/drpy-source-driver';

const source = `export default {
  async search() { await new Promise(r => setTimeout(r, 1800)); return {list:[{vod_name:'fixture', vod_id:'id'}]}; },
  async detail() { await new Promise(r => setTimeout(r, 1800)); return {list:[{vod_play_from:'line', vod_play_url:'first$episode'}]}; },
  async play() { return {parse:0, url:'https://fixture.test/video'}; }
}`;

/** Development-only timing probe for the real WebView Worker bridge. */
export function ScriptQueueProbe304() {
  const host = useRef<ScriptWorkerSession>(null);
  const [status, setStatus] = useState('queue probe loading');
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const session = host.current!;
        await session.load(source);
        const driver = new DrpySourceDriver('fixture', drpySourceFromWorker(session));
        const first = driver.search('fixture');
        const second = driver.fetchRoads('id');
        const controller = new AbortController();
        const skipped = driver.fetchRoads('cancelled', controller.signal)
          .then(() => false, () => true);
        controller.abort();
        const cancelled = await skipped;
        const [search, roads] = await Promise.all([first, second]);
        const play = await driver.play(roads, 0, 0);
        if (!cancelled || search.data[0]?.src !== 'id' || roads[0]?.data[0] !== 'episode' ||
            play.candidates[0]?.url !== 'https://fixture.test/video')
          throw Error('unexpected queue result');
        const result = JSON.stringify({ pass: true, cancelled, search: search.data.length,
          episodes: roads[0].data.length, play: play.candidates.length });
        if (live) setStatus(result);
        await fetch('http://127.0.0.1:55123/report?result=' + encodeURIComponent(result));
      } catch (error) {
        const result = JSON.stringify({ pass: false, error: String(error) });
        if (live) setStatus(result);
        await fetch('http://127.0.0.1:55123/report?result=' + encodeURIComponent(result)).catch(() => {});
      }
    })();
    return () => { live = false; };
  }, []);
  return <View style={{ flex: 1, paddingTop: 100 }}><Text>{status}</Text>
    <ScriptWorkerHost ref={host} timeoutMs={3000} />
  </View>;
}
