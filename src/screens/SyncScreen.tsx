import { useNavigation, useRoute } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { useMemo, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import type { RootStackParamList } from '@/navigation/types';
import { Page } from '@/components/Ui';
import { FlutterText as Text } from '@/components/FlutterText';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { StateIconBadge } from '@/components/StateIconBadge';
import { SourceStateAction } from '@/components/SourceStateAction';
import { SyncPageIntro } from '@/components/SourceSyncWidgets';
import { BangumiSyncScreen } from '@/screens/BangumiSyncScreen';
import { WebdavSyncScreen } from '@/screens/WebdavSyncScreen';
import { WebdavServerScreen } from '@/screens/WebdavServerScreen';
import { useSettingsStore } from '@/stores/settings-store';
import { useSourceBangumiConnection } from '@/services/source-collect-sync';
import { sourceTrim } from '@/utils/source-string';
import {
  webdavSettingsStatus,
  type SyncStatus,
} from '@/utils/source-sync-settings';
import { useThemeColors } from '@/theme/colors';
import { measureFlutterTextWidth } from '@/services/flutter-font';

export function SyncServiceScreen() {
  const route = useRoute();
  return route.name === 'BangumiSync' ? (
    <BangumiSyncScreen />
  ) : route.name === 'WebdavServer' ? (
    <WebdavServerScreen />
  ) : (
    <WebdavSyncScreen />
  );
}
const statuses: Record<SyncStatus, { label: string; icon: AppIconName }> = {
  unconnected: { label: '未连接', icon: 'linkOffRounded' },
  unconfigured: { label: '未配置', icon: 'navSettingsOutline' },
  connecting: { label: '正在连接', icon: 'sync' },
  connectionError: { label: '连接异常', icon: 'errorOutline' },
  enabled: { label: '已开启', icon: 'checkCircleOutlineRounded' },
  disabled: { label: '已关闭', icon: 'pauseOutline' },
  contentRequired: { label: '待选择内容', icon: 'tune' },
};
function SyncStatusChip({ status }: { status: SyncStatus }) {
  const p = useThemeColors(),
    { fontScale } = useWindowDimensions(),
    system = useSettingsStore(x => x.settings.useSystemFont);
  const label = statuses[status].label;
  // Native Text and SkParagraph disagree on fractional advances. Supply the
  // shaped preferred width to Yoga; flexShrink still permits Source wrapping
  // when an unusually narrow card or large text constrains the chip.
  const labelWidth = useMemo(
    () =>
      system
        ? undefined
        : measureFlutterTextWidth(label, 12 * fontScale, 500, 0.5 * fontScale),
    [label, fontScale, system],
  );
  const [background, foreground] =
    status === 'connectionError'
      ? [p.errorContainer, p.onErrorContainer]
      : status === 'enabled'
        ? [p.primarySoft, p.onPrimaryContainer]
        : [p.surfaceHighest, p.textSecondary];
  return (
    <View
      style={{
        maxWidth: '100%',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 20,
        backgroundColor: background,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
      }}
    >
      <AppIcon name={statuses[status].icon} size={16} color={foreground} />
      <Text
        variant="labelMedium"
        style={{
          color: foreground,
          flexShrink: 1,
          width: labelWidth === undefined ? undefined : Math.ceil(labelWidth),
        }}
      >
        {label}
      </Text>
    </View>
  );
}
export function SyncServiceCard({
  title,
  service,
  description,
  content,
  icon,
  color,
  onColor,
  status,
  action,
  onPress,
}: {
  title: string;
  service: string;
  description: string;
  content: string;
  icon: AppIconName;
  color: string;
  onColor: string;
  status: SyncStatus;
  action: string;
  onPress: () => void;
}) {
  const p = useThemeColors();
  return (
    <View
      style={{
        width: '100%',
        padding: 24,
        borderRadius: 28,
        backgroundColor: p.surface,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <StateIconBadge
          icon={icon}
          size={56}
          iconSize={26}
          background={color}
          foreground={onColor}
        />
        <View style={{ flex: 1, alignItems: 'flex-end' }}>
          <SyncStatusChip status={status} />
        </View>
      </View>
      <Text variant="labelLarge" style={{ color: p.primary, marginTop: 20 }}>
        {service}
      </Text>
      <Text
        variant="headlineSmall"
        accessibilityRole="header"
        style={{ color: p.text, fontWeight: '600', marginTop: 6 }}
      >
        {title}
      </Text>
      <Text variant="bodyMedium" style={{ color: p.text, marginTop: 8 }}>
        {description}
      </Text>
      <Text
        variant="bodySmall"
        style={{ color: p.textSecondary, marginTop: 16 }}
      >
        {content}
      </Text>
      <View style={{ marginTop: 24 }}>
        <SourceStateAction
          tonal
          label={action}
          icon="arrowRight"
          onPress={onPress}
        />
      </View>
    </View>
  );
}
/** Source SyncSettingsPage:880pt content limit; row only at680pt and scaled16<=22pt. */
export function SyncScreen() {
  const p = useThemeColors(),
    { fontScale } = useWindowDimensions();
  const nav = useNavigation<StackNavigationProp<RootStackParamList>>();
  const s = useSettingsStore(x => x.settings),
    connection = useSourceBangumiConnection();
  const [width, setWidth] = useState(0);
  const hasToken = !!sourceTrim(s.bangumiAccessToken),
    hasServer = !!sourceTrim(s.webDavURL);
  const bangumi: SyncStatus = connection.isConnecting
    ? 'connecting'
    : connection.lastError !== null
      ? 'connectionError'
      : !hasToken
        ? 'unconnected'
        : s.bangumiSyncEnable
          ? 'enabled'
          : 'disabled';
  const webdav = webdavSettingsStatus(
    s.webDavURL,
    s.webDavEnable,
    s.webDavEnableHistory ||
      s.webDavEnableCollect ||
      s.webDavEnableDanmakuShield,
  );
  const row = width >= 680 && 16 * fontScale <= 22;
  return (
    <Page
      settingsPane
      flatHeader
      title="同步设置"
      contentStyle={{
        maxWidth: 920,
        paddingHorizontal: 20,
        paddingTop: 12,
        paddingBottom: 32,
        gap: 20,
      }}
    >
      <SyncPageIntro
        icon="sync"
        title="让追番保持同步"
        description="Bangumi 与 WebDAV 可单独或同时启用"
      />
      <View
        testID="sync-service-cards"
        onLayout={event => setWidth(event.nativeEvent.layout.width)}
        style={{
          flexDirection: row ? 'row' : 'column',
          alignItems: row ? 'flex-start' : 'stretch',
          gap: 16,
        }}
      >
        <View style={row ? { flex: 1 } : undefined}>
          <SyncServiceCard
            title="追番同步"
            service="Bangumi"
            description="与 Bangumi 保持相同的追番状态。"
            content="想看 · 在看 · 看过 · 搁置 · 抛弃"
            icon="bookmarksRounded"
            color={p.secondaryContainer}
            onColor={p.onSecondaryContainer}
            status={bangumi}
            action={hasToken ? '管理追番同步' : '连接 Bangumi'}
            onPress={() => nav.navigate('BangumiSync')}
          />
        </View>
        <View style={row ? { flex: 1 } : undefined}>
          <SyncServiceCard
            title="多设备同步"
            service="WebDAV"
            description="通过自己的云盘，在其他设备接着看。"
            content="观看记录 · 收藏 · 弹幕屏蔽词"
            icon="devicesRounded"
            color={p.tertiaryContainer}
            onColor={p.onTertiaryContainer}
            status={webdav}
            action={hasServer ? '管理多设备同步' : '设置 WebDAV'}
            onPress={() => nav.navigate('WebdavSync')}
          />
        </View>
      </View>
    </Page>
  );
}
