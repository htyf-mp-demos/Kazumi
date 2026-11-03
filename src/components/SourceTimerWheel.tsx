import { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { FlutterText } from './FlutterText';
import { useThemeColors } from '@/theme/colors';
/** RN snapping-scroll adapter for Source CupertinoPicker's fixed40pt rows.
 * Domains/events are source-aligned; native cylindrical projection/physics,
 * magnifier/overlay pixels and accessibility remain acceptance items. */
export function SourceTimerWheel({
  label,
  count,
  value,
  onChange,
}: {
  label: string;
  count: number;
  value: number;
  onChange: (value: number) => void;
}) {
  const palette = useThemeColors(),
    scroll = useRef<ScrollView>(null),
    [height, setHeight] = useState(172),
    latest = useRef(value),
    positioned = useRef(false);
  useEffect(() => {
    if (!positioned.current || value !== latest.current) {
      scroll.current?.scrollTo({ y: value * 40, animated: false });
      latest.current = value;
    }
    positioned.current = true;
  }, [value]);
  const change = (next: number) => {
    const selected = Math.max(0, Math.min(count - 1, next));
    if (selected !== latest.current) {
      latest.current = selected;
      onChange(selected);
    }
  };
  return (
    <View
      style={{ flex: 1, overflow: 'hidden' }}
      onLayout={event => setHeight(event.nativeEvent.layout.height)}
    >
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: (height - 40) / 2,
          height: 40,
          borderRadius: 8,
          backgroundColor: palette.text + '0a',
        }}
      />
      <ScrollView
        ref={scroll}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{
          min: 0,
          max: count - 1,
          now: value,
          text: String(value).padStart(2, '0'),
        }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={event => {
          const selected = Math.max(
            0,
            Math.min(
              count - 1,
              latest.current +
                (event.nativeEvent.actionName === 'increment' ? 1 : -1),
            ),
          );
          scroll.current?.scrollTo({ y: selected * 40, animated: true });
          change(selected);
        }}
        showsVerticalScrollIndicator={false}
        snapToInterval={40}
        decelerationRate="fast"
        bounces={false}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingVertical: Math.max(0, (height - 40) / 2),
        }}
        onScroll={event =>
          change(Math.round(event.nativeEvent.contentOffset.y / 40))
        }
        onMomentumScrollEnd={event =>
          change(Math.round(event.nativeEvent.contentOffset.y / 40))
        }
      >
        {Array.from({ length: count }, (_, index) => (
          <View
            key={index}
            style={{
              height: 40,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <FlutterText
              allowFontScaling
              style={{ fontSize: 20, color: palette.text }}
            >
              {String(index).padStart(2, '0')}
            </FlutterText>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
