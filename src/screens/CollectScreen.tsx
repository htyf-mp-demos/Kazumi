import { showSourceMessage } from '@/services/source-toast';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  Keyboard,
  Platform,
  Pressable,
  TextInput,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/components/ScreenHeader';
import { FlutterText as Text } from '@/components/FlutterText';
import { AppIcon } from '@/components/AppIcon';
import { SourceState } from '@/components/SourceState';
import { SourceStateAction } from '@/components/SourceStateAction';
import { PageOverlay } from '@/components/PageOverlay';
import { MaterialButton, TreeDialog } from '@/components/MaterialUi';
import {
  CollectCategories,
  CollectLayoutSwitch,
  CollectSearchBar,
  CollectSortMenu,
} from '@/components/CollectLibraryControls';
import {
  CollectListTile,
  CollectPosterCard,
} from '@/components/CollectLibraryCards';
import {
  CollectSyncDialog,
  type CollectSyncDestination,
} from '@/components/CollectSyncDialog';
import { useSourceDialogTasks } from '@/hooks/useSourceDialogTasks';
import { useCollectTabs } from '@/hooks/useCollectTabs';
import { useCollectStore } from '@/stores/collect-store';
import { useSettingsStore } from '@/stores/settings-store';
import {
  changeSourceCollect,
  collectSyncPlan,
  type CollectDeleteChoice,
} from '@/services/source-collect-actions';
import {
  collectCategories,
  collectTrim,
  sourceCollectEmpty,
  sourceCollectLayout,
  sourceCollectMetrics,
  SourceCollectQuery,
  type CollectCategory,
  type CollectLayout,
  type CollectSort,
} from '@/utils/source-collect';
import type {
  BangumiItem,
  CollectedBangumi,
  CollectTypeValue,
} from '@/types/bangumi';
import type { RootStackParamList } from '@/navigation/types';
import { useThemeColors } from '@/theme/colors';
type DeletePrompt = { resolve: (choice: CollectDeleteChoice) => void };
type Row = CollectedBangumi[];
/** Source CollectPage/CollectLibraryView. A retained header occupies its
 * scroll slot through a local overlay to preserve the native input/tab strip
 * when keyboard/orientation replaces portrait paging. Native frames are open. */
