import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  ScrollView,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import {
  sourceTabEase,
  sourceTabPagePlan,
  type SourceTabMotion,
} from '@/utils/source-tab-motion';
const original = [0, 1, 2, 3, 4, 5];
/** Source six-tab controller with independent indicator/page clocks, keyed
 * nonadjacent warp and retained selection when portrait paging is replaced. */
export function useCollectTabs(
  width: number,
  paged: boolean,
  onChange: (index: number) => void,
) {
  const reduced = useReducedMotion(),
    pager = useRef<ScrollView>(null),
    position = useRef(new Animated.Value(1)).current,
    page = useRef(new Animated.Value(1)).current;
  const current = useRef(1),
    controller = useRef<SourceTabMotion>({
      index: 1,
      previousIndex: 1,
      indexIsChanging: false,
      completed: true,
    });
  const lastPosition = useRef(1),
    lastPage = useRef(1),
    programmatic = useRef(true),
    token = useRef(0),
    indicatorMotion = useRef<Animated.CompositeAnimation | null>(null),
    pageMotion = useRef<Animated.CompositeAnimation | null>(null);
  const [selected, setSelected] = useState(1),
    [order, setOrder] = useState(original),
    [transition, setTransition] = useState<
      (ReturnType<typeof sourceTabPagePlan> & { token: number }) | null
    >(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  useLayoutEffect(() => {
    // Source disposes/recreates TabController when disableAnimations changes.
    token.current++;
    indicatorMotion.current?.stop();
    pageMotion.current?.stop();
    controller.current = {
      index: current.current,
      previousIndex: current.current,
      indexIsChanging: false,
      completed: true,
    };
    lastPosition.current = current.current;
    position.setValue(current.current);
    page.setValue(current.current);
    setOrder(original);
    setTransition(null);
  }, [reduced, position, page]);
  useEffect(() => {
    const a = position.addListener(
        ({ value }) => (lastPosition.current = value),
      ),
      b = page.addListener(({ value }) => {
        lastPage.current = value;
        if (programmatic.current)
          pager.current?.scrollTo({ x: value * width, animated: false });
      });
    return () => {
      position.removeListener(a);
      page.removeListener(b);
    };
  }, [position, page, width]);
  useEffect(
    () => () => {
      token.current++;
      indicatorMotion.current?.stop();
      pageMotion.current?.stop();
    },
    [],
  );
  useLayoutEffect(() => {
    pageMotion.current?.stop();
    programmatic.current = true;
    lastPage.current = current.current;
    page.setValue(current.current);
    setOrder(original);
    setTransition(null);
    pager.current?.scrollTo({ x: current.current * width, animated: false });
  }, [paged, width, page]);
  useLayoutEffect(() => {
    if (!transition || transition.token !== token.current) return;
    const id = transition.token;
    if (paged && transition.jump !== null) page.setValue(transition.jump);
    indicatorMotion.current = Animated.timing(position, {
      toValue: transition.to,
      duration: reduced ? 0 : 300,
      easing: sourceTabEase,
      useNativeDriver: false,
    });
    indicatorMotion.current.start(({ finished }) => {
      if (finished && token.current === id) {
        controller.current.indexIsChanging = false;
        controller.current.completed = true;
        position.setValue(lastPosition.current);
      }
    });
    const finish = () => {
      if (token.current !== id) return;
      setOrder(original);
      setTransition(null);
    };
    if (!paged || !transition.animate) {
      page.setValue(transition.to);
      finish();
      return;
    }
    pageMotion.current = Animated.timing(page, {
      toValue: transition.to,
      duration: reduced ? 0 : 300,
      easing: sourceTabEase,
      useNativeDriver: false,
    });
    pageMotion.current.start(finish);
  }, [transition, paged, reduced, page, position]);
  const select = useCallback(
    (index: number) => {
      if (index === current.current) return;
      const id = ++token.current;
      indicatorMotion.current?.stop();
      pageMotion.current?.stop();
      programmatic.current = true;
      controller.current = {
        index,
        previousIndex: current.current,
        indexIsChanging: true,
      };
      const plan = sourceTabPagePlan(
        current.current,
        index,
        lastPage.current,
        6,
      );
      current.current = index;
      setSelected(index);
      onChangeRef.current(index);
      setOrder(paged ? plan.order : original);
      setTransition({ ...plan, token: id });
    },
    [paged],
  );
  const end = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (programmatic.current) return;
    const v = event.nativeEvent.contentOffset.x / Math.max(1, width),
      index = Math.max(0, Math.min(5, Math.round(v)));
    controller.current = {
      index,
      previousIndex: current.current,
      indexIsChanging: false,
      completed: true,
    };
    if (current.current !== index) {
      current.current = index;
      setSelected(index);
      onChangeRef.current(index);
    }
    position.setValue(index);
  };
  return {
    pager,
    position,
    controller,
    current,
    selected,
    select,
    order,
    pagerProps: {
      horizontal: true as const,
      keyboardShouldPersistTaps: 'handled' as const,
      pagingEnabled: true,
      directionalLockEnabled: true,
      showsHorizontalScrollIndicator: false,
      overScrollMode: 'never' as const,
      scrollEventThrottle: 16,
      onLayout: () =>
        pager.current?.scrollTo({
          x: current.current * width,
          animated: false,
        }),
      onScrollBeginDrag: () => {
        token.current++;
        indicatorMotion.current?.stop();
        pageMotion.current?.stop();
        setOrder(original);
        setTransition(null);
        programmatic.current = false;
        controller.current.indexIsChanging = false;
        controller.current.completed = false;
      },
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        if (programmatic.current) return;
        const value = e.nativeEvent.contentOffset.x / Math.max(1, width);
        lastPage.current = value;
        page.setValue(value);
        // A swipe selects its dominant page immediately, including on reversal.
        const index = Math.max(0, Math.min(5, Math.round(value)));
        if (index !== current.current) {
          controller.current.previousIndex = current.current;
          controller.current.index = index;
          current.current = index;
          setSelected(index);
          onChangeRef.current(index);
        }
        position.setValue(value);
      },
      onMomentumScrollEnd: end,
      onScrollEndDrag: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        const n = e.nativeEvent,
          v = n.contentOffset.x / Math.max(1, width);
        if (
          Math.abs(v - Math.round(v)) < 1e-6 &&
          Math.abs(n.velocity?.x ?? 0) < 1e-6 &&
          Math.abs(
            (n.targetContentOffset?.x ?? n.contentOffset.x) - n.contentOffset.x,
          ) < 1e-6
        )
          end(e);
      },
    },
  };
}
