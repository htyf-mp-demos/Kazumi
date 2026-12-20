import { showSourceMessage } from '@/services/source-toast';
import { colors, useThemeColors } from '@/theme/colors';
import { useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import type { RootStackParamList } from '@/navigation/types';
import { SettingsGroup, SettingsItem } from '@/components/SettingsGroup';
import {
  SettingsSliderTile,
  SettingsSwitchTile,
} from '@/components/SettingsControls';
import { SettingsDropdown } from '@/components/SettingsDropdown';
import { FlutterText } from '@/components/FlutterText';
import { MaterialButton, TreeDialog } from '@/components/MaterialUi';
import { PageOverlay } from '@/components/PageOverlay';
import { Field } from '@/components/Ui';
import type { AppIconName } from '@/components/AppIcon';
import { useSettingsStore, type AppSettings } from '@/stores/settings-store';

type BooleanSetting = {
  [K in keyof AppSettings]: AppSettings[K] extends boolean ? K : never;
}[keyof AppSettings];

/** Source DanmakuSettingsPage: source groups, slider domains and reset boundary. */
export function DanmakuSettings() {
  useThemeColors();
  const nav = useNavigation<StackNavigationProp<RootStackParamList>>();
  const s = useSettingsStore(state => state.settings),
    set = useSettingsStore(state => state.set);
  const { width, height } = useWindowDimensions();
  const [reset, setReset] = useState(false);
  const [credentials, setCredentials] = useState<{ id: string; key: string } | null>(null);
  const dismissCredentials = () => setCredentials(null);
  const toggle = (
    key: BooleanSetting,
    title: string,
    icon: AppIconName,
    description?: string,
  ) => (
    <SettingsSwitchTile
      key={key}
      title={title}
      icon={icon}
      description={description}
      value={s[key]}
      onChange={value => set(key, value)}
    />
  );
  return (
    <>
      <SettingsGroup title="弹幕来源">
        {toggle('danmakuBiliBiliSource', 'BiliBili', 'liveTv')}
        {toggle('danmakuGamerSource', 'Gamer', 'gamepad')}
        {toggle('danmakuDanDanSource', '弹弹play', 'forum')}
        <SettingsItem
          title="弹弹play 应用凭据"
          icon="settings"
          detail
          onPress={() => setCredentials({ id: s.dandanAppId, key: s.dandanAppKey })}
        />
      </SettingsGroup>
      <SettingsGroup title="弹幕屏蔽">
        <SettingsItem
          title="关键词屏蔽"
          icon="block"
          detail
          onPress={() =>
            nav.push('SettingsDetail', { category: 'danmaku-shield' })
          }
        />
      </SettingsGroup>
      <SettingsGroup title="弹幕显示">
        <SettingsDropdown
          title="简繁转换"
          icon="translate"
          description="下次联网加载弹幕时生效，已缓存弹幕保留下载时的文字"
          value={s.danmakuChConvert}
          options={[
            { value: 0, label: '不转换' },
            { value: 1, label: '转为简体' },
            { value: 2, label: '转为繁体' },
          ]}
          onChange={value => set('danmakuChConvert', value)}
        />
        <SettingsSliderTile
          title="弹幕区域"
          icon="cropFree"
          value={s.danmakuArea}
          min={0}
          max={1}
          divisions={8}
          valueLabel={`${Math.round(s.danmakuArea * 100)}%`}
          onChange={value => set('danmakuArea', value)}
        />
        <SettingsSliderTile
          title="弹幕持续时间"
          icon="timer"
          value={s.danmakuDuration}
          min={2}
          max={16}
          divisions={14}
          valueLabel={`${Math.round(s.danmakuDuration)} 秒`}
          onChange={value => set('danmakuDuration', Math.round(value))}
        />
        <SettingsSliderTile
          title="弹幕行高"
          icon="lineSpacing"
          value={s.danmakuLineHeight}
          min={0}
          max={3}
          divisions={30}
          valueLabel={s.danmakuLineHeight.toFixed(1)}
          onChange={value => set('danmakuLineHeight', Number(value.toFixed(1)))}
        />
        {toggle(
          'danmakuFollowSpeed',
          '弹幕跟随视频倍速',
          'speed',
          '开启后弹幕速度会随视频倍速而改变',
        )}
        {toggle('danmakuTop', '顶部弹幕', 'alignTop')}
        {toggle('danmakuBottom', '底部弹幕', 'alignBottom')}
        {toggle('danmakuScroll', '滚动弹幕', 'swap')}
        {toggle(
          'danmakuMassive',
          '海量弹幕',
          'layers',
          '弹幕过多时进行叠加绘制',
        )}
        {toggle(
          'danmakuDeduplication',
          '弹幕去重',
          'filter',
          '相同内容弹幕过多时合并为一条弹幕',
        )}
        {toggle(
          'pauseOnDanmakuEdit',
          '编辑弹幕时暂停播放',
          'pauseOutline',
          '聚焦弹幕输入框时暂停，输入结束后继续；一起看房间内不生效',
        )}
      </SettingsGroup>
      <SettingsGroup title="弹幕样式">
        {toggle('danmakuBorder', '弹幕描边', 'borderColor')}
        <SettingsSliderTile
          title="弹幕描边粗细"
          icon="lineWeight"
          value={s.danmakuBorderSize}
          min={0.1}
          max={3}
          divisions={29}
          valueLabel={s.danmakuBorderSize.toFixed(1)}
          onChange={value => set('danmakuBorderSize', Number(value.toFixed(1)))}
        />
        {toggle('danmakuColor', '弹幕颜色', 'palette')}
        <SettingsSliderTile
          title="字体大小"
          icon="formatSize"
          value={s.danmakuFontSize}
          min={10}
          max={48}
          valueLabel={String(Math.floor(s.danmakuFontSize))}
          onChange={value => set('danmakuFontSize', Math.floor(value))}
        />
        <SettingsSliderTile
          title="字体字重"
          icon="formatBold"
          value={s.danmakuFontWeight}
          min={1}
          max={9}
          divisions={8}
          valueLabel={String(s.danmakuFontWeight)}
          onChange={value => set('danmakuFontWeight', Math.trunc(value))}
        />
        <SettingsSliderTile
          title="弹幕不透明度"
          icon="opacity"
          value={s.danmakuOpacity}
          min={0.1}
          max={1}
          valueLabel={`${Math.round(s.danmakuOpacity * 100)}%`}
          onChange={value => set('danmakuOpacity', Number(value.toFixed(2)))}
        />
      </SettingsGroup>
      <SettingsGroup>
        <SettingsItem
          title="恢复默认设置"
          description="将弹幕相关设置恢复为默认值"
          icon="restore"
          detail
          onPress={() => setReset(true)}
        />
      </SettingsGroup>
      <PageOverlay>
        {credentials ? (
          <TreeDialog
            visible
            title="弹弹play 应用凭据"
            standardActions
            onClose={dismissCredentials}
            actions={
              <>
                <MaterialButton label="取消" kind="text" onPress={dismissCredentials} />
                <MaterialButton
                  label="保存"
                  kind="text"
                  disabled={Boolean(credentials.id.trim()) !== Boolean(credentials.key.trim())}
                  onPress={() => {
                    useSettingsStore.setState(state => ({
                      settings: {
                        ...state.settings,
                        dandanAppId: credentials.id.trim(),
                        dandanAppKey: credentials.key.trim(),
                      },
                    }));
                    dismissCredentials();
                  }}
                />
              </>
            }
          >
            <Field
              label="App ID"
              value={credentials.id}
              onChange={id => setCredentials(current => current && { ...current, id })}
            />
            <Field
              label="App Key"
              value={credentials.key}
              secret
              onChange={key => setCredentials(current => current && { ...current, key })}
            />
          </TreeDialog>
        ) : null}
        <TreeDialog
          visible={reset}
          title="恢复默认弹幕设置"
          inset={40}
          standardActions
          onClose={() => setReset(false)}
          actions={
            <>
              <MaterialButton
                label="取消"
                kind="text"
                minimumHeight={40}
                onPress={() => setReset(false)}
              />
              <MaterialButton
                label="恢复默认"
                kind="text"
                minimumHeight={40}
                onPress={() => {
                  useSettingsStore
                    .getState()
                    .resetDanmaku(Math.min(width, height) < 600);
                  setReset(false);
                  showSourceMessage('已恢复默认弹幕设置');
                }}
              />
            </>
          }
        >
          <FlutterText variant="bodyMedium" style={{ color: colors.text }}>
            弹幕来源、显示和样式设置将恢复为默认值，关键词屏蔽列表不会被清空。
          </FlutterText>
        </TreeDialog>
      </PageOverlay>
    </>
  );
}
