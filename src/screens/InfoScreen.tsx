import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';

import { ScreenHeader } from '@/components/ScreenHeader';
import { EmptyState } from '@/components/LoadingView';
import type { RootStackParamList } from '@/navigation/types';
import { fetchBangumiSubject } from '@/services/bangumi-api';
import { useCollectStore } from '@/stores/collect-store';
import { usePluginStore } from '@/stores/plugin-store';
import { colors } from '@/theme/colors';
import {
  COLLECT_TAB_LABELS,
  COLLECT_TAB_TYPES,
  CollectType,
  getBangumiCover,
  getDisplayName,
  getSecondaryName,
  type BangumiItem,
} from '@/types/bangumi';

export function InfoScreen() {
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'Info'>>();
  const installedRules = usePluginStore(s => s.installedRules);
  const getCollectType = useCollectStore(s => s.getCollectType);
  const setCollectType = useCollectStore(s => s.setCollectType);

  const [bangumi, setBangumi] = useState<BangumiItem>(route.params.bangumi);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const cover = getBangumiCover(bangumi);
  const title = getDisplayName(bangumi);
  const secondaryName = getSecondaryName(bangumi);
  const collectType = getCollectType(bangumi.id);
  const loadDetail = useCallback(async () => {
    setLoadingDetail(true);
    setDetailError(null);
    try {
      setBangumi(await fetchBangumiSubject(bangumi.id));
    } catch (error) {
      setDetailError(error instanceof Error ? error.message : String(error));
    } finally {
      setLoadingDetail(false);
    }
  }, [bangumi.id]);

  useEffect(() => {
    if (!bangumi.summary.trim() || !bangumi.nameCn.trim()) {
      loadDetail().catch(() => undefined);
    }
  }, [bangumi.nameCn, bangumi.summary, loadDetail]);

  const openWatch = useCallback(() => {
    if (installedRules.length === 0) {
      Alert.alert('提示', '请先在规则管理中安装视频源', [
        { text: '取消', style: 'cancel' },
        { text: '去设置', onPress: () => navigation.navigate('PluginManage') },
      ]);
      return;
    }
    navigation.navigate('SourcePicker', { bangumi });
  }, [bangumi, installedRules.length, navigation]);

  const tagText = useMemo(
    () =>
      bangumi.tags
        .slice(0, 6)
        .map(t => t.name)
        .join(' · '),
    [bangumi.tags],
  );

  return (
    <View style={styles.root}>
      <ScreenHeader title="" showBack onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          {cover ? (
            <Image source={{ uri: cover }} style={styles.cover} />
          ) : (
            <View style={[styles.cover, styles.coverPlaceholder]} />
          )}
          <View style={styles.heroMeta}>
            <Text style={styles.title}>{title}</Text>
            {secondaryName ? (
              <Text style={styles.subtitle}>{secondaryName}</Text>
            ) : null}
            <Text style={styles.metaLine}>
              {bangumi.ratingScore > 0
                ? `评分 ${bangumi.ratingScore.toFixed(1)} · `
                : ''}
              {bangumi.airDate ? `放送 ${bangumi.airDate}` : ''}
            </Text>
          </View>
        </View>

        <View style={styles.actions}>
          <Pressable style={styles.watchBtn} onPress={openWatch}>
            <Text style={styles.watchBtnText}>开始观看</Text>
          </Pressable>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>收藏状态</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.collectOptions}
          >
            {COLLECT_TAB_TYPES.map((type, index) => {
              const active = collectType === type;
              return (
                <Pressable
                  key={type}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.collectOption,
                    active && styles.collectOptionActive,
                  ]}
                  onPress={() =>
                    setCollectType(bangumi, active ? CollectType.none : type)
                  }
                >
                  <Text
                    style={[
                      styles.collectOptionText,
                      active && styles.collectOptionTextActive,
                    ]}
                  >
                    {COLLECT_TAB_LABELS[index]}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {tagText ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>标签</Text>
            <Text style={styles.body}>{tagText}</Text>
          </View>
        ) : null}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>概览</Text>
          {loadingDetail ? <ActivityIndicator color={colors.primary} /> : null}
          {detailError ? (
            <EmptyState
              message={detailError}
              actionLabel="重新加载详情"
              onAction={() => loadDetail().catch(() => undefined)}
            />
          ) : (
            <Text style={styles.body}>
              {bangumi.summary.trim() || '暂无简介'}
            </Text>
          )}
        </View>
      </ScrollView>

    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingBottom: 40,
  },
  hero: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 12,
  },
  cover: {
    width: 108,
    height: 152,
    borderRadius: 10,
    backgroundColor: '#ddd',
  },
  coverPlaceholder: {
    backgroundColor: '#d8d8dc',
  },
  heroMeta: {
    flex: 1,
    justifyContent: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
  },
  subtitle: {
    marginTop: 4,
    fontSize: 13,
    color: colors.textSecondary,
  },
  metaLine: {
    marginTop: 8,
    fontSize: 12,
    color: colors.textSecondary,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    marginTop: 16,
  },
  watchBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: colors.primary,
  },
  watchBtnText: {
    fontWeight: '700',
    color: '#fff',
  },
  collectOptions: {
    gap: 8,
    paddingRight: 16,
  },
  collectOption: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  collectOptionActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  collectOptionText: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  collectOptionTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  section: {
    marginTop: 18,
    paddingHorizontal: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 8,
    color: colors.text,
  },
  body: {
    fontSize: 14,
    lineHeight: 22,
    color: colors.text,
  },
});
