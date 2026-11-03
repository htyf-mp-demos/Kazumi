import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  Keyboard,
  Pressable,
  TextInput,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import {
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlutterText as Text } from '@/components/FlutterText';
import { ScreenHeader } from '@/components/ScreenHeader';
import { AppIcon } from '@/components/AppIcon';
import { SourceState } from '@/components/SourceState';
import { SourceStateAction } from '@/components/SourceStateAction';
import { FlutterLoadingIndicator } from '@/components/FlutterLoadingIndicator';
import { MaterialMenu } from '@/components/MaterialMenu';
import type { MenuAnchor } from '@/components/RuleCard';
import {
  SearchField,
  SearchIconButton,
  SearchLoadingState,
  SearchResultCard,
  SearchTextButton,
  searchCardMetrics,
} from '@/components/SearchWidgets';
import {
  SearchFilterSheet,
  type SearchFilterResult,
} from '@/components/SearchFilterSheet';
import {
  fetchPublicBangumiSubject,
  fetchSourceSearchPage,
} from '@/services/bangumi-api';
import {
  SourceSearchSession,
  type SourceSearchSnapshot,
} from '@/services/source-search-session';
import { log } from '@/services/logger';
import { useCollectStore } from '@/stores/collect-store';
import { useSettingsStore } from '@/stores/settings-store';
import { CollectType, type BangumiItem } from '@/types/bangumi';
import type { RootStackParamList } from '@/navigation/types';
import {
  sourceSearchAdvanced,
  sourceSearchMetrics,
  sourceSearchParse,
  sourceSearchReadable,
  sourceSearchSerialize,
  sourceSearchSortLabels,
  sourceSearchSummary,
} from '@/utils/source-search';
import { colors, useThemeColors } from '@/theme/colors';

/** Canonical Source SearchPage. The input stays mounted in a local overlay:
 * unpinned mode follows the scroll offset, pinned mode reserves its viewport.
 * This preserves selection/focus when constraints change without reparenting
 * a native TextInput. Native layout/keyboard/gesture acceptance remains open. */
