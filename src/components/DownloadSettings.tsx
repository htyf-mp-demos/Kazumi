import { View } from 'react-native';
import * as FS from '@dr.pogodin/react-native-fs';
import { SettingsGroup, SettingsItem } from '@/components/SettingsGroup';
import {
  SettingsSliderTile,
  SettingsSwitchTile,
} from '@/components/SettingsControls';
import { FlutterText } from '@/components/FlutterText';
import { dialogs } from '@/components/DialogHost';
import { useSettingsStore } from '@/stores/settings-store';
import { colors, useThemeColors } from '@/theme/colors';

export function DownloadSettings() {
  useThemeColors();
  const settings = useSettingsStore(state => state.settings),
    set = useSettingsStore(state => state.set);
  const directory = `${FS.DocumentDirectoryPath}/kazumi-htyf/downloads`;
  return (
    <>
      <SettingsGroup title="并发设置">
        <SettingsSliderTile
          title="同时下载集数"
          description="并行下载的剧集数量"
          icon="collection"
          min={1}
          max={5}
          divisions={4}
          value={settings.downloadParallelEpisodes}
          valueLabel={`${settings.downloadParallelEpisodes} 集`}
          onChange={value => set('downloadParallelEpisodes', value)}
        />
        <SettingsSliderTile
          title="分片并发数"
          description="每集同时下载的分片数量"
          icon="split"
          min={1}
          max={10}
          divisions={9}
          value={settings.downloadParallelSegments}
          valueLabel={`${settings.downloadParallelSegments} 个`}
          onChange={value => set('downloadParallelSegments', value)}
        />
      </SettingsGroup>
      <SettingsGroup title="缓存设置">
        <SettingsItem
          title="下载位置"
          icon="folderPlain"
          detail
          description={directory}
          descriptionContent={
            <View style={{ gap: 8 }}>
              <FlutterText
                variant="bodySmall"
                style={{ color: colors.textSecondary }}
              >
                {directory}
              </FlutterText>
              <FlutterText
                variant="bodySmall"
                style={{ color: colors.textSecondary }}
              >
                当前使用默认下载位置，修改后仅对新下载生效
              </FlutterText>
            </View>
          }
          onPress={() =>
            dialogs.alert(
              '下载位置',
              '当前宿主仅支持应用专属下载目录，尚未提供自定义目录授权接口。',
            )
          }
        />
        <SettingsSwitchTile
          title="缓存弹幕"
          description="下载视频时同时缓存弹幕数据"
          icon="subtitles"
          value={settings.downloadDanmaku}
          onChange={value => set('downloadDanmaku', value)}
        />
      </SettingsGroup>
      <SettingsGroup title="说明">
        <SettingsItem
          title="关于并发设置"
          icon="info"
          detail
          description={
            '• 集数并发：同时下载多少集视频\n• 分片并发：每集内同时下载多少个视频片段\n• 较高的并发可提升速度，但可能被服务器限制\n• 修改后对新开始的下载生效'
          }
        />
      </SettingsGroup>
    </>
  );
}
