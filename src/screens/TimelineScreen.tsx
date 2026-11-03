import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, useWindowDimensions, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { FlutterText as Text } from '@/components/FlutterText';
import { FlutterLabel } from '@/components/FlutterLabel';
import { ScreenHeader } from '@/components/ScreenHeader';
import { AppIcon } from '@/components/AppIcon';
import { FlutterLoadingIndicator } from '@/components/FlutterLoadingIndicator';
import { SourceState } from '@/components/SourceState';
import { SourceStateAction } from '@/components/SourceStateAction';
import { TimelineCard } from '@/components/TimelineCard';
import { TimelineWeekPager } from '@/components/TimelineWeekPager';
import {
  TimelineNestedBody,
  TimelineNestedList,
  TimelineNestedState,
} from '@/components/TimelineNestedScroll';
import {
  TimelineOptionsSheet,
  TimelineSeasonSheet,
} from '@/components/TimelineSheets';
import {
  fetchTimelineSeason,
  type TimelineSeasonProgress,
} from '@/services/timeline-calendar';
import { measureFlutterTextWidth } from '@/services/flutter-font';
import { accelerationLabel } from '@/services/network-acceleration';
import { log } from '@/services/logger';
import { useSettingsStore } from '@/stores/settings-store';
import { useCollectStore } from '@/stores/collect-store';
import { CollectType, type BangumiItem } from '@/types/bangumi';
import {
  timelineCalendar,
  timelineMetrics,
  timelineSeason,
  timelineSeasonLabel,
  timelineSortLabels,
  sortTimelineCalendar,
  type TimelineSort,
} from '@/utils/timeline';
import { colors, useThemeColors } from '@/theme/colors';
import type { RootStackParamList } from '@/navigation/types';

/** Source TimelinePage/Controller: counted tabs, retained day pages, quarter
 * picker, responsive cards and persisted collection filters. All overlays stay
 * in the page tree. Wide outer-header collapse and elastic intermediate frames
 * remain open in the UI parity audit. Dimensions use measured page bounds. */
