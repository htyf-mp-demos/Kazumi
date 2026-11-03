import { useEffect, useRef, useState } from 'react';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import type { RootStackParamList } from '@/navigation/types';
import { Page } from '@/components/Ui';
import { AppIcon } from '@/components/AppIcon';
import { SettingsGroup, SettingsItem } from '@/components/SettingsGroup';
import { SettingsSwitchTile } from '@/components/SettingsControls';
import { SourceStateAction } from '@/components/SourceStateAction';
import { SyncFeedback, SyncPageIntro } from '@/components/SourceSyncWidgets';
import { useSettingsBusyGuard } from '@/hooks/useSettingsBusyGuard';
import { useSettingsStore } from '@/stores/settings-store';
import {
  initWebdav,
  isWebdavHistorySyncing,
  pingWebdav,
  setWebdavEnabled,
  syncWebdav,
  webdavInitialized,
} from '@/services/webdav';
import { sourceTrim } from '@/utils/source-string';
import { sourceWebdavHost } from '@/utils/source-sync-settings';
import { useThemeColors } from '@/theme/colors';
import { log } from '@/services/logger';
import { syncSourceShields } from '@/services/source-shield-sync-service';

export function WebdavSyncScreen() {
  const p = useThemeColors(),
    guard = useSettingsBusyGuard(),
    focused = useIsFocused();
  const nav = useNavigation<StackNavigationProp<RootStackParamList>>();
  const s = useSettingsStore(x => x.settings),
    set = useSettingsStore(x => x.set);
  const [message, setMessage] = useState<string | null>(null),
    [failed, setFailed] = useState(false);
  const configuring = useRef(false);
  useEffect(() => {
    if (focused && configuring.current) {
      configuring.current = false;
      setMessage(null);
      setFailed(false);
    }
  }, [focused]);
  const run = async (action: () => Promise<void>) => {
    if (!guard.begin()) return;
    setFailed(false);
    setMessage('正在连接 WebDAV…');
    try {
      await action();
    } catch (error) {
      log(`WebDAV settings operation failed: ${String(error)}`, 'warning');
      if (guard.live.current) {
        setFailed(true);
        setMessage('未能完成，请检查网络或服务器配置后重试。');
      }
    } finally {
      guard.finish();
    }
  };
  const syncHistory = () =>
    run(async () => {
      if (!webdavInitialized()) await initWebdav();
      else if (!isWebdavHistorySyncing()) await pingWebdav();
      if (guard.live.current) setMessage('正在同步观看记录…');
      await syncWebdav({ scope: 'history' });
      if (guard.live.current) setMessage('观看记录已同步');
    });
  const syncShield = () =>
    run(async () => {
      if (guard.live.current) setMessage('正在同步弹幕屏蔽词…');
      await syncSourceShields();
      if (guard.live.current) setMessage('弹幕屏蔽词已同步');
    });
  const configured = !!sourceTrim(s.webDavURL),
    host = sourceWebdavHost(s.webDavURL);
  return (
    <Page
      settingsPane
      flatHeader
      title="多设备同步"
      onBack={guard.goBack}
      contentStyle={{
        maxWidth: 760,
        paddingHorizontal: 20,
        paddingTop: 12,
        paddingBottom: 32,
        gap: 20,
      }}
    >
      <SyncPageIntro
        icon="devicesRounded"
        title="WebDAV"
        description="连接自己的云盘，同步观看记录、收藏与弹幕屏蔽词。"
      />
      <SettingsGroup>
        <SettingsItem
          detail
          icon="dnsRounded"
          title={configured ? '同步服务器' : '连接你的云盘'}
          description={
            configured
              ? host || '已保存服务器地址'
              : '需要支持 WebDAV 的云盘或服务器'
          }
          disabled={guard.busy}
          valueGap={8}
          value={
            <AppIcon
              name="chevronRight"
              size={24}
              color={guard.busy ? p.text + '61' : p.textSecondary}
            />
          }
          onPress={() => {
            if (!guard.busyRef.current) {
              configuring.current = true;
              nav.navigate('WebdavServer');
            }
          }}
        />
        <SettingsSwitchTile
          icon="cloud"
          title="启用 WebDAV"
          value={s.webDavEnable}
          disabled={!configured || guard.busy}
          description={
            configured
              ? s.webDavEnable
                ? '已开启，选择下方要同步的内容'
                : '开启后选择要同步的内容'
              : '请先配置服务器'
          }
          onChange={value => {
            if (configured)
              void run(async () => {
                await setWebdavEnabled(value);
                if (guard.live.current) setMessage(null);
              });
          }}
        />
      </SettingsGroup>
      <SettingsGroup title="同步内容">
        <SettingsSwitchTile
          icon="history"
          title="观看记录"
          description="自动同步播放进度与历史记录"
          value={s.webDavEnableHistory}
          disabled={!s.webDavEnable || guard.busy}
          onChange={value => {
            if (s.webDavEnable && !guard.busyRef.current)
              set('webDavEnableHistory', value);
          }}
        />
        <SettingsSwitchTile
          icon="favoriteRounded"
          title="收藏"
          description="在收藏页同步所有追番分类"
          value={s.webDavEnableCollect}
          disabled={!s.webDavEnable || guard.busy}
          onChange={value => {
            if (s.webDavEnable && !guard.busyRef.current)
              set('webDavEnableCollect', value);
          }}
        />
        <SettingsSwitchTile
          icon="filter"
          title="弹幕屏蔽词"
          description="启动和修改规则后自动同步，包含关键词与正则表达式"
          value={s.webDavEnableDanmakuShield}
          disabled={!s.webDavEnable || guard.busy}
          onChange={value => {
            if (s.webDavEnable && !guard.busyRef.current) {
              set('webDavEnableDanmakuShield', value);
              if (value) void syncShield();
            }
          }}
        />
      </SettingsGroup>
      <SourceStateAction
        label={guard.busy ? '请稍候…' : '立即同步观看记录'}
        icon="sync"
        disabled={!s.webDavEnable || guard.busy}
        onPress={() => void syncHistory()}
      />
      <SourceStateAction
        tonal
        label="立即同步弹幕屏蔽词"
        icon="sync"
        disabled={!s.webDavEnable || !s.webDavEnableDanmakuShield || guard.busy}
        onPress={() => void syncShield()}
      />
      {message !== null ? (
        <SyncFeedback message={message} error={failed} busy={guard.busy} />
      ) : null}
    </Page>
  );
}
