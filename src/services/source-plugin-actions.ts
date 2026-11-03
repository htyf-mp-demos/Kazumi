import { sourcePluginController } from '@/stores/plugin-catalog-store';
import type {
  PluginBatchUpdateResult,
  PluginUpdateResult,
} from '@/services/source-plugin-controller';
import { showSourceMessage } from '@/services/source-toast';

/** Source page's try/await catches both immediate index errors and queued IO failures. */
export async function reorderPluginWithFeedback(
  from: number,
  to: number,
): Promise<void> {
  try {
    await sourcePluginController.onReorder(from, to);
  } catch {
    showSourceMessage('保存规则顺序失败');
  }
}

export function pluginBatchUpdateMessage(
  result: PluginBatchUpdateResult,
): string {
  if (result.candidates === 0) return '没有可更新的规则';
  if (
    result.failed === 0 &&
    result.requiresNewerClient === 0 &&
    result.notNewer === 0
  )
    return `更新成功 ${result.updated} 条`;
  const parts = [`成功 ${result.updated} 条`];
  if (result.requiresNewerClient > 0)
    parts.push(`不兼容 ${result.requiresNewerClient} 条`);
  if (result.notNewer > 0) parts.push(`已跳过 ${result.notNewer} 条`);
  if (result.failed > 0) parts.push(`失败 ${result.failed} 条`);
  return `更新完成：${parts.join('，')}`;
}
export async function updateAllPluginsWithFeedback(
  ensureCatalog: boolean,
): Promise<void> {
  showSourceMessage('更新中');
  try {
    showSourceMessage(
      pluginBatchUpdateMessage(
        await sourcePluginController.tryUpdateAll(ensureCatalog),
      ),
    );
  } catch {
    showSourceMessage('更新规则失败');
  }
}
export async function updatePluginWithFeedback(
  name: string,
  installing: boolean,
): Promise<PluginUpdateResult> {
  showSourceMessage(installing ? '导入中' : '更新中');
  let result: PluginUpdateResult;
  try {
    result = await sourcePluginController.tryUpdate(name);
  } catch {
    showSourceMessage('保存规则失败');
    return 'failed';
  }
  showSourceMessage(
    {
      updated: installing ? '导入成功' : '更新成功',
      requiresNewerClient: '规则需要更高版本客户端',
      failed: installing ? '导入规则失败' : '更新规则失败',
      notNewer: '远程规则版本不高于本地，已跳过更新',
    }[result],
  );
  return result;
}