export function CollectScreen() {
  const palette = useThemeColors(),
    window = useWindowDimensions(),
    safe = useSafeAreaInsets(),
    nav = useNavigation<StackNavigationProp<RootStackParamList>>();
  const items = useCollectStore(s => s.items),
    settings = useSettingsStore(s => s.settings);
  const [layout, setLayout] = useState<CollectLayout>(() =>
    sourceCollectLayout(settings.defaultCollectLayout),
  );
  const [query, setQuery] = useState(''),
    [sort, setSort] = useState<CollectSort>('recentlyChanged'),
    [searchExpanded, setSearchExpanded] = useState(false),
    [category, setCategory] = useState<CollectCategory>(1),
    [headerHeight, setHeaderHeight] = useState(130);
  const [bounds, setBounds] = useState({
      width: window.width,
      height: Math.max(0, window.height - safe.top - 72),
    }),
    [pending, setPending] = useState(new Set<number>());
  const pendingRef = useRef(new Set<number>()),
    live = useRef(true),
    input = useRef<TextInput>(null),
    focusFrame = useRef<number | null>(null);
  const dialogs = useSourceDialogTasks(nav);
  const [deleting, setDeleting] = useState<DeletePrompt | null>(null),
    deleteRef = useRef<DeletePrompt | null>(null);
  const offsets = useRef(new Map<CollectCategory, number>()),
    lists = useRef(new Map<CollectCategory, FlatList<Row>>()),
    epoch = useRef(0),
    [revision, setRevision] = useState(0);
  const scroll = useRef(new Animated.Value(0)).current;
  const headerRoot = useRef<View>(null),
    searchSlot = useRef<View>(null);
  const [searchBounds, setSearchBounds] = useState({ x: 0, y: 0, width: 0 }),
    [searchHeight, setSearchHeight] = useState(48);
  const measureSearch = () => {
    const root = headerRoot.current;
    if (root)
      searchSlot.current?.measureLayout(root, (x, y, width) => {
        if (live.current && [x, y, width].every(Number.isFinite))
          setSearchBounds(old =>
            old.x === x && old.y === y && old.width === width
              ? old
              : { x, y, width },
          );
      });
  };

  useEffect(
    () => () => {
      live.current = false;
      deleteRef.current?.resolve('cancel');
      if (focusFrame.current !== null) cancelAnimationFrame(focusFrame.current);
    },
    [],
  );
  const blur = useCallback(() => {
    input.current?.blur();
    Keyboard.dismiss();
  }, []);
  const changeCategory = useCallback(
    (index: number) => {
      const type = collectCategories[index];
      blur();
      setCategory(type);
      scroll.setValue(offsets.current.get(type) ?? 0);
    },
    [blur, scroll],
  );
  const metrics = sourceCollectMetrics(
    bounds.width,
    bounds.height,
    window.width,
    window.height,
    window.fontScale,
    Platform.OS === 'ios' || Platform.OS === 'android',
  );
  const tabs = useCollectTabs(bounds.width, metrics.paged, changeCategory);
  const sourceQuery = useMemo(
    () => new SourceCollectQuery(items, query),
    [items, query],
  );
  const resetResults = () => {
    epoch.current++;
    offsets.current.clear();
    for (const list of lists.current.values())
      list.scrollToOffset({ offset: 0, animated: false });
    scroll.setValue(0);
    setRevision(epoch.current);
  };
  const changeQuery = (value: string) => {
    setQuery(value);
    resetResults();
  };
  const focusSearch = () => {
    lists.current.get(category)?.scrollToOffset({ offset: 0, animated: false });
    offsets.current.set(category, 0);
    scroll.setValue(0);
    setSearchExpanded(true);
    if (focusFrame.current !== null) cancelAnimationFrame(focusFrame.current);
    focusFrame.current = requestAnimationFrame(() => {
      focusFrame.current = null;
      if (live.current) input.current?.focus();
    });
  };
  const closeSearch = () => {
    blur();
    setSearchExpanded(false);
    setQuery('');
    resetResults();
  };
  const changeLayout = (value: CollectLayout) => {
    if (value === layout) return;
    setLayout(value);
    resetResults();
  };
  const chooseDelete = () =>
    new Promise<CollectDeleteChoice>(resolve => {
      // A second programmatic item action must not orphan the first prompt.
      if (deleteRef.current) {
        resolve('cancel');
        return;
      }
      const request = { resolve };
      deleteRef.current = request;
      setDeleting(request);
    });
  const resolveDelete = (choice: CollectDeleteChoice) => {
    const request = deleteRef.current;
    deleteRef.current = null;
    setDeleting(null);
    request?.resolve(choice);
  };
  const changeType = async (item: BangumiItem, type: CollectTypeValue) => {
    if (dialogs.isRunning || pendingRef.current.has(item.id)) return;
    pendingRef.current.add(item.id);
    setPending(new Set(pendingRef.current));
    try {
      await changeSourceCollect(item, type, {
        toast: showSourceMessage,
        chooseDelete,
      });
    } catch {
      showSourceMessage('修改收藏状态失败，请稍后重试');
    } finally {
      pendingRef.current.delete(item.id);
      if (live.current) setPending(new Set(pendingRef.current));
    }
  };
  const startSync = () => {
    if (dialogs.isRunning || pendingRef.current.size) return;
    const plan = collectSyncPlan(),
      priority = settings.bangumiSyncPriority;
    void dialogs.run(
      async task => {
        const destination = await task.show<CollectSyncDestination>({
          builder: handle => (
            <CollectSyncDialog
              plan={plan}
              priority={priority}
              onClose={value => handle.dismiss(value)}
            />
          ),
        });
        task.withContext(navigation => navigation.push(destination));
      },
      { errorMessage: '同步未完成，请稍后重试' },
    );
  };
  const header = (
    <View
      testID="collect-header"
      ref={headerRoot}
      onLayout={e => {
        setHeaderHeight(e.nativeEvent.layout.height);
        measureSearch();
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <CollectCategories
          tabs={tabs}
          count={type => sourceQuery.count(type)}
        />
        {!metrics.compact ? (
          <Text
            variant="labelLarge"
            style={{ marginLeft: 16, color: palette.textSecondary }}
          >
            {sourceQuery.count(category)} 部
          </Text>
        ) : null}
      </View>
      <View
        style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center' }}
      >
        {!metrics.compact ? (
          <View style={{ flex: 1 }}>
            <View
              ref={searchSlot}
              onLayout={measureSearch}
              testID="collect-search-wide-slot"
              style={{ width: '100%', maxWidth: 360, height: searchHeight }}
            />
          </View>
        ) : (
          <Text
            variant="labelLarge"
            numberOfLines={1}
            style={{ flex: 1, color: palette.textSecondary }}
          >
            {sourceQuery.count(category)} 部
          </Text>
        )}
        <View style={{ marginLeft: 12 }}>
          <CollectSortMenu
            value={sort}
            showLabel={!metrics.compact}
            onChange={value => {
              setSort(value);
              resetResults();
            }}
          />
        </View>
        {metrics.compact ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={searchExpanded ? '收起搜索' : '搜索收藏'}
            accessibilityState={{ selected: searchExpanded }}
            onPress={searchExpanded ? closeSearch : focusSearch}
            style={({ pressed }) => ({
              width: 48,
              height: 48,
              borderRadius: 24,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed
                ? palette.textSecondary + '1a'
                : 'transparent',
            })}
          >
            <AppIcon
              name={searchExpanded ? 'searchOff' : 'search'}
              size={24}
              color={palette.textSecondary}
            />
          </Pressable>
        ) : null}
        <View style={{ marginLeft: 8 }}>
          <CollectLayoutSwitch value={layout} onChange={changeLayout} />
        </View>
      </View>
      {metrics.compact && searchExpanded ? (
        <View
          ref={searchSlot}
          onLayout={measureSearch}
          testID="collect-search-compact-slot"
          style={{ marginTop: 12, height: searchHeight }}
        />
      ) : null}
      <View style={{ height: 20 }} />
      <View
        testID="collect-retained-search"
        accessibilityElementsHidden={metrics.compact && !searchExpanded}
        importantForAccessibility={
          metrics.compact && !searchExpanded ? 'no-hide-descendants' : 'auto'
        }
        onLayout={e => {
          if (e.nativeEvent.layout.height > 0)
            setSearchHeight(e.nativeEvent.layout.height);
        }}
        style={{
          position: 'absolute',
          left: searchBounds.x,
          top: searchBounds.y,
          width: searchBounds.width,
          opacity: searchBounds.width > 0 ? 1 : 0,
          display: !metrics.compact || searchExpanded ? 'flex' : 'none',
        }}
      >
        <CollectSearchBar
          value={query}
          onChange={changeQuery}
          onSubmit={blur}
          inputRef={input}
        />
      </View>
    </View>
  );
  const open = (item: BangumiItem) => nav.navigate('Info', { bangumi: item });
  const columns = layout === 'cards' ? metrics.gridColumns : metrics.listColumns;
  const rowsByCategory = useMemo(() => new Map(collectCategories.map(type => {
    const entries = sourceQuery.results(type, sort);
    return [type, Array.from(
      { length: Math.ceil(entries.length / columns) },
      (_, i) => entries.slice(i * columns, (i + 1) * columns),
    )] as const;
  })), [sourceQuery, sort, columns]);
  const renderResults = (type: CollectCategory) => {
    return (
      <CollectResultList
        key={`${type ?? 'all'}:${layout}:${columns}:${metrics.paged}`}
        type={type}
        rows={rowsByCategory.get(type)!}
        columns={columns}
        grid={layout === 'cards'}
        metrics={metrics}
        height={bounds.height}
        headerHeight={headerHeight}
        safeBottom={safe.bottom}
        showRating={settings.showRating}
        query={query}
        total={sourceQuery.count(null)}
        onOpen={open}
        onChangeType={item =>
          dialogs.isRunning || pending.has(item.id)
            ? undefined
            : value => void changeType(item, value)
        }
        refs={lists}
        offsets={offsets}
        revision={revision}
        epoch={epoch}
        onDrag={blur}
        scroll={scroll}
        active={type === category}
      />
    );
  };
  return (
    <View style={{ flex: 1, backgroundColor: palette.background }}>
      <ScreenHeader
        title="追番"
        toolbarHeight={72}
        titleSize={24}
        titleWeight="700"
        centerTitle={Platform.OS === 'ios'}
        actionInset={0}
        right={
          <View style={{ paddingRight: 8 }}>
            <SourceStateAction
              label="同步"
              accessibilityLabel="同步收藏"
              icon="sync"
              tonal
              disabled={dialogs.isRunning || pending.size > 0}
              onPress={startSync}
            />
          </View>
        }
      />
      <View
        testID="collect-body"
        style={{
          flex: 1,
          marginLeft: safe.left,
          marginRight: safe.right,
          overflow: 'hidden',
        }}
        onLayout={e => setBounds(e.nativeEvent.layout)}
      >
        {metrics.paged ? (
          <View
            testID="collect-paged"
            style={{ flex: 1, paddingTop: headerHeight }}
          >
            <Animated.ScrollView
              ref={tabs.pager}
              {...tabs.pagerProps}
              style={{ flex: 1 }}
              contentContainerStyle={{ height: '100%' }}
            >
              {tabs.order.map(index => (
                <View
                  key={String(collectCategories[index])}
                  style={{ width: bounds.width, height: '100%' }}
                  accessibilityElementsHidden={index !== tabs.selected}
                  importantForAccessibility={
                    index === tabs.selected ? 'auto' : 'no-hide-descendants'
                  }
                >
                  {renderResults(collectCategories[index])}
                </View>
              ))}
            </Animated.ScrollView>
          </View>
        ) : (
          renderResults(category)
        )}
        <Animated.View
          testID="collect-retained-header"
          style={{
            position: 'absolute',
            top: 0,
            left: metrics.inset,
            right: metrics.inset,
            zIndex: 2,
            transform: [
              { translateY: metrics.paged ? 0 : Animated.multiply(scroll, -1) },
            ],
          }}
        >
          {header}
        </Animated.View>
      </View>
      {deleting ? (
        <PageOverlay>
          <TreeDialog
            visible
            title="Bangumi 不支持删除收藏"
            onClose={() => resolveDelete('cancel')}
            standardActions
            actions={
              <>
                <MaterialButton
                  label="取消"
                  kind="text"
                  onPress={() => resolveDelete('cancel')}
                />
                <MaterialButton
                  label="打开网页"
                  kind="text"
                  onPress={() => resolveDelete('openWeb')}
                />
                <MaterialButton
                  label="标记为抛弃"
                  onPress={() => resolveDelete('abandoned')}
                />
              </>
            }
          >
            <Text variant="bodyMedium" style={{ color: palette.text }}>
              因为安全考虑，Bangumi
              未提供删除接口，您可以选择把本地和远端标记为“抛弃”，或者选择仅删除本地收藏并打开网页后手动删除
              Bangumi 数据。
            </Text>
          </TreeDialog>
        </PageOverlay>
      ) : null}
    </View>
  );
}
function CollectResultList({
  type,
  rows,
  columns,
  grid,
  metrics,
  height,
  headerHeight,
  safeBottom,
  showRating,
  query,
  total,
  onOpen,
  onChangeType,
  refs,
  offsets,
  revision,
  epoch,
  onDrag,
  scroll,
  active,
}: {
  type: CollectCategory;
  rows: Row[];
  columns: number;
  grid: boolean;
  metrics: ReturnType<typeof sourceCollectMetrics>;
  height: number;
  headerHeight: number;
  safeBottom: number;
  showRating: boolean;
  query: string;
  total: number;
  onOpen: (item: BangumiItem) => void;
  onChangeType: (
    item: BangumiItem,
  ) => ((value: CollectTypeValue) => void) | undefined;
  refs: React.RefObject<Map<CollectCategory, FlatList<Row>>>;
  offsets: React.RefObject<Map<CollectCategory, number>>;
  revision: number;
  epoch: React.RefObject<number>;
  onDrag: () => void;
  scroll: Animated.Value;
  active: boolean;
}) {
  const initial = useRef({ x: 0, y: offsets.current.get(type) ?? 0 });
  const save = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (epoch.current === revision)
      offsets.current.set(type, e.nativeEvent.contentOffset.y);
  };
  const onScroll =
    !metrics.paged && active
      ? Animated.event([{ nativeEvent: { contentOffset: { y: scroll } } }], {
          useNativeDriver: true,
          listener: save,
        })
      : save;
  return (
    <Animated.FlatList
      ref={(node: FlatList<Row> | null) => {
        if (node) refs.current.set(type, node);
        else refs.current.delete(type);
      }}
      testID={`collect-results-${type ?? 'all'}`}
      data={rows}
      keyExtractor={row => row.map(r => r.bangumi.id).join(':')}
      extraData={{ showRating, revision, grid }}
      contentOffset={initial.current}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      overScrollMode="never"
      scrollEventThrottle={16}
      onScroll={onScroll}
      onScrollBeginDrag={onDrag}
      initialNumToRender={6}
      windowSize={5}
      contentContainerStyle={{
        paddingHorizontal: metrics.inset,
        paddingBottom: rows.length ? 24 + safeBottom : 0,
        flexGrow: rows.length ? 0 : 1,
      }}
      ListHeaderComponent={
        !metrics.paged ? <View style={{ height: headerHeight }} /> : null
      }
      ListEmptyComponent={
        <View
          style={{
            flex: 1,
            minHeight: Math.max(0, height - headerHeight),
            justifyContent: 'center',
          }}
        >
          <SourceState
            icon={collectTrim(query) ? 'searchOff' : 'videoLibraryOutline'}
            title={sourceCollectEmpty(query, total, type)}
          />
        </View>
      }
      ItemSeparatorComponent={
        grid
          ? () => <View style={{ height: metrics.gridRowSpacing }} />
          : undefined
      }
      renderItem={({ item: row }) => (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'stretch',
            gap: grid ? metrics.gridSpacing : metrics.listSpacing,
            marginBottom: grid ? 0 : 10,
          }}
        >
          {Array.from({ length: columns }, (_, i) =>
            row[i] ? (
              grid ? (
                <CollectPosterCard
                  key={row[i].bangumi.id}
                  entry={row[i]}
                  width={metrics.posterWidth}
                  showRating={showRating}
                  showStatus={type === null}
                  onOpen={() => onOpen(row[i].bangumi)}
                  onChangeType={onChangeType(row[i].bangumi)}
                />
              ) : (
                <CollectListTile
                  key={row[i].bangumi.id}
                  entry={row[i]}
                  showRating={showRating}
                  onOpen={() => onOpen(row[i].bangumi)}
                  onChangeType={onChangeType(row[i].bangumi)}
                />
              )
            ) : (
              <View
                key={`empty-${i}`}
                style={grid ? { width: metrics.posterWidth } : { flex: 1 }}
              />
            ),
          )}
        </View>
      )}
    />
  );
}
