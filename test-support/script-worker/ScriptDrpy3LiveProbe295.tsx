import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { ScriptWorkerHost } from '@/collector/script/ScriptWorkerHost';
import { ScriptWorkerSession } from '@/collector/script/script-worker-session';
import { createScriptHttpHost } from '@/collector/script/script-http-host';
import { buildDrpy3Bootstrap } from '@/collector/script/drpy3-bootstrap';
import { DrpySourceDriver } from '@/collector/script/drpy-source-driver';
import { distribution, exampleSource } from './Drpy3ProbeAssets295';

const request = createScriptHttpHost({authorize: (url, method) => method === 'GET' && url.startsWith('https://mobileso.bz.mgtv.com/msite/search/v2?')});
export function ScriptDrpy3LiveProbe295() {
  const host = useRef<ScriptWorkerSession>(null), observed = useRef('no response');
  const [status, setStatus] = useState('live drpy3 loading');
  useEffect(() => {
    let alive = true;
    const session = host.current!;
    void (async () => {
      try {
        await session.load(buildDrpy3Bootstrap(distribution, exampleSource, 'fixture'));
        const driver = new DrpySourceDriver('fixture', {
          search: (word, quick, page) => session.call('search', [word, quick, page]),
          detail: id => session.call('detail', [id]),
          play: (flag, id, flags) => session.call('play', [flag, id, flags]),
        });
        const result = await driver.search('动漫');
        if (alive) setStatus('LIVE ' + observed.current + ' results: ' + result.data.length + (result.data[0] ? ' ' + result.data[0].name : ''));
      } catch (error) { if (alive) setStatus('FAIL ' + observed.current + ' ' + String(error)); }
    })();
    return () => { alive = false; };
  }, []);
  return <View style={{ flex:1, paddingTop:100 }}><Text>{status}</Text><ScriptWorkerHost ref={host} onHostRequest={async (op, args, signal) => {
    const res = await request(op, args, signal) as {headers?:Record<string,string>};
    observed.current = res.headers?.status ?? res.headers?.error ?? 'unknown';
    return res;
  }} /></View>;
}
