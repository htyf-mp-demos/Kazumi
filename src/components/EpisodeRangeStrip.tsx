import { useCallback, useLayoutEffect, useRef } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { FlutterText } from './FlutterText';
import { useThemeColors } from '@/theme/colors';
import { episodeRanges } from '@/utils/episode-ranges';

export function EpisodeRangeStrip({
  gutter,
  count,
  selected,
  active,
  height,
  reduced,
  onSelect,
}: {
  gutter: number;
  count: number;
  selected: number;
  active?: number;
  height: number;
  reduced?: boolean;
  onSelect: (index: number) => void;
}) {
  const palette = useThemeColors();
  const ranges = episodeRanges(count);
  const scroll = useRef<ScrollView>(null);
  const viewport = useRef(0);
  const offset = useRef(0);
  const initial = useRef(true);
  const positions = useRef(new Map<number, { x: number; width: number }>());
  const reveal = useCallback(() => {
    const item = positions.current.get(selected);
    const width = viewport.current;
    if (!item || !width) return;
    const first = initial.current;
    initial.current = false;
    if (
      !first &&
      item.x >= offset.current &&
      item.x + item.width <= offset.current + width
    )
      return;
    scroll.current?.scrollTo({
      x: Math.max(0, item.x - width / 4),
      animated: !first && !reduced,
    });
  }, [selected, reduced]);
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(reveal);
    return () => cancelAnimationFrame(frame);
  }, [reveal, ranges.length]);
  return (
    <View style={{ height, marginHorizontal: gutter, marginBottom: 10 }}>
      <ScrollView
        horizontal
        ref={scroll}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ alignItems: 'center', gap: 6 }}
        onScroll={e => {
          offset.current = e.nativeEvent.contentOffset.x;
        }}
        scrollEventThrottle={16}
        onLayout={e => {
          viewport.current = e.nativeEvent.layout.width;
          reveal();
        }}
      >
        {Array.from({ length: ranges.length }, (_, i) => {
          const { start, end } = ranges.bounds(i);
          const checked = selected === i;
          return (
            <Pressable
              key={i}
              testID={`episode-range-${i}`}
              accessibilityRole="button"
              accessibilityState={{ selected: checked }}
              onLayout={e => {
                positions.current.set(i, e.nativeEvent.layout);
                if (i === selected) reveal();
              }}
              onPress={() => onSelect(i)}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: checked ? height / 2 : 12,
                opacity: pressed ? 0.8 : 1,
                backgroundColor: checked
                  ? palette.secondaryContainer
                  : palette.surfaceContainer,
              })}
            >
              {i === active && !checked ? (
                <View
                  testID="episode-range-playing"
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: palette.primary,
                  }}
                />
              ) : null}
              <FlutterText
                variant="labelMedium"
                style={{
                  fontWeight: checked ? '700' : '500',
                  fontVariant: ['tabular-nums'],
                  color: checked
                    ? palette.onSecondaryContainer
                    : palette.textSecondary,
                }}
              >{`${start + 1}–${end}`}</FlutterText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
