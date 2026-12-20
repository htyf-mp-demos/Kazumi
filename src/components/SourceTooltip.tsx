// Copyright 2014 The Flutter Authors. BSD-3-Clause; see docs/licenses/flutter.txt.
// Tooltip adaptation; native/gesture/paint boundaries remain explicit.
import {
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Motion, {
  measure,
  runOnJS,
  runOnUI,
  useAnimatedRef,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  type AnimatedRef,
  type DerivedValue,
} from 'react-native-reanimated';
import {
  NavigationContext,
  NavigationRouteContext,
} from '@react-navigation/native';
import {
  SourceTickerVisibility,
  sourceLocalTickerCurrent,
} from '@/navigation/source-ticker-visibility';
import {
  sourceInkClock,
  animateSourceInkClock,
  tickSourceInkClock,
} from '@/utils/source-ink-ripple';
import { cubic } from '@/theme/source-motion';
import { FlutterText } from '@/components/FlutterText';
import { useSourceSystemFont } from '@/hooks/useSourceSystemFont';
import { useKeyboardAppearance } from '@/hooks/useKeyboardAppearance';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import {
  SourceTooltipController,
  sourceTooltipRegistry,
  sourceTooltipTimer,
  type SourceTooltipStatus,
} from '@/services/source-tooltip';
import { sourceTooltipFeedback } from '@/services/source-tooltip-feedback';
import {
  sourceTooltipPosition,
  sourceTooltipPaintFrame,
  sourceTooltipSkin,
} from '@/utils/source-tooltip';

import {
  SourceTooltipLayerContext as LayerContext,
  type SourceTooltipLayerPort as Layer,
} from '@/components/SourceTooltipLayer';
export { SourceTooltipLayer } from '@/components/SourceTooltipLayer';

/** Invisible, noninteractive native points are mounted only while a tooltip
 * is visible. Keeping them unflattened makes paint coordinates measurable. */
function PaintPoint({
  pointRef,
  name,
  left,
  top,
}: {
  pointRef: AnimatedRef<View>;
  name: string;
  left: number | `${number}%`;
  top: number | `${number}%`;
}) {
  return (
    <Motion.View
      ref={pointRef}
      collapsable={false}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      testID={`source-tooltip-probe-${name}`}
      style={{ position: 'absolute', left, top, width: 0, height: 0 }}
    />
  );
}

function Bubble({
  anchor,
  anchorPoints,
  layer,
  message,
  dark,
  systemFont,
  opacity,
}: {
  anchor: AnimatedRef<View>;
  anchorPoints: readonly [
    AnimatedRef<View>,
    AnimatedRef<View>,
    AnimatedRef<View>,
  ];
  layer: Layer;
  message: string;
  dark: boolean;
  systemFont: boolean;
  opacity: DerivedValue<number>;
}) {
  const space = useAnimatedRef<View>();
  const topLeft = useAnimatedRef<View>(),
    topRight = useAnimatedRef<View>(),
    bottomRight = useAnimatedRef<View>(),
    bottomLeft = useAnimatedRef<View>();
  const geometry = useSyncExternalStore(
    layer.subscribe,
    layer.geometry,
    layer.geometry,
  );
  const [size, setSize] = useState<readonly [number, number]>([0, 0]);
  const keyboardTop = useSharedValue<number | null>(geometry.keyboardTop);
  const measured = useSharedValue<{
    ready: boolean;
    frame: {
      width: number;
      height: number;
      target: readonly [number, number];
    } | null;
  }>({ ready: false, frame: null });
  useLayoutEffect(() => {
    keyboardTop.value = geometry.keyboardTop;
  }, [geometry.keyboardTop, keyboardTop]);
  useFrameCallback(() => {
    'worklet';
    // Zero-size points preserve affine positions through ancestor transforms;
    // painted AABB origins/sizes cannot recover a rotated center.
    // TODO(htyf-native): Fabric measure drops homogeneous w, so perspective
    // needs a native paint-matrix/projected-point port. See migration gaps.
    // Never treat the ideal projected-point reference as native acceptance.
    measured.value = {
      ready: true,
      frame: measure(anchor)
        ? sourceTooltipPaintFrame(
            [
              measure(topLeft),
              measure(topRight),
              measure(bottomRight),
              measure(bottomLeft),
            ],
            [
              measure(anchorPoints[0]),
              measure(anchorPoints[1]),
              measure(anchorPoints[2]),
            ],
            keyboardTop.value,
          )
        : null,
    };
  });
  const skin = sourceTooltipSkin(dark);
  const paint = useAnimatedStyle(() => {
    const current = measured.value.frame;
    if (!current) return { opacity: 0 };
    if (!size[0] || !size[1]) return { opacity: 0, maxWidth: current.width };
    const point = sourceTooltipPosition({
      size: [current.width, current.height],
      child: size,
      target: current.target,
    });
    return {
      left: point[0],
      top: point[1],
      maxWidth: current.width,
      opacity: opacity.value,
    };
  });
  return (
    <Motion.View
      ref={space}
      collapsable={false}
      testID="source-tooltip-anchor-space"
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
    >
      <PaintPoint pointRef={topLeft} name="root-0" left={0} top={0} />
      <PaintPoint pointRef={topRight} name="root-1" left="100%" top={0} />
      <PaintPoint pointRef={bottomRight} name="root-2" left="100%" top="100%" />
      <PaintPoint pointRef={bottomLeft} name="root-3" left={0} top="100%" />
      <Motion.View
        pointerEvents="none"
        testID="source-tooltip-bubble"
        onLayout={event => {
          const { width, height } = event.nativeEvent.layout;
          setSize(old =>
            old[0] === width && old[1] === height ? old : [width, height],
          );
        }}
        style={[
          {
            position: 'absolute',
            left: 0,
            top: 0,
            maxWidth: geometry.layout.width || undefined,
            minHeight: skin.minimumHeight,
            paddingHorizontal: skin.paddingHorizontal,
            paddingVertical: skin.paddingVertical,
            borderRadius: skin.radius,
            backgroundColor: skin.background,
            justifyContent: 'center',
            alignSelf: 'flex-start',
          },
          paint,
        ]}
      >
        <FlutterText
          variant="bodyMedium"
          sourceSystemFont={systemFont}
          style={{
            color: skin.foreground,
            fontSize: skin.fontSize,
            textAlign: 'left',
          }}
        >
          {message}
        </FlutterText>
      </Motion.View>
    </Motion.View>
  );
}

/** Gesture/animation adapter around the original controller contract. Native
 * gesture-arena/multi-device IDs, transforms during route motion, screen-reader
 * event equivalence and feedback channels still require acceptance. */
export function useSourceTooltip(
  message: string,
  anchor: AnimatedRef<View>,
  dismissWhenCovered = false,
) {
  const center = useAnimatedRef<View>(),
    right = useAnimatedRef<View>(),
    bottom = useAnimatedRef<View>();
  const layer = useContext(LayerContext),
    id = useId(),
    reduced = useReducedMotion(),
    dark = useKeyboardAppearance() === 'dark',
    systemFont = useSourceSystemFont();
  const nav = useContext(NavigationContext),
    route = useContext(NavigationRouteContext),
    ticker = useContext(SourceTickerVisibility);
  const focused = useSyncExternalStore(
    useCallback(
      listener => {
        if (!nav) return () => {};
        const a = nav.addListener('focus', listener),
          b = nav.addListener('blur', listener);
        return () => {
          a();
          b();
        };
      },
      [nav],
    ),
    useCallback(() => nav?.isFocused() ?? true, [nav]),
    () => true,
  );
  const enabled =
    ticker && nav
      ? ticker.enabled &&
        sourceLocalTickerCurrent(nav, route?.key, ticker.rootKey)
      : focused;
  const hasMessage = Boolean(message) && (!dismissWhenCovered || enabled);
  const session = useMemo(() => ({ active: hasMessage }), [hasMessage]);
  const currentSession = useRef(session);
  const visible = useSharedValue(enabled),
    motion = useSharedValue({
      clock: sourceInkClock(),
      to: 0 as 0 | 1,
      generation: 0,
      pending: false,
      live: true,
    });
  const [showing, setShowing] = useState(false),
    [mouseMode, setMouseMode] = useState(false);
  const owner = useRef<SourceTooltipController | null>(null),
    generation = useRef(0),
    status = useRef<SourceTooltipStatus>('dismissed'),
    reduce = useRef(reduced),
    text = useRef(message);
  const primaryKind = useRef('touch'),
    long = useRef(false),
    released = useRef(false),
    reset = useRef<ReturnType<typeof setTimeout> | null>(null);
  text.current = message;
  reduce.current = reduced;
  const finish = useCallback((epoch: number, to: 0 | 1) => {
    if (epoch !== generation.current || !owner.current?.mounted) return;
    status.current = to ? 'completed' : 'dismissed';
    owner.current.statusChanged(status.current);
  }, []);
  const animate = (to: 0 | 1) => {
    const epoch = ++generation.current,
      current = motion.value.clock.value;
    status.current =
      current === to
        ? to
          ? 'completed'
          : 'dismissed'
        : to
          ? 'forward'
          : 'reverse';
    owner.current?.statusChanged(status.current);
    runOnUI((target: 0 | 1, epoch: number, reduce: boolean) => {
      'worklet';
      const clock = animateSourceInkClock(
        motion.value.clock,
        target,
        target ? 150 : 75,
        false,
        reduce,
      );
      motion.value = {
        clock,
        to: target,
        generation: epoch,
        pending: clock.running,
        live: true,
      };
    })(to, epoch, reduce.current);
  };
  useLayoutEffect(() => {
    currentSession.current = session;
    if (!hasMessage) return;
    long.current = false;
    released.current = false;
    status.current = 'dismissed';
    motion.value = {
      clock: sourceInkClock(),
      to: 0,
      generation: ++generation.current,
      pending: false,
      live: true,
    };
    const controller = new SourceTooltipController(
      sourceTooltipRegistry,
      () => ({
        message: text.current,
        hoverDelay: 0,
        touchDelay: 1500,
        dismissDelay: 100,
        enableTapToDismiss: true,
        enableFeedback: true,
      }),
      {
        timer: sourceTooltipTimer,
        animation: {
          status: () => status.current,
          forward: () => animate(1),
          reverse: () => animate(0),
          dispose: () => {
            ++generation.current;
            motion.value = { ...motion.value, live: false, pending: false };
          },
        },
        overlay: setShowing,
        drop: () => {},
        announce: label => AccessibilityInfo.announceForAccessibility(label),
        feedback: sourceTooltipFeedback,
        triggered: () => {},
      },
    );
    owner.current = controller;
    setShowing(false);
    return () => {
      controller.dispose();
      if (owner.current === controller) owner.current = null;
      layer?.drop(id);
      if (reset.current !== null) clearTimeout(reset.current);
      reset.current = null;
    };
    // Event ports read mutable refs; register only committed owners, including
    // StrictMode cleanup/replay, rather than leaking owners from aborted renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasMessage, layer, id, session]);
  useEffect(() => {
    visible.value = enabled;
  }, [enabled, visible]);
  useFrameCallback(frame => {
    'worklet';
    const s = motion.value;
    if (!s.live || !s.pending) return;
    const clock = tickSourceInkClock(s.clock, frame.timestamp, visible.value);
    const done = !clock.running;
    motion.value = { ...s, clock, pending: !done };
    if (done) runOnJS(finish)(s.generation, s.to);
  });
  const opacity = useDerivedValue(() =>
    cubic(motion.value.clock.value, 0.4, 0, 0.2, 1),
  );
  useLayoutEffect(() => {
    if (layer && showing && hasMessage)
      layer.put(
        id,
        <Bubble
          anchor={anchor}
          anchorPoints={[center, right, bottom]}
          layer={layer}
          message={message}
          dark={dark}
          systemFont={systemFont}
          opacity={opacity}
        />,
      );
    else layer?.drop(id);
  }, [
    showing,
    hasMessage,
    message,
    layer,
    id,
    anchor,
    center,
    right,
    bottom,
    dark,
    systemFont,
    opacity,
  ]);
  const clearReset = () => {
    if (reset.current !== null) clearTimeout(reset.current);
    reset.current = null;
  };
  const pointerDown = (pointer: number | string, kind = 'touch') => {
    const id = String(pointer);
    if (
      owner.current?.primaryPointer !== null &&
      owner.current?.primaryPointer !== id
    )
      return;
    primaryKind.current = kind;
    setMouseMode(kind === 'mouse');
    clearReset();
    long.current = false;
    released.current = false;
    if (kind === 'mouse') return;
    if (
      (typeof pointer === 'number'
        ? Number.isFinite(pointer)
        : pointer.length > 0) &&
      owner.current?.primaryPointer === null
    )
      owner.current.primaryPointer = id;
  };
  const release = (pointer?: number | string) => {
    const controller = owner.current;
    if (!controller) return;
    if (
      pointer !== undefined &&
      controller.primaryPointer !== null &&
      String(pointer) !== controller.primaryPointer
    )
      return;
    if (long.current && !released.current) {
      released.current = true;
      controller.pressUp();
    } else if (!long.current) controller.cancel();
    controller.primaryPointer = null;
    clearReset();
    reset.current = setTimeout(() => {
      reset.current = null;
      long.current = false;
    }, 0);
  };
  return {
    /** Render as direct children of the referenced anchor, without layout space. */
    anchorProbe:
      layer && showing && hasMessage ? (
        <>
          <PaintPoint
            pointRef={center}
            name="anchor-center"
            left="50%"
            top="50%"
          />
          <PaintPoint pointRef={right} name="anchor-x" left="100%" top="50%" />
          <PaintPoint pointRef={bottom} name="anchor-y" left="50%" top="100%" />
        </>
      ) : null,
    mouseMode,
    get isMouse() {
      return primaryKind.current === 'mouse';
    },
    pointerDown,
    release,
    longPress() {
      if (session !== currentSession.current || !session.active ||
          primaryKind.current === 'mouse' || !owner.current)
        return false;
      long.current = true;
      owner.current.longPress();
      return true;
    },
    get isLongPress() {
      return long.current;
    },
    allowPress() {
      if (long.current) return false;
      const controller = owner.current;
      if (controller) {
        if (controller.primaryPointer !== null) controller.cancel();
        controller.primaryPointer = null;
      }
      return true;
    },
    cancel() {
      const controller = owner.current;
      if (!controller) return;
      if (!long.current) controller.cancel();
      controller.primaryPointer = null;
      clearReset();
      reset.current = setTimeout(() => {
        reset.current = null;
        long.current = false;
      }, 0);
    },
    enter(device = 0) {
      primaryKind.current = 'mouse';
      setMouseMode(true);
      if (message) owner.current?.mouseEnter(device);
    },
    exit(device = 0) {
      owner.current?.mouseExit(device);
    },
  };
}
