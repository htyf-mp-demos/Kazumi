import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Keyboard, Pressable, View, useWindowDimensions } from 'react-native';
import {
  BottomSheetScrollView,
  BottomSheetTextInput,
} from '@gorhom/bottom-sheet';
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  SourceAdaptiveSheet,
  sourceSheetSize,
} from '@/components/SourcePickerSheet';
import { FlutterText as Text } from '@/components/FlutterText';
import { FlutterLabel } from '@/components/FlutterLabel';
import { AppIcon } from '@/components/AppIcon';
import { MaterialSwitch } from '@/components/MaterialSwitch';
import { SearchIconButton, SearchTextButton } from '@/components/SearchWidgets';
import { SourceDropdown } from '@/components/SourceDropdown';
import { SourceRangeSlider } from '@/components/SourceRangeSlider';
import { SearchDateRangePicker } from '@/components/SearchDateRangePicker';
import {
  sourceSearchEmpty,
  sourceSearchRangeValid,
  sourceSearchRankToken,
  sourceSearchScoreToken,
  sourceSearchSortLabels,
  type SourceSearchState,
} from '@/utils/source-search';
import { useSettingsStore } from '@/stores/settings-store';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useKeyboardAppearance } from '@/hooks/useKeyboardAppearance';
import { cubic } from '@/theme/source-motion';
import { colors, useThemeColors } from '@/theme/colors';

export type SearchFilterResult = {
  state: SourceSearchState;
  hideWatched: boolean;
  hideAbandoned: boolean;
};
const defaultTags = [
  '日常',
  '原创',
  '校园',
  '搞笑',
  '奇幻',
  '百合',
  '恋爱',
  '悬疑',
  '热血',
  '后宫',
  '机战',
  '轻改',
  '偶像',
  '治愈',
  '异世界',
];
const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));
function safeRange(start: number, end: number, min: number, max: number) {
  const a = clamp(start, min, max),
    b = clamp(end, min, max);
  return a <= b ? [a, b] : [b, a];
}

/** Source sheet owns a private draft. Confirm commits after dismissal; reset
 * keeps id/keyword; dismiss/backdrop/back never mutates the search controller. */
