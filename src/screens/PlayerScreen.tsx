import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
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
import { VideoPlayer } from '@/components/VideoPlayer';
import { ScreenHeader } from '@/components/ScreenHeader';
import type { RootStackParamList } from '@/navigation/types';
import { useHistoryStore } from '@/stores/history-store';
import { colors } from '@/theme/colors';
import { getDisplayName } from '@/types/bangumi';

export function PlayerScreen() {
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'Player'>>();
  const { getRuleEngine } = useCollector();
  const upsertHistory = useHistoryStore(s => s.upsert);
  const updateProgress = useHistoryStore(s => s.updateProgress);
  const historyItems = useHistoryStore(s => s.items);

  const { bangumi, rule, roads: initialRoads, pluginName } = route.params;
  const initialHistory = historyItems.find(
    item => item.bangumi.id === bangumi.id && item.pluginName === pluginName,
  );
  const initialResumeProgressMs =
    initialHistory?.episodeHref === route.params.episodeHref
      ? initialHistory.progressMs
      : 0;
  const [roads] = useState(initialRoads);
  const [roadIndex, setRoadIndex] = useState(route.params.roadIndex);
  const [episodeIndex, setEpisodeIndex] = useState(route.params.episodeIndex);
  const [videoUrl, setVideoUrl] = useState(route.params.videoUrl ?? '');
  const [playbackStartPositionMs, setPlaybackStartPositionMs] = useState(
    initialResumeProgressMs,
  );
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const resolveSessionRef = useRef(0);
  const lastProgressSaveRef = useRef(0);

  const currentRoad = roads[roadIndex];
  const episodeHref =
    currentRoad?.data[episodeIndex] ?? route.params.episodeHref;
  const episodeName =
    currentRoad?.identifier[episodeIndex] ?? `第 ${episodeIndex + 1} 集`;
  const title = getDisplayName(bangumi);
  const matchingHistory = historyItems.find(
    item => item.bangumi.id === bangumi.id && item.pluginName === pluginName,
  );
  const playbackHeaders = useMemo(
    () => ({
      ...(rule.userAgent ? { 'User-Agent': rule.userAgent } : {}),
      ...(rule.referer || rule.baseUrl
        ? { Referer: rule.referer || rule.baseUrl }
        : {}),
    }),
    [rule.baseUrl, rule.referer, rule.userAgent],
  );

  const resolveCurrentEpisode = useCallback(
    async (href: string, epIndex: number, rdIndex: number) => {
      if (!href) {
        setResolveError('当前集数缺少播放地址');
        return;
      }
      const session = ++resolveSessionRef.current;
      setResolving(true);
      setResolveError(null);
      setVideoUrl('');
      try {
        const engine = getRuleEngine();
        const resolvedUrl = (
          await engine.resolveVideo(rule, href, {
            timeoutMs: 45_000,
            debug: false,
          })
        ).url;
        if (session !== resolveSessionRef.current) {
          return;
        }
        setPlaybackStartPositionMs(
          matchingHistory?.episodeHref === href
            ? matchingHistory.progressMs
            : 0,
        );
        setVideoUrl(resolvedUrl);
        upsertHistory({
          bangumi,
          pluginName,
          episodeIndex: epIndex,
          roadIndex: rdIndex,
          episodeName:
            roads[rdIndex]?.identifier[epIndex] ?? `第 ${epIndex + 1} 集`,
          episodeHref: href,
          progressMs:
            matchingHistory?.episodeHref === href
              ? matchingHistory.progressMs
              : 0,
        });
      } catch (error) {
        if (session !== resolveSessionRef.current) {
          return;
        }
        setResolveError(error instanceof Error ? error.message : String(error));
      } finally {
        if (session === resolveSessionRef.current) {
          setResolving(false);
        }
      }
    },
    [
      bangumi,
      getRuleEngine,
      matchingHistory,
      pluginName,
      roads,
      rule,
      upsertHistory,
    ],
  );

  useEffect(() => {
    if (route.params.videoUrl) {
      return;
    }
    resolveCurrentEpisode(episodeHref, episodeIndex, roadIndex).catch(
      () => undefined,
    );
    // 仅在页面首次进入时解析；切集和切线路由各自的事件处理器触发。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const episodes = useMemo(() => currentRoad?.data ?? [], [currentRoad?.data]);

  const switchEpisode = useCallback(
    (index: number) => {
      setEpisodeIndex(index);
      const href = currentRoad?.data[index];
      if (href) {
        resolveCurrentEpisode(href, index, roadIndex).catch(() => undefined);
      }
    },
    [currentRoad?.data, resolveCurrentEpisode, roadIndex],
  );

  const switchRoad = useCallback(
    async (index: number) => {
      setRoadIndex(index);
      setEpisodeIndex(0);
      const href = roads[index]?.data[0];
      if (href) {
        await resolveCurrentEpisode(href, 0, index);
      }
    },
    [resolveCurrentEpisode, roads],
  );

  return (
    <View style={styles.root}>
      <ScreenHeader
        title={title}
        subtitle={`${pluginName} · ${episodeName}`}
        showBack
        onBack={() => navigation.goBack()}
      />
      <VideoPlayer
        uri={videoUrl}
        headers={playbackHeaders}
        startPositionMs={playbackStartPositionMs}
        resolving={resolving}
        error={resolveError}
        onRetry={() =>
          resolveCurrentEpisode(episodeHref, episodeIndex, roadIndex).catch(
            () => undefined,
          )
        }
        onProgressMs={progressMs => {
          const now = Date.now();
          if (now - lastProgressSaveRef.current < 5000) {
            return;
          }
          lastProgressSaveRef.current = now;
          updateProgress(pluginName, bangumi.id, progressMs);
        }}
        onError={setResolveError}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.nowPlaying}>
          <View style={styles.nowPlayingText}>
            <Text style={styles.eyebrow}>正在播放</Text>
            <Text style={styles.episodeTitle} numberOfLines={2}>
              {episodeName}
            </Text>
          </View>
          <View style={styles.sourceBadge}>
            <Text style={styles.sourceBadgeText} numberOfLines={1}>
              {pluginName}
            </Text>
          </View>
        </View>

        {roads.length > 1 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>播放线路</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipList}
            >
              {roads.map((road, index) => (
                <Pressable
                  key={`${road.name}-${index}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: index === roadIndex }}
                  style={[
                    styles.chip,
                    index === roadIndex && styles.chipActive,
                  ]}
                  onPress={() => switchRoad(index).catch(() => undefined)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      index === roadIndex && styles.chipTextActive,
                    ]}
                  >
                    {road.name}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>选集 · {episodes.length} 集</Text>
          <FlatList
            data={episodes}
            numColumns={4}
            scrollEnabled={false}
            keyExtractor={(href, index) => `${href}-${index}`}
            renderItem={({ index }) => {
              const active = index === episodeIndex;
              const label = currentRoad?.identifier[index] ?? `${index + 1}`;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`播放${label}`}
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.episodeCell,
                    active && styles.episodeCellActive,
                  ]}
                  onPress={() => switchEpisode(index)}
                >
                  <Text
                    style={[
                      styles.episodeText,
                      active && styles.episodeTextActive,
                    ]}
                    numberOfLines={2}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            }}
          />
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
    padding: 16,
    paddingBottom: 40,
  },
  nowPlaying: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingBottom: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  nowPlayingText: { flex: 1 },
  eyebrow: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  episodeTitle: {
    marginTop: 4,
    color: colors.text,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
  },
  sourceBadge: {
    maxWidth: 120,
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: colors.surfaceMuted,
  },
  sourceBadgeText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  section: {
    marginTop: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 8,
    color: colors.text,
  },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  chipList: { gap: 8 },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    fontSize: 13,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#fff',
  },
  episodeCell: {
    flex: 1,
    margin: 4,
    minHeight: 44,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: 4,
  },
  episodeCellActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  episodeText: {
    fontSize: 12,
    textAlign: 'center',
    color: colors.text,
  },
  episodeTextActive: {
    color: '#fff',
    fontWeight: '700',
  },
});
