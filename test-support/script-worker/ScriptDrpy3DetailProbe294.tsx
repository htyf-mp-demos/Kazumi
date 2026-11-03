import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { ScriptWorkerHost } from '@/collector/script/ScriptWorkerHost';
import { ScriptWorkerSession } from '@/collector/script/script-worker-session';
import { buildDrpy3Bootstrap } from '@/collector/script/drpy3-bootstrap';
import { DrpySourceDriver } from '@/collector/script/drpy-source-driver';
import { distribution, exampleSource } from './Drpy3ProbeAssets294';

export function ScriptDrpy3DetailProbe294() {
  const host = useRef<ScriptWorkerSession>(null);
  const [status, setStatus] = useState('drpy3 detail loading');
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
        const search = await driver.search('测试');
        const roads = await driver.fetchRoads(search.data[0].src);
        const play = await driver.play(roads, 0, 1);
        if (search.data[0]?.src !== '42$123' || roads[0]?.identifier.join(',') !== '第1集,第2集' ||
            roads[0]?.data[1] !== 'https://www.mgtv.com/b/123/2.html' || play.parse !== 1 ||
            play.candidates[0]?.url !== roads[0].data[1]) throw Error('incorrect result');
        if (alive) setStatus('PASS official drpy3 detail: ' + roads[0].identifier.join(','));
      } catch (error) { if (alive) setStatus('FAIL ' + String(error)); }
    })();
    return () => { alive = false; };
  }, []);
  return <View style={{ flex: 1, paddingTop: 100 }}><Text>{status}</Text><ScriptWorkerHost ref={host} onHostRequest={async (op, args) => {
    const req = args as {url?: string; options?: {headers?: Record<string, string>}};
    const url = req.url ?? '';
    if (op !== 'request' || !req.options?.headers?.['User-Agent']?.includes('Mozilla/5.0')) throw Error('unexpected request');
    let content: string;
    if (url.startsWith('https://mobileso.bz.mgtv.com/msite/search/v2?'))
      content = JSON.stringify({data:{contents:[{type:'media',data:[{source:'imgo',rpt:'idx=42&x=1',url:'/vod/123.html',title:'<B>测试</B>',desc:['完结']}]}]}});
    else if (url.startsWith('https://pcweb.api.mgtv.com/episode/list?page=2&'))
      content = JSON.stringify({data:{list:[{t4:'第2集',url:'/b/123/2.html',isIntact:'1'}]}});
    else if (url.startsWith('https://pcweb.api.mgtv.com/episode/list?page=1&'))
      content = JSON.stringify({data:{list:[{t4:'第1集',url:'/b/123/1.html',isIntact:'1'}],series:[],total_page:2}});
    else if (url === 'https://www.mgtv.com/b/123/1.html')
      content = '<html><body><div class="vt-txt">测试剧</div><p>动漫类型</p><p>中国</p><p>占位</p><p>导演</p><p>演员</p><div class="video-img"><img src="/covers/test.jpg"></div><div class="desc">简介：测试内容</div></body></html>';
    else throw Error('unexpected URL: ' + url);
    return {content, headers:{status:'HTTP 200'}};
  }} /></View>;
}
