import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type EffectCallback,
  type ReactNode,
} from 'react';
import { ScrollView, View } from 'react-native';
import { SourceConnectedButtons } from './SourceConnectedButtons';
import { useReducedMotion } from '@/hooks/useReducedMotion';

const ActivePage = createContext(true);
const PageSwipeLock = createContext<(() => () => void) | null>(null);

export function useSheetPageSwipeLock() {
  return useContext(PageSwipeLock);
}
export function useSheetPageActive() {
  return useContext(ActivePage);
}
/** Gorhom public focusHook: only the visible page owns the vertical scroll ref. */
export function useSheetPageFocus(effect: EffectCallback) {
  const active = useSheetPageActive();
  useEffect(() => (active ? effect() : undefined), [active, effect]);
}
export function SourceSheetPager({
  labels,
  initialIndex = 0,
  disableAnimations = false,
  onPageChanged,
  onSwipeStart,
  renderHeader,
  width,
  active,
  children,
}: {
  labels: readonly string[];
  initialIndex?: number;
  disableAnimations?: boolean;
  onPageChanged?: (index: number) => void;
  onSwipeStart?: () => void;
  renderHeader?: (tab:number, select:(index:number)=>void)=>ReactNode;
  width: number;
  active: boolean;
  children: (index: number) => ReactNode;
}) {
  // A newly mounted native scroll view may paint offset zero before it
  // accepts scroll commands. Put restored comments there and mirror both
  // the viewport and its pages so swiping still follows the tab order.
  const reversed = useRef(initialIndex === 1 && labels.length === 2).current;
  const pageCoordinate = useCallback(
    (value: number) => reversed ? 1 - value : value,
    [reversed],
  );
  const mirror = reversed ? { transform: [{ scaleX: -1 }] } : undefined;
  const pager = useRef<ScrollView>(null),
    programmatic = useRef(false),
    userScrolling = useRef(false),
    awaitingMomentum = useRef(false),
    current = useRef(initialIndex),
    targetOffset = useRef(0),
    nativeOffset = useRef(0);
  const [selected, setSelected] = useState(initialIndex),
    [tab, setTab] = useState(initialIndex),
    reduced = useReducedMotion() || disableAnimations;
  const [swipeLock, setSwipeLock] = useState<object | null>(null);
  const lockSwipe = useCallback(() => {
    const owner = {};
    setSwipeLock(owner);
    return () => setSwipeLock(current => current === owner ? null : current);
  }, []);
  function showPosition(value: number) {
    setTab(Math.max(0, Math.min(labels.length - 1, Math.round(value))));
  }
  const layout = useMemo(() => ({ width, active }), [width, active]);
  const currentLayout = useRef<typeof layout | null>(null);
  const ownsLayout = () => currentLayout.current === layout;
  useLayoutEffect(() => {
    currentLayout.current = layout;
    userScrolling.current = false;
    awaitingMomentum.current = false;
    const index = current.current;
    targetOffset.current = pageCoordinate(index) * width;
    programmatic.current =
      Math.abs(nativeOffset.current - targetOffset.current) >= 0.5;
    setTab(index);
    pager.current?.scrollTo({ x: targetOffset.current, animated: false });
    return () => {
      currentLayout.current = null;
    };
  }, [layout, width, labels.length, pageCoordinate]);
  function select(index: number) {
    if (!active || !ownsLayout()) return;
    userScrolling.current = false;
    awaitingMomentum.current = false;
    programmatic.current = true;
    targetOffset.current = pageCoordinate(index) * width;
    current.current = index;
    setSelected(index);
    onPageChanged?.(index);
    // Native paging continues even when playback delays JS frame callbacks.
    setTab(index);
    pager.current?.scrollTo({ x: targetOffset.current, animated: !reduced });
  }
  function settle(offset: number, settledOnly = false) {
    if (
      !active || !ownsLayout() || !userScrolling.current ||
      programmatic.current || width <= 0
    ) return;
    const index = Math.max(0, Math.min(labels.length - 1, Math.round(pageCoordinate(offset / width))));
    if (settledOnly && Math.abs(pageCoordinate(index) * width - offset) >= 0.5) return;
    userScrolling.current = false;
    awaitingMomentum.current = false;
    nativeOffset.current = offset;
    targetOffset.current = pageCoordinate(index) * width;
    current.current = index;
    showPosition(index);
    setSelected(index);
    onPageChanged?.(index);
  }
  return (
    <View style={{ flex: 1 }}>
      {renderHeader ? renderHeader(tab, select) : <View style={{ paddingHorizontal: 24, paddingBottom: 16 }}>
        <SourceConnectedButtons
          segments={labels.map((label, value) => ({ value, label }))}
          selected={tab}
          onSelected={active ? select : undefined}
        />
      </View>}
      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        scrollEnabled={active && !swipeLock}
        directionalLockEnabled
        showsHorizontalScrollIndicator={false}
        style={[{ flex: 1, width }, mirror]}
        contentContainerStyle={{ height: '100%' }}
        scrollEventThrottle={16}
        onContentSizeChange={contentWidth => {
          // A command sent before the native layout can be clamped to the old span.
          if (
            ownsLayout() &&
            !userScrolling.current &&
            Math.abs(contentWidth - labels.length * width) < 1 &&
            Math.abs(nativeOffset.current - targetOffset.current) >= 0.5
          ) {
            pager.current?.scrollTo({ x: targetOffset.current, animated: false });
          }
        }}
        onScrollBeginDrag={() => {
          if (!active || !ownsLayout()) return;
          programmatic.current = false;
          userScrolling.current = true;
          onSwipeStart?.();
          awaitingMomentum.current = false;
        }}
        onScroll={event => {
          if (!ownsLayout()) return;
          nativeOffset.current = event.nativeEvent.contentOffset.x;
          if (
            programmatic.current &&
            Math.abs(nativeOffset.current - targetOffset.current) < 0.5
          )
            programmatic.current = false;
          if (active && userScrolling.current && !programmatic.current)
            showPosition(
              pageCoordinate(event.nativeEvent.contentOffset.x / Math.max(1, width)),
            );
        }}
        onScrollEndDrag={({ nativeEvent }) => {
          if (!active || !ownsLayout() || !userScrolling.current) return;
          awaitingMomentum.current = true;
          const offset = nativeEvent.contentOffset.x;
          const target = nativeEvent.targetContentOffset?.x;
          if (target !== undefined && Math.abs(target - offset) >= 0.5) return;
          if (target === undefined && Math.abs(nativeEvent.velocity?.x ?? 0) > 0.01)
            return;
          settle(offset, true);
        }}
        onMomentumScrollEnd={event => {
          if (awaitingMomentum.current) settle(event.nativeEvent.contentOffset.x);
        }}
      >
        {(reversed ? [...labels].reverse() : labels).map((label, slot) => {
          const index = pageCoordinate(slot);
          return (
            <View
              key={label}
              accessibilityElementsHidden={!active || selected !== index}
              importantForAccessibility={
                active && selected === index ? 'auto' : 'no-hide-descendants'
              }
              style={[{ width, height: '100%' }, mirror]}
            >
              <ActivePage.Provider value={active && selected === index}>
                <PageSwipeLock.Provider value={lockSwipe}>
                  {children(index)}
                </PageSwipeLock.Provider>
              </ActivePage.Provider>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}
