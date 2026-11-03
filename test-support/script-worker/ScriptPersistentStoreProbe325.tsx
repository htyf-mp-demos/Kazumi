import React, { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { ScriptRuntimeHost } from '@/collector/script/ScriptRuntimeHost';
import { createScriptRuleStore } from '@/collector/script/script-rule-store';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { storage } from '@/services/storage';
import type { ScriptDriverFactory } from '@/collector/engine/rule-engine';
import { distribution } from './Drpy3StoreAssets325';

const code = `export default {meta:{title:'store fixture',host:'https://fixture.test'},
  async search(ctx, word) {
    if (word === 'write') { const count = ctx.store.get('count',0); ctx.store.set('count',count+1); }
    if (word === 'throw') { ctx.store.set('afterError','saved'); throw Error('fixture failure'); }
    return {list:[{vod_id:'result',vod_name:String(ctx.store.get(word === 'after' ? 'afterError' : 'count',0))}]};
  }
};`;
const report = (value: object) => fetch('http://127.0.0.1:55145/report?result=' + encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
/** Dedicated simulator probe, using the app's MMKV storage. */
export function ScriptPersistentStoreProbe325() {
  const runtime = useRef<{driver:ScriptDriverFactory}>(null);
  const config = useMemo(() => ({distribution, timeoutMs:45000,
    requestForSource: () => async () => ({content:'',headers:{status:'HTTP 200'}}),
    storeForSource: ({name}: {name:string}) => createScriptRuleStore(storage, name),
  }), []);
  useEffect(() => {
    let alive = true, stage = 'load';
    void (async () => {
      try {
        const rule = {...createEmptyPluginRule(),name:'store-probe-325',scriptSource:{format:'drpy3' as const,code}};
        const factory = runtime.current!.driver;
        const driver = await factory(rule);
        stage = 'write';
        const result = await driver.search('write');
        const count = Number(result.data[0]?.name);
        if (!Number.isInteger(count) || count < 1) throw Error('counter failed');
        let failed = false;
        try { await driver.search('throw'); } catch { failed = true; }
        if (!failed || (await driver.search('after')).data[0]?.name !== 'saved') throw Error('failed-call write missing');
        const other = await factory({...rule,name:'store-probe-other-325'});
        if ((await other.search('read')).data[0]?.name !== '0') throw Error('rule isolation failed');
        if (alive) await report({pass:true,count,isolation:true,failedCall:true});
      } catch (error) { if (alive) await report({pass:false,stage,error:String(error).slice(0,250)}); }
    })();
    return () => { alive = false; };
  }, []);
  return <View style={{flex:1}}><ScriptRuntimeHost ref={runtime} config={config} /></View>;
}
