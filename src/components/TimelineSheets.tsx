import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  SourceAdaptiveSheet,
  sourceSheetSize,
} from '@/components/SourcePickerSheet';
import { FlutterText as Text } from '@/components/FlutterText';
import { FlutterLabel } from '@/components/FlutterLabel';
import { MaterialChip } from '@/components/MaterialUi';
import { SettingsGroup, SettingsItem } from '@/components/SettingsGroup';
import { MaterialSwitch } from '@/components/MaterialSwitch';
import { useSettingsStore } from '@/stores/settings-store';
import { colors, useThemeColors } from '@/theme/colors';
import {
  timelineSeason,
  timelineSeasonLabel,
  timelineSortLabels,
  type TimelineSort,
} from '@/utils/timeline';

/** Source's20-year selector: future quarters disabled, active quarter tonal;
 * long content belongs to Gorhom's coordinated scroll view with final24pt gap.
 * SourceAdaptiveSheet owns the bottom safe area exactly once. */
export function TimelineSeasonSheet({
  visible,
  season,
  onSelect,
  onClose,
}: {
  visible: boolean;
  season: number;
  onSelect: (season: number) => void;
  onClose: () => void;
}) {
  useThemeColors();
  const { fontScale } = useWindowDimensions(),
    now = new Date();
  const current = timelineSeason(now),
    columns = fontScale * 14 > 21 ? 2 : 4;
  return (
    <SourceAdaptiveSheet
      visible={visible}
      title="放送季度"
      description={`正在查看 ${timelineSeasonLabel(season)}`}
      heightFactor={0.86}
      onClose={onClose}
    >
      <BottomSheetScrollView
        contentContainerStyle={{
          paddingHorizontal: 24,
          paddingBottom: 24,
          gap: 24,
        }}
      >
        {Array.from({ length: 20 }, (_, i) => now.getFullYear() - i).map(
          year => (
            <View key={year} style={{ gap: 8 }}>
              <Text
                variant="titleSmall"
                accessibilityRole="header"
                style={{
                  marginHorizontal: 16,
                  fontWeight: '600',
                  color: colors.primary,
                }}
              >
                {String(year)}
              </Text>
              <View
                style={{
                  padding: 8,
                  borderRadius: 24,
                  backgroundColor: colors.surface,
                  gap: 4,
                }}
              >
                {Array.from({ length: 4 / columns }, (_, row) => (
                  <View key={row} style={{ flexDirection: 'row', gap: 4 }}>
                    {Array.from(
                      { length: columns },
                      (_, i) => row * columns + i,
                    ).map(quarter => {
                      const value = year * 4 + quarter,
                        selected = value === season,
                        disabled = value > current;
                      return (
                        <Pressable
                          key={quarter}
                          accessibilityRole="button"
                          accessibilityLabel={`${['冬', '春', '夏', '秋'][quarter]}季`}
                          accessibilityState={{ disabled }}
                          disabled={disabled}
                          onPress={() => onSelect(value)}
                          style={({ pressed }) => ({
                            flex: 1,
                            minHeight: 48,
                            paddingHorizontal: 8,
                            paddingVertical: 12,
                            borderRadius: 24,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: selected
                              ? colors.secondaryContainer
                              : pressed
                                ? colors.text + '14'
                                : 'transparent',
                          })}
                        >
                          <FlutterLabel
                            variant="labelLarge"
                            numberOfLines={1}
                            style={{
                              color: disabled
                                ? colors.text + '61'
                                : selected
                                  ? colors.onSecondaryContainer
                                  : colors.text,
                            }}
                          >{`${['冬', '春', '夏', '秋'][quarter]}季`}</FlutterLabel>
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </View>
            </View>
          ),
        )}
      </BottomSheetScrollView>
    </SourceAdaptiveSheet>
  );
}

/** Source choice chips and64pt SwitchListTiles remain open while changing.
 * Natural content height is measured; max80% (100% compact landscape) leaves
 * every wrapped chip and last switch scrollable above the owned safe area. */
export function TimelineOptionsSheet({
  visible,
  sort,
  onSort,
  onClose,
}: {
  visible: boolean;
  sort: TimelineSort;
  onSort: (sort: TimelineSort) => void;
  onClose: () => void;
}) {
  useThemeColors();
  const dimensions = useWindowDimensions(),
    safe = useSafeAreaInsets();
  const { height } = sourceSheetSize(dimensions.width, dimensions.height, 0.8);
  const maxHeight =
    dimensions.width > dimensions.height && dimensions.height < 600
      ? dimensions.height
      : height;
  const [contentHeight, setContentHeight] = useState(384);
  const settings = useSettingsStore(s => s.settings),
    set = useSettingsStore(s => s.set);
  const filters = [
    ['timelineNotShowWatchedBangumis', '隐藏看过的番剧'],
    ['timelineNotShowAbandonedBangumis', '隐藏抛弃的番剧'],
    ['timelineOnlyShowWatchingBangumis', '只看正在追的番剧'],
  ] as const;
  return (
    <SourceAdaptiveSheet
      visible={visible}
      title="排序与筛选"
      onClose={onClose}
      snapHeights={[Math.min(maxHeight, 100 + safe.bottom + contentHeight)]}
    >
      <BottomSheetScrollView
        onContentSizeChange={(_w, h) =>
          setContentHeight(old => (Math.abs(old - h) > 0.5 ? h : old))
        }
        contentContainerStyle={{
          paddingHorizontal: 24,
          paddingBottom: 24,
          gap: 24,
        }}
      >
        <View style={{ gap: 8 }}>
          <Text
            variant="titleSmall"
            accessibilityRole="header"
            style={{
              marginHorizontal: 16,
              color: colors.primary,
              fontWeight: '600',
            }}
          >
            排序
          </Text>
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: 24,
              padding: 16,
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            {(Object.keys(timelineSortLabels) as TimelineSort[]).map(value => (
              <MaterialChip
                key={value}
                label={timelineSortLabels[value]}
                selected={sort === value}
                onPress={() => onSort(value)}
              />
            ))}
          </View>
        </View>
        <SettingsGroup title="显示范围">
          {filters.map(([key, label]) => (
            <SettingsItem
              key={key}
              title={label}
              checked={settings[key]}
              minimumHeight={64}
              onPress={() => set(key, !settings[key])}
              value={
                <MaterialSwitch
                  value={settings[key]}
                  onChange={value => set(key, value)}
                  accessible={false}
                />
              }
            />
          ))}
        </SettingsGroup>
      </BottomSheetScrollView>
    </SourceAdaptiveSheet>
  );
}
