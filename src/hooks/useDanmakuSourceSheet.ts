import { useEffect, useRef, useState } from 'react';
import {
  danmakuEpisodes,
  searchDanmakuSources,
  type DanmakuAnime,
  type DanmakuEpisode,
  type DanmakuInteger,
} from '@/services/danmaku';
import { storage } from '@/services/storage';
import { log } from '@/services/logger';
import { showSourceMessage } from '@/services/source-toast';
import { useSettingsStore } from '@/stores/settings-store';
import { sourceTrim } from '@/utils/source-string';
import { sourcePluginNameKey as sourceLowercase } from '@/content/source-plugin-lowercase';

/** State and controller boundaries from _DanmakuSourceSheetState. The player
 * owns loadEpisode even if the sheet closes; mounted-only enable/toast stay here. */
export function useDanmakuSourceSheet({
  bangumiId,
  initialKeyword,
  loadEpisode,
  onApplied,
  onClose,
}: {
  bangumiId: number;
  initialKeyword: string;
  loadEpisode: (id: DanmakuInteger) => Promise<boolean>;
  onApplied: (enabled: boolean) => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState<'search' | 'anime' | 'episode'>('search');
  const [keyword, setKeyword] = useState(initialKeyword);
  const historyKey = `danmakuSearchHistory_${bangumiId}`;
  const [recent, setRecent] = useState<string[]>(() => {
    const raw = storage.getString(historyKey);
    return raw ? JSON.parse(raw) : [];
  });
  const [animes, setAnimes] = useState<DanmakuAnime[]>([]);
  const [episodes, setEpisodes] = useState<DanmakuEpisode[]>([]);
  const [animeTitle, setAnimeTitle] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, updateFilter] = useState('');
  const [jump, updateJump] = useState('');
  const [segmentStart, setSegmentStart] = useState<number | null>(null);
  const [scrollRequest, setScrollRequest] = useState<{
    id: number;
    offset: number;
    animated: boolean;
  } | null>(null);
  const scrollId = useRef(0),
    mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const search = async (text = keyword) => {
    const value = sourceTrim(text);
    if (!value) {
      setError('请输入番剧名称');
      return;
    }
    setLoading(true);
    setError(null);
    setStep('anime');
    setAnimes([]);
    if (!useSettingsStore.getState().settings.privateMode) {
      const next = [...recent];
      const oldIndex = next.indexOf(value);
      if (oldIndex >= 0) next.splice(oldIndex, 1);
      next.unshift(value);
      if (next.length > 5) next.pop();
      setRecent(next);
      try {
        storage.set(historyKey, JSON.stringify(next));
      } catch (e) {
        log(`Danmaku search history failed to save: ${String(e)}`, 'warning');
      }
    }
    try {
      const result = await searchDanmakuSources(value);
      if (!mounted.current) return;
      setLoading(false);
      setAnimes(result.animes);
      setHasMore(result.hasMore);
      if (!result.animes.length) setError('未找到番剧');
    } catch (e) {
      log(`Danmaku source search failed: ${String(e)}`, 'warning');
      if (!mounted.current) return;
      setLoading(false);
      setError('搜索失败');
    }
  };
  const selectAnime = async (anime: DanmakuAnime) => {
    setLoading(true);
    setError(null);
    setAnimeTitle(anime.animeTitle);
    setStep('episode');
    setEpisodes([]);
    updateFilter('');
    updateJump('');
    setSegmentStart(null);
    try {
      const result = await danmakuEpisodes(anime.animeId);
      if (!mounted.current) return;
      setLoading(false);
      setEpisodes(result);
      if (!result.length) setError('暂无分集');
    } catch (e) {
      log(`Danmaku episode list failed to load: ${String(e)}`, 'warning');
      if (!mounted.current) return;
      setLoading(false);
      setError('分集加载失败');
    }
  };
  const selectEpisode = async (episode: DanmakuEpisode) => {
    setLoading(true);
    try {
      const hasDanmakus = await loadEpisode(episode.episodeId);
      if (!mounted.current) return;
      onApplied(hasDanmakus);
      onClose();
      showSourceMessage(hasDanmakus ? '已切换弹幕源' : '暂无弹幕');
    } catch {
      if (!mounted.current) return;
      setLoading(false);
      showSourceMessage('弹幕源切换失败');
    }
  };
  const lowerFilter = sourceLowercase(filter);
  const visibleEpisodes = episodes.filter((episode, index) => {
    const number = index + 1;
    if (
      lowerFilter &&
      !sourceLowercase(episode.episodeTitle).includes(lowerFilter) &&
      !String(number).includes(lowerFilter)
    )
      return false;
    return (
      segmentStart === null ||
      (number >= segmentStart && number < segmentStart + 100)
    );
  });
  return {
    step,
    keyword,
    setKeyword,
    recent,
    animes,
    episodes,
    animeTitle,
    hasMore,
    loading,
    error,
    filter,
    jump,
    segmentStart,
    visibleEpisodes,
    scrollRequest,
    showTools: episodes.length > 25,
    showSegments: episodes.length > 100,
    search,
    selectAnime,
    selectEpisode,
    searchRecent: (value: string) => {
      setKeyword(value);
      return search(value);
    },
    goBack: () => {
      setError(null);
      setStep(step === 'episode' ? 'anime' : 'search');
    },
    setFilter: (value: string) => {
      updateFilter(value);
      if (value) setSegmentStart(null);
    },
    setJump: (value: string) => updateJump(value.replace(/[^0-9]/g, '')),
    selectSegment: (value: number | null) => {
      setSegmentStart(value);
      updateFilter('');
      setScrollRequest({ id: ++scrollId.current, offset: 0, animated: false });
    },
    jumpToEpisode: () => {
      const number = Number(sourceTrim(jump));
      if (!Number.isInteger(number) || number < 1 || number > episodes.length) {
        showSourceMessage(`集号范围：1–${episodes.length}`);
        return;
      }
      updateFilter('');
      setSegmentStart(Math.floor((number - 1) / 100) * 100 + 1);
      updateJump('');
      setScrollRequest({
        id: ++scrollId.current,
        offset: ((number - 1) % 100) * 64,
        animated: true,
      });
    },
  };
}
