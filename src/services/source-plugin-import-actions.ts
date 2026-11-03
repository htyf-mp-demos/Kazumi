import { pickRuleDocument, pickScriptDirectory } from '@/services/document-picker';
import { log } from '@/services/logger';
import { parseRuleInput } from '@/services/rules';
import { createDrpyRuleFromFile } from '@/services/script-rule-import';
import { showSourceMessage } from '@/services/source-toast';
import { sourcePluginController } from '@/stores/plugin-catalog-store';
import { SourceHistoryUtf8Decoder } from '@/utils/source-history-utf8';
import { decodeBase64Bytes } from '@/utils/base64';
import { validateScriptSource } from '@/collector/script/script-source';

export function ruleImportMessage(result: ReturnType<typeof parseRuleInput>) {
  return `已导入 ${result.rules.length} 条规则，跳过重复 ${result.duplicates} 条，失败 ${result.failures.length} 条`;
}

export async function importRuleDirectoryWithFeedback(choose:(entries:string[]) => Promise<string | undefined>):Promise<void> {
  try {
    const snapshot = await pickScriptDirectory();
    if (!snapshot) return;
    const selected = snapshot.entries.length === 1 ? snapshot.entries[0] : await choose(snapshot.entries);
    if (!selected) return;
    if (!snapshot.entries.includes(selected)) throw Error('规则入口文件无效');
    const bundle = {entry:selected, files:snapshot.files};
    const entry = bundle.files.find(file => file.path === bundle.entry);
    if (!entry) throw Error('规则入口文件不存在');
    const text = new SourceHistoryUtf8Decoder().convert(decodeBase64Bytes(entry.base64), true);
    const rule = createDrpyRuleFromFile(bundle.entry, text);
    rule.scriptSource = validateScriptSource({format:'drpy3',code:text,localBundle:bundle});
    await sourcePluginController.updatePlugins([rule]);
    showSourceMessage(`已导入规则 ${rule.name}`);
  } catch (error) {
    log(`Plugin: failed to import rule directory: ${String(error)}`, 'error');
    showSourceMessage(`导入规则文件夹失败：${String(error)}`);
  }
}

/** PluginViewPage owns this outcome even after its route is removed. */
export async function importRuleFileWithFeedback(): Promise<void> {
  try {
    const file = await pickRuleDocument();
    if (file === null) return;
    const parsed = file.name && /\.(?:m?js)$/i.test(file.name)
      ? { rules:[createDrpyRuleFromFile(file.name, file.text)], duplicates:0, failures:[] }
      : parseRuleInput(file.text);
    if (!parsed.rules.length) {
      showSourceMessage(parsed.failures[0] ?? '文件中没有可导入的规则');
      return;
    }
    await sourcePluginController.updatePlugins(parsed.rules);
    showSourceMessage(ruleImportMessage(parsed));
  } catch (error) {
    log(`Plugin: failed to import rules from file: ${String(error)}`, 'error');
    showSourceMessage(`导入规则文件失败：${String(error)}`);
  }
}
