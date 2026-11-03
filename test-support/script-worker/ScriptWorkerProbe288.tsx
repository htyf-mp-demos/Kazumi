import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { ScriptWorkerHost } from '@/collector/script/ScriptWorkerHost';
import { ScriptWorkerSession } from '@/collector/script/script-worker-session';
import { DrpySourceDriver } from '@/collector/script/drpy-source-driver';

const fixture = `export default {
  async search(word, quick, page) { return {list:[{vod_name:word, vod_id:'kind$123'}]}; },
  async detail(id) { return {list:[{vod_play_from:'line',vod_play_url:'第1集$episode$1'}]}; },
  async play(flag, id, flags) { return {parse:1,url:'https://example.test/watch',header:{Referer:'https://example.test/'}}; },
  spin() { while (true) {} }
};`;
export function ScriptWorkerProbe288() {
  const host = useRef<ScriptWorkerSession>(null);
  const [status, setStatus] = useState('worker loading');
  useEffect(() => {
    let alive = true;
    const session = host.current!;
    void (async () => {
      try {
        await session.load(fixture);
        const driver = new DrpySourceDriver('fixture', {
          search: (word, quick, page) => session.call('search', [word, quick, page]),
          detail: id => session.call('detail', [id]),
          play: (flag, id, flags) => session.call('play', [flag, id, flags]),
        });
        const found = await driver.search('测试'), roads = await driver.fetchRoads(found.data[0].src);
        const plan = await driver.play(roads, 0, 0);
        if (found.data[0].src !== 'kind$123' || roads[0].data[0] !== 'episode$1' ||
            plan.parse !== 1 || plan.candidates[0].url !== 'https://example.test/watch')
          throw Error('unexpected result');
        const control = new AbortController();
        const pending = session.call('spin', [], control.signal);
        setTimeout(() => control.abort(), 300);
        let cancelled = false;
        try { await pending; } catch { cancelled = true; }
        if (!cancelled) throw Error('cancellation failed');
        if (alive) setStatus('PASS worker search detail play cancel');
      } catch (error) {
        if (alive) setStatus('FAIL ' + String(error));
      }
    })();
    return () => { alive = false; };
  }, []);
  return <View style={{ flex: 1, paddingTop: 100 }}><Text>{status}</Text><ScriptWorkerHost ref={host} /></View>;
}
