import React, { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import * as FS from '@dr.pogodin/react-native-fs';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SourceThemeProvider } from '@/theme/SourceThemeProvider';
import { CollectorProvider } from '@/collector/CollectorProvider';
import { createDefaultDrpy3Runtime } from '@/collector/script/drpy3-assets-default';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { usePluginStore } from '@/stores/plugin-store';
import { useSettingsStore } from '@/stores/settings-store';
import { enqueueEpisodeDownload, useDownloadStore } from '@/services/download-manager';
import { downloadFilePath } from '@/services/download-file';
import { parseBangumiItem } from '@/types/bangumi';

const code = `export default {
  meta:{title:'download fixture',host:'https://fixture.test'},
  async play(ctx,flag,id,flags) {
    if(flag!=='second'||id!=='opaque$id'||flags.join(',')!=='first,second') throw Error('wrong selection');
    return {parse:0,url:'http://127.0.0.1:55165/master.m3u8',header:{
      'User-Agent':'ScriptDownload/346',Referer:'https://script.test/', 'X-Token':'fixture-346'
    }};
  }
};`;
const rule = {...createEmptyPluginRule(),name:'download346',userAgent:'FallbackAgent',
  referer:'https://fallback.test/',scriptSource:{format:'drpy3' as const,code}};
const report = (result: object) => fetch(
  'http://127.0.0.1:55165/report?result=' + encodeURIComponent(JSON.stringify(result)),
).catch(() => undefined);

function Runner() {
  useEffect(() => {
    let done = false;
    const finish = (result: object) => { if (!done) { done = true; void report(result); } };
    usePluginStore.setState({installedRules:[rule]});
    useSettingsStore.getState().set('downloadDanmaku', false);
    const unsubscribe = useDownloadStore.subscribe(state => {
      const task = state.tasks.find(item => item.pluginName === rule.name);
      if (task?.state === 'failed') finish({pass:false,stage:'download',error:task.error});
      if (task?.state === 'complete') {
        void FS.exists(downloadFilePath(task)).then(exists => finish({
          pass:exists, state:task.state, bytes:task.bytes, flags:task.scriptPlayFlags,
        }));
      }
    });
    const start = setTimeout(() => enqueueEpisodeDownload({
      bangumi:parseBangumiItem({id:346,name:'Download fixture'}),pluginName:rule.name,
      roadIndex:1,episodeIndex:3,episodeName:'fixture',episodePageUrl:'opaque$id',
      scriptPlayFlags:['first','second'],
    }), 500);
    const timeout = setTimeout(() => finish({pass:false,stage:'timeout'}), 90000);
    return () => { clearTimeout(start); clearTimeout(timeout); unsubscribe(); };
  }, []);
  return <View />;
}

/** Real runtime and download manager with isolated storage and loopback media. */
export function ScriptDownloadProbe346() {
  const config = useMemo(() => createDefaultDrpy3Runtime(
    () => async () => { throw Error('unexpected script network request'); },
  ), []);
  return <GestureHandlerRootView style={{flex:1}}><SafeAreaProvider><SourceThemeProvider>
    <CollectorProvider scriptRuntime={config}><Runner /></CollectorProvider>
  </SourceThemeProvider></SafeAreaProvider></GestureHandlerRootView>;
}
