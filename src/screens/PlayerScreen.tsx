import { episodeUrlKey } from '@/utils/episode-url-key';
import { openSourceExternalPlayback } from '@/services/source-external-native';
import { SourceSyncplayUiController } from '@/services/source-syncplay-ui-controller';
import { SourceResolverConsole } from '@/utils/source-player-details';
import { sourcePlayerRouteCurrent } from '@/utils/source-player-route';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { showSourceMessage } from '@/services/source-toast';
import { runSourceRemoteMenuAction } from '@/utils/source-player-menu';
import { sourceTimedShutdown } from '@/services/source-timed-shutdown';
import { historyKind } from '@/utils/history';
import { prepareOfflinePlaybackUri } from '@/services/offline-hls';
import { lockPlayerLandscape, restorePlayerPortrait, unlockPlayerOrientations } from '@/services/player-orientation';
import { pickTextDocument } from '@/services/document-picker';
import {
  sourceResumeMs,
  sourceSavedProgressMs,
} from '@/services/playback-policy';
import { useThemeColors } from '@/theme/colors';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  AppState,
  Platform,
  BackHandler,
  View,
  StatusBar,
  useWindowDimensions,
} from 'react-native';
import {
  useNavigation,
  useRoute,
  useIsFocused,
  type NavigationAction,
  type RouteProp,
} from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import {
  SelectedTrackType,
  SelectedVideoTrackType,
  type OnLoadData,
} from 'react-native-video';
import * as FS from '@dr.pogodin/react-native-fs';
import { DOMParser } from '@xmldom/xmldom';
import { useCollector } from '@/collector';
import { getRandomUserAgent } from '@/collector/http/headers';
import { currentDownloadRule, downloadRuleHeaders } from '@/services/download-rule-policy';
import { VideoPlayer, type PlayerHandle } from '@/components/VideoPlayer';
import { SourceSheetPager } from '@/components/SourceSheetPager';
import { PlayerContentTabs, PlayerEpisodes } from '@/components/PlayerEpisodes';
import {
  SourceVideoPageLayout,
  type SourceVideoPageLayoutHandle,
} from '@/components/SourceVideoPageLayout';
import { useCollectStore } from '@/stores/collect-store';
import { CollectType } from '@/types/bangumi';
import { AppSheet } from '@/components/AppSheet';
import { Action, Body, Choices, Field, Section, Toggle } from '@/components/Ui';
import { SourceEpisodeComments } from '@/components/SourceEpisodeComments';
import { useSourceEpisodeComments } from '@/hooks/useSourceEpisodeComments';
import { useSourceDanmakuData } from '@/hooks/useSourceDanmakuData';
import {
  sourceDanmakuEpisodeNumber,
  encodeDanmakuCache,
  readDanmakuCache,
} from '@/utils/source-danmaku';
import { useTask } from '@/hooks/useTask';
import type { RootStackParamList } from '@/navigation/types';
import { useHistoryStore } from '@/stores/history-store';
import { syncSourceWebdavHistory } from '@/services/webdav';
import { useSettingsStore } from '@/stores/settings-store';
import { storage } from '@/services/storage';
import { log } from '@/services/logger';
import {
  enqueueDownload,
  enqueueEpisodeDownload,
  useDownloadStore,
  downloadedEpisodeDirectory,
  updateCachedDanmakus,
} from '@/services/download-manager';
import { DownloadEpisodeSheet } from '@/components/DownloadEpisodeSheet';
import { showDanmakuSourceSheet } from '@/components/DanmakuSourceSheet';

