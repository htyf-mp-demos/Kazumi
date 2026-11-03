import { showSourceMessage } from '@/services/source-toast';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  Pressable,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCollector } from '@/collector';
import { ScreenHeader } from '@/components/ScreenHeader';
import { HistoryIcon } from '@/components/HistoryRecordTile';
import { HistoryPlaybackRecord } from '@/components/HistoryPlaybackRecord';
import { FlutterText } from '@/components/FlutterText';
import { FlutterLabel } from '@/components/FlutterLabel';
import { AppIcon } from '@/components/AppIcon';
import { SourceState } from '@/components/SourceState';
import { SourceStateAction } from '@/components/SourceStateAction';
import { MaterialButton, TreeDialog } from '@/components/MaterialUi';
import { PageOverlay } from '@/components/PageOverlay';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useHistoryStore } from '@/stores/history-store';
import { useCollectStore } from '@/stores/collect-store';
import { useSettingsStore } from '@/stores/settings-store';
import { usePluginStore } from '@/stores/plugin-store';
import { changeSourceCollect } from '@/services/source-collect-actions';
import { useCollectDeleteChoice } from '@/components/CollectDeleteWarning';
import {
  groupHistory,
  historyDateLabel,
  type HistoryFilter,
  type HistoryGroup,
} from '@/utils/history';
import type { CollectTypeValue, WatchHistoryItem } from '@/types/bangumi';
import type { RootStackParamList } from '@/navigation/types';
import { colors, useThemeColors } from '@/theme/colors';
import { easeInOutCubicEmphasized } from '@/theme/source-motion';
type HistoryRow = {
  key: string;
  group: HistoryGroup;
  entry?: WatchHistoryItem;
  index?: number;
};
/** Source HistoryPage/ListView: date groups, online/offline filters and one deletion per row. */
export function HistoryScreen() {
  useThemeColors();
  const nav = useNavigation<StackNavigationProp<RootStackParamList>>(),
    focused = useIsFocused(),
    { getRuleEngine } = useCollector(),
    size = useWindowDimensions(),
    safe = useSafeAreaInsets(),
    entries = useHistoryStore(state => state.items),
    collections = useCollectStore(state => state.items),
    rules = usePluginStore(state => state.installedRules),
    systemFont = useSettingsStore(state => state.settings.useSystemFont),
    [query, setQuery] = useState(''),
    [source, setSource] = useState<HistoryFilter>('all'),
    [editing, setEditing] = useState(false),
    [clearing, setClearing] = useState(false),
    [deleting, setDeleting] = useState(new Set<string>()),
    [collecting, setCollecting] = useState(new Set<string>()),
    [clearConfirm, setClearConfirm] = useState(false),
    [inputFocused, setInputFocused] = useState(false),
    [viewportHeight, setViewportHeight] = useState(0),
    [headerHeight, setHeaderHeight] = useState(0),
    list = useRef<FlatList<HistoryRow>>(null),
    field = useRef<TextInput>(null),
    deletingRef = useRef(new Set<string>()),
    live = useRef(true);
  const { chooseDelete, dialog: collectWarning } = useCollectDeleteChoice();
  const collectingRef = useRef(new Set<string>());
  const groups = useMemo(
      () => groupHistory(entries, query, source),
      [entries, query, source],
    ),
    rows = useMemo<HistoryRow[]>(
      () =>
        groups.flatMap(group => [
          { key: `group-${group.key}`, group },
          ...group.entries.map((entry, index) => ({
            key: entry.id,
            group,
            entry,
            index,
          })),
        ]),
      [groups],
    ),
    count = groups.reduce((total, group) => total + group.entries.length, 0),
    filtered = query.trim() !== '' || source !== 'all',
    headerVisible = entries.length > 0 || filtered,
    available = size.width - safe.left - safe.right,
    inset =
      (available - Math.min(available, 960)) / 2 + (available < 600 ? 16 : 24),
    tileWidth = Math.max(0, available - inset * 2);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  useEffect(
    () =>
      nav.addListener('beforeRemove', event => {
        if (clearing || clearConfirm) {
          event.preventDefault();
          if (clearConfirm) setClearConfirm(false);
        } else if (editing) {
          event.preventDefault();
          setEditing(false);
        }
      }),
    [nav, editing, clearing, clearConfirm],
  );
  useEffect(() => {
    if (!entries.length) setEditing(false);
  }, [entries.length]);
  useEffect(() => {
    if (!focused) field.current?.blur();
  }, [focused]);
  function updateFilters(nextQuery: string, nextSource: HistoryFilter) {
    setQuery(nextQuery);
    setSource(nextSource);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }
  function resetFilters() {
    updateFilters('', 'all');
    field.current?.blur();
  }
  async function remove(entry: WatchHistoryItem) {
    if (clearing || deletingRef.current.has(entry.id)) return;
    deletingRef.current.add(entry.id);
    setDeleting(new Set(deletingRef.current));
    try {
      useHistoryStore.getState().remove(entry.id);
    } catch {
      if (live.current) showSourceMessage('删除失败，请稍后重试');
    } finally {
      deletingRef.current.delete(entry.id);
      if (live.current) setDeleting(new Set(deletingRef.current));
    }
  }
  async function clearAll() {
    if (clearing || deletingRef.current.size) return;
    setClearConfirm(false);
    setClearing(true);
    try {
      useHistoryStore.getState().clearAll();
      if (live.current) setEditing(false);
    } catch {
      if (live.current) showSourceMessage('清空失败，请稍后重试');
    } finally {
      if (live.current) setClearing(false);
    }
  }
  async function changeCollect(
    entry: WatchHistoryItem,
    type: CollectTypeValue,
  ) {
    if (collectingRef.current.has(entry.id)) return;
    collectingRef.current.add(entry.id);
    setCollecting(old => new Set(old).add(entry.id));
    try {
      await changeSourceCollect(entry.bangumi, type, {
        chooseDelete,
        toast: showSourceMessage,
      });
    } catch {
      showSourceMessage('修改收藏状态失败，请稍后重试');
    } finally {
      collectingRef.current.delete(entry.id);
      if (live.current)
        setCollecting(old => {
          const next = new Set(old);
          next.delete(entry.id);
          return next;
        });
    }
  }
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {collectWarning}
      <ScreenHeader
        title="历史记录"
        titleSize={24}
        titleWeight="700"
        contentGap={editing && size.width < 440 ? 0 : 16}
        showBack
        onBack={() => (editing ? setEditing(false) : nav.goBack())}
        right={
          entries.length ? (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              {editing ? (
                <View
                  style={{
                    minHeight: 48,
                    justifyContent: 'center',
                    marginRight: size.width < 440 ? 0 : 8,
                  }}
                >
                  <MaterialButton
                    label="完成"
                    kind="tonal"
                    minimumHeight={40}
                    disabled={clearing}
                    onPress={() => setEditing(false)}
                  />
                </View>
              ) : (
                <View
                  style={{
                    marginRight: 8,
                    width: 48,
                    height: 48,
                    justifyContent: 'center',
                    alignItems: 'center',
                  }}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="管理历史记录"
                    onPress={() => setEditing(true)}
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 20,
                      backgroundColor: colors.secondaryContainer,
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                    }}
                  >
                    {({ pressed }) => (
                      <View
                        style={{
                          flex: 1,
                          width: 40,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: pressed
                            ? colors.onSecondaryContainer + '1a'
                            : 'transparent',
                        }}
                      >
                        <AppIcon
                          name="editOutline"
                          size={24}
                          color={colors.onSecondaryContainer}
                        />
                      </View>
                    )}
                  </Pressable>
                </View>
              )}
              {editing ? (
                <HistoryIcon
                  name="deleteSweep"
                  label="清空全部历史记录"
                  disabled={clearing || deleting.size > 0}
                  onPress={() => setClearConfirm(true)}
                />
              ) : null}
            </View>
          ) : undefined
        }
      />
      <View
        style={{ flex: 1, marginLeft: safe.left, marginRight: safe.right }}
        onLayout={event => setViewportHeight(event.nativeEvent.layout.height)}
      >
        <FlatList
          ref={list}
          data={rows}
          keyExtractor={row => row.key}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={5}
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: inset,
            paddingBottom: rows.length ? 24 + safe.bottom : 0,
          }}
          ListHeaderComponent={
            headerVisible ? (
              <View
                onLayout={event =>
                  setHeaderHeight(event.nativeEvent.layout.height)
                }
                style={{ paddingTop: 16 }}
              >
                <View
                  style={{
                    minHeight: 56,
                    borderRadius: 28,
                    borderWidth: inputFocused ? 2 : 0,
                    borderColor: colors.primary,
                    backgroundColor: colors.surfaceElevated,
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingHorizontal: inputFocused ? 10 : 12,
                  }}
                >
                  <View style={{ width: 40, alignItems: 'flex-start' }}>
                    <AppIcon name="search" size={24} />
                  </View>
                  <TextInput
                    ref={field}
                    accessibilityLabel="搜索番剧、别名或来源"
                    placeholder="搜索番剧、别名或来源"
                    placeholderTextColor={colors.textSecondary}
                    value={query}
                    onFocus={() => setInputFocused(true)}
                    onBlur={() => setInputFocused(false)}
                    onChangeText={value => updateFilters(value, source)}
                    returnKeyType="search"
                    onSubmitEditing={() => field.current?.blur()}
                    selectionColor={colors.primary}
                    style={{
                      flex: 1,
                      color: colors.text,
                      fontFamily: systemFont ? undefined : 'MI_Sans_Regular',
                      fontSize: 16,
                      lineHeight: 24,
                      letterSpacing: 0.5,
                      paddingVertical: inputFocused ? 14 : 16,
                      minWidth: 0,
                    }}
                  />
                  {query ? (
                    <HistoryIcon
                      name="close"
                      label="清除搜索"
                      onPress={() => updateFilters('', source)}
                    />
                  ) : null}
                </View>
                <View
                  style={{
                    marginTop: 16,
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  {(['all', 'online', 'offline'] as const).map(
                    (value, index) => (
                      <HistoryFilterButton
                        key={value}
                        label={['全部', '在线', '缓存'][index]}
                        selected={source === value}
                        onPress={() => updateFilters(query, value)}
                      />
                    ),
                  )}
                </View>
                <FlutterText
                  variant="bodyMedium"
                  accessibilityLiveRegion="polite"
                  style={{ marginTop: 20, color: colors.textSecondary }}
                >
                  {editing
                    ? `共 ${count} 条记录 · 点按删除按钮移除`
                    : filtered
                      ? `找到 ${count} 条记录 · 最近观看优先`
                      : `共 ${count} 条记录 · 最近观看优先`}
                </FlutterText>
              </View>
            ) : null
          }
          ListEmptyComponent={
            <View
              style={{
                minHeight: Math.max(
                  0,
                  viewportHeight - (headerVisible ? headerHeight : 0),
                ),
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <SourceState
                title={filtered ? '没有找到相关记录' : '还没有观看记录'}
                icon={filtered ? 'searchOff' : 'history'}
                actions={
                  filtered ? (
                    <SourceStateAction
                      label="查看全部记录"
                      tonal
                      onPress={resetFilters}
                    />
                  ) : undefined
                }
              />
            </View>
          }
          renderItem={({ item: row }) =>
            row.entry ? (
              <View style={{ marginBottom: 2 }}>
                <HistoryPlaybackRecord
                  rules={rules}
                  engine={getRuleEngine()}
                  entry={row.entry}
                  width={tileWidth}
                  first={row.index === 0}
                  last={row.index === row.group.entries.length - 1}
                  editing={editing}
                  busy={clearing || deleting.has(row.entry.id)}
                  collectBusy={collecting.has(row.entry.id)}
                  collectType={
                    collections.find(
                      item => item.bangumi.id === row.entry!.bangumi.id,
                    )?.type ?? 0
                  }
                  onDetails={() =>
                    nav.push('Info', { bangumi: row.entry!.bangumi })
                  }
                  onDelete={() => remove(row.entry!)}
                  onCollect={type => void changeCollect(row.entry!, type)}
                />
              </View>
            ) : (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: 4,
                  paddingTop: 24,
                  paddingBottom: 12,
                }}
              >
                <FlutterText
                  variant="titleLarge"
                  accessibilityRole="header"
                  style={{ flex: 1, fontWeight: '700' }}
                >
                  {historyDateLabel(row.group.date)}
                </FlutterText>
                <FlutterText
                  variant="labelLarge"
                  style={{ color: colors.textSecondary }}
                >
                  {row.group.entries.length} 条
                </FlutterText>
              </View>
            )
          }
        />
      </View>
      {clearConfirm ? (
        <PageOverlay>
          <TreeDialog
            visible
            title="清空历史记录？"
            icon="deleteSweep"
            iconSize={24}
            inset={40}
            sourceActionsPadding
            onClose={() => setClearConfirm(false)}
            actions={
              <>
                <View style={{ minHeight: 48, justifyContent: 'center' }}>
                  <MaterialButton
                    label="取消"
                    kind="text"
                    minimumHeight={40}
                    onPress={() => setClearConfirm(false)}
                  />
                </View>
                <View style={{ minHeight: 48, justifyContent: 'center' }}>
                  <MaterialButton
                    label="清空全部"
                    danger
                    minimumHeight={40}
                    onPress={() => void clearAll()}
                  />
                </View>
              </>
            }
          >
            <FlutterText variant="bodyMedium">
              将删除全部 {entries.length}{' '}
              条观看记录，包括在线和缓存记录。此操作无法撤销。
            </FlutterText>
          </TreeDialog>
        </PageOverlay>
      ) : null}
    </View>
  );
}
function HistoryFilterButton({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const progress = useRef(new Animated.Value(selected ? 1 : 0)).current,
    reduced = useReducedMotion();
  useEffect(() => {
    Animated.timing(progress, {
      toValue: selected ? 1 : 0,
      duration: reduced ? 0 : 250,
      easing: easeInOutCubicEmphasized,
      useNativeDriver: false,
    }).start();
    return () => progress.stopAnimation();
  }, [selected, progress, reduced]);
  return (
    <Animated.View
      style={{
        borderRadius: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [12, 20],
        }),
        backgroundColor: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [colors.surface, colors.secondaryContainer],
        }),
        overflow: 'hidden',
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected }}
        onPress={onPress}
        style={({ pressed }) => ({
          minHeight: 48,
          paddingHorizontal: 20,
          paddingVertical: 12,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: pressed ? colors.text + '14' : 'transparent',
        })}
      >
        {selected ? (
          <AppIcon name="check" size={18} color={colors.onSecondaryContainer} />
        ) : null}
        <FlutterLabel
          variant="labelLarge"
          style={{
            fontWeight: selected ? '700' : '500',
            color: selected
              ? colors.onSecondaryContainer
              : colors.textSecondary,
          }}
        >
          {label}
        </FlutterLabel>
      </Pressable>
    </Animated.View>
  );
}
