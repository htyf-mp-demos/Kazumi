import React, {useEffect,useState} from 'react';
import {NativeModules, Text, TurboModuleRegistry, View} from 'react-native';
import {getNativeNetworkState} from '@/services/native-network';
export function NativeNetworkProbe299() {
  const [status,setStatus]=useState('network probe loading');
  useEffect(() => {
    let live=true;
    void (async () => {
      try {
        const available=Boolean(TurboModuleRegistry.get('RNCNetInfo') ?? NativeModules.RNCNetInfo);
        const result=await getNativeNetworkState();
        const message=JSON.stringify({available,type:result.type});
        if (live) setStatus(message);
        await fetch('http://127.0.0.1:55117/report?result='+encodeURIComponent(message));
      } catch (error) { if(live) setStatus('FAIL '+String(error)); }
    })();
    return () => {live=false;};
  },[]);
  return <View style={{flex:1,paddingTop:100}}><Text>{status}</Text></View>;
}
