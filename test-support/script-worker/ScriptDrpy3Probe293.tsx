import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { ScriptWorkerHost } from '@/collector/script/ScriptWorkerHost';
import { ScriptWorkerSession } from '@/collector/script/script-worker-session';
import { buildDrpy3Bootstrap } from '@/collector/script/drpy3-bootstrap';
import { DrpySourceDriver } from '@/collector/script/drpy-source-driver';
import { distribution, exampleSource } from './Drpy3ProbeAssets293';

const fixture = JSON.stringify({ data: { contents: [
  { type:'media', data:[{source:'imgo', rpt:'idx=42&x=1', url:'/vod/123.html', title:'<B>测试</B>', img:'https://fixture.test/a.png', desc:['完结']}] },
  { type:'other', data:[] },
] } });
export function ScriptDrpy3Probe293() {
  const host = useRef<ScriptWorkerSession>(null);
  const [status, setStatus] = useState('drpy3 worker loading');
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
        const result = await driver.search('测试');
        const play = await session.call('play', ['mgtv', 'https://www.mgtv.com/b/123.html', []]) as {parse?:number; url?:string};
        if (result.data[0]?.name !== '测试' || result.data[0]?.src !== '42$123' || play.parse !== 1 || !play.url) throw Error('incorrect result');
        if (alive) setStatus('PASS official drpy3 search: ' + result.data[0].name);
      } catch (error) { if (alive) setStatus('FAIL ' + String(error)); }
    })();
    return () => { alive = false; };
  }, []);
  return <View style={{ flex: 1, paddingTop: 100 }}><Text>{status}</Text><ScriptWorkerHost ref={host} onHostRequest={async (op, args) => {
    const req = args as {url?: string; options?: {headers?: Record<string, string>}};
    if (op !== 'request' || !req.url?.startsWith('https://mobileso.bz.mgtv.com/msite/search/v2?q=') ||
        !req.options?.headers?.['User-Agent']?.includes('Mozilla/5.0')) throw Error('unexpected request');
    return {content: fixture, headers: {status:'HTTP 200'}};
  }} /></View>;
}
