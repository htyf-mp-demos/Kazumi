import { updatePluginWithFeedback } from '@/services/source-plugin-actions';
import { FlutterLoadingIndicator as ActivityIndicator } from '@/components/FlutterLoadingIndicator';
import { useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View, useWindowDimensions } from 'react-native';
import { AppIcon } from '@/components/AppIcon';
import { FlutterText as Text } from '@/components/FlutterText';
import { HeaderAction } from '@/components/HeaderAction';
import {
  MaterialButton,
  MaterialChip,
  MaterialMenu,
  RulePageIntro,
} from '@/components/MaterialUi';
import { AccelerationPicker } from '@/components/NetworkMirrorSettings';
import { PageOverlay } from '@/components/PageOverlay';
import { SourceState } from '@/components/SourceState';
import type { MenuAnchor } from '@/components/RuleCard';
import type { KazumiPluginListItem } from '@/collector/plugins/fetch-plugin-rule';
import { accelerationLabel } from '@/services/network-acceleration';
import {
  ensurePluginCatalog,
  remoteRuleIsNewer,
  ruleNameKey,
  usePluginCatalog,
  sourcePluginController,
} from '@/stores/plugin-catalog-store';
import { usePluginStore } from '@/stores/plugin-store';
import { useSettingsStore } from '@/stores/settings-store';
import { colors, useThemeColors } from '@/theme/colors';
import Motion from 'react-native-reanimated';
import { useSourceRuleCardDecorations } from '@/hooks/useSourceRuleCardDecorations';
import { useSourceSystemFont } from '@/hooks/useSourceSystemFont';
import { SourceCatalogRuleAction } from '@/components/SourceCatalogRuleAction';

import { ruleMatchesQuery, sortRuleCatalog } from '@/utils/source-plugin-list';

