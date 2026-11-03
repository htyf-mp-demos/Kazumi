import React, { useEffect } from 'react';
import { View } from 'react-native';
import { createDrpyRuleFromFile } from '@/services/script-rule-import';
import { sourcePluginController } from '@/stores/plugin-catalog-store';
import { usePluginStore } from '@/stores/plugin-store';
import { storage } from '@/services/storage';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';

const marker = 'kazumi-script-storage-probe309';
const source = '// 本地规则\nexport default { title:"测试" };\n';
/** Run twice after fresh installation of the dedicated test App. */
export function ScriptRuleStorageProbe309() {
  useEffect(() => {
    let alive = true;
    const report = (value: object) => fetch(
      'http://127.0.0.1:55128/report?result=' + encodeURIComponent(JSON.stringify(value)),
    ).catch(() => undefined);
    void (async () => {
      const phase = storage.getString(marker) ? 2 : 1;
      try {
        if (phase === 1) {
          usePluginStore.setState({ installedRules:[], activeRule:null });
          await sourcePluginController.updatePlugins([
            { ...createEmptyPluginRule(), name:'JSON 规则' },
            createDrpyRuleFromFile('脚本规则.js', source),
          ]);
          storage.set(marker, 'written');
        }
        const rules = usePluginStore.getState().installedRules;
        const script = rules.find(rule => rule.name === '脚本规则');
        const json = rules.find(rule => rule.name === 'JSON 规则');
        if (script?.scriptSource?.code !== source || !json || json.scriptSource)
          throw Error('hydrated rules differ');
        if (alive) await report({ pass:true, phase, rules:rules.length, exact:true });
      } catch (error) {
        if (alive) await report({ pass:false, phase, error:String(error) });
      }
    })();
    return () => { alive = false; };
  }, []);
  return <View />;
}
