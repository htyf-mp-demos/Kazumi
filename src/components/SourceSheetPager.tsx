import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type EffectCallback,
  type ReactNode,
} from 'react';
import { Animated, Easing, Pressable, ScrollView, View } from 'react-native';
import { FlutterLabel } from '@/components/FlutterLabel';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { colors, useThemeColors } from '@/theme/colors';

const ActivePage = createContext(true);
/** Gorhom public focusHook: only the visible page owns the vertical scroll ref. */
export function useSheetPageFocus(effect: EffectCallback) {
  const active = useContext(ActivePage);
  useEffect(() => (active ? effect() : undefined), [active, effect]);
}
export function SourceSheetPager({
  labels,
  width,
  active,
  children,
}: {
  labels: readonly string[];
  width: number;
  active: boolean;
  children: (index: number) => ReactNode;
}) {
  useThemeColors();
  const pager = useRef<ScrollView>(null),
    position = useRef(new Animated.Value(0)).current,
    programmatic = useRef(false),
    current = useRef(0),
    generation = useRef(0),
    animationDone = useRef(false),
    targetOffset = useRef(0),
    nativeOffset = useRef(0);
  const [selected, setSelected] = useState(0),
    reduced = useReducedMotion();
  useEffect(() => {
    const id = position.addListener(({ value }) => {
      if (programmatic.current)
        pager.current?.scrollTo({ x: value * width, animated: false });
    });
    return () => {
      position.removeListener(id);
      position.stopAnimation();
    };
  }, [position, width]);
  useEffect(
    () =>
      pager.current?.scrollTo({ x: current.current * width, animated: false }),
    [width],
  );
  function select(index: number) {
    const request = ++generation.current;
    position.stopAnimation();
    programmatic.current = true;
    animationDone.current = false;
    targetOffset.current = index * width;
    current.current = index;
    setSelected(index);
    Animated.timing(position, {
      toValue: index,
      duration: reduced ? 0 : 300,
      easing: Easing.bezier(0.25, 0.1, 0.25, 1),
      useNativeDriver: false,
    }).start(() => {
      if (generation.current === request) {
        animationDone.current = true;
        if (Math.abs(nativeOffset.current - targetOffset.current) < 0.5)
          programmatic.current = false;
      }
    });
  }
  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 24, paddingBottom: 16 }}>
        <View style={{ height: 40, flexDirection: 'row', gap: 2 }}>
          {labels.map((label, index) => (
            <ConnectedSegment
              key={label}
              label={label}
              index={index}
              count={labels.length}
              position={position}
              selected={selected === index}
              onPress={() => select(index)}
            />
          ))}
        </View>
      </View>
      <Animated.ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        directionalLockEnabled
        showsHorizontalScrollIndicator={false}
        style={{ flex: 1 }}
        contentContainerStyle={{ height: '100%' }}
        scrollEventThrottle={16}
        onScrollBeginDrag={() => {
          generation.current++;
          position.stopAnimation();
          programmatic.current = false;
        }}
        onScroll={event => {
          nativeOffset.current = event.nativeEvent.contentOffset.x;
          if (
            programmatic.current &&
            animationDone.current &&
            Math.abs(nativeOffset.current - targetOffset.current) < 0.5
          )
            programmatic.current = false;
          if (!programmatic.current)
            position.setValue(
              event.nativeEvent.contentOffset.x / Math.max(1, width),
            );
        }}
        onMomentumScrollEnd={event => {
          const index = Math.max(
            0,
            Math.min(
              labels.length - 1,
              Math.round(
                event.nativeEvent.contentOffset.x / Math.max(1, width),
              ),
            ),
          );
          current.current = index;
          setSelected(index);
        }}
      >
        {labels.map((label, index) => (
          <View
            key={label}
            accessibilityElementsHidden={!active || selected !== index}
            importantForAccessibility={
              active && selected === index ? 'auto' : 'no-hide-descendants'
            }
            style={{ width, height: '100%' }}
          >
            <ActivePage.Provider value={active && selected === index}>
              {children(index)}
            </ActivePage.Provider>
          </View>
        ))}
      </Animated.ScrollView>
    </View>
  );
}
function ConnectedSegment({
  label,
  index,
  count,
  position,
  selected,
  onPress,
}: {
  label: string;
  index: number;
  count: number;
  position: Animated.Value;
  selected: boolean;
  onPress: () => void;
}) {
  const press = useRef(new Animated.Value(0)).current,
    reduced = useReducedMotion();
  const [selection, setSelection] = useState(selected ? 1 : 0);
  const progress = position.interpolate({
    inputRange: [index - 1, index, index + 1],
    outputRange: [0, 1, 0],
    extrapolate: 'clamp',
  });
  useEffect(() => {
    const id = position.addListener(({ value }) =>
      setSelection(Math.max(0, 1 - Math.abs(value - index))),
    );
    return () => position.removeListener(id);
  }, [position, index]);
  useEffect(() => () => press.stopAnimation(), [press]);
  const normal = Animated.add(8, Animated.multiply(12, progress)),
    inner = Animated.add(
      normal,
      Animated.multiply(
        Animated.multiply(Animated.subtract(4, normal), press),
        Animated.subtract(1, progress),
      ),
    );
  function highlight(value: number) {
    Animated.timing(press, {
      toValue: value,
      duration: reduced ? 0 : 180,
      easing: Easing.bezier(0.215, 0.61, 0.355, 1),
      useNativeDriver: false,
    }).start();
  }
  return (
    <Animated.View
      style={{
        flex: 1,
        overflow: 'hidden',
        borderTopLeftRadius: index === 0 ? 20 : inner,
        borderBottomLeftRadius: index === 0 ? 20 : inner,
        borderTopRightRadius: index === count - 1 ? 20 : inner,
        borderBottomRightRadius: index === count - 1 ? 20 : inner,
        backgroundColor: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [colors.surfaceContainer, colors.secondaryContainer],
        }),
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: selection > 0.5 }}
        accessibilityLabel={label}
        onPress={onPress}
        onPressIn={() => highlight(1)}
        onPressOut={() => highlight(0)}
        style={({ pressed }) => ({
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed ? colors.text + '14' : 'transparent',
        })}
      >
        <FlutterLabel
          variant="labelLarge"
          numberOfLines={1}
          style={{
            color: lerpColor(
              colors.textSecondary,
              colors.onSecondaryContainer,
              selection,
            ),
          }}
        >
          {label}
        </FlutterLabel>
      </Pressable>
    </Animated.View>
  );
}
function lerpColor(from: string, to: string, amount: number) {
  return (
    '#' +
    [1, 3, 5]
      .map(offset =>
        Math.round(
          parseInt(from.slice(offset, offset + 2), 16) * (1 - amount) +
            parseInt(to.slice(offset, offset + 2), 16) * amount,
        )
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
