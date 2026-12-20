import { episodeUrlKey } from '@/utils/episode-url-key';
import {
  episodeRanges,
  episodeGrid,
  typicalEpisodeUnits,
} from '@/utils/episode-ranges';
import { EpisodeRangeStrip } from './EpisodeRangeStrip';
import { EpisodeTile } from './EpisodeTile';
import { SourceIconButton } from './SourceIconButton';
import { SourceConnectedButtons } from './SourceConnectedButtons';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SourceState } from '@/components/SourceState';
import { FlutterText } from '@/components/FlutterText';
import { EpisodeRoadPicker, EpisodeRoadSelector } from './EpisodeRoadPicker';
import { useSourceDialogTasks } from '@/hooks/useSourceDialogTasks';
import type { Road } from '@/collector/models/road';
import type { DownloadTask } from '@/services/download-manager';
import { colors, useThemeColors } from '@/theme/colors';

export function PlayerContentTabs({
  selected,
  onChange,
  width,
  onClose,
}: {
  selected: number;
  onChange: (index: number) => void;
  width: number;
  onClose?: () => void;
}) {
  const palette = useThemeColors();
  const gutter = width > 760 ? (width - 728) / 2 : 16;
  return (
    <View
      accessibilityRole="tablist"
      style={{
        backgroundColor: palette.background,
        paddingTop: 12,
        paddingBottom: 8,
        paddingStart: gutter,
        paddingEnd: onClose ? 12 : gutter,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
      }}
    >
      <View style={{ flex: 1 }}>
        <SourceConnectedButtons nativePaint
          segments={[
            { value: 0, label: '选集' },
            { value: 1, label: '评论' },
          ]}
          selected={selected}
          onSelected={onChange}
        />
      </View>
      {onClose ? (
        <SourceIconButton
          tonal
          icon="close"
          iconSize={20}
          label="关闭面板"
          onPress={onClose}
        />
      ) : null}
    </View>
  );
}

