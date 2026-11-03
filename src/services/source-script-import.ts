import { pickNamedTextDocument } from '@/services/document-picker';
import { createDrpyRuleFromFile } from '@/services/script-rule-import';
import { sourcePluginController } from '@/stores/plugin-catalog-store';

/** File-to-store boundary. A caller must ensure a runtime is available before
 * presenting this action as an installable rule in the ordinary app UI. */
export async function importDrpyRuleFile() {
  const file = await pickNamedTextDocument('script-rule');
  if (file === null) return null;
  const rule = createDrpyRuleFromFile(file.name, file.text);
  await sourcePluginController.updatePlugins([rule]);
  return rule;
}
