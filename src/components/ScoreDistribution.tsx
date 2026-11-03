import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import { FlutterText as Text } from '@/components/FlutterText';
import { colors, useThemeColors } from '@/theme/colors';
/** Source wide-header score chart: 20pt bars, 2:1 extent and transient percent tooltip. */
export function ScoreDistribution({
  counts,
  totalVotes,
}: {
  counts: number[];
  totalVotes?: number;
}) {
  useThemeColors();
  const [selected, setSelected] = useState(-1),
    [width, setWidth] = useState(200);
  const max = Math.max(1, ...counts),
    total = totalVotes ?? counts.reduce((a, b) => a + b, 0);
  const select = (x: number) =>
    setSelected(
      Math.max(0, Math.min(9, Math.floor((x / Math.max(1, width)) * 10))),
    );
  return (
    <View>
      <Text variant="bodyMedium" style={{ color: colors.text }}>
        {'  评分透视:'}
      </Text>
      <Pressable
        accessibilityRole="adjustable"
        accessibilityLabel="评分分布"
        accessibilityValue={{
          min: 1,
          max: 10,
          now: Math.max(1, selected + 1),
          text:
            selected < 0
              ? '选择分数查看人数'
              : `${selected + 1} 分 ${counts[selected] ?? 0} 人`,
        }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={event =>
          setSelected(value =>
            Math.max(
              0,
              Math.min(
                9,
                value + (event.nativeEvent.actionName === 'increment' ? 1 : -1),
              ),
            ),
          )
        }
        onLayout={event => setWidth(event.nativeEvent.layout.width)}
        onPressIn={event => select(event.nativeEvent.locationX)}
        onTouchMove={event => select(event.nativeEvent.locationX)}
        onPressOut={() => setSelected(-1)}
        style={{ marginTop: 16, width: '100%', aspectRatio: 2 }}
      >
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            bottom: 30,
            flexDirection: 'row',
            alignItems: 'flex-end',
          }}
        >
          {Array.from({ length: 10 }, (_, index) => (
            <View
              key={index}
              style={{
                flex: 1,
                height: '100%',
                justifyContent: 'flex-end',
                alignItems: 'center',
              }}
            >
              <VoteBar
                fraction={(counts[index] ?? 0) / max}
                selected={selected === index}
              />
            </View>
          ))}
        </View>
        <View
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            height: 30,
            flexDirection: 'row',
          }}
        >
          {Array.from({ length: 10 }, (_, index) => (
            <View
              key={index}
              style={{ flex: 1, paddingTop: 10, alignItems: 'center' }}
            >
              <Text variant="bodyMedium" style={{ color: colors.text }}>
                {index + 1}
              </Text>
            </View>
          ))}
        </View>
        {selected >= 0 ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              bottom: Math.max(
                30,
                ((width / 2 - 30) * (counts[selected] ?? 0)) / max + 38,
              ),
              alignSelf: 'center',
              paddingHorizontal: 16,
              paddingVertical: 8,
              borderRadius: 4,
              backgroundColor: colors.inverseSurface,
            }}
          >
            <Text
              variant="bodyMedium"
              style={{ color: colors.inverseOnSurface }}
            >{`${total ? (((counts[selected] ?? 0) / total) * 100).toFixed(2) : '0.00'}% (${counts[selected] ?? 0}人)`}</Text>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}
function VoteBar({
  fraction,
  selected,
}: {
  fraction: number;
  selected: boolean;
}) {
  const progress = useRef(new Animated.Value(selected ? 1 : 0)).current;
  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: selected ? 1 : 0,
      duration: 80,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, selected]);
  return (
    <Animated.View
      style={{
        width: 20,
        height: `${fraction * 100}%`,
        borderTopLeftRadius: 5,
        borderTopRightRadius: 5,
        backgroundColor: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [colors.text + '61', colors.primary],
        }),
      }}
    />
  );
}
