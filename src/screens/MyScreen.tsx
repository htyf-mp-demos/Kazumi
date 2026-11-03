import { Fragment } from 'react';
import { FlutterText as Text } from '@/components/FlutterText';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { SettingsGroup, SettingsItem } from '@/components/SettingsGroup';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ExpressiveAction } from '@/components/ExpressiveAction';
import { materialShapes } from '@/content/material-shapes';
import { useHistoryStore } from '@/stores/history-store';
import { useDownloadStore } from '@/services/download-manager';
import { colors, useThemeColors } from '@/theme/colors';
import type { RootStackParamList } from '@/navigation/types';

type Destination =
  | 'rules'
  | 'theme'
  | 'player'
  | 'danmaku'
  | 'history'
  | 'downloads'
  | 'sync'
  | 'storage'
  | 'about';
function ShapeIcon({
  shape = 'sun',
  size,
  color,
  foreground,
  icon,
}: {
  shape?: keyof typeof materialShapes;
  size: number;
  color: string;
  foreground: string;
  icon: AppIconName;
}) {
  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
      }}
      accessible={false}
    >
      <Svg
        width={size}
        height={size}
        viewBox="0 0 1 1"
        style={{ position: 'absolute' }}
      >
        <Path d={materialShapes[shape]} fill={color} />
      </Svg>
      <AppIcon name={icon} size={size * 0.44} color={foreground} />
    </View>
  );
}
function Counts({
  bangumi,
  episodes,
  compact,
}: {
  bangumi: number;
  episodes: number;
  compact: boolean;
}) {
  const foreground = compact ? colors.onPrimaryContainer : colors.text;
  return (
    <View
      style={{
        backgroundColor: compact ? colors.primarySoft : colors.surfaceElevated,
        borderRadius: compact ? 28 : 48,
        paddingHorizontal: 24,
        paddingVertical: 16,
        justifyContent: 'center',
      }}
    >
      {compact ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <ShapeIcon
            size={32}
            color={colors.primary}
            foreground={colors.onPrimary}
            icon="smile"
          />
          <Text
            variant="titleSmall"
            intrinsic
            accessibilityRole="header"
            style={{
              fontSize: 14,
              lineHeight: 20,
              fontWeight: '700',
              color: foreground,
            }}
          >
            观看足迹
          </Text>
        </View>
      ) : (
        <Text
          variant="labelMedium"
          intrinsic
          style={{
            fontSize: 12,
            lineHeight: 16,
            textAlign: 'center',
            color: colors.textSecondary,
          }}
        >
          观看统计
        </Text>
      )}
      <View style={{ height: 8 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {[
          { value: bangumi, label: '看过番剧' },
          { value: episodes, label: '观看集数' },
        ].map((s, i) => (
          <Fragment key={s.label}>
            {i === 1 ? (
              compact ? (
                <View
                  style={{
                    height: 32,
                    width: 1,
                    backgroundColor: foreground + '29',
                    marginHorizontal: 11.5,
                  }}
                />
              ) : (
                <View style={{ paddingHorizontal: 12 }}>
                  <AppIcon name="sparkles" color={colors.primary} size={20} />
                </View>
              )
            ) : null}
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text
                variant="displaySmall"
                adjustsFontSizeToFit
                numberOfLines={1}
                style={{
                  fontSize: 36,
                  lineHeight: 43.92,
                  alignSelf: 'stretch',
                  textAlign: 'center',
                  fontWeight: '800',
                  fontVariant: ['tabular-nums'],
                  color: foreground,
                }}
              >
                {s.value}
              </Text>
              <Text
                variant="labelMedium"
                intrinsic
                style={{
                  marginTop: 2,
                  alignSelf: 'stretch',
                  textAlign: 'center',
                  fontSize: 12,
                  lineHeight: 16,
                  color: compact ? foreground : colors.textSecondary,
                }}
              >
                {s.label}
              </Text>
            </View>
          </Fragment>
        ))}
      </View>
    </View>
  );
}
function Tool({
  icon,
  title,
  caption,
  onPress,
  compact = true,
  color = colors.secondaryContainer,
  foreground = colors.onSecondaryContainer,
}: {
  icon: AppIconName;
  title: string;
  caption: string;
  onPress: () => void;
  compact?: boolean;
  color?: string;
  foreground?: string;
}) {
  return (
    <ExpressiveAction
      label={title}
      color={color}
      foreground={foreground}
      onPress={onPress}
      style={{ flex: 1 }}
    >
      <View
        style={{
          padding: compact ? 16 : 20,
          flex: 1,
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <AppIcon name={icon} size={compact ? 24 : 30} color={foreground} />
          <AppIcon name="arrowRight" size={20} color={foreground} />
        </View>
        <Text
          variant="titleMedium"
          intrinsic
          style={{
            marginTop: compact ? 12 : 26,
            fontSize: 16,
            lineHeight: 24,
            fontWeight: '700',
            color: foreground,
          }}
        >
          {title}
        </Text>
        <Text
          variant="bodySmall"
          intrinsic
          style={{
            marginTop: compact ? 4 : 6,
            fontSize: 12,
            lineHeight: 16.8,
            color: foreground,
          }}
        >
          {caption}
        </Text>
      </View>
    </ExpressiveAction>
  );
}
/** Canonical source: MySpaceView, both compact and >=840pt body layouts. */
export function MyScreen() {
  useThemeColors();
  const nav = useNavigation<StackNavigationProp<RootStackParamList>>();
  const dimensions = useWindowDimensions(),
    insets = useSafeAreaInsets();
  const histories = useHistoryStore(s => s.items),
    downloads = useDownloadStore(s => s.tasks);
  const viewed = histories.filter(
    h => h.progressMs > 0 || Object.keys(h.progresses ?? {}).length,
  );
  const bangumiCount = new Set(viewed.map(h => h.bangumi.id)).size;
  const episodeCount = new Set(
    viewed.flatMap(h =>
      Object.keys(h.progresses ?? { [h.episodeIndex]: h.progressMs }).map(
        e => `${h.bangumi.id}:${e}`,
      ),
    ),
  ).size;
  const inset = dimensions.width < 600 ? 16 : 32,
    bodyWidth = dimensions.width - inset * 2;
  const largeText = dimensions.fontScale > 1.5,
    wide = bodyWidth >= 840 && !largeText;
  const open = (destination: Destination) => {
    switch (destination) {
      case 'rules':
        nav.navigate('PluginManage');
        break;
      case 'history':
        nav.navigate('History');
        break;
      case 'downloads':
        nav.navigate('Downloads');
        break;
      case 'sync':
        nav.navigate('Sync');
        break;
      case 'about':
        nav.navigate('About');
        break;
      default:
        nav.navigate('SettingsDetail', { category: destination });
    }
  };
  const tools = (compact: boolean) => (
    <View
      style={{
        flex: 1,
        flexDirection: bodyWidth < 280 || largeText ? 'column' : 'row',
        gap: 12,
      }}
    >
      <Tool
        compact={compact}
        icon="history"
        title="历史记录"
        caption={bangumiCount ? '查看观看记录' : '暂无观看记录'}
        onPress={() => open('history')}
      />
      <Tool
        compact={compact}
        icon="download"
        title="离线下载"
        caption={
          downloads.length ? `${downloads.length} 集下载任务` : '管理离线内容'
        }
        onPress={() => open('downloads')}
        color={compact ? colors.secondaryContainer : colors.tertiaryContainer}
        foreground={
          compact ? colors.onSecondaryContainer : colors.onTertiaryContainer
        }
      />
    </View>
  );
  const entries: [string, AppIconName, Destination][] = [
    ['规则设置', 'extension', 'rules'],
    ['外观设置', 'palette', 'theme'],
    ['播放设置', 'playCircle', 'player'],
    ['弹幕设置', 'subtitles', 'danmaku'],
  ];
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader
        title="我的"
        titleSize={24}
        titleWeight="700"
        toolbarHeight={72}
        right={
          <ExpressiveAction
            label="全部设置"
            motion="button"
            radius={28}
            style={{ height: 48 }}
            color={colors.surfaceElevated}
            foreground={colors.text}
            onPress={() => nav.navigate('Settings')}
          >
            <View
              style={{
                paddingHorizontal: 18,
                paddingVertical: 12,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <AppIcon name="tune" size={20} color={colors.text} />
              <Text
                style={{
                  fontSize: 14,
                  lineHeight: 20,
                  fontWeight: '500',
                  color: colors.text,
                }}
              >
                设置
              </Text>
            </View>
          </ExpressiveAction>
        }
      />
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: inset,
          paddingTop: 12,
          paddingBottom: insets.bottom + 32,
        }}
      >
        <View style={{ width: '100%', maxWidth: 1120, alignSelf: 'center' }}>
          {wide ? (
            <>
              <View
                style={{ flexDirection: 'row', gap: 20, alignItems: 'stretch' }}
              >
                <View
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <Text
                    style={{
                      flex: 1,
                      fontSize: 36,
                      lineHeight: 43.2,
                      fontWeight: '800',
                      color: colors.text,
                    }}
                  >
                    个人中心
                  </Text>
                  <ShapeIcon
                    size={64}
                    color={colors.tertiaryContainer}
                    foreground={colors.onTertiaryContainer}
                    icon="smile"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Counts
                    bangumi={bangumiCount}
                    episodes={episodeCount}
                    compact={false}
                  />
                </View>
              </View>
              <View style={{ height: 28 }} />
              <View
                style={{ flexDirection: 'row', gap: 12, alignItems: 'stretch' }}
              >
                <ExpressiveAction
                  label="规则设置"
                  color={colors.primary}
                  foreground={colors.onPrimary}
                  onPress={() => open('rules')}
                  style={{ flex: 1, borderTopRightRadius: 64 }}
                >
                  <View
                    style={{
                      padding: 24,
                      flexDirection: 'row',
                      gap: 12,
                      alignItems: 'center',
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontSize: 24,
                          lineHeight: 32,
                          fontWeight: '700',
                          color: colors.onPrimary,
                        }}
                      >
                        规则设置
                      </Text>
                      <Text
                        style={{
                          marginTop: 6,
                          fontSize: 14,
                          lineHeight: 20,
                          color: colors.onPrimary,
                        }}
                      >
                        管理番剧来源
                      </Text>
                      <View
                        style={{
                          marginTop: 20,
                          width: 52,
                          height: 32,
                          borderRadius: 20,
                          backgroundColor: colors.onPrimary,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <AppIcon
                          name="arrowRight"
                          size={20}
                          color={colors.primary}
                        />
                      </View>
                    </View>
                    <ShapeIcon
                      shape="clover"
                      size={80}
                      color={colors.primarySoft}
                      foreground={colors.onPrimaryContainer}
                      icon="extension"
                    />
                  </View>
                </ExpressiveAction>
                {tools(false)}
              </View>
              <View style={{ height: 12 }} />
              <View
                style={{ flexDirection: 'row', gap: 12, alignItems: 'stretch' }}
              >
                <View
                  style={{
                    flex: 1,
                    backgroundColor: colors.surface,
                    borderRadius: 28,
                    padding: 20,
                    justifyContent: 'center',
                  }}
                >
                  <Text
                    accessibilityRole="header"
                    style={{
                      fontSize: 16,
                      lineHeight: 24,
                      fontWeight: '700',
                      color: colors.text,
                    }}
                  >
                    偏好设置
                  </Text>
                  <View style={{ height: 16 }} />
                  <View style={{ flexDirection: 'row', gap: 4 }}>
                    {entries.slice(1).map(([title, icon, dest], i) => (
                      <ExpressiveAction
                        key={dest}
                        label={title}
                        color={colors.secondaryContainer}
                        foreground={colors.onSecondaryContainer}
                        onPress={() => open(dest)}
                        radius={8}
                        style={{
                          flex: 1,
                          borderTopLeftRadius: i === 0 ? 24 : 8,
                          borderBottomLeftRadius: i === 0 ? 24 : 8,
                          borderTopRightRadius: i === 2 ? 24 : 8,
                          borderBottomRightRadius: i === 2 ? 24 : 8,
                        }}
                      >
                        <View
                          style={{
                            paddingHorizontal: 12,
                            paddingVertical: 18,
                            alignItems: 'center',
                            gap: 10,
                          }}
                        >
                          <AppIcon
                            name={icon}
                            size={28}
                            color={colors.onSecondaryContainer}
                          />
                          <Text
                            style={{
                              fontSize: 14,
                              lineHeight: 20,
                              fontWeight: '700',
                              color: colors.onSecondaryContainer,
                            }}
                          >
                            {title.slice(0, 2)}
                          </Text>
                        </View>
                      </ExpressiveAction>
                    ))}
                  </View>
                </View>
                <View style={{ flex: 1, flexDirection: 'row', gap: 12 }}>
                  <Tool
                    compact={false}
                    icon="cloud"
                    title="同步备份"
                    caption="跨设备同步数据"
                    color={colors.surfaceContainer}
                    foreground={colors.text}
                    onPress={() => open('sync')}
                  />
                  <Tool
                    compact={false}
                    icon="folder"
                    title="存储管理"
                    caption="缓存与日志"
                    color={colors.surfaceContainer}
                    foreground={colors.text}
                    onPress={() => open('storage')}
                  />
                </View>
              </View>
              <View style={{ height: 24 }} />
              <View style={{ alignItems: 'center' }}>
                <ExpressiveAction
                  label="关于 Kazumi"
                  color={colors.surface}
                  foreground={colors.textSecondary}
                  onPress={() => open('about')}
                >
                  <View
                    style={{
                      paddingHorizontal: 20,
                      paddingVertical: 14,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <AppIcon name="info" size={20} />
                    <Text
                      style={{
                        fontSize: 14,
                        lineHeight: 20,
                        color: colors.textSecondary,
                      }}
                    >
                      关于 Kazumi
                    </Text>
                  </View>
                </ExpressiveAction>
              </View>
            </>
          ) : (
            <>
              <Counts bangumi={bangumiCount} episodes={episodeCount} compact />
              <View style={{ height: 12 }} />
              {tools(true)}
              <View style={{ height: 24 }} />
              <SettingsGroup title="内容与偏好">
                {entries.map(([title, icon, dest]) => (
                  <SettingsItem
                    key={dest}
                    icon={icon}
                    title={title}
                    onPress={() => open(dest)}
                  />
                ))}
              </SettingsGroup>
              <View style={{ height: 24 }} />
              <SettingsGroup title="数据与应用">
                <SettingsItem
                  icon="cloud"
                  title="同步备份"
                  onPress={() => open('sync')}
                />
                <SettingsItem
                  icon="folder"
                  title="存储管理"
                  onPress={() => open('storage')}
                />
                <SettingsItem
                  icon="info"
                  title="关于 Kazumi"
                  onPress={() => open('about')}
                />
              </SettingsGroup>
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
