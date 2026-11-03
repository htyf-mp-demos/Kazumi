import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { ScriptWorkerHost } from '@/collector/script/ScriptWorkerHost';
import { ScriptWorkerSession } from '@/collector/script/script-worker-session';
import { DrpySourceDriver } from '@/collector/script/drpy-source-driver';
import { createScriptHttpHost } from '@/collector/script/script-http-host';

const fixture = `export default {
  async search(word) {
    const response = await globalThis.KazumiHost.request({ url:'https://api.bgm.tv/v0/subjects/1', options:{buffer:1} });
    if (!(response.content instanceof Uint8Array)) throw Error('not bytes');
    const subject = JSON.parse(new TextDecoder().decode(response.content));
    if (!subject.name) throw Error('missing subject name');
    return {list:[{vod_name:subject.name, vod_id:'kind$123'}]};
  },
  async detail(id) { return {list:[{vod_play_from:'line',vod_play_url:'第1集$episode$1'}]}; },
  async play(flag,id,flags) { return {parse:1,url:'https://example.test/watch'}; }
};`;
const network = createScriptHttpHost({ authorize: (url, method) =>
  url === 'https://api.bgm.tv/v0/subjects/1' && method === 'GET' });
export function ScriptNetworkProbe290() {
  const host = useRef<ScriptWorkerSession>(null);
  const [status, setStatus] = useState('network bridge loading');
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
        if (!found.data[0].name || found.data[0].src !== 'kind$123' ||
            roads[0].data[0] !== 'episode$1' || plan.parse !== 1)
          throw Error('invalid network result');
        if (alive) setStatus('PASS XHR binary bridge: ' + found.data[0].name);
      } catch (error) {
        if (alive) setStatus('FAIL ' + String(error));
      }
    })();
    return () => { alive = false; };
  }, []);
  return <View style={{ flex: 1, paddingTop: 100 }}><Text>{status}</Text><ScriptWorkerHost ref={host} onHostRequest={network} /></View>;
}