export function TimelineScreen() {
  useThemeColors();
  const nav = useNavigation<StackNavigationProp<RootStackParamList>>();
  const dimensions = useWindowDimensions();
  const [bounds, setBounds] = useState({
    width: dimensions.width,
    height: dimensions.height,
  });
  const settings = useSettingsStore(s => s.settings),
    set = useSettingsStore(s => s.set);
  const collections = useCollectStore(s => s.items);
  const initialDate = useRef(new Date()).current;
  const rating = useRef(settings.showRating).current;
  const [season, setSeason] = useState(timelineSeason(initialDate));
  const [calendar, setCalendar] = useState<BangumiItem[][]>([]);
  const [busy, setBusy] = useState(true),
    [failed, setFailed] = useState(false);
  const [sheet, setSheet] = useState<'season' | 'options' | null>(null);
  const [sort, setSort] = useState<TimelineSort>('popularity');
  const selectedSort = useRef<TimelineSort>('popularity');
  const loading = useRef(false),
    pendingCalendar = useRef<TimelineSeasonProgress | null>(null),
    generation = useRef(0),
    dayOffsets = useRef(Array<number>(7).fill(0));
  const metrics = timelineMetrics(
    bounds.width,
    bounds.height,
    dimensions.fontScale,
  );
  const label = timelineSeasonLabel(season);
  const filtered = useMemo(
    () => timelineCalendar(calendar, collections, settings, null),
    [calendar, collections, settings],
  );
  const watching = new Set(
    collections
      .filter(row => row.type === CollectType.watching)
      .map(row => row.bangumi.id),
  );
  const filters =
    Number(settings.timelineNotShowWatchedBangumis) +
    Number(settings.timelineNotShowAbandonedBangumis) +
    Number(settings.timelineOnlyShowWatchingBangumis);
  const currentDate = new Date(),
    isCurrent = season === timelineSeason(currentDate);
  const load = useCallback(async () => {
    // Source guards synchronously: two taps before React commits loading must
    // not start duplicate requests. Generation only discards obsolete results.
    if (loading.current) return;
    loading.current = true;
    const request = ++generation.current;
    setBusy(true);
    setFailed(false);
    setCalendar([]);
    pendingCalendar.current = null;
    try {
      const rows = await fetchTimelineSeason(season, new Date(), progress => {
        if (generation.current !== request) return;
        pendingCalendar.current = progress;
        setCalendar(progress.snapshot());
      });
      if (generation.current !== request) return;
      setCalendar(sortTimelineCalendar(rows, selectedSort.current));
      setFailed(
        season === timelineSeason(new Date())
          ? rows.length === 0
          : rows.every(day => day.length === 0),
      );
    } catch (error) {
      if (generation.current === request) {
        setFailed(true);
        log(`Timeline: loading season failed: ${String(error)}`, 'error');
      }
    } finally {
      loading.current = false;
      if (generation.current === request) {
        pendingCalendar.current = null;
        setBusy(false);
      }
    }
  }, [season]);
  useEffect(() => {
    void load();
    const counter = generation;
    return () => {
      counter.current++;
    };
  }, [load]);
  const picker = (inAppBar: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`切换放送季度，${label}`}
      accessibilityState={{ disabled: busy }}
      disabled={busy}
      onPress={() => setSheet('season')}
      style={({ pressed }) => ({
        minHeight: 44,
        paddingVertical: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: inAppBar ? 4 : 12,
        borderRadius: 20,
        backgroundColor: pressed ? colors.text + '14' : 'transparent',
      })}
    >
      {inAppBar ? (
        <FlutterLabel
          variant="titleMedium"
          numberOfLines={1}
          style={{ fontWeight: '700', color: colors.text }}
        >
          {label}
        </FlutterLabel>
      ) : (
        <Text
          variant={
            bounds.height < 500 || dimensions.fontScale * 16 > 24
              ? 'titleLarge'
              : 'headlineMedium'
          }
          style={{ fontWeight: '700', color: colors.text, flexShrink: 1 }}
        >
          {label}
        </Text>
      )}
      <View
        style={
          inAppBar
            ? {}
            : {
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: colors.secondaryContainer,
                alignItems: 'center',
                justifyContent: 'center',
              }
        }
      >
        <AppIcon
          name="expandMore"
          size={inAppBar ? 20 : 24}
          color={inAppBar ? colors.text : colors.onSecondaryContainer}
        />
      </View>
    </Pressable>
  );
  const compactOptions =
    bounds.width < dimensions.fontScale * 16 * 22 ||
    dimensions.fontScale * 14 > 28;
  const pickerWidth =
    (measureFlutterTextWidth(
      label,
      16 * dimensions.fontScale,
      700,
      0.15 * dimensions.fontScale,
    ) ?? label.length * 16 * dimensions.fontScale) + 24;
  const clearFilters = () => {
    set('timelineNotShowWatchedBangumis', false);
    set('timelineNotShowAbandonedBangumis', false);
    set('timelineOnlyShowWatchingBangumis', false);
  };
  return (
    <View
      style={{ flex: 1, backgroundColor: colors.background }}
      onLayout={event => {
        const { width, height } = event.nativeEvent.layout;
        setBounds(old =>
          old.width === width && old.height === height
            ? old
            : { width, height },
        );
      }}
      accessibilityElementsHidden={sheet !== null}
      importantForAccessibility={sheet ? 'no-hide-descendants' : 'auto'}
    >
      <ScreenHeader
        title={metrics.compact ? label : '时间表'}
        toolbarHeight={72}
        titleSize={metrics.compact ? 16 : 24}
        titleWeight="700"
        titleContent={metrics.compact ? picker(true) : undefined}
        centerTitleContent={metrics.compact}
        titleContentWidth={metrics.compact ? pickerWidth : undefined}
        titleContentHeight={
          metrics.compact
            ? Math.max(44, 20 * dimensions.fontScale + 16)
            : undefined
        }
        actionInset={12}
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="排序与筛选"
            accessibilityValue={{
              text: `${timelineSortLabels[sort]}，${filters ? `已启用 ${filters} 项筛选` : '未启用筛选'}`,
            }}
            onPress={() => setSheet('options')}
            style={({ pressed }) => ({
              minWidth: 48,
              minHeight: 48,
              paddingHorizontal: 16,
              paddingVertical: 12,
              borderRadius: pressed ? 16 : 28,
              backgroundColor: colors.secondaryContainer,
              flexDirection: 'row',
              gap: 8,
              alignItems: 'center',
              justifyContent: 'center',
            })}
          >
            <View>
              <AppIcon
                name="tune"
                size={20}
                color={colors.onSecondaryContainer}
              />
              {filters > 0 ? (
                <View
                  style={{
                    position: 'absolute',
                    right: -6,
                    top: -4,
                    minWidth: 16,
                    height: 16,
                    borderRadius: 8,
                    backgroundColor: colors.danger,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text
                    variant="labelSmall"
                    allowFontScaling={false}
                    style={{ color: colors.onError }}
                  >
                    {String(filters)}
                  </Text>
                </View>
              ) : null}
            </View>
            {!compactOptions ? (
              <FlutterLabel
                variant="labelLarge"
                numberOfLines={1}
                style={{ color: colors.onSecondaryContainer }}
              >
                {timelineSortLabels[sort]}
              </FlutterLabel>
            ) : null}
          </Pressable>
        }
      />
      <TimelineNestedBody
        enabled={!metrics.compact}
        weekHeight={metrics.weekHeight + 16}
        statePage={(busy && filtered.every(day => day.length === 0)) || failed}
        initialOffsets={dayOffsets.current}
        onOffsets={offsets => {
          dayOffsets.current = offsets;
        }}
        header={
          !metrics.compact ? (
            <View
              style={{
                marginHorizontal: metrics.inset,
                paddingTop: 8,
                paddingBottom: 20,
                alignItems: 'flex-start',
              }}
            >
              {picker(false)}
              {bounds.height >= 500 ? (
                <Text
                  variant="bodyMedium"
                  style={{ color: colors.textSecondary }}
                >
                  {busy
                    ? '正在加载放送时间表…'
                    : `${(season % 4) * 3 + 1} — ${(season % 4) * 3 + 3} 月 · 每周放送`}
                </Text>
              ) : null}
            </View>
          ) : null
        }
      >
        {onVisibleDaysChange => (
          <TimelineWeekPager
            width={bounds.width}
            height={bounds.height}
            fontScale={dimensions.fontScale}
            initialDay={(initialDate.getDay() + 6) % 7}
            today={isCurrent ? (currentDate.getDay() + 6) % 7 : null}
            counts={filtered.map(day => day.length)}
            loading={busy || failed}
            onVisibleDaysChange={onVisibleDaysChange}
            stateContent={
              busy && filtered.every(day => day.length === 0) ? (
                <TimelineNestedState loading>
                  <View
                    style={{
                      flex: 1,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <FlutterLoadingIndicator />
                  </View>
                </TimelineNestedState>
              ) : failed ? (
                <TimelineNestedState>
                  <SourceState
                    title="暂时无法加载番剧"
                    icon="cloudOff"
                    error
                    message={`请检查网络连接，或调整加速设置后重试。\n番剧条目加速：${accelerationLabel('bangumiAcceleration')}`}
                    actions={
                      <>
                        <SourceStateAction
                          label="重试"
                          icon="refresh"
                          onPress={() => void load()}
                        />
                        <SourceStateAction
                          label="加速设置"
                          icon="tune"
                          tonal
                          onPress={() =>
                            nav.navigate('SettingsDetail', {
                              category: 'network',
                            })
                          }
                        />
                      </>
                    }
                  />
                </TimelineNestedState>
              ) : undefined
            }
          >
            {day => (
              <TimelineNestedList day={day}>
                {binding => (
                  <FlatList
                    ref={binding.ref}
                    scrollEnabled={!binding.controlled}
                    scrollToOverflowEnabled={binding.controlled}
                    onContentSizeChange={binding.onContentSizeChange}
                    onLayout={binding.onLayout}
                    accessibilityActions={binding.accessibilityActions}
                    onAccessibilityAction={binding.onAccessibilityAction}
                    key={metrics.columns}
                    numColumns={metrics.columns}
                    data={filtered[day]}
                    keyExtractor={item => String(item.id)}
                    showsVerticalScrollIndicator={false}
                    overScrollMode="never"
                    contentOffset={{ x: 0, y: dayOffsets.current[day] }}
                    onScroll={event => {
                      binding.onNativeScroll(event);
                      if (binding.controlled) return;
                      dayOffsets.current[day] = Math.max(
                        0,
                        event.nativeEvent.contentOffset.y,
                      );
                    }}
                    scrollEventThrottle={16}
                    contentContainerStyle={{
                      paddingHorizontal: metrics.inset,
                      paddingBottom: filtered[day].length ? 24 : 0,
                      flexGrow: filtered[day].length ? 0 : 1,
                    }}
                    columnWrapperStyle={
                      metrics.columns > 1 ? { gap: 12 } : undefined
                    }
                    ItemSeparatorComponent={() => (
                      <View style={{ height: 12 }} />
                    )}
                    ListEmptyComponent={
                      <View style={{ flex: 1, justifyContent: 'center' }}>
                        <SourceState
                          title={
                            calendar[day]?.length
                              ? '没有符合筛选的番剧'
                              : '这一天暂无放送'
                          }
                          icon={
                            calendar[day]?.length
                              ? 'filterOff'
                              : 'eventAvailable'
                          }
                          actions={
                            calendar[day]?.length ? (
                              <SourceStateAction
                                label="清除筛选"
                                tonal
                                onPress={clearFilters}
                              />
                            ) : undefined
                          }
                        />
                      </View>
                    }
                    renderItem={({ item }) => (
                      <View
                        style={{
                          width:
                            (metrics.contentWidth -
                              12 * (metrics.columns - 1)) /
                            metrics.columns,
                        }}
                      >
                        <TimelineCard
                          item={item}
                          compact={metrics.compact}
                          height={metrics.cardHeight}
                          showRating={rating}
                          watching={watching.has(item.id)}
                          onPress={() =>
                            nav.navigate('Info', { bangumi: item })
                          }
                        />
                      </View>
                    )}
                  />
                )}
              </TimelineNestedList>
            )}
          </TimelineWeekPager>
        )}
      </TimelineNestedBody>
      <TimelineSeasonSheet
        visible={sheet === 'season'}
        season={season}
        onClose={() => setSheet(null)}
        onSelect={next => {
          if (!busy) {
            setSheet(null);
            if (next === season) void load();
            else setSeason(next);
          }
        }}
      />
      <TimelineOptionsSheet
        visible={sheet === 'options'}
        sort={sort}
        onSort={next => {
          selectedSort.current = next;
          setSort(next);
          const progress = pendingCalendar.current;
          if (progress) setCalendar(progress.sort(next));
          else setCalendar(raw => sortTimelineCalendar(raw, next));
        }}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}
