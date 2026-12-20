import { useEffect, useRef, useLayoutEffect, useState, useMemo } from 'react';
import { FlatList, ScrollView, View, useWindowDimensions } from 'react-native';
import Motion, { FadeIn, FadeOut, Easing } from 'react-native-reanimated';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import {
  sourceCommentEpisodeType,
  type SourceCommentEpisode,
} from '@/services/source-episode-comments';
import { useThemeColors } from '@/theme/colors';
import { SourceRouteBottomSheet } from './SourceRouteBottomSheet';
import {
  useSourceDialogAction,
  useSourceDialogRoute,
} from './SourceDialogRouteContext';
import { SourceConnectedButtons } from './SourceConnectedButtons';
import { EpisodeOption } from './EpisodeOption';
import { FlutterLoadingIndicator } from './FlutterLoadingIndicator';
import { FlutterText } from './FlutterText';
import { SourceIconButton } from './SourceIconButton';
import { SourceState } from './SourceState';

type Entry = { info: SourceCommentEpisode; ordinal: number };
type Filter = 'all' | number;

export function SourceEpisodeCommentsPicker({
  loadEpisodes,
  selected,
  onSelect,
  onClose,
}: {
  loadEpisodes: () => Promise<SourceCommentEpisode[]>;
  selected: number | string;
  onSelect: (index: number) => void;
  onClose: () => void;
}) {
  const colors = useThemeColors();
  const route = useSourceDialogRoute();
  const id = route?.id;
  const dismiss = useSourceDialogAction(onClose);
  const choose = useSourceDialogAction(onSelect);
  useLayoutEffect(
    () =>
      id === undefined ? undefined : sourceDialogRoutes.setClose(id, dismiss),
    [id, dismiss],
  );
  const [episodes, setEpisodes] = useState<SourceCommentEpisode[]>();
  const pending = useRef<Promise<SourceCommentEpisode[]> | null>(null);
  useEffect(() => {
    let live = true;
    pending.current ??= loadEpisodes();
    pending.current.then(
      list => {
        if (live) setEpisodes(list);
      },
      () => {
        if (live) setEpisodes([]);
      },
    );
    return () => {
      live = false;
    };
  }, [loadEpisodes]);
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const [filter, setFilter] = useState<Filter>('all');
  const switched = useRef(false);
  const reduced = useReducedMotion();
  const segments = useMemo(
    () => [
      { value: 'all' as const, label: '全部' },
      ...Array.from(new Set(episodes?.map(ep => ep.type)), type => ({
        value: type,
        label: ['正片', 'SP', 'OP', 'ED'][type] ?? '其他',
      })),
    ],
    [episodes],
  );
  const items = useMemo(
    () =>
      episodes?.flatMap((info, i) =>
        filter === 'all' || info.type === filter
          ? [{ info, ordinal: i + 1 }]
          : [],
      ) ?? [],
    [filter, episodes],
  );
  const expanded =
    segments.length <= 4 &&
    width >= segments.length * 76 * Math.max(1, fontScale);
  const buttons = (
    <SourceConnectedButtons<Filter> nativePaint
      segments={segments}
      selected={filter}
      expanded={expanded}
      onSelected={type => {
        if (type === filter) return;
        switched.current = true;
        setFilter(type);
      }}
    />
  );
  const transition = reduced
    ? {}
    : {
        entering: FadeIn.duration(220).easing(Easing.bezier(0.215, 0.61, 0.355, 1)),
        // AnimatedSwitcher runs easeInCubic backwards on the outgoing child.
        exiting: FadeOut.duration(220).easing(Easing.bezier(0.325, 0.81, 0.45, 0.945)),
      };
  return (
    <SourceRouteBottomSheet expanded heightFactor={0.78} onClose={dismiss}>
      <View style={{ paddingHorizontal: 24, paddingBottom: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <FlutterText nativePaint
            variant="titleLarge"
            accessibilityRole="header"
            style={{ flex: 1, fontWeight: '700', color: colors.text }}
          >
            选择讨论分集
          </FlutterText>
          <SourceIconButton label="关闭" icon="close" onPress={dismiss} />
        </View>
        {episodes?.length ? (
          <FlutterText nativePaint
            variant="bodyMedium"
            style={{ marginTop: 4, color: colors.textSecondary }}
          >{`共 ${episodes.length} 集`}</FlutterText>
        ) : null}
      </View>
      {episodes?.length ? (
        <Motion.View key="content" {...transition} style={{ flex: 1 }}>
          {segments.length > 2 ? (
            <View
              style={{ marginHorizontal: 24, marginBottom: 16 }}
              onLayout={e => setWidth(e.nativeEvent.layout.width)}
            >
              {expanded ? (
                buttons
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {buttons}
                </ScrollView>
              )}
            </View>
          ) : null}
          <Motion.View
            key={filter}
            {...(switched.current
              ? transition
              : { exiting: transition.exiting })}
            style={{ flex: 1 }}
          >
            <DiscussionList
              items={items}
              selected={selected}
              reveal={!switched.current}
              choose={choose}
            />
          </Motion.View>
        </Motion.View>
      ) : (
        <Motion.View
          key={episodes ? 'empty' : 'loading'}
          {...transition}
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
        >
          {episodes ? (
            <SourceState
              compact
              icon="videoLibraryOutline"
              title="未找到分集列表"
            />
          ) : (
            <FlutterLoadingIndicator
              size={40}
              accessibilityLabel="正在加载分集列表"
            />
          )}
        </Motion.View>
      )}
    </SourceRouteBottomSheet>
  );
}

function DiscussionList({
  items,
  selected,
  reveal,
  choose,
}: {
  items: Entry[];
  selected: number | string;
  reveal: boolean;
  choose: (value: number) => void;
}) {
  const list = useRef<FlatList<Entry>>(null);
  const target = useRef(
    reveal ? items.findIndex(entry => entry.ordinal === selected) : -1,
  );
  const viewport = useRef(0);
  const awaitingLayout = useRef(true);
  const retry = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attempts = useRef(0);
  const mounted = useRef(false);
  const cancelRetry = () => {
    if (retry.current !== null) clearTimeout(retry.current);
    retry.current = null;
  };
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      cancelRetry();
    };
  }, []);
  const locate = () => {
    if (!mounted.current || target.current <= 0) return;
    awaitingLayout.current = viewport.current <= 0;
    if (awaitingLayout.current) return;
    list.current?.scrollToIndex({
      index: target.current,
      animated: false,
      viewOffset: viewport.current / 4,
    });
  };
  return (
    <FlatList
      ref={list}
      testID="episode-picker-list"
      data={items}
      extraData={selected}
      keyExtractor={entry => String(entry.ordinal)}
      contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}
      onLayout={e => {
        viewport.current = e.nativeEvent.layout.height;
        if (awaitingLayout.current) locate();
      }}
      onScrollBeginDrag={() => {
        target.current = -1;
        cancelRetry();
      }}
      onScrollToIndexFailed={({ averageItemLength, index }) => {
        if (!mounted.current || index !== target.current || retry.current !== null ||
          attempts.current++ >= 5) return;
        list.current?.scrollToOffset({
          offset: Math.max(0, averageItemLength * index - viewport.current / 4),
          animated: false,
        });
        retry.current = setTimeout(() => {
          retry.current = null;
          locate();
        }, 80);
      }}
      renderItem={({ item: { info, ordinal }, index }) => {
        const number = info.episode || ordinal;
        const badge = `${sourceCommentEpisodeType(info.type)} ${number}`.trim();
        const original = info.name.trim();
        const name = info.nameCn.trim() || original || `第 ${number} 集`;
        return (
          <EpisodeOption nativePaint
            testID={`episode-picker-row-${info.id}`}
            badge={badge}
            name={name}
            subtitle={original === name ? undefined : original}
            label={`${badge}，${name}`}
            index={index}
            last={index === items.length - 1}
            selected={ordinal === selected}
            onPress={() => { if (mounted.current) choose(ordinal); }}
          />
        );
      }}
    />
  );
}
