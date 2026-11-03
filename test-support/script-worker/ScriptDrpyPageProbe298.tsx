import React, {useEffect,useRef,useState} from 'react';
import {Text, View} from 'react-native';
import {VideoSnifferHost, type VideoSnifferHostRef} from '@/collector/webview';
import {VideoSnifferLeaseGroup} from '@/collector/webview/video-sniffer-lease';
import {resolveDrpyPlayback} from '@/collector/script/drpy-playback-resolver';
import {createDrpyPageResolver} from '@/collector/script/drpy-page-resolver';

export function ScriptDrpyPageProbe298() {
  const host=useRef<VideoSnifferHostRef>(null), [status,setStatus]=useState('page probe loading');
  useEffect(() => {
    let live=true;
    const controller=new AbortController(), timeout=setTimeout(() => controller.abort(Error('timeout')),15000);
    const sniffer=new VideoSnifferLeaseGroup().lease(host.current!);
    void resolveDrpyPlayback({parse:1,jx:0,candidates:[{name:'page',url:'http://127.0.0.1:55116/page'}],headers:{Cookie:'fixture=local','User-Agent':'KazumiLocalProbe298'}},0,{
      offset:7,signal:controller.signal,resolvePage:createDrpyPageResolver(sniffer),
    }).then(result => {
      if (result.url !== 'http://127.0.0.1:55116/fixture-video.mp4' || result.offset !== 7) throw Error('unexpected result');
      if (live) { setStatus('PASS page sniffer: fixture-video.mp4 offset 7'); void fetch('http://127.0.0.1:55116/report?result=pass').catch(() => {}); }
    }).catch(error => { if (live) { setStatus('FAIL '+String(error)); void fetch('http://127.0.0.1:55116/report?result=fail').catch(() => {}); } }).finally(() => clearTimeout(timeout));
    return () => {live=false;clearTimeout(timeout);controller.abort();};
  },[]);
  return <View style={{flex:1,paddingTop:100}}><Text>{status}</Text><VideoSnifferHost ref={host} /></View>;
}