import { castToDevice } from '@/services/cast';
import {
  fetchDanmaku,
  matchDanmaku,
  parseDanmaku,
  type DanmakuEntry,
  type DanmakuInteger,
} from '@/services/danmaku';
import { changeSourceCollect } from '@/services/source-collect-actions';
import { useCollectDeleteChoice } from '@/components/CollectDeleteWarning';
import { colors } from '@/theme/colors';
import { getDisplayName } from '@/types/bangumi';
/** 源 VideoPage 的选集/评论与播放面板；解析、续播、字幕、下载共用当前剧集身份。 */
export function PlayerScreen() {
  const focused = useIsFocused();
  useThemeColors();
  const nav = useNavigation<StackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'Player'>>();
  const { params } = route;
  const { bangumi, rule, pluginName, roads } = params;
  const { getRuleEngine } = useCollector();
  const playerEngine = useRef<ReturnType<typeof getRuleEngine> | null>(null);
  const getPlayerEngine = useCallback(
    () => (playerEngine.current ??= getRuleEngine()),
    [getRuleEngine],
  );
  const settings = useSettingsStore(s => s.settings);
  const downloads = useDownloadStore(state => state.tasks);
  const [roadIndex, setRoadIndex] = useState(params.roadIndex);
  const [episodeIndex, setEpisodeIndex] = useState(params.episodeIndex);
  const [downloadRoad, setDownloadRoad] = useState<number | null>(null);
  const retainedDownloadRoad = useRef(params.roadIndex);
  if (downloadRoad !== null) retainedDownloadRoad.current = downloadRoad;

  const [syncplay, setSyncplay] = useState(
    () => new SourceSyncplayUiController(),
  );
  useEffect(() => {
    // Effect replay gets a new owner; never reactivate a disposed socket owner.
    if (syncplay.isDisposed) setSyncplay(new SourceSyncplayUiController());
    return () => {
      void syncplay.dispose().catch(error => log(String(error), 'error'));
    };
  }, [syncplay]);
  const resolverConsole = useRef(new SourceResolverConsole()).current;
  const [playback, setPlayback] = useState<{
    uri: string;
    session: number;
    headers: Record<string, string>;
    start: number;
    format?: 'hls';
  }>({ uri: '', session: 0, headers: {}, start: 0 });
  const { uri, session: playbackSession, headers, start, format } = playback;
  const [resolving, setResolving] = useState(false);
  const [error, setError] = useState('');
  const [fullscreen, setFullscreen] = useState(false);
  const fullscreenCurrent = useRef(false);
  const portraitExit = useRef<{ backAction?: NavigationAction } | null>(null);
  const [isPip, setIsPip] = useState(false);
  const window = useWindowDimensions();
  const retainedStatusBarHidden = useRef(false);
  const hideStatusBar =
    focused &&
    (isPip
      ? retainedStatusBarHidden.current
      : fullscreen || window.width > window.height);
  useLayoutEffect(() => {
    if (!focused) retainedStatusBarHidden.current = false;
    else if (!isPip)
      retainedStatusBarHidden.current =
        fullscreen || window.width > window.height;
  }, [focused, fullscreen, isPip, window.width, window.height]);
  const fullscreenSync = useRef({
    enabled: settings.webDavEnable && settings.webDavEnableHistory,
    previous: false,
  });
  useEffect(() => {
    const state = fullscreenSync.current;
    if (state.previous === fullscreen) return;
    state.previous = fullscreen;
    if (state.enabled)
      void syncSourceWebdavHistory().catch(error =>
        log(`WebDav: auto history sync failed: ${String(error)}`, 'warning'),
      );
  }, [fullscreen]);
  const [tools, setTools] = useState(false);
  const [toolsView, setToolsView] = useState<'all' | 'cast'>('all');
  const castDismissal = useRef<(() => void) | null>(null);
  const closeTools = () => {
    setTools(false);
    const complete = castDismissal.current;
    castDismissal.current = null;
    complete?.();
  };
  const [tab, setTab] = useState('episodes');
  const [visitedDiscussions, setVisitedDiscussions] = useState(false);
  const [rate, setRate] = useState(settings.defaultPlaySpeed);
  const [quality, setQuality] = useState(-1);
  const [tracks, setTracks] = useState<OnLoadData | null>(null);
  const [audio, setAudio] = useState(-1);
  const [subtitle, setSubtitle] = useState(-1);
  const videoTrack = useMemo(
    () => ({
      type: quality < 0 ? SelectedVideoTrackType.AUTO : SelectedVideoTrackType.INDEX,
      value: quality < 0 ? undefined : quality,
    }),
    [quality],
  );
  const audioTrack = useMemo(
    () => ({
      type: audio < 0 ? SelectedTrackType.SYSTEM : SelectedTrackType.INDEX,
      value: audio < 0 ? undefined : audio,
    }),
    [audio],
  );
  const textTrack = useMemo(
    () => ({
      type: subtitle === -2 ? SelectedTrackType.DISABLED :
        subtitle < 0 ? SelectedTrackType.SYSTEM : SelectedTrackType.INDEX,
      value: subtitle < 0 ? undefined : subtitle,
    }),
    [subtitle],
  );
  const [playing, setPlaying] = useState(false);
  const collectType = useCollectStore(
    state =>
      state.items.find(item => item.bangumi.id === bangumi.id)?.type ??
      CollectType.none,
  );
  const {
    entries: danmaku,
    clear: clearDanmaku,
    append: appendDanmaku,
    replace: replaceDanmaku,
  } = useSourceDanmakuData();
  const danDanBangumiId = useRef<DanmakuInteger>(0);
  const [danmakuEnabled, setDanmakuEnabled] = useState(
    settings.danmakuEnabledByDefault,
  );
  const [canvasClearGeneration, setCanvasClearGeneration] = useState(0);
  const danmakuGeneration = useRef(0);
  const [danmakuLoadingOwner, setDanmakuLoadingOwner] = useState<number | null>(null);
  const automaticDanmaku = useRef<{
    session: number;
    generation: number;
    index: number;
    episodeNumber: DanmakuInteger;
    local: boolean;
    url: string;
    started: boolean;
  } | null>(null);
  const { chooseDelete, dialog: collectWarning } = useCollectDeleteChoice();
  const [castUrl, setCastUrl] = useState('');
  const castMedia = useRef<{ uri: string; title: string; blocked?: string } | null>(null);
  const timerMinutes = useSyncExternalStore(
    sourceTimedShutdown.subscribe,
    () => sourceTimedShutdown.getSnapshot().minutes,
  );
  const player = useRef<PlayerHandle>(null);
  const session = useRef(0);
  const playerMounted = useRef(true);
  // The timer belongs to the page and can outlive an individual player surface.
  const isTimerOwnerCurrent = useCallback(() => playerMounted.current, []);
  const pauseForTimedShutdown = useCallback(() => {
    if (playerMounted.current) player.current?.pause();
  }, []);
  const setTimerMinutes = (minutes: number) => {
    if (minutes > 0) sourceTimedShutdown.start(minutes, pauseForTimedShutdown);
    else sourceTimedShutdown.cancel();
  };
  const offlinePreparation = useRef<AbortController | null>(null);
  const active = useRef({
    episodeIndex:
      params.offlineEpisodeIndex ??
      params.historyEpisodeIndex ??
      params.episodeIndex,
    roadIndex: params.roadIndex,
    href: params.episodeHref,
    progress: 0,
    duration: 0,
    ready: false,
    entryKind: historyKind({ episodeHref: params.episodeHref }),
  });

  const task = useTask();
  const layoutRef = useRef<SourceVideoPageLayoutHandle>(null);
  const pageDisableAnimations = useRef(
    settings.playerDisableAnimations,
  ).current;
  const [revealSignal, setRevealSignal] = useState(0);
  const currentRoad = roads[roadIndex];
  const href = currentRoad?.data[episodeIndex] ?? params.episodeHref;
  const episodeName =
    currentRoad?.identifier[episodeIndex] ?? `第 ${episodeIndex + 1} 集`;
  const logicalIndex =
    params.offlineEpisodeIndices?.[episodeIndex] ??
    params.offlineEpisodeIndex ??
    params.historyEpisodeIndex ??
    episodeIndex;
  const dmKey = `kazumi-danmaku-subject:${bangumi.id}:${logicalIndex}`;
  const danmakuEpisodeNumber = sourceDanmakuEpisodeNumber(
    episodeName,
    logicalIndex + 1,
    uri.startsWith('file://') ||
      params.offlineEpisodeIndex !== undefined ||
      params.offlineEpisodeIndices !== undefined
      ? logicalIndex + 1
      : undefined,
  );
  const discussions = useSourceEpisodeComments({
    subject: bangumi.id,
    episode: danmakuEpisodeNumber,
    selection: `${roadIndex}:${episodeIndex}:${href}`,
    enabled: visitedDiscussions,
  });
  const flush = useCallback(() => {
    const a = active.current;
    if (a.ready && !useSettingsStore.getState().settings.privateMode) {
      try {
        useHistoryStore
          .getState()
          .updateProgress(
            pluginName,
            bangumi.id,
            a.progress,
            a.entryKind,
            a.duration,
          );
      } catch (e) {
        // Progress persistence is independent of playback and navigation.
        log(`播放历史更新失败：${String(e)}`, 'warning');
      }
    }
  }, [bangumi.id, pluginName]);
  const resolve = useCallback(
    async (nextHref: string, ei: number, ri: number, direct?: string) => {
      flush();
      const onResolverLog = resolverConsole.begin();
      const current = ++session.current;
      getPlayerEngine().cancelResolve();
      const generation = ++danmakuGeneration.current;
      automaticDanmaku.current = null;
      setDanmakuLoadingOwner(null);
      // Retire the old URI in the same update as the new owner. A native
      // player must never observe the old media under a new session identity.
      setPlayback(previous => ({ ...previous, session: current, uri: '' }));
      offlinePreparation.current?.abort();
      const preparation = new AbortController();
      offlinePreparation.current = preparation;
      active.current.ready = false;
      setResolving(true);
      setError('');
      setTracks(null);
      setAudio(-1);
      setSubtitle(-1);
      clearDanmaku();
      setDanmakuEnabled(
        useSettingsStore.getState().settings.danmakuEnabledByDefault,
      );
      try {
        // Script episode identifiers are opaque, even if they happen to look
        // like a file URI. Offline routes carry explicit cached-file metadata.
        const local = nextHref.startsWith('file://') && (
          !rule.scriptSource ||
          params.offlineEpisodeIndex !== undefined ||
          params.offlineEpisodeIndices !== undefined ||
          Boolean(direct?.startsWith('file://'))
        );
        const resolved =
          direct || local
            ? { url: direct || nextHref, headers: {} }
            : await getPlayerEngine().resolveVideo(rule, nextHref, {
                timeoutMs: 45000,
                ...(rule.scriptSource ? {
                  scriptSelection: { roads, roadIndex: ri, episodeIndex: ei },
                  signal: preparation.signal,
                } : {}),
                onLog: line => {
                  if (playerMounted.current && current === session.current)
                    onResolverLog(line);
                },
              });
        const result = local
          ? {
              ...resolved,
              url: await prepareOfflinePlaybackUri(
                resolved.url,
                preparation.signal,
              ),
            }
          : resolved;
        if (current !== session.current) {
          return;
        }
        const index =
          params.offlineEpisodeIndices?.[ei] ??
          params.offlineEpisodeIndex ??
          params.historyEpisodeIndex ??
          ei;
        const history = useHistoryStore
          .getState()
          .items.find(
            x =>
              x.bangumi.id === bangumi.id &&
              x.pluginName === pluginName &&
              historyKind(x) === (local ? 'offline' : 'online'),
          );
        const progress =
          settings.playResume && history
            ? (history.progresses?.[index] ??
              (history.episodeIndex === index ? history.progressMs : 0))
            : 0;
        const restored = sourceResumeMs(
          sourceSavedProgressMs(progress, history?.durations?.[index] ?? 0),
        );
        // Script playback returns validated, candidate-specific media headers.
        // Keep them after the resolver's cross-origin filtering; unlike Source
        // XML rules, they are part of the script's playback result contract.
        const playbackHeaders: Record<string, string> =
          !local && rule.scriptSource ? { ...result.headers } : {};
        if (!local) {
          const hasHeader = (name: string) =>
            Object.keys(playbackHeaders).some(key => key.toLowerCase() === name);
          // XML rules retain the Source UA/Referer behavior. Script values win
          // case-insensitively, with the same defaults when they are absent.
          if (!hasHeader('user-agent'))
            playbackHeaders['user-agent'] = rule.userAgent || getRandomUserAgent();
          if (rule.referer && !hasHeader('referer'))
            playbackHeaders.referer = rule.referer;
        }
        const castEpisodeTitle = roads[ri]?.identifier[ei]?.trim() || `第 ${index + 1} 集`;
        const seriesTitle = getDisplayName(bangumi);
        castMedia.current = {
          uri: result.url,
          title: seriesTitle ? `${seriesTitle} · ${castEpisodeTitle}` : castEpisodeTitle,
          blocked: local ? '暂不支持离线视频' : rule.referer ? '暂不支持该规则' : undefined,
        };
        // Publish the URI only after all native source fields are prepared.
        setPlayback({
          session: current,
          uri: result.url,
          headers: playbackHeaders,
          start: restored,
          format: !local && 'format' in result && result.format === 'hls' ? 'hls' : undefined,
        });
        active.current = {
          episodeIndex: index,
          roadIndex: ri,
          href: nextHref,
          progress,
          duration: 0,
          ready: true,
          entryKind: local ? 'offline' : 'online',
        };
        if (!settings.privateMode) {
          try {
            useHistoryStore.getState().upsert({
              bangumi,
              sourceTitle: params.sourceTitle,
              sourceUrl: params.sourceUrl,
              entryKind: local ? 'offline' : 'online',
              pluginName,
              episodeIndex: index,
              roadIndex: local ? (params.offlineEpisodeRoads?.[ei] ?? ri) : ri,
              episodeName: roads[ri]?.identifier[ei] ?? `第 ${index + 1} 集`,
              episodeHref: nextHref,
              sourceEpisodePageUrl: local
                ? (params.offlineEpisodePageUrls?.[ei] ?? '')
                : nextHref,
              progressMs: progress,
              roads,
              offlineEpisodeIndex: params.offlineEpisodeIndex,
              videoUrl: local ? result.url : undefined,
            });
          } catch (e) {
            // A successful media resolution must not become a playback error
            // merely because its history entry could not be persisted.
            log(`播放历史保存失败：${String(e)}`, 'warning');
          }
        }
        // Source starts this only after native player initialization. Matching
        // is independent of parsing/playback and has its own cancellation owner.
        automaticDanmaku.current = {
          session: current,
          generation,
          index,
          episodeNumber: sourceDanmakuEpisodeNumber(
            roads[ri]?.identifier[ei] ?? `第 ${index + 1} 集`,
            index + 1,
            local ? index + 1 : undefined,
          ),
          local,
          url: result.url,
          started: false,
        };
      } catch (e) {
        if (current === session.current) {
          setError(String(e));
          log(`播放解析失败：${String(e)}`, 'error');
        }
      } finally {
        if (current === session.current) {
          setResolving(false);
        }
      }
    },
    [
      flush,
      clearDanmaku,
      getPlayerEngine,
      resolverConsole,
      rule,
      params.offlineEpisodeIndex,
      params.offlineEpisodeIndices,
      params.offlineEpisodePageUrls,
      params.offlineEpisodeRoads,
      params.sourceUrl,
      params.sourceTitle,
      params.historyEpisodeIndex,
      bangumi,
      pluginName,
      settings.playResume,
      settings.privateMode,
      roads,
    ],
  );
  const startAutomaticDanmaku = () => {
    const job = automaticDanmaku.current;
    if (
      !job ||
      job.started ||
      job.session !== session.current ||
      job.generation !== danmakuGeneration.current
    )
      return;
    job.started = true;
    setDanmakuLoadingOwner(job.generation);
    clearDanmaku();
    const current = () =>
      job.session === session.current &&
      job.generation === danmakuGeneration.current;
    void (async () => {
      let mappedId = danDanBangumiId.current;
      try {
        let entries: DanmakuEntry[] = [];
        const onMapped = (id: DanmakuInteger) => {
          mappedId = id;
        };
        let directory: string | undefined;
        if (job.local) {
          directory = downloadedEpisodeDirectory(
            bangumi.id,
            pluginName,
            job.index,
          );
          let cached: ReturnType<typeof readDanmakuCache> = null;
          try {
            if (directory !== undefined)
              cached = readDanmakuCache(
                await FS.readFile(`${directory}/danmaku.json`, 'utf8'),
              );
          } catch {
            /* Missing Source cache falls back online. */
          }
          if (!cached?.entries.length) {
            try {
              const previous = storage.getString(
                `kazumi-danmaku-subject:${bangumi.id}:${job.index}`,
              );
              if (previous) cached = readDanmakuCache(previous);
            } catch (e) {
              // This auxiliary cache is optional; online matching still works.
              log(`弹幕缓存读取失败：${String(e)}`, 'warning');
            }
          }
          entries = cached?.entries ?? [];
          if (!entries.length) {
            entries = await matchDanmaku(
              bangumi.id,
              job.episodeNumber,
              onMapped,
            );
            if (entries.length) {
              // Source writes the raw fetched batch before controller dedup.
              // Persistence belongs to the live download, not this UI session.
              void updateCachedDanmakus(
                bangumi.id,
                pluginName,
                job.index,
                entries,
                mappedId,
              ).catch(e => log(`弹幕缓存写入失败：${String(e)}`, 'warning'));
            }
          }
        } else
          entries = await matchDanmaku(bangumi.id, job.episodeNumber, onMapped);
        if (!current()) return;
        danDanBangumiId.current = mappedId;
        if (entries.length) appendDanmaku(entries);
        else clearDanmaku();
        setDanmakuEnabled(
          entries.length > 0 &&
            useSettingsStore.getState().settings.danmakuEnabledByDefault,
        );
        try {
          storage.set(
            `kazumi-danmaku-subject:${bangumi.id}:${job.index}`,
            encodeDanmakuCache(entries, mappedId),
          );
        } catch (e) {
          // Already-applied danmaku remains usable even if caching fails.
          log(`弹幕缓存写入失败：${String(e)}`, 'warning');
        }
      } catch (e) {
        log(`弹幕匹配失败：${String(e)}`, 'error');
        if (current()) {
          danDanBangumiId.current = mappedId;
          clearDanmaku();
          setDanmakuEnabled(false);
          showSourceMessage('弹幕加载失败，可手动检索');
        }
      } finally {
        if (playerMounted.current)
          setDanmakuLoadingOwner(owner => owner === job.generation ? null : owner);
      }
    })();
  };
  const openDanmakuSource = () => {
    void showDanmakuSourceSheet({
      bangumiId: bangumi.id,
      initialKeyword: params.sourceTitle || getDisplayName(bangumi),
      loadEpisode: async id => {
        if (!playerMounted.current) throw new Error('播放页面已关闭');
        const generation = ++danmakuGeneration.current;
        automaticDanmaku.current = null;
        setDanmakuLoadingOwner(generation);
        clearDanmaku();
        try {
          const entries = await fetchDanmaku(id);
          // The Source sheet holds the route's persistent player controller,
          // including when that controller changes episode during this request.
          if (!playerMounted.current) throw new Error('播放页面已关闭');
          appendDanmaku(entries);
          return entries.length > 0;
        } finally {
          if (playerMounted.current)
            setDanmakuLoadingOwner(owner => owner === generation ? null : owner);
        }
      },
      onApplied: enabled => {
        if (playerMounted.current) setDanmakuEnabled(enabled);
      },
    });
  };
  const toggleDanmaku = () => {
    setCanvasClearGeneration(value => value + 1);
    if (danmakuEnabled) {
      setDanmakuEnabled(false);
      useSettingsStore.getState().set('danmakuEnabledByDefault', false);
    } else if (!danmaku.length) openDanmakuSource();
    else {
      setDanmakuEnabled(true);
      useSettingsStore.getState().set('danmakuEnabledByDefault', true);
    }
  };
  useEffect(() => {
    playerMounted.current = true;
    void resolve(
      params.episodeHref,
      params.episodeIndex,
      params.roadIndex,
      params.videoUrl,
    );
    const sessionCounter = session;
    return () => {
      playerMounted.current = false;
      sourceTimedShutdown.cancel();
      castDismissal.current?.();
      castDismissal.current = null;
      sessionCounter.current++;
      offlinePreparation.current?.abort();
      flush();
      playerEngine.current?.cancelResolve();
    };
    // 页面首次入场才解析；切集事件自行解析，设置变化不会重复开始播放。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const dispatchPlayerBack = useCallback((action: NavigationAction) => {
    if (!playerMounted.current || !nav.isFocused()) return;
    // A retained player card can receive an old press while it is exiting.
    // Scope the pop to its own route so a delayed action cannot pop the drawer.
    nav.dispatch({ ...action, source: route.key, target: nav.getState().key });
  }, [nav, route.key]);
  const exitFullscreen = useCallback(() => {
    fullscreenCurrent.current = false;
    setFullscreen(false);
    const exit: { backAction?: NavigationAction } = {};
    portraitExit.current = exit;
    void restorePlayerPortrait()
      .catch(error => log(String(error), 'error'))
      .then(() => {
        if (portraitExit.current !== exit) return;
        portraitExit.current = null;
        if (exit.backAction) dispatchPlayerBack(exit.backAction);
      });
  }, [dispatchPlayerBack]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        flush();
      }
    });
    const remove = nav.addListener('beforeRemove', event => {
      const action = event.data.action.type;
      if (fullscreenCurrent.current && (action === 'GO_BACK' || action === 'POP')) {
        event.preventDefault();
        exitFullscreen();
        return;
      }
      if (portraitExit.current && (action === 'GO_BACK' || action === 'POP')) {
        // The drawer's underlying scene must stay covered while iOS relays out.
        event.preventDefault();
        portraitExit.current.backAction ??= event.data.action;
      }
      flush();
    });
    return () => {
      sub.remove();
      remove();
    };
  }, [exitFullscreen, flush, nav]);
  useEffect(() => {
    if (!fullscreen) {
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!fullscreenCurrent.current) return false;
      exitFullscreen();
      return true;
    });
    return () => sub.remove();
  }, [fullscreen, exitFullscreen]);
  useEffect(
    () => () => {
      // An explicit exit owns the portrait lock until the device is upright.
      // Releasing it on unmount can rotate the underlying source sheet back.
      if (fullscreenCurrent.current)
        void unlockPlayerOrientations().catch(() => undefined);
    },
    [],
  );
  const switchEpisode = (index: number, ri = roadIndex) => {
    if (!roads[ri]?.data[index]) {
      return;
    }
    setEpisodeIndex(index);
    setRoadIndex(ri);
    void resolve(roads[ri].data[index], index, ri);
  };
  const onAutoNext = () => {
    if (currentRoad?.data[episodeIndex + 1]) switchEpisode(episodeIndex + 1);
  };
  const content = (width: number, onClose?: () => void) => (
    <SourceSheetPager
      labels={['选集', '评论']}
      active
      initialIndex={tab === 'comments' ? 1 : 0}
      width={width}
      disableAnimations={pageDisableAnimations}
      onSwipeStart={() => setVisitedDiscussions(true)}
      onPageChanged={index => {
        if (index === 1) setVisitedDiscussions(true);
        setTab(index === 0 ? 'episodes' : 'comments');
      }}
      renderHeader={(selected, select) => (
        <PlayerContentTabs
          width={width}
          selected={selected}
          onClose={onClose}
          onChange={index => {
            select(index);
            if (index === 0) setRevealSignal(v => v + 1);
          }}
        />
      )}
    >
      {page => page === 0 ? (
        <PlayerEpisodes
          title={params.sourceTitle || getDisplayName(bangumi)}
          roads={roads}
          selectedRoad={roadIndex}
          selectedEpisode={episodeIndex}
          playing={playing}
          revealSignal={revealSignal}
          disableAnimations={pageDisableAnimations}
          offline={href.startsWith('file://')}
          onSelect={(index, ri) => {
            if (index === episodeIndex && ri === roadIndex) return;
            layoutRef.current?.closeSidePanel();
            switchEpisode(index, ri);
          }}
          onDownload={setDownloadRoad}
          downloads={Object.fromEntries(
            downloads
              .filter(
                task =>
                  task.bangumi.id === bangumi.id &&
                  task.pluginName === pluginName,
              )
              .flatMap(task => {
                const url =
                  task.episodePageUrl ||
                  roads[task.roadIndex ?? 0]?.data[task.episodeIndex];
                return url ? [[episodeUrlKey(url), task]] : [];
              }),
          )}
        />
      ) : visitedDiscussions ? (
          <SourceEpisodeComments
            state={discussions}
            onImage={(imageUrls, initialIndex) =>
              nav.push('ImagePreview', { imageUrls, initialIndex })
            }
          />
      ) : null}
    </SourceSheetPager>
  );
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: fullscreen ? '#000' : colors.background,
      }}
    >
      {collectWarning}
      {hideStatusBar ? (
        <StatusBar hidden barStyle="light-content" />
      ) : null}
      <SourceVideoPageLayout
        ref={layoutRef}
        fullscreen={fullscreen}
        isPip={isPip}
        disableAnimations={pageDisableAnimations}
        retainPortraitTabs={tab === 'comments'}
        tabs={content}
        onOpened={() => setRevealSignal(v => v + 1)}
        renderPlayer={({ fillsWindow, hasSidePanel, playerOrigin, playerWidth }) => (
          <VideoPlayer
            fillsWindow={fillsWindow}
            playerOrigin={playerOrigin}
            playerWidth={playerWidth}
            isPageCurrent={() =>
              sourcePlayerRouteCurrent(
                nav.getState(),
                route.key,
                sourceDialogRoutes.getSnapshot(),
              )
            }
            isPip={isPip}
            onPictureInPictureChange={setIsPip}
            disableAnimations={pageDisableAnimations}
            onToggleSidePanel={
              hasSidePanel
                ? () => layoutRef.current?.toggleSidePanel()
                : undefined
            }
            ref={player}
            onTimerExpired={pauseForTimedShutdown}
            isTimerOwnerCurrent={isTimerOwnerCurrent}
            title={` ${params.sourceTitle || getDisplayName(bangumi)} [${episodeName}]`}
            onPlayingChange={setPlaying}
            onBack={() => {
              if (!playerMounted.current || !nav.isFocused()) return;
              if (fullscreenCurrent.current) exitFullscreen();
              else dispatchPlayerBack({ type: 'GO_BACK' });
            }}
            onNext={() => {
              if (currentRoad?.data[episodeIndex + 1])
                switchEpisode(episodeIndex + 1);
            }}
            onToggleDanmaku={toggleDanmaku}
            collectType={collectType}
            onCollect={value => {
              if (
                useCollectStore.getState().getCollectType(bangumi.id) === value
              )
                return;
              void changeSourceCollect(bangumi, value, {
                chooseDelete,
                toast: showSourceMessage,
              }).catch(() => showSourceMessage('修改收藏状态失败，请稍后重试'));
            }}
            uri={uri}
            sourceFormat={format}
            playbackSession={playbackSession}
            canvasClearGeneration={canvasClearGeneration}
            isPlaybackSessionCurrent={() => session.current === playbackSession}
            headers={headers}
            startPositionMs={start}
            resolving={resolving}
            resolverConsole={resolverConsole}
            syncplay={syncplay}
            error={error}
            onRetry={() =>
              void resolve(
                href,
                episodeIndex,
                roadIndex,
                uri.startsWith('file://') ? uri : undefined,
              )
            }
            rate={rate}
            videoTrack={videoTrack}
            audioTrack={audioTrack}
            textTrack={textTrack}
            onLoad={data => {
              startAutomaticDanmaku();
              setTracks(data);
              active.current.duration = data.duration * 1000;
            }}
            onProgressMs={ms => {
              if (!active.current.ready) {
                return;
              }
              active.current.progress = ms;
            }}
            canRecordHistory={() =>
              Boolean(pluginName) && logicalIndex >= 0 && active.current.ready
            }
            onHistoryTick={(ms, durationMs) => {
              active.current.progress = ms;
              active.current.duration = durationMs;
              flush();
            }}
            hasNext={Boolean(currentRoad?.data[episodeIndex + 1])}
            nextEpisodeTitle={
              currentRoad?.data[episodeIndex + 1]
                ? currentRoad.identifier[episodeIndex + 1] ||
                  `第${episodeIndex + 2}集`
                : undefined
            }
            onAutoNext={onAutoNext}
            onError={setError}
            fullscreen={fullscreen}
            onFullscreen={() => {
              if (portraitExit.current) return;
              if (fullscreenCurrent.current) {
                exitFullscreen();
              } else {
                fullscreenCurrent.current = true;
                setFullscreen(true);
                void lockPlayerLandscape()
                  .catch(e => log(String(e), 'error'));
              }
            }}
            onTools={() => {
              setToolsView('all');
              setTools(true);
            }}
            onRateChange={setRate}
            onMoreAction={action => {
              if (action === 'super') {
                const { showSuperResolutionDialog } =
                  require('@/components/SuperResolutionDialog') as typeof import('@/components/SuperResolutionDialog');
                const ownSession = session.current;
                void showSuperResolutionDialog(
                  () => session.current === ownSession,
                  () => playerMounted.current,
                ).catch(error => log(String(error), 'error'));
                return;
              }
              if (action === 'external') {
                void openSourceExternalPlayback(
                  uri,
                  active.current.entryKind === 'offline' ? '' : rule.referer,
                ).catch(error => log(String(error), 'error'));
                return;
              }
              if (action === 'sync') {
                const { showSourceSyncplaySheet } =
                  require('@/components/SourceSyncplaySheet') as typeof import('@/components/SourceSyncplaySheet');
                void showSourceSyncplaySheet(
                  syncplay,
                  () => playerMounted.current,
                ).catch(error => log(String(error), 'error'));
                return;
              }
              if (action === 'source') {
                openDanmakuSource();
                return;
              }
              if (action === 'cast') {
                const media = castMedia.current;
                if (!media || media.uri !== uri) return;
                if (media.blocked) {
                  showSourceMessage(media.blocked);
                  return;
                }
                const ownSession = session.current;
                void runSourceRemoteMenuAction({
                  playing,
                  pause: () => player.current?.pause(),
                  resume: () => player.current?.resume(),
                  isCurrent: () =>
                    playerMounted.current && session.current === ownSession,
                  show: () =>
                    new Promise<void>(resolve => {
                      castDismissal.current?.();
                      castDismissal.current = resolve;
                      setToolsView('cast');
                      setTools(true);
                    }),
                }).catch(e => log(String(e), 'error'));
              } else {
                setToolsView('all');
                setTools(true);
              }
            }}
            danmaku={danmaku}
            danmakuEnabled={danmakuEnabled}
            danmakuLoading={danmakuLoadingOwner !== null}
            onItemInitialized={setDanmakuEnabled}
          />
        )}
      />
      <DownloadEpisodeSheet
        visible={downloadRoad !== null}
        road={roads[retainedDownloadRoad.current]}
        roadIndex={retainedDownloadRoad.current}
        bangumiId={bangumi.id}
        pluginName={pluginName}
        playingEpisode={episodeIndex}
        playingRoad={roadIndex}
        onClose={() => setDownloadRoad(null)}
        onStart={indices => {
          const targetRoad = roads[downloadRoad ?? roadIndex];
          const scriptPlayFlags: string[] = [];
          if (rule.scriptSource) {
            for (const road of roads) {
              if (typeof road.playFlag !== 'string') {
                showSourceMessage('脚本线路信息不完整，请重新选择播放源');
                return;
              }
              scriptPlayFlags.push(road.playFlag);
            }
          }
          for (const index of indices)
            enqueueEpisodeDownload({
              bangumi,
              pluginName,
              adBlocker: rule.adBlocker,
              roadIndex: downloadRoad ?? roadIndex,
              episodeIndex: index,
              episodeName: targetRoad.identifier[index] ?? `第${index + 1}集`,
              episodePageUrl: targetRoad.data[index],
              ...(rule.scriptSource ? { scriptPlayFlags } : {}),
              danmakuKey: `kazumi-danmaku-subject:${bangumi.id}:${index}`,
            });
          showSourceMessage(
            `已添加 ${indices.length} 集到下载队列，可在下载管理中查看`,
          );
        }}
      />

      <AppSheet
        visible={tools}
        title={toolsView === 'all' ? '播放设置' : '远程投屏'}
        onClose={closeTools}
      >
        {toolsView === 'all' ? (
          <>
            <Section title="播放">
              <Body>倍速</Body>
              <Choices
                value={rate}
                options={[0.5, 0.75, 1, 1.25, 1.5, 2, 3].map(v => ({
                  label: `${v}×`,
                  value: v,
                }))}
                onChange={setRate}
              />
              <Action
                label="画中画"
                disabled={!uri}
                onPress={() => {
                  player.current?.pictureInPicture();
                  setTools(false);
                }}
              />
              <Action
                label="下载当前集"
                disabled={!uri || uri.startsWith('file://')}
                onPress={() =>
                  void task.run(async () => {
                    const current = currentDownloadRule(pluginName);
                    if (current.configured && !current.rule)
                      throw Error(`找不到插件 ${pluginName}`);
                    const downloadRule = current.rule ?? rule;
                    enqueueDownload({
                      bangumi,
                      pluginName,
                      adBlocker: downloadRule.adBlocker,
                      roadIndex,
                      episodeIndex: logicalIndex,
                      episodeName,
                      episodePageUrl: href,
                      url: uri,
                      headers: downloadRuleHeaders(downloadRule),
                      danmakuKey: dmKey,
                    });
                    return '已加入下载队列，可在“我的 → 离线下载”查看';
                  })
                }
              />
              <Action
                label="下载管理"
                onPress={() => {
                  setTools(false);
                  nav.navigate('Downloads');
                }}
              />
            </Section>
            <Section title="音轨与字幕">
              {Platform.OS === 'android' && tracks?.videoTracks?.length ? (
                <>
                  <Body>画质</Body>
                  <Choices
                    value={quality}
                    options={[
                      { label: '自动', value: -1 },
                      ...tracks.videoTracks.map(t => ({
                        label: `${t.height ?? '?'}p${t.bitrate ? ` · ${Math.round(t.bitrate / 1000)} kbps` : ''}`,
                        value: t.index,
                      })),
                    ]}
                    onChange={setQuality}
                  />
                </>
              ) : null}
              <Body>音轨</Body>
              <Choices
                value={audio}
                options={[
                  { label: '自动', value: -1 },
                  ...(tracks?.audioTracks ?? []).map(t => ({
                    label: t.title || t.language || `音轨 ${t.index + 1}`,
                    value: t.index,
                  })),
                ]}
                onChange={setAudio}
              />
              <Body>字幕</Body>
              <Choices
                value={subtitle}
                options={[
                  { label: '自动', value: -1 },
                  { label: '关闭', value: -2 },
                  ...(tracks?.textTracks ?? []).map(t => ({
                    label: t.title || t.language || `字幕 ${t.index + 1}`,
                    value: t.index,
                  })),
                ]}
                onChange={setSubtitle}
              />
            </Section>
            <Section title="定时关闭">
              <Choices
                value={timerMinutes}
                options={[0, 15, 30, 60, 90, 120].map(n => ({
                  label: n ? `${n} 分钟` : '关闭',
                  value: n,
                }))}
                onChange={setTimerMinutes}
              />
              <Body>
                {timerMinutes
                  ? `将在 ${timerMinutes} 分钟后暂停播放`
                  : '到时自动暂停，不关闭宿主应用。'}
              </Body>
            </Section>
            <Section title="弹幕">
              <Toggle
                label="显示弹幕"
                value={danmakuEnabled}
                onChange={toggleDanmaku}
              />
              <Body>已载入 {danmaku.length} 条</Body>
              {!settings.dandanAppId || !settings.dandanAppKey ? (
                <Action
                  label="配置弹幕服务凭据"
                  onPress={() => {
                    setTools(false);
                    nav.navigate('SettingsDetail', {
                      category: 'danmaku-credentials',
                    });
                  }}
                />
              ) : null}
              <Action
                label="自动匹配当前集"
                busy={task.busy}
                onPress={() =>
                  void task.run(async () => {
                    const entries = await matchDanmaku(
                      bangumi.id,
                      danmakuEpisodeNumber,
                      id => {
                        danDanBangumiId.current = id;
                      },
                    );
                    replaceDanmaku(entries);
                    setDanmakuEnabled(true);
                    storage.set(
                      dmKey,
                      encodeDanmakuCache(entries, danDanBangumiId.current),
                    );
                    return `载入 ${entries.length} 条弹幕`;
                  })
                }
              />
              <Action
                label="选择弹幕源"
                onPress={() => {
                  setTools(false);
                  openDanmakuSource();
                }}
              />
              <Action
                label="导入本地 JSON / XML 弹幕"
                busy={task.busy}
                onPress={() =>
                  void task.run(async () => {
                    const raw = await pickTextDocument('danmaku');
                    if (raw === null) return '已取消导入';
                    let data: unknown;
                    if (raw.trimStart().startsWith('<')) {
                      const doc = new DOMParser().parseFromString(
                        raw,
                        'text/xml',
                      );
                      data = {
                        comments: Array.from(doc.getElementsByTagName('d')).map(
                          d => ({ m: d.textContent, p: d.getAttribute('p') }),
                        ),
                      };
                    } else {
                      data = JSON.parse(raw);
                    }
                    const entries = parseDanmaku(data);
                    replaceDanmaku(entries);
                    setDanmakuEnabled(true);
                    storage.set(
                      dmKey,
                      encodeDanmakuCache(entries, danDanBangumiId.current),
                    );
                    return `导入 ${entries.length} 条弹幕`;
                  })
                }
              />
              <Action
                label="弹幕设置"
                onPress={() => {
                  setTools(false);
                  player.current?.openDanmakuSettings?.();
                }}
              />
            </Section>
          </>
        ) : null}
        {toolsView === 'all' || toolsView === 'cast' ? (
          <Section title="远程投屏">
            <Field
              label="DLNA 设备描述地址"
              value={castUrl}
              onChange={setCastUrl}
              placeholder="http://192.168.1.10:端口/description.xml"
            />
            <Action
              label="投屏到此设备"
              disabled={!uri || !castUrl}
              busy={task.busy}
              onPress={() =>
                void task.run(
                  async () => {
                    const media = castMedia.current;
                    if (!media || media.uri !== uri) throw new Error('未找到视频地址');
                    if (media.blocked) throw new Error(media.blocked);
                    return `设备已接受播放请求：${await castToDevice(castUrl, media.uri, media.title)}`;
                  },
                )
              }
            />
            <Body>
              设备与手机需要处于同一网络。当前需填写设备地址；自动发现仍需宿主支持。需要专用请求头的视频可能不被电视支持。
            </Body>
          </Section>
        ) : null}
        {task.error || task.message ? (
          <Section title={task.error ? '操作失败' : '操作结果'}>
            <Body>{task.error || task.message}</Body>
          </Section>
        ) : null}
      </AppSheet>
    </View>
  );
}