type Status = 'install' | 'update' | 'installed';
/** Shared source catalog for the repository page and onboarding. */
export function PluginCatalog({
  onboarding = false,
}: {
  onboarding?: boolean;
}) {
  useThemeColors();
  const { items } = usePluginCatalog();
  const [loading, setLoading] = useState(
    () => !sourcePluginController.isCatalogFresh,
  );
  const [failed, setFailed] = useState(false);
  const loadingRef = useRef(loading);
  const installedRules = usePluginStore(state => state.installedRules);
  const rulesMirror = useSettingsStore(state => state.settings.rulesMirror);
  const [searchFocused, setSearchFocused] = useState(false);
  const [query, setQuery] = useState(''),
    [filter, setFilter] = useState('all');
  const [sort, setSort] = useState<'lastUpdate' | 'name'>('lastUpdate'),
    [anchor, setAnchor] = useState<MenuAnchor | null>(null);
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const running = useRef(new Set<string>()),
    live = useRef(true),
    sortButton = useRef<View>(null);
  useEffect(() => {
    live.current = true;
    if (loadingRef.current) void loadCatalog();
    return () => {
      live.current = false;
    };
  }, []);
  const status = (item: KazumiPluginListItem): Status => {
    const local = installedRules.find(
      rule => ruleNameKey(rule.name) === ruleNameKey(item.name),
    );
    return !local
      ? 'install'
      : remoteRuleIsNewer(local.version, item.version)
        ? 'update'
        : 'installed';
  };
  const installed = items.filter(item => status(item) !== 'install').length;
  const updates = items.filter(item => status(item) === 'update').length;
  const visible = sortRuleCatalog(
    items.filter(
      item =>
        ruleMatchesQuery(query, item.name, item.author) &&
        (filter === 'all' ||
          (filter === 'installed'
            ? status(item) !== 'install'
            : status(item) === 'update')),
    ),
    sort,
  );
  async function loadCatalog(force = false) {
    try {
      await ensurePluginCatalog(force);
      if (live.current) {
        setLoading(false);
        setFailed(false);
      }
    } catch {
      if (live.current) {
        setLoading(false);
        setFailed(true);
      }
    } finally {
      loadingRef.current = false;
    }
  }
  const refresh = () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    setFailed(false);
    void loadCatalog(true);
  };
  const install = async (item: KazumiPluginListItem) => {
    if (running.current.has(item.name)) return;
    const installing = status(item) === 'install';
    running.current.add(item.name);
    setBusy(new Set(running.current));
    try {
      await updatePluginWithFeedback(item.name, installing);
    } finally {
      running.current.delete(item.name);
      if (live.current) setBusy(new Set(running.current));
    }
  };
  return (
    <>
      <View>
        {!onboarding ? (
          <>
            <RulePageIntro
              title="发现更多来源"
              description="浏览社区规则，为你的番剧搜索添加更多选择。"
              icon="repository"
            />
            <View style={{ height: 20 }} />
            <View
              style={{
                minHeight: 60,
                paddingHorizontal: 16,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                backgroundColor: colors.surfaceHighest,
                borderRadius: 16,
              }}
            >
              <AppIcon name="search" size={24} />
              <TextInput
                accessibilityLabel="搜索规则或作者"
                placeholder="搜索规则或作者"
                placeholderTextColor={colors.textSecondary}
                value={query}
                onChangeText={setQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                autoCorrect={false}
                autoCapitalize="none"
                style={{
                  flex: 1,
                  color: colors.text,
                  fontFamily: 'MI_Sans_Regular',
                  fontSize: 16,
                  lineHeight: 24,
                  paddingVertical: 18,
                }}
              />
              {query ? (
                <HeaderAction
                  label="清除搜索"
                  icon="close"
                  onPress={() => setQuery('')}
                />
              ) : null}
              {searchFocused ? (
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    borderWidth: 2,
                    borderColor: colors.primary,
                    borderRadius: 16,
                  }}
                />
              ) : null}
            </View>
            <View
              style={{
                marginTop: 12,
                flexDirection: 'row',
                flexWrap: 'wrap',
                columnGap: 8,
                rowGap: 4,
              }}
            >
              {[
                ['all', `全部 ${items.length}`],
                ['installed', `已安装 ${installed}`],
                ['updates', `可更新 ${updates}`],
              ].map(([value, label]) => (
                <MaterialChip
                  key={value}
                  label={label}
                  selected={filter === value}
                  onPress={() => setFilter(value)}
                />
              ))}
            </View>
          </>
        ) : null}
        <View
          style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48 }}
        >
          {onboarding ? (
            <Text
              variant="titleSmall"
              style={{ flex: 1, color: colors.primary, fontWeight: '600' }}
            >{`规则仓库 · 已安装 ${installed}`}</Text>
          ) : (
            <>
              <View ref={sortButton} collapsable={false}>
                <MaterialButton
                  kind="text"
                  icon="sort"
                  iconSize={20}
                  label={sort === 'name' ? '名称排序' : '最近更新'}
                  onPress={() =>
                    sortButton.current?.measureInWindow((x, y, width, height) =>
                      setAnchor({ x, y, width, height }),
                    )
                  }
                />
              </View>
              <View style={{ flex: 1 }} />
            </>
          )}
          <Pressable
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel="刷新规则列表"
            accessibilityState={{ disabled: loading }}
            onPress={refresh}
            style={({ pressed }) => ({
              width: 48,
              height: 48,
              borderRadius: 20,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: loading
                  ? colors.text + '1f'
                  : colors.secondaryContainer,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppIcon
                name="refresh"
                size={24}
                color={
                  loading ? colors.text + '61' : colors.onSecondaryContainer
                }
              />
            </View>
          </Pressable>
        </View>
        {loading && items.length ? (
          <View
            accessibilityRole="progressbar"
            style={{
              height: 4,
              marginVertical: 8,
              backgroundColor: colors.primarySoft,
            }}
          >
            <View
              style={{
                width: '40%',
                height: 4,
                backgroundColor: colors.primary,
              }}
            />
          </View>
        ) : null}
        {failed && items.length ? (
          <Text
            variant="bodySmall"
            style={{ paddingVertical: 8, color: colors.text }}
          >
            刷新失败，正在显示上次获取的规则。
          </Text>
        ) : null}
        <View style={{ height: 8 }} />
        {visible.length ? (
          visible.map(item => (
            <CatalogCard
              key={item.name}
              item={item}
              status={status(item)}
              busy={busy.has(item.name)}
              onPress={() => void install(item)}
            />
          ))
        ) : loading ? (
          <View style={{ padding: 48, alignItems: 'center' }}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : (
          <SourceState
            error={failed && !items.length}
            icon={
              failed && !items.length
                ? 'cloudOff'
                : items.length
                  ? 'searchOff'
                  : 'extension'
            }
            title={
              failed && !items.length
                ? '无法访问规则仓库'
                : items.length
                  ? '没有符合条件的规则'
                  : '仓库暂无规则'
            }
            message={
              failed && !items.length
                ? `请检查网络连接，或调整加速设置后重试。\n规则仓库加速：${accelerationLabel('rulesMirror')}`
                : undefined
            }
            actions={
              failed && !items.length ? (
                <>
                  <MaterialButton
                    label="重新加载"
                    icon="refresh"
                    onPress={refresh}
                  />
                  <MaterialButton
                    kind="tonal"
                    label="切换加速"
                    icon="tune"
                    onPress={() => setPicker(true)}
                  />
                </>
              ) : undefined
            }
          />
        )}
      </View>
      <PageOverlay>
        <MaterialMenu
          anchor={anchor}
          width={192}
          onClose={() => setAnchor(null)}
          items={[
            {
              label: '按名称排序',
              selected: sort === 'name',
              onPress: () => setSort('name'),
            },
            {
              label: '按更新时间排序',
              selected: sort === 'lastUpdate',
              onPress: () => setSort('lastUpdate'),
            },
          ]}
        />
      </PageOverlay>
      <AccelerationPicker
        setting={picker ? 'rulesMirror' : null}
        title="规则仓库加速"
        current={rulesMirror}
        onClose={() => setPicker(false)}
        onChanged={refresh}
      />
    </>
  );
}
function CatalogCard({
  item,
  status,
  busy,
  onPress,
}: {
  item: KazumiPluginListItem;
  status: Status;
  busy: boolean;
  onPress: () => void;
}) {
  const palette = useThemeColors();
  const systemFont = useSourceSystemFont();
  const dimensions = useWindowDimensions(),
    [width, setWidth] = useState(0);
  const stacked =
    (width || dimensions.width - 40) - 32 < 300 ||
    dimensions.fontScale > 20 / 14;
  const installed = status === 'installed',
    date = new Date(item.lastUpdate);
  const decoration = useSourceRuleCardDecorations(false, installed, palette);
  const caption = `更新于 ${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const identity = (
    <View
      style={{
        flex: stacked ? undefined : 1,
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
      }}
    >
      <Motion.View
        style={[
          {
            width: 48,
            height: 48,
            alignItems: 'center',
            justifyContent: 'center',
          },
          decoration.badgeStyle,
        ]}
      >
        <AppIcon
          name="extension"
          size={24}
          color={
            installed
              ? palette.onSecondaryContainer
              : palette.onPrimaryContainer
          }
        />
      </Motion.View>
      <View style={{ flex: 1 }}>
        <Text
          sourceSystemFont={systemFont}
          variant="titleMedium"
          numberOfLines={2}
          style={{ color: palette.text, fontWeight: '700' }}
        >
          {item.name}
        </Text>
        {item.author ? (
          <Text
            sourceSystemFont={systemFont}
            variant="bodySmall"
            numberOfLines={1}
            style={{ marginTop: 3, color: palette.textSecondary }}
          >{`作者 · ${item.author}`}</Text>
        ) : null}
        <View
          style={{
            marginTop: 8,
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 6,
          }}
        >
          {[
            {
              label: item.version,
              bg: palette.surfaceHighest,
              fg: palette.textSecondary,
            },
            ...(item.antiCrawlerEnabled
              ? [
                  {
                    label: '含验证支持',
                    bg: palette.tertiaryContainer,
                    fg: palette.onTertiaryContainer,
                  },
                ]
              : []),
          ].map((tag, i) => (
            <View
              key={i}
              style={{
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 8,
                backgroundColor: tag.bg,
              }}
            >
              <Text
                sourceSystemFont={systemFont}
                variant="labelSmall"
                intrinsic
                style={{ color: tag.fg, fontWeight: '600' }}
              >
                {tag.label}
              </Text>
            </View>
          ))}
        </View>
        {item.lastUpdate > 0 ? (
          <Text
            sourceSystemFont={systemFont}
            variant="bodySmall"
            style={{ marginTop: 6, color: palette.textSecondary }}
          >
            {caption}
          </Text>
        ) : null}
      </View>
    </View>
  );
  return (
    <Motion.View
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      style={[{ marginBottom: 8, borderWidth: 2 }, decoration.outerStyle]}
    >
      <View style={{ borderRadius: 26, overflow: 'hidden' }}>
        <View
          style={{
            padding: 14,
            flexDirection: stacked ? 'column' : 'row',
            alignItems: stacked ? 'stretch' : 'center',
            gap: stacked ? 8 : 12,
          }}
        >
          {identity}
          <View style={stacked ? { alignSelf: 'flex-end' } : undefined}>
            <SourceCatalogRuleAction
              name={item.name}
              status={status}
              busy={busy}
              onPress={onPress}
            />
          </View>
        </View>
      </View>
    </Motion.View>
  );
}
