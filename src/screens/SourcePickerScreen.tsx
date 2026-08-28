import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';

import { useCollector } from '@/collector';
import type { PluginRule, SearchAllResult } from '@/collector';
import { ScreenHeader } from '@/components/ScreenHeader';
import type { RootStackParamList } from '@/navigation/types';
import { usePluginStore } from '@/stores/plugin-store';
import { colors, radii, spacing } from '@/theme/colors';
import { getDisplayName } from '@/types/bangumi';

type RuleSearchStatus = SearchAllResult['status'] | 'pending';

function pickDefaultRuleTab(
  results: (SearchAllResult | undefined)[],
  rules: PluginRule[],
  activeRule: PluginRule | null,
): number {
  const activeIndex = activeRule
    ? rules.findIndex(rule => rule.name === activeRule.name)
    : -1;
  if (activeIndex >= 0 && results[activeIndex]?.status === 'success') {
    return activeIndex;
  }
  const firstSuccess = results.findIndex(result => result?.status === 'success');
  return firstSuccess >= 0 ? firstSuccess : Math.max(activeIndex, 0);
}

function getRuleStatusColor(status: RuleSearchStatus): string {
  switch (status) {
    case 'success':
      return '#34c759';
    case 'noResult':
      return '#ff9500';
    case 'captcha':
      return '#007aff';
    case 'error':
      return '#ff3b30';
    default:
      return '#c7c7cc';
  }
}

function getRuleStatusMessage(ruleName: string, status: RuleSearchStatus): string {
  switch (status) {
    case 'pending':
      return `${ruleName} 正在检索…`;
    case 'noResult':
      return `${ruleName} 无结果，可切换其他规则`;
    case 'captcha':
      return `${ruleName} 需要验证码验证`;
    case 'error':
      return `${ruleName} 检索失败，请稍后重试`;
    default:
      return `${ruleName} 未找到匹配源`;
  }
}