export function SearchScreen() {
  useThemeColors();
  const nav = useNavigation<StackNavigationProp<RootStackParamList>>(),
    route = useRoute<RouteProp<RootStackParamList, 'Search'>>();
  const routeTag = route.params?.tag,
    routeKeyword = route.params?.keyword,
    routeQuery = route.params?.query,
    routeImageResultId = route.params?.imageSearchResultId;
  const dimensions = useWindowDimensions(),
    safe = useSafeAreaInsets();
  const [bounds, setBounds] = useState({
    width: dimensions.width,
    height: dimensions.height,
  });
  const [input, setInput] = useState(''),
    [submitted, setSubmitted] = useState<string | null>(null),
    [managing, setManaging] = useState(false);
  const draftInput = useRef(''),
    [inputRevision, setInputRevision] = useState(0);
  const [snapshot, setSnapshot] = useState<SourceSearchSnapshot>({
    items: [],
    loading: false,
    failed: false,
    more: true,
    offset: 0,
  });
  const [filters, setFilters] = useState<SearchFilterResult | null>(null),
    [hideWatched, setHideWatched] = useState(false),
    [hideAbandoned, setHideAbandoned] = useState(false);
  const [menu, setMenu] = useState<MenuAnchor | null>(null),
    [headerHeight, setHeaderHeight] = useState(104),
    [headerHidden, setHeaderHidden] = useState(false);
  const inputRef = useRef<TextInput>(null),
    list = useRef<FlatList<BangumiItem>>(null),
    sortButton = useRef<View>(null);
  const submittedRef = useRef<string | null>(null),
    lastOffset = useRef(0),
    mounted = useRef(true),
    scrollY = useRef(new Animated.Value(0)).current;
  const settings = useSettingsStore(s => s.settings),
    collections = useCollectStore(s => s.items);
  const session = useRef<SourceSearchSession | null>(null);
  if (!session.current)
    session.current = new SourceSearchSession({
      page: fetchSourceSearchPage,
      subject: async id => {
        try {
          return await fetchPublicBangumiSubject(id);
        } catch (error) {
          log(
            `Network: search subject lookup failed: ${String(error)}`,
            'error',
          );
          return null;
        }
      },
      history: async query => {
        const store = useSettingsStore.getState();
        if (store.settings.privateMode || !query.trim()) return;
        store.set(
          'searchHistory',
          [
            query,
            ...store.settings.searchHistory.filter(q => q !== query),
          ].slice(0, 10),
        );
      },
      publish: next => {
        if (mounted.current) setSnapshot(next);
      },
      onError: (stage, error) =>
        log(`Search: ${stage} failed: ${String(error)}`, 'warning'),
    });
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      session.current?.dispose();
    };
  }, []);
  const submit = useCallback(
    (value: string) => {
      const canonical = sourceSearchSerialize(sourceSearchParse(value));
      Keyboard.dismiss();
      inputRef.current?.blur();
      draftInput.current = canonical;
      setInput(canonical);
      setInputRevision(v => v + 1);
      setSubmitted(canonical);
      submittedRef.current = canonical;
      const request = session.current!.search(canonical, 'init');
      list.current?.scrollToOffset({ offset: 0, animated: false });
      scrollY.setValue(0);
      lastOffset.current = 0;
      setHeaderHidden(false);
      return request;
    },
    [scrollY],
  );
  useEffect(() => {
    const initial =
      routeKeyword ??
      routeQuery ??
      (routeTag
        ? sourceSearchSerialize({
            ...sourceSearchParse(''),
            tags: [routeTag],
          })
        : '');
    if (initial) void submit(initial);
  }, [routeTag, routeKeyword, routeQuery, routeImageResultId, submit]);
  const searched = submitted !== null,
    metrics = sourceSearchMetrics(
      bounds.width,
      bounds.height,
      16 * dimensions.fontScale,
      searched,
    );
  const card = useMemo(
      () => searchCardMetrics(dimensions.fontScale, settings.useSystemFont),
      [dimensions.fontScale, settings.useSystemFont],
    ),
    state = sourceSearchParse(submitted ?? ''),
    summary = sourceSearchSummary(state);
  const watched = new Set(
    hideWatched
      ? collections
          .filter(c => c.type === CollectType.watched)
          .map(c => c.bangumi.id)
      : [],
  );
  const abandoned = new Set(
    hideAbandoned
      ? collections
          .filter(c => c.type === CollectType.abandoned)
          .map(c => c.bangumi.id)
      : [],
  );
  const visible = snapshot.items.filter(
    item => !watched.has(item.id) && !abandoned.has(item.id),
  );
  const openFilters = () => {
    Keyboard.dismiss();
    inputRef.current?.blur();
    setFilters({
      state: sourceSearchParse(draftInput.current),
      hideWatched,
      hideAbandoned,
    });
  };
  const clear = () => {
    Keyboard.dismiss();
    inputRef.current?.blur();
    draftInput.current = '';
    setInput('');
    setInputRevision(v => v + 1);
    setSubmitted(null);
    submittedRef.current = null;
    setManaging(false);
    list.current?.scrollToOffset({ offset: 0, animated: false });
    scrollY.setValue(0);
    lastOffset.current = 0;
    setHeaderHidden(false);
  };
  const loadMore = () => {
    if (submittedRef.current !== null)
      void session.current!.search(submittedRef.current);
  };
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent,
      changed = contentOffset.y !== lastOffset.current;
    lastOffset.current = contentOffset.y;
    const hidden = !metrics.pinSearch && contentOffset.y >= headerHeight;
    setHeaderHidden(old => (old === hidden ? old : hidden));
    if (
      changed &&
      searched &&
      contentSize.height - layoutMeasurement.height - contentOffset.y <= 360
    )
      loadMore();
  };
  const history = settings.searchHistory.slice(0, 10);
  const discovery = (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="按条件查找，题材、放送时间与评分"
        onPress={openFilters}
        style={({ pressed }) => ({
          minHeight: 80,
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderRadius: 20,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 16,
          backgroundColor: pressed ? colors.text + '14' : 'transparent',
        })}
      >
        <AppIcon name="tune" size={24} />
        <View style={{ flex: 1 }}>
          <Text variant="bodyLarge" style={{ color: colors.text }}>
            按条件查找
          </Text>
          <Text variant="bodyMedium" style={{ color: colors.textSecondary }}>
            题材、放送时间与评分
          </Text>
        </View>
        <AppIcon name="chevronRight" size={24} />
      </Pressable>
      <View style={{ height: 28 }} />
      {history.length ? (
        <>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingLeft: 16,
              paddingRight: 4,
            }}
          >
            <Text
              variant="titleSmall"
              style={{ flex: 1, color: colors.textSecondary }}
            >
              最近搜索
            </Text>
            {managing ? (
              <SearchTextButton
                label="清空"
                onPress={() => {
                  useSettingsStore.getState().set('searchHistory', []);
                  setManaging(false);
                }}
              />
            ) : null}
            <SearchTextButton
              label={managing ? '完成' : '管理'}
              onPress={() => setManaging(v => !v)}
            />
          </View>
          {history.map(query => (
            <Pressable
              key={query}
              accessibilityRole="button"
              accessibilityLabel={sourceSearchReadable(query)}
              onPress={() => void submit(query)}
              style={({ pressed }) => ({
                minHeight: 64,
                paddingHorizontal: 16,
                paddingVertical: 12,
                borderRadius: 16,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 16,
                backgroundColor: pressed ? colors.text + '14' : 'transparent',
              })}
            >
              <AppIcon name="history" size={22} />
              <Text
                numberOfLines={2}
                variant="bodyLarge"
                style={{ flex: 1, color: colors.text }}
              >
                {sourceSearchReadable(query)}
              </Text>
              {managing ? (
                <SearchIconButton
                  label="删除这条搜索记录"
                  icon="close"
                  onPress={() =>
                    useSettingsStore.getState().set(
                      'searchHistory',
                      useSettingsStore
                        .getState()
                        .settings.searchHistory.filter(q => q !== query),
                    )
                  }
                />
              ) : (
                <AppIcon name="northWest" size={18} />
              )}
            </Pressable>
          ))}
        </>
      ) : null}
    </>
  );
  const resultHeader = (
    <View style={{ paddingBottom: 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text
          variant="titleMedium"
          style={{ flex: 1, fontWeight: '600', color: colors.text }}
        >
          搜索结果
        </Text>
        {!state.id ? (
          <View ref={sortButton} collapsable={false}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="排序方式"
              onPress={() =>
                sortButton.current?.measureInWindow((x, y, width, height) =>
                  setMenu({ x, y, width, height }),
                )
              }
              style={({ pressed }) => ({
                minHeight: 48,
                paddingHorizontal: 12,
                paddingVertical: 14,
                borderRadius: 24,
                flexDirection: 'row',
                gap: 8,
                alignItems: 'center',
                backgroundColor: pressed ? colors.text + '14' : 'transparent',
              })}
            >
              <Text
                variant="labelLarge"
                style={{ color: colors.textSecondary }}
              >
                {sourceSearchSortLabels[state.sort] ?? '热度'}
              </Text>
              <AppIcon name="keyboardArrowDownRounded" size={20} />
            </Pressable>
          </View>
        ) : null}
        <SearchIconButton
          label="筛选番剧"
          icon="tune"
          badge={sourceSearchAdvanced(state) || hideWatched || hideAbandoned}
          onPress={openFilters}
        />
      </View>
      <Text variant="bodySmall" style={{ color: colors.textSecondary }}>
        {snapshot.loading
          ? '正在搜索…'
          : `${visible.length} 部番剧${visible.length < snapshot.items.length ? ` · 隐藏 ${snapshot.items.length - visible.length} 部` : ''}`}
      </Text>
      {summary ? (
        <Text
          variant="bodySmall"
          numberOfLines={2}
          style={{ marginTop: 6, color: colors.textSecondary }}
        >
          {summary}
        </Text>
      ) : null}
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="番剧搜索" showBack onBack={() => nav.goBack()} />
      <View
        style={{
          flex: 1,
          paddingBottom: safe.bottom,
          paddingLeft: safe.left,
          paddingRight: safe.right,
        }}
      >
        <View
          testID="search-body"
          style={{ flex: 1, overflow: 'hidden' }}
          onLayout={e => setBounds(e.nativeEvent.layout)}
        >
          <Animated.FlatList
            ref={list}
            key={metrics.columns}
            numColumns={metrics.columns}
            data={searched ? visible : []}
            keyExtractor={item => String(item.id)}
            showsVerticalScrollIndicator
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            style={{ flex: 1, marginTop: metrics.pinSearch ? headerHeight : 0 }}
            contentContainerStyle={{
              paddingHorizontal: metrics.inset,
              paddingBottom: 24,
            }}
            columnWrapperStyle={{ gap: 12 }}
            ItemSeparatorComponent={() => <View style={{ height: 20 }} />}
            onLayout={() =>
              list.current?.scrollToOffset({
                offset: lastOffset.current,
                animated: false,
              })
            }
            onScroll={Animated.event(
              [{ nativeEvent: { contentOffset: { y: scrollY } } }],
              { useNativeDriver: true, listener: onScroll },
            )}
            scrollEventThrottle={16}
            ListHeaderComponent={
              <>
                <View
                  style={{ height: metrics.pinSearch ? 0 : headerHeight }}
                />
                {searched ? resultHeader : discovery}
              </>
            }
            ListEmptyComponent={
              searched ? (
                snapshot.loading && !snapshot.items.length ? (
                  <SearchLoadingState />
                ) : !snapshot.items.length ? (
                  <SourceState title="没有找到番剧" icon="searchOff" />
                ) : (
                  <SourceState
                    title="这些番剧被筛选隐藏了"
                    icon="filterOff"
                    actions={
                      <SourceStateAction
                        label="显示全部"
                        icon="visibilityOutline"
                        tonal
                        onPress={() => {
                          setHideWatched(false);
                          setHideAbandoned(false);
                        }}
                      />
                    }
                  />
                )
              ) : null
            }
            renderItem={({ item }) => (
              <SearchResultCard
                item={item}
                width={metrics.cardWidth}
                {...card}
                showRating={settings.showRating}
                onPress={() => nav.navigate('Info', { bangumi: item })}
              />
            )}
            ListFooterComponent={
              searched && (snapshot.items.length > 0 || !snapshot.failed) ? (
                <View style={{ alignItems: 'center', paddingVertical: 24 }}>
                  {snapshot.loading ? (
                    snapshot.items.length ? (
                      <FlutterLoadingIndicator size={32} />
                    ) : null
                  ) : snapshot.more ? (
                    <SearchTextButton
                      label="加载更多"
                      icon="expandMore"
                      onPress={loadMore}
                    />
                  ) : (
                    <Text
                      variant="bodySmall"
                      style={{ color: colors.textSecondary }}
                    >
                      已经看到全部结果
                    </Text>
                  )}
                </View>
              ) : null
            }
          />
          <Animated.View
            testID="search-field-overlay"
            accessibilityElementsHidden={headerHidden}
            importantForAccessibility={
              headerHidden ? 'no-hide-descendants' : 'auto'
            }
            style={{
              position: 'absolute',
              top: 0,
              left: metrics.inset,
              right: metrics.inset,
              paddingTop: searched ? 8 : 24,
              paddingBottom: 16,
              transform: [
                {
                  translateY: metrics.pinSearch
                    ? 0
                    : Animated.multiply(scrollY, -1),
                },
              ],
            }}
            onLayout={e => setHeaderHeight(e.nativeEvent.layout.height)}
          >
            <SearchField
              ref={inputRef}
              value={input}
              revision={inputRevision}
              onChangeText={value => {
                draftInput.current = value;
              }}
              searched={searched}
              onSearch={value => void submit(value)}
              onClear={clear}
              onImageSearch={() => {
                Keyboard.dismiss();
                inputRef.current?.blur();
                nav.navigate('ImageSearch', { returnToSearch: true });
              }}
            />
          </Animated.View>
        </View>
      </View>
      <MaterialMenu
        anchor={menu}
        animated
        onClose={() => setMenu(null)}
        items={Object.entries(sourceSearchSortLabels).map(([sort, label]) => ({
          label: `按${label}排序`,
          selected: state.sort === sort,
          onPress: () => {
            setMenu(null);
            void submit(sourceSearchSerialize({ ...state, sort }));
          },
        }))}
      />
      {filters ? (
        <SearchFilterSheet
          initial={filters}
          onClose={() => setFilters(null)}
          onApply={result => {
            setFilters(null);
            setHideWatched(result.hideWatched);
            setHideAbandoned(result.hideAbandoned);
            void submit(sourceSearchSerialize(result.state));
          }}
        />
      ) : null}
    </View>
  );
}
