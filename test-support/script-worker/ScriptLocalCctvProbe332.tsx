import React, {useEffect, useMemo, useRef} from 'react';
import {View} from 'react-native';
import * as FS from '@dr.pogodin/react-native-fs';
import {ScriptRuntimeHost} from '@/collector/script/ScriptRuntimeHost';
import type {ScriptDriverFactory} from '@/collector/engine/rule-engine';
import {createEmptyPluginRule} from '@/collector/models/plugin-rule';
import {snapshotScriptDirectory} from '@/services/local-script-directory';
import {validateScriptSource} from '@/collector/script/script-source';
import {encodeSourcePluginState, decodeSourcePluginState} from '@/services/source-plugin-persistence';
import {encodeBase64Bytes} from '@/utils/base64';
import {distribution} from './Drpy3LocalCctvAssets332';
import {cctvSource, cctvGlue} from './CctvLocalFixture332';

const report = (value:object) => fetch('http://127.0.0.1:55152/report?result='+encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
const bridgeCode = `export default {meta:{title:'bridge'},async search(ctx) {
  const result=await ctx.req('https://kazumi-local.invalid/large.html');
  return {list:[{vod_id:'ok',vod_name:String(result.content.length)+'|'+result.content.startsWith('<')}]};
}};`;
export function ScriptLocalCctvProbe332() {
  const runtime = useRef<{driver:ScriptDriverFactory}>(null);
  const remote = useRef(0);
  const config = useMemo(() => ({distribution,timeoutMs:120000,requestForSource:() => async (_op:string,input:unknown) => {
    const url = (input as {url:string}).url;
    remote.current++;
    if (url.startsWith('https://api.cntv.cn/lanmu/columnSearch?')) return {content:'{"response":{"docs":[]}}',headers:{status:'HTTP 200'}};
    if (url === 'https://fixture.test/segment.ts') {
      const bytes = new Uint8Array(188); bytes[0] = 0x47;
      return {content:encodeBase64Bytes(bytes),__kazumiBytes:true,headers:{status:'HTTP 200'}};
    }
    throw Error(`unexpected network: ${url}`);
  }}), []);
  useEffect(() => {
    let alive = true, stage = 'setup';
    const timer = setTimeout(() => {if (alive) void report({pass:false,stage:'timeout'});}, 180000);
    void (async () => {
      const root = `${FS.CachesDirectoryPath}/kazumi-local-cctv-probe332`;
      try {
        await FS.mkdir(root);
        await FS.writeFile(`${root}/main.js`, cctvSource, 'utf8');
        await FS.writeFile(`${root}/_lib.cctv.worker.new.js`, cctvGlue, 'utf8');
        await FS.writeFile(`${root}/bridge.js`, bridgeCode, 'utf8');
        await FS.writeFile(`${root}/large.html`, '<'.repeat(700000), 'utf8');
        stage = 'snapshot';
        const snapshot = await snapshotScriptDirectory(root, {
          list:async path => Promise.all((await FS.readDir(path)).map(async item => {
            const info = await FS.stat(item.path);
            return {name:item.name,path:item.path,size:Number(info.size),type:info.isFile() ? 'file' : info.isDirectory() ? 'directory' : 'other'};
          })), read:path => FS.readFile(path, 'base64'),
        });
        const rule = {...createEmptyPluginRule(),name:'local-cctv-probe',scriptSource:validateScriptSource({format:'drpy3',code:cctvSource,localBundle:{entry:'main.js',files:snapshot.files}})};
        stage = 'persistence';
        const raw = encodeSourcePluginState({state:{installedRules:[rule],activeRule:null},version:0});
        const restored = decodeSourcePluginState(raw).state.installedRules[0];
        if (restored.scriptSource?.localBundle?.files.length !== 4) throw Error('snapshot not restored');
        stage = 'worker';
        const bytes = new Uint8Array(188); bytes[0] = 0x47;
        const result = await (await runtime.current!.driver(restored)).proxy({url:'https://fixture.test/segment.ts'});
        if (!Array.isArray(result) || result[0] !== 200 || result[2] !== encodeBase64Bytes(bytes) || result[4] !== 1)
          throw Error('unexpected proxy result');
        stage = 'bridge';
        const localBundle = restored.scriptSource!.localBundle!;
        const bridge = {...rule,name:'local-bridge-probe',scriptSource:validateScriptSource({format:'drpy3',code:bridgeCode,localBundle:{...localBundle,entry:'bridge.js'}})};
        const search = await (await runtime.current!.driver(bridge)).search('probe');
        if (search.data[0]?.name !== '700000|true') throw Error('large text bridge failed');
        if (alive) await report({pass:true,bytes:cctvGlue.length,files:4,persisted:true,localWasm:true,proxy:true,bridge:true,remote:remote.current});
      } catch (error) {if (alive) await report({pass:false,stage,error:String(error).slice(0,300)});}
      finally {clearTimeout(timer); await FS.unlink(root).catch(() => undefined);}
    })();
    return () => {alive = false; clearTimeout(timer);};
  }, []);
  return <View style={{flex:1}}><ScriptRuntimeHost ref={runtime} config={config}/></View>;
}
