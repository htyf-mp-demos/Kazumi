import React, {useEffect, useMemo, useRef} from 'react';
import {View} from 'react-native';
import * as FS from '@dr.pogodin/react-native-fs';
import {ScriptRuntimeHost} from '@/collector/script/ScriptRuntimeHost';
import type {ScriptDriverFactory} from '@/collector/engine/rule-engine';
import {createEmptyPluginRule} from '@/collector/models/plugin-rule';
import {snapshotScriptDirectory} from '@/services/local-script-directory';
import {validateScriptSource} from '@/collector/script/script-source';
import {SourceHistoryUtf8Decoder} from '@/utils/source-history-utf8';
import {decodeBase64Bytes} from '@/utils/base64';
import {distribution} from './Drpy3LocalBundleAssets330';

const report = (value:object) => fetch('http://127.0.0.1:55150/report?result='+encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
const code = "import {tag} from './lib/static.js'; export default {meta:{title:'local'},async search(ctx,word){const name='lazy';const m=await import(`./lib/${name}.js`);return {list:[{vod_id:'ok',vod_name:tag+m.value}]};}};";
export function ScriptLocalBundleProbe330() {
  const runtime = useRef<{driver:ScriptDriverFactory}>(null);
  const config = useMemo(() => ({distribution,timeoutMs:45000,requestForSource:() => async () => {throw Error('unexpected remote request');}}), []);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const root = `${FS.CachesDirectoryPath}/kazumi-local-bundle-probe330`, lib = `${root}/lib`;
      let stage = 'setup';
      try {
        await FS.mkdir(lib);
        await FS.writeFile(`${root}/main.js`, code, 'utf8');
        await FS.writeFile(`${lib}/static.js`, "export const tag='本地';", 'utf8');
        await FS.writeFile(`${lib}/lazy.js`, "import bytes from '../asset.wasm?bytes'; export const value=bytes[1];", 'utf8');
        await FS.writeFile(`${root}/asset.wasm`, 'AID/', 'base64');
        const snapshot = await snapshotScriptDirectory(root, {
          list:async path => Promise.all((await FS.readDir(path)).map(async item => {
            const info = await FS.stat(item.path);
            return {name:item.name,path:item.path,size:Number(info.size),type:info.isFile() ? 'file' : info.isDirectory() ? 'directory' : 'other'};
          })),
          read:path => FS.readFile(path, 'base64'),
        });
        const entry = snapshot.files.find(file => file.path === snapshot.entries[0])!;
        const source = new SourceHistoryUtf8Decoder().convert(decodeBase64Bytes(entry.base64), true);
        const rule = {...createEmptyPluginRule(),name:'local-probe',scriptSource:validateScriptSource({format:'drpy3',code:source,localBundle:{entry:entry.path,files:snapshot.files}})};
        stage = 'worker';
        const result = await (await runtime.current!.driver(rule)).search('test');
        if (result.data[0]?.name !== '本地128') throw Error(`unexpected result: ${JSON.stringify(result.data)}`);
        if (alive) await report({pass:true,fs:true,static:true,dynamic:true,bytes:true,remote:false});
      } catch (error) {if (alive) await report({pass:false,stage,error:String(error).slice(0,300)});}
      finally {await FS.unlink(root).catch(() => undefined);}
    })();
    return () => {alive = false;};
  }, []);
  return <View style={{flex:1}}><ScriptRuntimeHost ref={runtime} config={config}/></View>;
}
