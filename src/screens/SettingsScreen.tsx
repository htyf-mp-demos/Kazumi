import { modes, shaders } from '@/utils/resolution-options';
import { DanmakuSettings } from '@/components/DanmakuSettings';
import { DanmakuShieldEditor } from '@/components/DanmakuShieldEditor';
import { PlayerSettings } from '@/components/PlayerSettings';
import { StorageSettings } from '@/components/StorageSettings';
import { InterfaceSettings } from '@/components/InterfaceSettings';
import { ThemeSettings } from '@/components/ThemeSettings';
import { DownloadSettings } from '@/components/DownloadSettings';
/** TODO(htyf-native): mpv/GLSL 超分、硬件快捷键、ECH/应用代理依赖缺失的宿主接口；见 docs/htyf-migration-gaps.md。 */
import { useThemeColors } from '@/theme/colors';
import { AppText as Text } from '@/components/AppText';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import {
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { Page, Section, Action, Body, Field, Toggle } from '@/components/Ui';
import { SettingsGroup, SettingsItem } from '@/components/SettingsGroup';
import { useTask } from '@/hooks/useTask';
import type { RootStackParamList } from '@/navigation/types';
import { useSettingsStore, type AppSettings } from '@/stores/settings-store';
import { NetworkMirrorSettings } from '@/components/NetworkMirrorSettings';
import { colors } from '@/theme/colors';
import {
  AppIcon,
  settingsBackIcon,
  type AppIconName,
} from '@/components/AppIcon';
import { ScreenHeader } from '@/components/ScreenHeader';
import { FlutterText } from '@/components/FlutterText';
import { useSettingsPane } from '@/navigation/SettingsPaneContext';
const categories = [
  {
    title: '播放',
    items: [
      ['player', '播放设置', '解码、渲染与播放行为'],
      ['danmaku', '弹幕设置', '弹幕来源与显示效果'],
      ['keyboard', '操作设置', '播放器按键映射'],
    ],
  },
  {
    title: '资源',
    items: [
      ['rules', '规则管理', '番剧资源规则'],
      ['download', '下载设置', '并发数与弹幕缓存'],
    ],
  },
  {
    title: '应用',
    items: [
      ['theme', '外观设置', '主题、配色与字体'],
      ['interface', '界面设置', '启动、窗口行为与展示信息'],
      ['sync', '同步设置', '追番状态与多设备同步'],
      ['network', '网络设置', '访问加速与代理'],
    ],
  },
  {
    title: '其他',
    items: [
      ['update', '更新设置', '应用与规则更新'],
      ['storage', '存储与日志', '图片缓存与错误日志'],
      ['about', '关于', '版本与开源信息'],
    ],
  },
];
export const settingTitles = Object.fromEntries(
  categories.flatMap(g => g.items.map(i => [i[0], i[1]])),
);
const categoryIcons: Record<string, AppIconName> = {
  player: 'displaySettings',
  danmaku: 'subtitles',
  keyboard: 'keyboard',
  rules: 'extension',
  download: 'downloading',
  theme: 'palette',
  interface: 'pages',
  sync: 'cloudPlain',
  network: 'network',
  update: 'updatePlain',
  storage: 'storagePlain',
  about: 'info',
};
/** The same menu remains mounted in the rail when the viewport changes. */
export function SettingsMenu({
  wide = false,
  selected = 'player',
  onSelect,
}: {
  wide?: boolean;
  selected?: string;
  onSelect: (category: string) => void;
}) {
  useThemeColors();
  const menu = (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={
        wide
          ? { paddingLeft: 4, paddingBottom: 12 }
          : {
              paddingHorizontal: 16,
              paddingTop: 8,
              paddingBottom: 24,
            }
      }
    >
      {categories.map(group =>
        wide ? (
          <View key={group.title}>
            <FlutterText
              variant="titleSmall"
              accessibilityRole="header"
              style={{
                marginLeft: 28,
                marginRight: 28,
                marginTop: 16,
                marginBottom: 8,
                color: colors.primary,
                fontWeight: '600',
              }}
            >
              {group.title}
            </FlutterText>
            {group.items.map(([category, title]) => (
              <Pressable
                key={category}
                accessibilityRole="button"
                accessibilityState={{ selected: selected === category }}
                onPress={() => onSelect(category)}
                style={({ pressed }) => ({
                  height: 56,
                  marginHorizontal: 12,
                  marginVertical: 2,
                  paddingLeft: 16,
                  paddingRight: 12,
                  borderRadius: 28,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  backgroundColor:
                    selected === category
                      ? colors.secondaryContainer
                      : pressed
                        ? colors.text + '14'
                        : 'transparent',
                })}
              >
                <AppIcon
                  name={categoryIcons[category]}
                  size={24}
                  color={
                    selected === category
                      ? colors.onSecondaryContainer
                      : colors.textSecondary
                  }
                />
                <FlutterText
                  variant="labelLarge"
                  numberOfLines={1}
                  style={{
                    flex: 1,
                    color:
                      selected === category
                        ? colors.onSecondaryContainer
                        : colors.textSecondary,
                  }}
                >
                  {title}
                </FlutterText>
              </Pressable>
            ))}
          </View>
        ) : (
          <View key={group.title} style={{ marginTop: 16 }}>
            <SettingsGroup title={group.title}>
              {group.items.map(([category, title, description]) => (
                <SettingsItem
                  key={category}
                  title={title}
                  description={description}
                  icon={categoryIcons[category]}
                  detail
                  category
                  onPress={() => onSelect(category)}
                />
              ))}
            </SettingsGroup>
          </View>
        ),
      )}
    </ScrollView>
  );
  return menu;
}

export function SettingsScreen() {
  const nav = useNavigation<StackNavigationProp<RootStackParamList>>();
  const pane = useSettingsPane();
  if (pane?.embedded) return <SettingsDetailScreen embeddedCategory="player" />;
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader
        title="设置"
        showBack
        backIcon={settingsBackIcon}
        onBack={() => nav.goBack()}
      />
      <SettingsMenu
        onSelect={category => {
          if (category === 'rules') nav.navigate('PluginManage');
          else if (category === 'sync') nav.navigate('Sync');
          else if (category === 'about') nav.navigate('About');
          else nav.navigate('SettingsDetail', { category });
        }}
      />
    </View>
  );
}
/** 平台限制也在源对应设置类别展示，不提供看似可用但实际无效的开关。 */
export function SettingsDetailScreen({
  embeddedCategory,
}: { embeddedCategory?: string } = {}) {
  useThemeColors();
  const nav = useNavigation<StackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'SettingsDetail'>>();
  const category = embeddedCategory ?? route.params?.category ?? 'player';
  const s = useSettingsStore(x => x.settings);
  const set = useSettingsStore(x => x.set);
  const task = useTask();
  function toggle<K extends keyof AppSettings>(
    key: K,
    label: string,
    description?: string,
  ) {
    return (
      <Toggle
        key={key}
        label={label}
        description={description}
        value={Boolean(s[key])}
        onChange={v => set(key, v as AppSettings[K])}
      />
    );
  }
  return (
    <Page
      title={
        settingTitles[category] ||
        {
          'danmaku-shield': '屏蔽规则',
          'danmaku-credentials': '弹幕服务凭据',
          decoder: '硬件解码器',
          renderer: '视频渲染器',
          'super-resolution': '超分辨率',
          'display-mode': '屏幕帧率',
        }[category] ||
        '设置'
      }
      settingsPane
      contentStyle={{
        paddingTop: category === 'danmaku-shield' ? 16 : 12,
        ...([
          'player',
          'danmaku',
          'download',
          'theme',
          'interface',
          'storage',
        ].includes(category)
          ? { gap: 16, paddingBottom: 16 }
          : {}),
      }}
    >
      {category === 'player' ? <PlayerSettings /> : null}
      {category === 'danmaku' ? <DanmakuSettings /> : null}
      {category === 'danmaku-shield' ? <DanmakuShieldEditor /> : null}
      {category === 'danmaku-credentials' ? (
        <Section title="弹弹play">
          <Body>弹幕接口需要有效的应用凭据。凭据仅保存在本应用本地。</Body>
          <Field
            label="弹弹play App ID"
            value={s.dandanAppId}
            onChange={v => set('dandanAppId', v.trim())}
          />
          <Field
            label="弹弹play App Key"
            value={s.dandanAppKey}
            onChange={v => set('dandanAppKey', v.trim())}
            secret
          />
        </Section>
      ) : null}
      {category === 'theme' ? <ThemeSettings /> : null}
      {category === 'interface' ? <InterfaceSettings /> : null}
      {category === 'download' ? <DownloadSettings /> : null}
      {category === 'network' ? (
        <>
          <NetworkMirrorSettings />
          <Section title="代理">
            <Body>
              网络请求遵循设备和宿主的网络配置。ECH 和应用内 HTTP/SOCKS
              代理需要宿主网络支持。
            </Body>
            <Action
              label="测试 Bangumi 连接"
              busy={task.busy}
              onPress={() =>
                void task.run(async () => {
                  const controller = new AbortController();
                  const t = setTimeout(() => controller.abort(), 10000);
                  try {
                    const r = await fetch('https://api.bgm.tv/v0/subjects/1', {
                      signal: controller.signal,
                    });
                    if (!r.ok) {
                      throw new Error(`HTTP ${r.status}`);
                    }
                    return 'Bangumi 连接正常';
                  } finally {
                    clearTimeout(t);
                  }
                })
              }
            />
          </Section>
        </>
      ) : null}
      {category === 'storage' ? <StorageSettings /> : null}
      {category === 'update' ? (
        <>
          <Section title="应用与规则更新">
            {toggle('checkPluginUpdateOnStartup', '启动时检查规则更新')}
            <Action
              label="检查规则更新"
              onPress={() => nav.navigate('PluginManage')}
            />
            <Action
              label="检查小程序版本"
              busy={task.busy}
              onPress={() =>
                void task.run(async () => {
                  const current = require('../../app.json').htyf;
                  const r = await fetch(current.appUrlConfig);
                  if (!r.ok) {
                    throw new Error(`版本查询失败 HTTP ${r.status}`);
                  }
                  const data = await r.json();
                  return `当前 ${current.version} / 远端 ${data.version ?? data.htyf?.version ?? '未知'}。在红糖云服应用列表刷新此小程序以更新。`;
                })
              }
            />
            <Body>
              小程序由红糖云服分发和更新。Flutter 独立应用安装包不适用于此版本。
            </Body>
            <Action
              label="重新查看首次引导"
              onPress={() => nav.navigate('Onboarding')}
            />
          </Section>
        </>
      ) : null}
      {category === 'keyboard' ? (
        <Section title="操作设置">
          <Body>
            播放器保留点击显隐、双击播放/暂停、拖动进度、长按倍速和触控快进。外接键盘快捷键需要宿主键盘事件支持。
          </Body>
          <Action
            label="调整快进与长按倍速"
            onPress={() => nav.push('SettingsDetail', { category: 'player' })}
          />
        </Section>
      ) : null}
      {category === 'display-mode' ? (
        <Section title="屏幕帧率">
          <Body>当前宿主尚未提供屏幕显示模式与刷新率切换接口。</Body>
        </Section>
      ) : null}
      {category === 'decoder' ? (
        <Section title="解码与渲染">
          <Body>采用系统媒体播放器的硬件解码、音频与渲染策略。源版的 mpv 解码器、OpenSLES 和自定义渲染器不能直接应用。</Body>
        </Section>
      ) : null}
      {category === 'super-resolution' ? (
        <>
          <SettingsGroup title="档位">
            {modes.map(option => (
              <SettingsItem key={option.value} radio title={option.label}
                description={option.description} checked={s.defaultSuperResolutionMode === option.value}
                value={<ResolutionRadio selected={s.defaultSuperResolutionMode === option.value} />}
                onPress={() => set('defaultSuperResolutionMode', option.value)} />
            ))}
          </SettingsGroup>
          {Platform.OS === 'android' ? (
            <SettingsGroup title="着色器">
              {shaders.map(option => (
                <SettingsItem key={option.value} radio title={option.label}
                  description={option.description} checked={s.superResolutionShader === option.value}
                  value={<ResolutionRadio selected={s.superResolutionShader === option.value} />}
                  onPress={() => set('superResolutionShader', option.value)} />
              ))}
            </SettingsGroup>
          ) : null}
          <Body>当前宿主播放器没有可调用的 Anime4K / GLSL 超分辨率接口。仅保存偏好，视频按原画质播放。</Body>
        </>
      ) : null}
      {task.error || task.message ? (
        <Section title={task.error ? '操作失败' : '操作结果'}>
          <Text
            selectable
            style={{
              color: task.error ? colors.danger : colors.text,
              lineHeight: 23,
            }}
          >
            {task.error || task.message}
          </Text>
        </Section>
      ) : null}
    </Page>
  );
}

function ResolutionRadio({ selected }: { selected: boolean }) {
  const palette = useThemeColors();
  return (
    <View style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2,
        borderColor: selected ? palette.primary : palette.textSecondary,
        alignItems: 'center', justifyContent: 'center' }}>
        {selected ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: palette.primary }} /> : null}
      </View>
    </View>
  );
}