export function SearchFilterSheet({
  initial,
  onClose,
  onApply,
}: {
  initial: SearchFilterResult;
  onClose: () => void;
  onApply: (value: SearchFilterResult) => void;
}) {
  useThemeColors();
  const keyboardAppearance = useKeyboardAppearance();
  const [draft, setDraft] = useState(initial.state),
    [hideWatched, setHideWatched] = useState(initial.hideWatched),
    [hideAbandoned, setHideAbandoned] = useState(initial.hideAbandoned);
  const [tag, setTag] = useState(''),
    [tagFocused, setTagFocused] = useState(false),
    [visible, setVisible] = useState(true),
    [dates, setDates] = useState(false),
    [keyboard, setKeyboard] = useState(0);
  const pending = useRef<SearchFilterResult | null>(null),
    dismissed = useRef(false),
    dimensions = useWindowDimensions(),
    system = useSettingsStore(s => s.settings.useSystemFont);
  const shortWindow =
    keyboard > 0 &&
    sourceSheetSize(dimensions.width, dimensions.height, 0.9).height -
      keyboard -
      36 <
      280;
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', e =>
        setKeyboard(e.endCoordinates.height),
      ),
      hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const finish = () => {
    if (dismissed.current) return;
    dismissed.current = true;
    if (pending.current) onApply(pending.current);
    else onClose();
  };
  const patch = (change: Partial<SourceSearchState>) =>
    setDraft(old => ({ ...old, ...change }));
  const addTag = () => {
    const value = tag.trim();
    if (!value || draft.tags.includes(value)) return;
    patch({ tags: [...draft.tags, value] });
    setTag('');
    Keyboard.dismiss();
  };
  const now = useRef(new Date()).current;
  const seasons = useMemo(() => {
    const values: { value: string; label: string }[] = [
      { value: '', label: '不限季度' },
    ];
    for (let year = now.getFullYear(); year >= now.getFullYear() - 19; year--)
      for (let q = 4; q >= 1; q--)
        if (now > new Date(year, (q - 1) * 3, 1))
          values.push({
            value: `${year}Q${q}`,
            label: `${year} ${['冬季', '春季', '夏季', '秋季'][q - 1]}`,
          });
    return values;
  }, [now]);
  const seasonOptions =
    draft.season && !seasons.some(s => s.value === draft.season)
      ? [
          seasons[0],
          { value: draft.season, label: draft.season },
          ...seasons.slice(1),
        ]
      : seasons;
  const dateSummary =
    draft.season ||
    (draft.dateRange
      ? `${draft.dateRange.start} 至 ${draft.dateRange.end}`
      : '不限日期');
  const score = safeRange(
      draft.scoreRange?.min ?? 0,
      draft.scoreRange?.max ?? 10,
      0,
      10,
    ),
    rank = safeRange(
      Number(draft.rankRange?.min ?? 1),
      Number(draft.rankRange?.max ?? 10000),
      1,
      10000,
    );
  const scoreValid = sourceSearchRangeValid(draft.scoreRange),
    rankValid = sourceSearchRangeValid(draft.rankRange);
  const scoreSummary = [
    scoreValid ? `评分 ${sourceSearchScoreToken(draft.scoreRange!)}` : '',
    rankValid ? `排名 ${sourceSearchRankToken(draft.rankRange!)}` : '',
    draft.scoreRange === null && draft.rankRange === null ? '不限' : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <>
      <SourceAdaptiveSheet
        visible={visible}
        active={!dates}
        title="筛选番剧"
        heightFactor={0.9}
        showHeader={!shortWindow}
        onClose={finish}
        onDismissed={finish}
      >
        <BottomSheetScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{
            paddingHorizontal: 24,
            paddingTop: 8,
            paddingBottom: 16,
          }}
        >
          {draft.id ? (
            <View
              style={{
                minHeight: 72,
                flexDirection: 'row',
                alignItems: 'center',
                marginBottom: 8,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text variant="bodyLarge" style={{ color: colors.text }}>
                  当前按编号定位番剧
                </Text>
                <Text
                  variant="bodyMedium"
                  style={{ color: colors.textSecondary }}
                >
                  清除编号后，可以组合其他条件查找。
                </Text>
              </View>
              <SearchTextButton
                label="清除编号"
                onPress={() => patch({ id: '' })}
              />
            </View>
          ) : null}
          <SourceDropdown
            label="排序方式"
            value={draft.sort}
            options={Object.entries(sourceSearchSortLabels).map(
              ([value, label]) => ({ value, label: `按${label}排序` }),
            )}
            onChange={sort => patch({ sort })}
          />
          <View style={{ height: 16 }} />
          <FilterGroup
            title="题材标签"
            summary={draft.tags.length ? draft.tags.join('、') : '不限题材'}
            initiallyExpanded={draft.tags.length > 0}
          >
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                columnGap: 8,
                rowGap: 4,
              }}
            >
              {[...new Set([...defaultTags, ...draft.tags])].map(value => (
                <FilterChip
                  key={value}
                  label={value}
                  selected={draft.tags.includes(value)}
                  onPress={() =>
                    patch({
                      tags: draft.tags.includes(value)
                        ? draft.tags.filter(t => t !== value)
                        : [...draft.tags, value],
                    })
                  }
                />
              ))}
            </View>
            <View style={{ height: 12 }} />
            <View
              style={{
                minHeight: 56,
                borderRadius: 16,
                backgroundColor: colors.surface,
                paddingLeft: 12,
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <View style={{ flex: 1 }}>
                <Text
                  variant={tagFocused || tag ? 'bodySmall' : 'bodyLarge'}
                  style={{
                    position: tagFocused || tag ? 'relative' : 'absolute',
                    top: tagFocused || tag ? 0 : 4,
                    color: colors.textSecondary,
                  }}
                >
                  自定义标签
                </Text>
                <BottomSheetTextInput
                  accessibilityLabel="自定义标签"
                  value={tag}
                  onChangeText={setTag}
                  onFocus={() => setTagFocused(true)}
                  onBlur={() => setTagFocused(false)}
                  returnKeyType="done"
                  autoCapitalize="none"
                  autoCorrect
                  keyboardAppearance={keyboardAppearance}
                  onSubmitEditing={addTag}
                  style={{
                    fontFamily: system ? undefined : 'MI_Sans_Regular',
                    color: colors.text,
                    fontSize: 16,
                    lineHeight: 24,
                    letterSpacing: 0.5,
                    minHeight: 32,
                    padding: 0,
                  }}
                />
              </View>
              <SearchIconButton label="添加标签" icon="add" onPress={addTag} />
            </View>
          </FilterGroup>
          <Divider />
          <FilterGroup
            title="放送时间"
            summary={`${dateSummary}${draft.weekdays.length ? ` · 已选 ${draft.weekdays.length} 天` : ''}`}
            initiallyExpanded={
              !!draft.season ||
              draft.dateRange !== null ||
              draft.weekdays.length > 0
            }
          >
            <SourceDropdown
              label="放送季度"
              value={draft.season}
              options={seasonOptions}
              onChange={season => patch({ season, dateRange: null })}
            />
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 8,
                marginTop: 8,
              }}
            >
              <SearchTextButton
                label="自定义日期"
                icon="dateRangeOutline"
                onPress={() => {
                  Keyboard.dismiss();
                  setDates(true);
                }}
              />
              {draft.dateRange || draft.season ? (
                <SearchTextButton
                  label="清除日期"
                  onPress={() => patch({ season: '', dateRange: null })}
                />
              ) : null}
            </View>
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                columnGap: 8,
                rowGap: 4,
                marginTop: 8,
              }}
            >
              {[1, 2, 3, 4, 5, 6, 7].map(day => (
                <FilterChip
                  key={day}
                  label={`周${'一二三四五六日'[day - 1]}`}
                  selected={draft.weekdays.includes(day)}
                  showCheck={false}
                  onPress={() =>
                    patch({
                      weekdays: draft.weekdays.includes(day)
                        ? draft.weekdays.filter(d => d !== day)
                        : [...draft.weekdays, day].sort((a, b) => a - b),
                    })
                  }
                />
              ))}
            </View>
          </FilterGroup>
          <Divider />
          <FilterGroup
            title="评分与排名"
            summary={scoreSummary}
            initiallyExpanded={
              draft.scoreRange !== null || draft.rankRange !== null
            }
          >
            <FilterSwitch
              label="限定评分"
              value={scoreValid}
              onChange={enabled =>
                patch({ scoreRange: enabled ? { min: 7, max: 10 } : null })
              }
            />
            {scoreValid ? (
              <>
                <SourceRangeSlider
                  label="评分"
                  min={0}
                  max={10}
                  start={score[0]}
                  end={score[1]}
                  divisions={20}
                  format={n => n.toFixed(1)}
                  onChange={(min, max) => patch({ scoreRange: { min, max } })}
                />
                <Text variant="bodyMedium" style={{ color: colors.text }}>
                  评分 {sourceSearchScoreToken(draft.scoreRange!)}
                </Text>
              </>
            ) : null}
            <FilterSwitch
              label="限定排名"
              value={rankValid}
              onChange={enabled =>
                patch({ rankRange: enabled ? { min: '1', max: '5000' } : null })
              }
            />
            {rankValid ? (
              <>
                <SourceRangeSlider
                  label="排名"
                  min={1}
                  max={10000}
                  start={rank[0]}
                  end={rank[1]}
                  divisions={100}
                  format={n => String(Math.round(n))}
                  onChange={(min, max) =>
                    patch({
                      rankRange: {
                        min: String(Math.round(min)),
                        max: String(Math.round(max)),
                      },
                    })
                  }
                />
                <Text variant="bodyMedium" style={{ color: colors.text }}>
                  排名 {sourceSearchRankToken(draft.rankRange!)}
                </Text>
              </>
            ) : null}
          </FilterGroup>
          <Divider />
          <FilterGroup
            title="收藏状态"
            summary={[
              hideWatched ? '隐藏已看' : '',
              hideAbandoned ? '隐藏已弃' : '',
              !hideWatched && !hideAbandoned ? '显示全部' : '',
            ]
              .filter(Boolean)
              .join(' · ')}
            initiallyExpanded={hideWatched || hideAbandoned}
          >
            <FilterSwitch
              label="隐藏看过的番剧"
              value={hideWatched}
              onChange={setHideWatched}
            />
            <FilterSwitch
              label="隐藏抛弃的番剧"
              value={hideAbandoned}
              onChange={setHideAbandoned}
            />
          </FilterGroup>
        </BottomSheetScrollView>
        {!shortWindow ? (
          <View
            style={{
              paddingHorizontal: 24,
              paddingTop: 12,
              paddingBottom: 24,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 16,
            }}
          >
            <SearchTextButton
              label="重置"
              onPress={() => {
                setDraft(old => ({
                  ...sourceSearchEmpty(),
                  id: old.id,
                  keyword: old.keyword,
                }));
                setHideWatched(false);
                setHideAbandoned(false);
                setTag('');
              }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="查看结果"
              onPress={() => {
                pending.current = { state: draft, hideWatched, hideAbandoned };
                Keyboard.dismiss();
                setVisible(false);
              }}
              style={{
                flex: 1,
                minHeight: 56,
                paddingHorizontal: 24,
                paddingVertical: 16,
                borderRadius: 28,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.primary,
              }}
            >
              {({ pressed }) => (
                <>
                  {pressed ? (
                    <View
                      pointerEvents="none"
                      style={{
                        position: 'absolute',
                        inset: 0,
                        borderRadius: 28,
                        backgroundColor: colors.onPrimary + '1a',
                      }}
                    />
                  ) : null}
                  <FlutterLabel
                    variant="labelLarge"
                    style={{ color: colors.onPrimary }}
                  >
                    查看结果
                  </FlutterLabel>
                </>
              )}
            </Pressable>
          </View>
        ) : null}
      </SourceAdaptiveSheet>
      {dates ? (
        <SearchDateRangePicker
          initial={draft.dateRange}
          onClose={() => setDates(false)}
          onApply={value => {
            setDates(false);
            patch({ season: '', dateRange: value });
          }}
        />
      ) : null}
    </>
  );
}
function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.border }} />;
}
function FilterSwitch({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={({ pressed }) => ({
        minHeight: 56,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
        backgroundColor: pressed ? colors.text + '14' : 'transparent',
      })}
    >
      <Text variant="bodyLarge" style={{ flex: 1, color: colors.text }}>
        {label}
      </Text>
      <MaterialSwitch value={value} onChange={onChange} accessible={false} />
    </Pressable>
  );
}
function FilterChip({
  label,
  selected,
  onPress,
  showCheck = true,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  showCheck?: boolean;
}) {
  const { fontScale } = useWindowDimensions(),
    labelPadding = 8 - 4 * Math.max(0, Math.min(1, fontScale - 1));
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={{ minHeight: 48, justifyContent: 'center' }}
    >
      {({ pressed }) => (
        <View
          style={{
            paddingHorizontal: 7,
            paddingVertical: 7,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: selected ? 'transparent' : colors.border,
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: selected
              ? colors.secondaryContainer
              : 'transparent',
          }}
        >
          {pressed ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                inset: 0,
                borderRadius: 8,
                backgroundColor:
                  (selected ? colors.onSecondaryContainer : colors.text) + '1a',
              }}
            />
          ) : null}
          {selected && showCheck ? (
            <AppIcon
              name="check"
              size={Math.max(16, 20.02 * fontScale)}
              color={colors.onSecondaryContainer}
            />
          ) : null}
          <FlutterLabel
            variant="labelLarge"
            style={{
              marginHorizontal: labelPadding,
              color: selected ? colors.onSecondaryContainer : colors.text,
            }}
          >
            {label}
          </FlutterLabel>
        </View>
      )}
    </Pressable>
  );
}
function FilterGroup({
  title,
  summary,
  initiallyExpanded,
  children,
}: {
  title: string;
  summary: string;
  initiallyExpanded: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(initiallyExpanded),
    [mounted, setMounted] = useState(initiallyExpanded),
    current = useRef(open);
  current.current = open;
  const progress = useSharedValue(open ? 1 : 0),
    height = useSharedValue(0),
    reduced = useReducedMotion();
  const finish = useCallback(() => {
    if (!current.current) setMounted(false);
  }, []);
  useEffect(() => {
    if (open) setMounted(true);
    cancelAnimation(progress);
    const target = open ? 1 : 0;
    progress.value = withTiming(
      target,
      {
        duration: reduced ? 0 : 200 * Math.abs(target - progress.value),
        easing: Easing.linear,
      },
      done => {
        if (done && !target) runOnJS(finish)();
      },
    );
    return () => cancelAnimation(progress);
  }, [open, progress, reduced, finish]);
  const body = useAnimatedStyle(() => ({
    height: height.value * cubic(progress.value, 0.42, 0, 1, 1),
  }));
  const arrow = useAnimatedStyle(() => ({
    transform: [{ rotate: `${cubic(progress.value, 0.42, 0, 1, 1) * 180}deg` }],
  }));
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}，${summary}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(v => !v)}
        style={({ pressed }) => ({
          minHeight: 88,
          paddingHorizontal: 4,
          paddingVertical: 8,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 16,
          backgroundColor: pressed ? colors.text + '14' : 'transparent',
        })}
      >
        <View style={{ flex: 1 }}>
          <Text
            variant="bodyLarge"
            style={{ color: open ? colors.primary : colors.text }}
          >
            {title}
          </Text>
          <Text variant="bodyMedium" style={{ color: colors.textSecondary }}>
            {summary}
          </Text>
        </View>
        <Animated.View style={arrow}>
          <AppIcon
            name="downloadExpand"
            size={24}
            color={open ? colors.primary : colors.textSecondary}
          />
        </Animated.View>
      </Pressable>
      <Animated.View style={[{ overflow: 'hidden' }, body]}>
        {mounted ? (
          <View
            onLayout={e => {
              height.value = e.nativeEvent.layout.height;
            }}
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: 0,
              paddingHorizontal: 4,
              paddingBottom: 20,
            }}
          >
            {children}
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}
