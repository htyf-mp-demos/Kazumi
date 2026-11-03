import { View } from 'react-native';
import type { PluginRule } from '@/collector';
import { SourceRuleDialog } from '@/components/SourceRuleDialog';
import { SourceRuleOption } from '@/components/SourceRuleOption';
import { FlutterText } from '@/components/FlutterText';
import { RuleImportDialog } from '@/components/RuleImportDialog';
import { RuleShareDialog } from '@/components/RuleShareDialog';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { useThemeColors } from '@/theme/colors';
export type RuleAddSource = 'catalog' | 'clipboard' | 'file' | 'folder' | 'create';
function AddDialog({ select }: { select: (source?: RuleAddSource) => void }) {
  const palette = useThemeColors();
  return (
    <SourceRuleDialog
      title="添加规则"
      icon="addCircle"
      onClose={() => select()}
      actions={[{ kind: 'text', label: '取消', onPress: () => select() }]}
    >
      <FlutterText variant="bodyMedium" style={{ color: palette.text }}>
        选择一种方式，添加新的番剧来源。
      </FlutterText>
      <View style={{ height: 20 }} />
      <SourceRuleOption
        highlight
        icon="repository"
        title="浏览规则仓库"
        subtitle="发现并安装社区规则"
        onPress={() => select('catalog')}
      />
      <SourceRuleOption
        icon="clipboard"
        title="从剪贴板导入"
        subtitle="粘贴规则链接或 JSON"
        onPress={() => select('clipboard')}
      />
      <SourceRuleOption
        icon="file"
        title="从文件导入"
        subtitle="读取本地 JSON 或 JavaScript 规则文件"
        onPress={() => select('file')}
      />
      <SourceRuleOption
        icon="file"
        title="导入 JavaScript 规则文件夹"
        subtitle="文件夹内全部文件会随规则保存和分享"
        onPress={() => select('folder')}
      />
      <SourceRuleOption
        icon="edit"
        title="新建规则"
        subtitle="从模板开始编写"
        onPress={() => select('create')}
      />
    </SourceRuleDialog>
  );
}
export function showRuleAddDialog() {
  return sourceDialogRoutes.show<RuleAddSource>(handle => (
    <AddDialog select={value => handle.dismiss(value)} />
  ));
}
export function showRuleBundleEntryDialog(entries:string[]) {
  return sourceDialogRoutes.show<string>(handle => (
    <SourceRuleDialog title="选择规则入口" icon="file" onClose={() => handle.dismiss()}
      actions={[{kind:'text',label:'取消',onPress:() => handle.dismiss()}]}>
      <FlutterText variant="bodyMedium">选择要安装的 JavaScript 入口文件。</FlutterText>
      {entries.map(entry => <SourceRuleOption key={entry} icon="file" title={entry} subtitle="作为入口文件导入"
        onPress={() => handle.dismiss(entry)} />)}
    </SourceRuleDialog>
  ));
}
export function showRuleImportDialog(initialValue = '') {
  return sourceDialogRoutes.show<void>(handle => (
    <RuleImportDialog
      initialValue={initialValue}
      onDismiss={() => handle.dismiss()}
    />
  ));
}
export function showRuleShareDialog(rule: PluginRule) {
  return sourceDialogRoutes.show<void>(handle => (
    <RuleShareDialog rule={rule} onDismiss={() => handle.dismiss()} />
  ));
}
function DeleteDialog({
  names,
  select,
}: {
  names: string[];
  select: (confirmed?: boolean) => void;
}) {
  const palette = useThemeColors();
  return (
    <SourceRuleDialog
      title={
        names.length === 1 ? '删除这条规则？' : `删除 ${names.length} 条规则？`
      }
      icon="delete"
      onClose={() => select()}
      actions={[
        { kind: 'text', label: '保留', onPress: () => select(false) },
        {
          danger: true,
          label: '删除',
          minimumWidth: 88,
          minimumHeight: 48,
          onPress: () => select(true),
        },
      ]}
    >
      <FlutterText variant="titleMedium" style={{ color: palette.text }}>
        {names.slice(0, 5).join('、') + (names.length > 5 ? ' 等' : '')}
      </FlutterText>
      <FlutterText
        variant="bodyMedium"
        style={{ marginTop: 12, color: palette.text }}
      >
        删除后将不再使用这些来源搜索番剧。你可以稍后重新导入规则。
      </FlutterText>
    </SourceRuleDialog>
  );
}
export async function confirmRuleDeletion(names: Set<string>) {
  return (
    (await sourceDialogRoutes.show<boolean>(handle => (
      <DeleteDialog
        names={[...names]}
        select={value => handle.dismiss(value)}
      />
    ))) ?? false
  );
}
