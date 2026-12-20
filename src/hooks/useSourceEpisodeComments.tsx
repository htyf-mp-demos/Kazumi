import type { DiscussionPosition } from './useDiscussionPosition';
import { useEffect, useRef, useState } from 'react';
import { SourceEpisodeCommentsPicker } from '@/components/SourceEpisodeCommentsPicker';
import { useSourceDialogTasks } from '@/hooks/useSourceDialogTasks';
import {
  sourceCommentEpisode,
  sourceCommentEpisodes,
  sourceEpisodeDiscussion,
  type SourceCommentEpisode,
} from '@/services/source-episode-comments';
import type { JsonObject } from '@/services/content-api';
import { sourceListSort } from '@/utils/source-list-sort';

/** Discussion requests have a separate owner from video resolution. Replacing
 * playback selection cancels its choice/loading task and invalidates late reads;
 * refreshing keeps current discussions on failure. Selection never seeks video.
 * Once visited, this owner remains mounted when the episodes tab covers it. */
export function useSourceEpisodeComments({
  subject,
  episode,
  selection,
  enabled,
}: {
  subject: number;
  episode: number | string;
  selection: string;
  enabled: boolean;
}) {
  const dialogs = useSourceDialogTasks<void>(undefined);
  const [state, setState] = useState({
    position: {} as DiscussionPosition,
    selected: episode,
    commentsEpisode: episode,
    comments: [] as JsonObject[],
    info: undefined as SourceCommentEpisode | undefined,
    loading: false,
    error: false,
    ascending: false,
  });
  const latest = useRef(state);
  latest.current = state;
  const alive = useRef(true),
    version = useRef(0),
    visited = useRef(false),
    remembered = useRef(new Map<number | string, SourceCommentEpisode>()),
    previous = useRef({ subject, episode, selection });
  const update = (action: (value: typeof state) => typeof state) => {
    setState(value => {
      const next = action(value);
      latest.current = next;
      return next;
    });
  };
  async function refresh(selected = latest.current.selected) {
    const request = ++version.current;
    update(old => ({ ...old, loading: true, error: false }));
    try {
      const info = await sourceCommentEpisode(subject, selected);
      if (!alive.current || request !== version.current) return;
      const comments = await sourceEpisodeDiscussion(info.id);
      if (!alive.current || request !== version.current) return;
      sourceListSort(comments, (a, b) =>
        latest.current.ascending
          ? Number(a.createdAt ?? 0) - Number(b.createdAt ?? 0)
          : Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0),
      );
      if (info.id) remembered.current.set(selected, { ...info });
      update(old => ({
        ...old,
        position: {},
        commentsEpisode: selected,
        comments,
        info,
        loading: false,
        error: false,
      }));
    } catch {
      if (alive.current && request === version.current)
        update(old => ({ ...old, loading: false, error: true }));
    }
  }
  useEffect(() => {
    const requests = version;
    alive.current = true;
    return () => {
      alive.current = false;
      visited.current = false;
      requests.current++;
    };
  }, []);
  useEffect(() => {
    const old = previous.current;
    const changed =
      old.subject !== subject ||
      old.episode !== episode ||
      old.selection !== selection;
    previous.current = { subject, episode, selection };
    const firstVisit = enabled && !visited.current;
    if (enabled) visited.current = true;
    if (!changed && !firstVisit) return;
    dialogs.cancel();
    version.current++;
    if (old.subject !== subject) remembered.current.clear();
    const cached =
      old.subject === subject && latest.current.commentsEpisode === episode;
    const loading =
      visited.current && (!cached || latest.current.comments.length === 0);
    update(value => ({
      ...value,
      position: {},
      selected: episode,
      error: false,
      loading,
      ...(cached
        ? {}
        : { commentsEpisode: episode, comments: [], info: undefined }),
    }));
    if (loading) void refresh(episode);
    // This effect follows Source widget/selection changes, not each request or
    // tab visit. The stable task facade owns disposal independently.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject, episode, selection, enabled, dialogs]);
  const select = async () => {
    if (dialogs.isRunning) return;
    await dialogs.run(
      async task => {
        const selected = await task.show<number>({
          animationStyle: {
            forwardMs: 250,
            reverseMs: 200,
            zeroWhenReduced: true,
            nativeExit: false,
          },
          builder: handle => (
            <SourceEpisodeCommentsPicker
              loadEpisodes={async () => {
                const list = await sourceCommentEpisodes(subject);
                if (alive.current && previous.current.subject === subject) {
                  list.forEach((info, index) =>
                    remembered.current.set(index + 1, { ...info }),
                  );
                }
                return list;
              }}
              selected={latest.current.selected}
              onSelect={value => handle.dismiss(value)}
              onClose={() => handle.dismiss()}
            />
          ),
        });
        if (selected === latest.current.selected) return;
        update(old => ({ ...old, selected, position: {} }));
        void refresh(selected);
      },
      { errorMessage: '分集列表加载失败，请稍后重试' },
    );
  };
  const toggleSort = () =>
    update(old => {
      const ascending = !old.ascending,
        comments = old.comments.slice();
      sourceListSort(comments, (a, b) =>
        ascending
          ? Number(a.createdAt ?? 0) - Number(b.createdAt ?? 0)
          : Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0),
      );
      return { ...old, comments, ascending, position: {} };
    });
  const [expanded, setExpanded] = useState(new Set<JsonObject>());
  const matches = state.commentsEpisode === state.selected;
  return {
    ...state,
    expanded,
    setExpanded,
    comments: matches ? state.comments : [],
    episodeInfo:
      matches && state.info?.id
        ? state.info
        : remembered.current.get(state.selected),
    refresh: () => refresh(),
    select,
    toggleSort,
  };
}
