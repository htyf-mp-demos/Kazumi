import { useThemeColors } from '@/theme/colors';
import { useState } from 'react';
import { View } from 'react-native';
import { AppSheet } from '@/components/AppSheet';
import { Action, Body } from '@/components/Ui';
import { SettingsItem } from '@/components/SettingsGroup';
import type { KazumiPluginListItem } from '@/collector';
type PluginPickerSheetProps = {
  pluginList: KazumiPluginListItem[];
  selectedPlugin: string | null;
  listLoading: boolean;
  onRefresh: () => void;
  onSelect: (item: KazumiPluginListItem) => void;
};
export function PluginPickerSheet({
  pluginList,
  selectedPlugin,
  listLoading,
  onRefresh,
  onSelect,
}: PluginPickerSheetProps) {
  useThemeColors();
  const [visible, setVisible] = useState(false);
  return (
    <View>
      <Action
        label={`当前采集源：${selectedPlugin ?? '未选择'} · 切换`}
        onPress={() => setVisible(true)}
      />
      <AppSheet
        visible={visible}
        title="KazumiRules 聚合列表"
        onClose={() => setVisible(false)}
      >
        <Body>共 {pluginList.length} 个源 · 点击切换</Body>
        <Action label="刷新" busy={listLoading} onPress={onRefresh} />
        {pluginList.map(item => (
          <SettingsItem
            key={item.name}
            title={`${item.name}${selectedPlugin === item.name ? ' ✓' : ''}`}
            description={`v${item.version} · ${item.antiCrawlerEnabled ? '反爬' : '无反爬'}`}
            onPress={() => {
              onSelect(item);
              setVisible(false);
            }}
          />
        ))}
        {!pluginList.length && !listLoading ? (
          <Body>暂无源，请点击刷新</Body>
        ) : null}
      </AppSheet>
    </View>
  );
}
