import { SettingsGroup } from '@/components/SettingsGroup';
import { SettingsDropdown } from '@/components/SettingsDropdown';
import { SettingsSwitchTile } from '@/components/SettingsControls';
import { useSettingsStore, type AppSettings } from '@/stores/settings-store';

export function InterfaceSettings() {
  const settings = useSettingsStore(state => state.settings),
    set = useSettingsStore(state => state.set);
  return (
    <>
      <SettingsGroup title="启动">
        <SettingsDropdown<AppSettings['defaultStartupPage']>
          title="启动界面设置"
          fallbackLabel="推荐"
          description="设置应用开启时的默认页面"
          icon="homeRounded"
          value={settings.defaultStartupPage}
          options={[
            { value: 'Popular', label: '推荐' },
            { value: 'Timeline', label: '时间表' },
            { value: 'Collect', label: '追番' },
            { value: 'My', label: '我的' },
          ]}
          onChange={value => set('defaultStartupPage', value)}
        />
      </SettingsGroup>
      <SettingsGroup title="展示信息">
        <SettingsDropdown<AppSettings['defaultCollectLayout']>
          title="追番默认布局"
          description="下次打开追番页时使用，页面内切换不会改变此设置"
          icon="agenda"
          value={settings.defaultCollectLayout}
          options={[
            { value: 'list', label: '列表' },
            { value: 'grid', label: '卡片' },
          ]}
          onChange={value => set('defaultCollectLayout', value)}
        />
        <SettingsSwitchTile
          title="显示评分"
          description="关闭后隐藏概览和番剧列表中的评分信息"
          icon="star"
          value={settings.showRating}
          onChange={value => set('showRating', value)}
        />
      </SettingsGroup>
    </>
  );
}
