import React, {useEffect} from 'react';
import {DeviceEventEmitter, NativeModules, TurboModuleRegistry, View} from 'react-native';
import {addNativeVolumeListener, getNativeVolume, retainNativeVolumeUI} from '@/services/native-volume';

const report = (value:object) => fetch('http://127.0.0.1:55154/report?result='+encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
/** Dedicated simulator probe: reads volume without changing the system value. */
export function NativeVolumeProbe334() {
  useEffect(() => {
    let alive = true, stage = 'native';
    void (async () => {
      let release = () => {}, stop = () => {};
      try {
        const native = TurboModuleRegistry.get('VolumeManager') ?? NativeModules.VolumeManager;
        if (!native) throw Error('VolumeManager unavailable');
        if (!('setVolume' in native) || typeof native.setVolume !== 'function') throw Error('VolumeManager setter unavailable');
        const before = await getNativeVolume();
        let received = -1;
        stop = addNativeVolumeListener(value => {received = value;});
        release = retainNativeVolumeUI();
        DeviceEventEmitter.emit('RNVMEventVolume',{volume:before});
        if (received !== before) throw Error('event not delivered');
        stop(); release();
        if (alive) await report({pass:true,native:true,read:true,setterAvailable:true,syntheticEvent:true,released:true});
      } catch (error) {stop(); release(); if (alive) await report({pass:false,stage,error:String(error).slice(0,300)});}
    })();
    return () => {alive = false;};
  }, []);
  return <View/>;
}
