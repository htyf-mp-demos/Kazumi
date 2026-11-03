import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  View,
  useWindowDimensions,
} from 'react-native';
import { BottomSheetFlatList } from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  SourceAdaptiveSheet,
  sourceSheetSize,
} from '@/components/SourcePickerSheet';
import { MaterialButton } from '@/components/MaterialUi';
import { FlutterText } from '@/components/FlutterText';
import { AppIcon } from '@/components/AppIcon';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useDownloadStore } from '@/services/download-manager';
import type { Road } from '@/collector/models/road';
import { colors, useThemeColors } from '@/theme/colors';

function DownloadTile({
  label,
  selected,
  downloaded,
  width,
  onPress,
}: {
  label: string;
  selected: boolean;
  downloaded: boolean;
  width: number;
  onPress: () => void;
}) {
  const reduced = useReducedMotion(),
    factor = useRef(new Animated.Value(selected ? 1 : 0)).current;
  useEffect(() => {
    const animation = Animated.timing(factor, {
      toValue: selected ? 1 : 0,
      duration: reduced ? 0 : 250,
      easing: Easing.bezier(0.645, 0.045, 0.355, 1),
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [selected, reduced, factor]);
  return (
    <Animated.View
      style={{
        width,
        height: 56,
        borderRadius: factor.interpolate({
          inputRange: [0, 1],
          outputRange: [16, 28],
        }),
        backgroundColor: factor.interpolate({
          inputRange: [0, 1],
          outputRange: [colors.surface, colors.secondaryContainer],
        }),
        overflow: 'hidden',
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}${downloaded ? '，已下载' : ''}`}
        accessibilityState={{ selected, disabled: downloaded }}
        disabled={downloaded}
        onPress={onPress}
        style={({ pressed }) => ({
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 8,
          backgroundColor: pressed ? colors.text + '14' : 'transparent',
        })}
      >
        <FlutterText
          variant="bodyMedium"
          numberOfLines={2}
          style={{
            width: '100%',
            textAlign: 'center',
            color: downloaded
              ? colors.outline
              : selected
                ? colors.onSecondaryContainer
                : colors.text,
          }}
        >
          {label}
        </FlutterText>
        {downloaded ? (
          <View style={{ position: 'absolute', top: 4, right: 4 }}>
            <AppIcon name="downloadDone" size={14} color={colors.outline} />
          </View>
        ) : (
          <Animated.View
            style={{
              position: 'absolute',
              top: 4,
              right: 4,
              transform: [{ scale: factor }],
            }}
          >
            <AppIcon
              name="checkCircle"
              size={14}
              color={colors.onSecondaryContainer}
            />
          </Animated.View>
        )}
      </Pressable>
    </Animated.View>
  );
}
/** Source DownloadEpisodeSheet's nested 60% initial size inside the 75% adaptive surface. */
export function DownloadEpisodeSheet({
  visible,
  road,
  bangumiId,
  pluginName,
  playingEpisode,
  playingRoad,
  roadIndex,
  onClose,
  onStart,
}: {
  visible: boolean;
  road?: Road;
  bangumiId: number;
  pluginName: string;
  playingEpisode: number;
  playingRoad: number;
  roadIndex: number;
  onClose: () => void;
  onStart: (indices: number[]) => void;
}) {
  useThemeColors();
  const { width, height, fontScale } = useWindowDimensions(),
    safe = useSafeAreaInsets(),
    tasks = useDownloadStore(state => state.tasks),
    [selected, setSelected] = useState(new Set<number>()),
    outer = sourceSheetSize(width, height),
    inner = Math.max(1, outer.height - 36 - safe.bottom),
    min = Math.max(0.3, Math.min(1, (240 * Math.max(1, fontScale)) / inner)),
    initial = Math.max(0.6, min) * inner + 36 + safe.bottom,
    snaps = [
      ...new Set([
        min * inner + 36 + safe.bottom,
        initial,
        Math.max(0.9, min) * inner + 36 + safe.bottom,
      ]),
    ].sort((a, b) => a - b),
    columns = Math.max(1, Math.ceil((outer.width - 48) / 168)),
    cellWidth = (outer.width - 48 - (columns - 1) * 8) / columns,
    data = road?.data ?? [],
    downloaded = new Set(
      tasks
        .filter(
          task =>
            task.bangumi.id === bangumiId &&
            task.pluginName === pluginName &&
            ['complete', 'downloading', 'queued'].includes(task.state),
        )
        .map(
          task =>
            task.episodePageUrl ??
            ((task.roadIndex ?? 0) === roadIndex
              ? data[task.episodeIndex]
              : task.url),
        ),
    ),
    selectable = data.flatMap((url, index) =>
      downloaded.has(url) ? [] : [index],
    ),
    count = data.length - selectable.length,
    all = selectable.length > 0 && selected.size === selectable.length;
  useEffect(() => {
    if (visible) setSelected(new Set());
  }, [visible, roadIndex]);
  return (
    <SourceAdaptiveSheet
      visible={visible}
      title="下载选集"
      description={
        count
          ? `${data.length} 集 · 已下载 ${count} 集`
          : `共 ${data.length} 集`
      }
      onClose={onClose}
      snapHeights={snaps}
      initialSnap={snaps.indexOf(initial)}
    >
      <BottomSheetFlatList
        style={{ flex: 1 }}
        key={columns}
        data={data}
        numColumns={columns}
        keyExtractor={(_url: string, index: number) => String(index)}
        initialScrollIndex={
          visible && playingRoad === roadIndex && data.length
            ? Math.floor(
                Math.max(0, Math.min(playingEpisode, data.length - 1)) /
                  columns,
              )
            : undefined
        }
        getItemLayout={(_data: unknown, index: number) => ({
          length: 64,
          offset: 64 * index,
          index,
        })}
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 16 }}
        columnWrapperStyle={columns > 1 ? { gap: 8 } : undefined}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        renderItem={({ item: url, index }: { item: string; index: number }) => (
          <DownloadTile
            label={road?.identifier[index] ?? `第${index + 1}集`}
            selected={selected.has(index)}
            downloaded={downloaded.has(url)}
            width={cellWidth}
            onPress={() =>
              setSelected(old => {
                const next = new Set(old);
                if (next.has(index)) next.delete(index);
                else next.add(index);
                return next;
              })
            }
          />
        )}
      />
      <View
        style={{
          paddingHorizontal: 24,
          paddingBottom: 24,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 24,
        }}
      >
        <View style={{ minWidth: 56 * fontScale + 24 }}>
          <MaterialButton
            kind="text"
            minimumHeight={48}
            label={all ? '取消全选' : '全选'}
            disabled={!selectable.length}
            onPress={() => setSelected(new Set(all ? [] : selectable))}
          />
        </View>
        <View style={{ flex: 1 }}>
          <MaterialButton
            icon="download"
            minimumHeight={48}
            label={selected.size ? `下载 ${selected.size} 集` : '选择集数'}
            disabled={!selected.size}
            onPress={() => {
              const indices = [...selected].sort((a, b) => a - b);
              onClose();
              onStart(indices);
            }}
          />
        </View>
      </View>
    </SourceAdaptiveSheet>
  );
}