/** Source EpisodeSelectionPanel: browsing another road never interrupts playback. */
export function PlayerEpisodes({
  title,
  roads,
  selectedRoad,
  selectedEpisode,
  offline,
  onSelect,
  onDownload,
  downloads = {},
  revealSignal,
  disableAnimations,
}: {
  title: string;
  roads: Road[];
  selectedRoad: number;
  selectedEpisode: number;
  playing: boolean;
  offline: boolean;
  onSelect: (episode: number, road: number) => void;
  onDownload: (road: number) => void;
  downloads?: Record<string, DownloadTask>;
  /** Page requests original post-layout reveal on open/tab/episode changes. */
  revealSignal?: number;
  disableAnimations?: boolean;
}) {
  useThemeColors();
  const selectedCount = roads[selectedRoad]?.data.length ?? 0;
  const canLocate = selectedEpisode >= 0 && selectedEpisode < selectedCount;
  const playingRange = canLocate
    ? episodeRanges(selectedCount).indexOf(selectedEpisode)
    : 0;
  const clampedRoad = Math.max(0, Math.min(selectedRoad, roads.length - 1));
  const [visibleRoad, setVisibleRoad] = useState(clampedRoad),
    [range, setRange] = useState(playingRange);
  const dialogs = useSourceDialogTasks({
    roads,
    visibleRoad,
    selectedRoad,
    playingRange,
  });
  const scroll = useRef<ScrollView>(null),
    headerHeight = useRef(0),
    viewport = useRef({ offset: 0, height: 0 }),
    rowPositions = useRef(new Map<string, { y: number; height: number }>()),
    pendingReveal = useRef<string | null>(null);
  const { fontScale, width } = useWindowDimensions(),
    safe = useSafeAreaInsets();
  const road = roads[visibleRoad],
    count = road?.data.length ?? 0;
  const [panelWidth, setPanelWidth] = useState<number>();
  const [userGrid, setUserGrid] = useState<boolean>();
  const available = panelWidth ?? width;
  const gutter = available > 760 ? (available - 728) / 2 : 16;
  const contentWidth = Math.max(0, available - 2 * gutter);
  const units = typicalEpisodeUnits(count, road?.identifier ?? []);
  const grid =
    (userGrid ?? units <= 10.5)
      ? episodeGrid(contentWidth, fontScale, units)
      : undefined;
  const ranges = episodeRanges(count);
  const selectedRange = ranges.clamp(range);
  const { start, end } = ranges.bounds(selectedRange);
  const previous = useRef({ selectedRoad, selectedEpisode });
  useEffect(() => {
    const old = previous.current;
    previous.current = { selectedRoad, selectedEpisode };
    if (
      visibleRoad >= roads.length ||
      (visibleRoad === old.selectedRoad &&
        (old.selectedRoad !== selectedRoad ||
          old.selectedEpisode !== selectedEpisode))
    ) {
      setVisibleRoad(clampedRoad);
      setRange(playingRange);
    } else if (range !== selectedRange) {
      setRange(selectedRange);
    }
  }, [
    visibleRoad,
    roads.length,
    clampedRoad,
    selectedRoad,
    selectedEpisode,
    playingRange,
    range,
    selectedRange,
  ]);
  const toolbarHeight = Math.max(56, 20 * fontScale + 36);
  const stripHeight = Math.max(36, 16 * fontScale + 20);
  const [overlaps, setOverlaps] = useState(false);
  const updateOverlap = () => {
    const next = viewport.current.offset > headerHeight.current;
    if (next !== overlaps) setOverlaps(next);
  };
  const pinnedHeight = toolbarHeight + (ranges.length ? stripHeight + 10 : 0);
  const scrollToEpisode = ({ y, height }: { y: number; height: number }) => {
    const top = headerHeight.current + y - viewport.current.offset;
    if (top >= 0 && top + pinnedHeight + height <= viewport.current.height)
      return;
    scroll.current?.scrollTo({
      y: Math.max(0, headerHeight.current + y - 8),
      animated: false,
    });
  };
  const reveal = () => {
    if (!canLocate) return;
    const key = `${selectedRoad}:${selectedEpisode}`;
    if (
      visibleRoad === selectedRoad &&
      selectedRange === playingRange &&
      rowPositions.current.has(key)
    ) {
      scrollToEpisode(rowPositions.current.get(key)!);
    } else {
      pendingReveal.current = key;
      setVisibleRoad(selectedRoad);
      setRange(playingRange);
    }
  };
  const showRoads = () => {
    if (dialogs.isRunning || roads.length <= 1) return;
    void dialogs.run(async task => {
      const index = await task.show<number>({
        animationStyle: {
          forwardMs: 250,
          reverseMs: 200,
          zeroWhenReduced: true,
          nativeExit: false,
        },
        builder: handle => (
          <EpisodeRoadPicker
            roads={roads}
            visibleRoad={visibleRoad}
            onSelect={value => handle.dismiss(value)}
            onClose={() => handle.dismiss()}
          />
        ),
      });
      task.withContext(current => {
        if (
          current.visibleRoad === index ||
          current.roads[index] !== roads[index]
        )
          return;
        rowPositions.current.clear();
        setVisibleRoad(index);
        setRange(index === current.selectedRoad ? current.playingRange : 0);
        pendingReveal.current = null;
        scroll.current?.scrollTo({ y: 0, animated: false });
      });
    });
  };
  const latestReveal = useRef(reveal);
  latestReveal.current = reveal;
  useEffect(() => {
    if (revealSignal === undefined) return;
    const id = requestAnimationFrame(() => latestReveal.current());
    return () => cancelAnimationFrame(id);
  }, [revealSignal, selectedRoad, selectedEpisode]);
  return (
    <>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        ref={scroll}
        testID="episode-panel-scroll"
        stickyHeaderIndices={[1]}
        onLayout={e => {
          viewport.current.height = e.nativeEvent.layout.height;
          setPanelWidth(e.nativeEvent.layout.width);
        }}
        onScroll={e => {
          viewport.current.offset = e.nativeEvent.contentOffset.y;
          updateOverlap();
        }}
        scrollEventThrottle={16}
        style={{ backgroundColor: colors.background }}
      >
        <View
          onLayout={event => {
            headerHeight.current = event.nativeEvent.layout.height;
            updateOverlap();
          }}
          style={{
            paddingHorizontal: gutter,
            paddingTop: 10,
            paddingBottom: 4,
            gap: 12,
          }}
        >
          <FlutterText showWhileMeasuring
            accessibilityRole="header"
            variant="titleLarge"
            numberOfLines={2}
            style={{ color: colors.text, fontWeight: '700' }}
          >
            {title.trim() || '剧集列表'}
          </FlutterText>
          {roads.length > 1 ? (
            <EpisodeRoadSelector
              roads={roads}
              visibleRoad={visibleRoad}
              onPress={showRoads}
            />
          ) : null}
        </View>
        <View
          style={{
            height: pinnedHeight,
            backgroundColor: colors.background,
          }}
        >
          {overlaps ? (
            <View
              testID="episode-toolbar-divider"
              pointerEvents="none"
              style={{
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                height: 1,
                backgroundColor: colors.divider,
                opacity: 0.45,
              }}
            />
          ) : null}
          <View
            style={{
              flex: 1,
              paddingHorizontal: gutter,
              paddingVertical: 4,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <FlutterText showWhileMeasuring
              variant="labelLarge"
              numberOfLines={1}
              style={{
                color: colors.textSecondary,
                flex: 1,
                fontWeight: '600',
                fontVariant: ['tabular-nums'],
              }}
            >
              {fontScale > 1.3 || contentWidth < 324
                ? `${count} 集`
                : offline
                  ? `已缓存 · ${count} 集`
                  : `共 ${count} 集`}
            </FlutterText>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <SourceIconButton
                tonal
                iconSize={20}
                label="定位当前集"
                icon="myLocation"
                disabled={!canLocate}
                onPress={reveal}
              />
              {count > 0 ? (
                <SourceIconButton
                  tonal
                  iconSize={20}
                  label={grid ? '切换为列表视图' : '切换为网格视图'}
                  icon={grid ? 'viewListRounded' : 'gridViewRounded'}
                  onPress={() => {
                    rowPositions.current.clear();
                    setUserGrid(!grid);
                  }}
                />
              ) : null}
              {!offline && count > 0 ? (
                <SourceIconButton
                  tonal
                  iconSize={20}
                  label="缓存剧集"
                  icon="download"
                  onPress={() => onDownload(visibleRoad)}
                />
              ) : null}
            </View>
          </View>
          {ranges.length ? (
            <EpisodeRangeStrip
              gutter={gutter}
              count={count}
              height={stripHeight}
              selected={selectedRange}
              active={
                canLocate && visibleRoad === selectedRoad
                  ? playingRange
                  : undefined
              }
              reduced={disableAnimations}
              onSelect={index => {
                if (index === selectedRange) return;
                pendingReveal.current = null;
                rowPositions.current.clear();
                setRange(index);
                scroll.current?.scrollTo({ y: 0, animated: false });
              }}
            />
          ) : null}
        </View>
        {!count ? (
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <SourceState title="这条线路暂无剧集" icon="collectionOutline" />
          </View>
        ) : null}
        <View
          style={{
            paddingHorizontal: gutter,
            paddingBottom: 16 + safe.bottom,
            ...(grid
              ? ({ flexDirection: 'row', flexWrap: 'wrap', gap: 8 } as const)
              : {}),
          }}
        >
          {road?.data.slice(start, end).map((href, offset) => {
            const index = start + offset;
            return (
              <EpisodeTile
                grid={grid}
                disableAnimations={disableAnimations}
                key={`${visibleRoad}:${href}:${index}`}
                name={road.identifier[index]?.trim() || `第${index + 1}集`}
                selected={
                  visibleRoad === selectedRoad && index === selectedEpisode
                }
                ordinal={index + 1}
                offline={offline}
                download={downloads[episodeUrlKey(href)]}
                index={offset}
                last={index === end - 1}
                onPress={() => onSelect(index, visibleRoad)}
                onLayout={layout => {
                  const key = `${visibleRoad}:${index}`;
                  rowPositions.current.set(key, layout);
                  if (pendingReveal.current === key) {
                    pendingReveal.current = null;
                    scrollToEpisode(layout);
                  }
                }}
              />
            );
          })}
        </View>
      </ScrollView>
    </>
  );
}