export function SourcePickerScreen() {
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'SourcePicker'>>();
  const { bangumi } = route.params;
  const { getRuleEngine } = useCollector();
  const activeRule = usePluginStore(state => state.activeRule);
  const installedRules = usePluginStore(state => state.installedRules);
  const [searchRunning, setSearchRunning] = useState(false);
  const [roadLoading, setRoadLoading] = useState(false);
  const [searchResults, setSearchResults] = useState<
    (SearchAllResult | undefined)[]
  >([]);
  const [ruleTabIndex, setRuleTabIndex] = useState(0);
  const searchSessionRef = useRef(0);

  const searchKeyword = useMemo(
    () => bangumi.nameCn.trim() || bangumi.name.trim() || getDisplayName(bangumi),
    [bangumi],
  );

  const searchAllRules = useCallback(async () => {
    if (!searchKeyword.trim() || installedRules.length === 0) {
      return;
    }
    const session = ++searchSessionRef.current;
    let firstSuccessHandled = false;
    setSearchRunning(true);
    setSearchResults([]);

    try {
      await getRuleEngine().searchAll(installedRules, searchKeyword, (result, index) => {
        if (session !== searchSessionRef.current) {
          return;
        }
        const firstSuccess = result.status === 'success' && !firstSuccessHandled;
        if (firstSuccess) {
          firstSuccessHandled = true;
          setSearchRunning(false);
        }
        setSearchResults(previous => {
          const next = [...previous];
          next[index] = result;
          if (firstSuccess) {
            setRuleTabIndex(pickDefaultRuleTab(next, installedRules, activeRule));
          }
          return next;
        });
      });
    } catch (error) {
      if (session === searchSessionRef.current) {
        Alert.alert('选源失败', String(error));
      }
    } finally {
      if (session === searchSessionRef.current) {
        setSearchRunning(false);
      }
    }
  }, [activeRule, getRuleEngine, installedRules, searchKeyword]);

  useEffect(() => {
    searchAllRules().catch(() => undefined);
    return () => {
      searchSessionRef.current += 1;
    };
  }, [searchAllRules]);

  const pickSource = useCallback(
    async (rule: PluginRule, href: string) => {
      setRoadLoading(true);
      try {
        const roads = await getRuleEngine().fetchRoads(rule, href);
        if (!roads[0]?.data.length) {
          Alert.alert('提示', '未找到播放线路');
          return;
        }
        navigation.replace('Player', {
          bangumi,
          rule,
          roads,
          roadIndex: 0,
          episodeIndex: 0,
          episodeHref: roads[0].data[0] ?? '',
          pluginName: rule.name,
        });
      } catch (error) {
        Alert.alert('线路加载失败', String(error));
      } finally {
        setRoadLoading(false);
      }
    },
    [bangumi, getRuleEngine, navigation],
  );

  const selectedRule = installedRules[ruleTabIndex] ?? null;
  const selectedResult = searchResults[ruleTabIndex];
  const selectedSources = selectedResult?.response?.data ?? [];
  const selectedStatus: RuleSearchStatus =
    selectedResult?.status ?? (searchRunning ? 'pending' : 'noResult');
  const hasAnySuccess = searchResults.some(result => result?.status === 'success');
  const showSearchLoading = searchRunning && !hasAnySuccess;

  return (
    <View style={styles.root}>
      <ScreenHeader
        title="选择视频源"
        subtitle={`搜索「${searchKeyword}」· ${installedRules.length} 个规则`}
        showBack
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        horizontal
        style={styles.tabScroller}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.ruleTabs}
      >
        {installedRules.map((rule, index) => {
          const active = index === ruleTabIndex;
          const status = searchResults[index]?.status ??
            (searchRunning ? 'pending' : 'noResult');
          return (
            <Pressable
              key={rule.name}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [
                styles.ruleTab,
                active && styles.ruleTabActive,
                pressed && styles.pressed,
              ]}
              onPress={() => setRuleTabIndex(index)}
            >
              <Text
                style={[styles.ruleTabText, active && styles.ruleTabTextActive]}
                numberOfLines={1}
              >
                {rule.name}
              </Text>
              <View
                style={[
                  styles.ruleStatusDot,
                  { backgroundColor: getRuleStatusColor(status) },
                ]}
              />
            </Pressable>
          );
        })}
      </ScrollView>

      {showSearchLoading || roadLoading ? (
        <View style={styles.loadingBar}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.loadingText}>
            {roadLoading ? '正在加载播放线路…' : '正在搜索视频源…'}
          </Text>
        </View>
      ) : null}

      <ScrollView contentContainerStyle={styles.list}>
        {selectedStatus === 'success'
          ? selectedSources.map((item, index) => (
              <Pressable
                key={`${item.src}-${index}`}
                disabled={roadLoading}
                style={({ pressed }) => [
                  styles.sourceRow,
                  pressed && styles.pressed,
                  roadLoading && styles.disabled,
                ]}
                onPress={() => {
                  if (selectedRule) {
                    pickSource(selectedRule, item.src).catch(() => undefined);
                  }
                }}
              >
                <Text style={styles.sourceTitle}>{item.name || '(无标题)'}</Text>
                <Text style={styles.sourceSub} numberOfLines={2}>{item.src}</Text>
              </Pressable>
            ))
          : null}

        {!showSearchLoading && selectedStatus !== 'success' ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              {getRuleStatusMessage(selectedRule?.name ?? '当前规则', selectedStatus)}
            </Text>
            {selectedStatus === 'error' || selectedStatus === 'captcha' ? (
              <Pressable
                style={styles.retryButton}
                onPress={() => searchAllRules().catch(() => undefined)}
              >
                <Text style={styles.retryText}>全部重试</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  tabScroller: { flexGrow: 0, flexShrink: 0 },
  ruleTabs: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.xs,
  },
  ruleTab: {
    minHeight: 44,
    maxWidth: 180,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  ruleTabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  ruleTabText: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  ruleTabTextActive: { color: colors.onPrimary },
  ruleStatusDot: { width: 8, height: 8, borderRadius: 4 },
  loadingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
  },
  loadingText: { color: colors.textSecondary, fontSize: 13 },
  list: { flexGrow: 1, padding: spacing.md, gap: spacing.xs },
  sourceRow: {
    minHeight: 72,
    justifyContent: 'center',
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  sourceTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  sourceSub: { marginTop: 5, fontSize: 12, lineHeight: 17, color: colors.textSecondary },
  emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  emptyText: { textAlign: 'center', color: colors.textSecondary, lineHeight: 21 },
  retryButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    backgroundColor: colors.primarySoft,
  },
  retryText: { color: colors.primary, fontWeight: '700' },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
});
