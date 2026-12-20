import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useLayoutEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { I18nManager, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import jssdk from '@htyf-mp/js-sdk';
import {
  NavigationContext,
  type ParamListBase,
} from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { getCapsuleHeaderLayout } from '@/components/ScreenHeader';

type CapsuleRect = ReturnType<typeof jssdk.getMenuButtonBoundingClientRect>;

function matchesWindow(rect: CapsuleRect, width: number, height: number) {
  const { windowWidth, windowHeight } = rect;
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    Number.isFinite(rect.left) &&
    Number.isFinite(rect.right) &&
    rect.left < width &&
    rect.right > 0 &&
    (windowWidth === undefined || Math.abs(windowWidth - width) <= 1) &&
    (windowHeight === undefined ||
      windowWidth === undefined ||
      (windowWidth > windowHeight) === (width > height))
  );
}

export type PortraitEdge = { width: number; left: boolean; padding: number };
const lastRotationRead = 2500;

/** 播放器顶部局部行：窗口胶囊转换成本地坐标，只有相交的控件行让位。 */
export function CapsuleRow({
  children,
  fullscreen,
  playerOrigin,
  portraitEdge,
  style,
  layoutRevision = 0,
}: {
  fullscreen?: boolean;
  portraitEdge?: { current: PortraitEdge | null };
  playerOrigin?: { x: number; y: number };
  style?: ViewStyle;
  layoutRevision?: number;
} & PropsWithChildren) {
  const navigation = useContext(NavigationContext) as
    | StackNavigationProp<ParamListBase>
    | undefined;
  const ref = useRef<View>(null);
  const insets = useSafeAreaInsets();
  const size = useWindowDimensions();
  const window = useMemo(
    () => ({ width: size.width, height: size.height, fullscreen }),
    [size.width, size.height, fullscreen],
  );
  const currentWindow = useRef(window);
  currentWindow.current = window;
  const [measurement, setMeasurement] = useState<{
    window: typeof window;
    x: number;
    y: number;
    width: number;
  }>();
  const measureRequest = useRef(0);
  const asyncCapsuleWindow = useRef<typeof window | null>(null);
  const [height, setHeight] = useState(44);
  const [capsule, setCapsule] = useState<CapsuleRect | null>(() => {
    const rect = jssdk.getMenuButtonBoundingClientRect();
    return matchesWindow(rect, window.width, window.height) ? rect : null;
  });
  const measure = useCallback(() => {
    const request = ++measureRequest.current;
    ref.current?.measureInWindow((x, y, width) => {
      if (
        request !== measureRequest.current ||
        currentWindow.current !== window ||
        width <= 0 ||
        // A fresh request can still read the previous portrait row during rotation.
        (window.fullscreen && window.width - insets.left - insets.right > window.height + 1 &&
          Math.abs(width - window.height) <= 1) ||
        x < -1 ||
        x + width > window.width + 1
      ) {
        return;
      }
      setMeasurement(old =>
        old?.window === window && old.x === x && old.y === y && old.width === width
          ? old
          : { window, x, y, width },
      );
    });
  }, [window, insets.left, insets.right]);
  useEffect(() => {
    let revision = 0;
    let timers: ReturnType<typeof setTimeout>[] = [];
    const clearRetries = () => {
      timers.forEach(clearTimeout);
      timers = [];
    };
    const update = () => {
      clearRetries();
      const request = ++revision;
      const accept = (rect: CapsuleRect) => {
        if (request !== revision || currentWindow.current !== window) return false;
        if (!matchesWindow(rect, window.width, window.height)) return false;
        setCapsule(rect);
        return true;
      };
      let issuedRead = 0;
      let acceptedRead = 0;
      const refresh = () => {
        measure();
        if (asyncCapsuleWindow.current !== window) {
          accept(jssdk.getMenuButtonBoundingClientRect());
        }
        const read = ++issuedRead;
        void jssdk
          .getMenuButtonBoundingClientRectAsync()
          .then(rect => {
            // A cached rect can fit the new window yet retain the old position.
            if (read > acceptedRead && accept(rect)) {
              acceptedRead = read;
              asyncCapsuleWindow.current = window;
            }
          })
          .catch(() => undefined);
      };
      refresh();
      // The host can publish after its safe-area animation and native measurement.
      timers = [32, 125, 350, 750, 1500, lastRotationRead].map(delay => setTimeout(refresh, delay));
    };
    update();
    const off = jssdk.addOrientationListener(update);
    const offTransition = navigation?.addListener('transitionEnd', update);
    return () => {
      revision++;
      clearRetries();
      off?.();
      offTransition?.();
    };
  }, [measure, navigation, window, layoutRevision, insets.top, insets.left, insets.right]);
  const origin = measurement?.window === window && !playerOrigin
    ? measurement
    : {
        x: 0,
        y: fullscreen ? 0 : insets.top,
        width: playerOrigin ? Math.min(window.width, window.height) : window.width,
      };
  const local = capsule && matchesWindow(capsule, playerOrigin ? origin.width : window.width, window.height)
    ? {
        ...capsule,
        // The portrait player consumes the page's safe area outside this row.
        // Its local safe-area context can therefore be zero even below the status bar.
        left: Math.max(0, capsule.left - (playerOrigin?.x ?? origin.x)),
        // The fullscreen row can end inside the capsule because its parent
        // already applies the right safe-area inset.
        right: Math.min(origin.width, capsule.right - (playerOrigin?.x ?? origin.x)),
        top: capsule.top - (playerOrigin?.y ?? origin.y),
        bottom: capsule.bottom - (playerOrigin?.y ?? origin.y),
      }
    : null;
  // Reserve the host capsule's physical edge even when the host and HUD
  // use different layout directions.
  const capsuleOnLeft = local !== null &&
    local.left + local.right < origin.width;
  const collisionRect = capsuleOnLeft && local
    ? { ...local, left: origin.width - local.right, right: origin.width - local.left }
    : local;
  const layout = getCapsuleHeaderLayout(
    origin.width,
    fullscreen ? Math.max(0, insets.top - 12) : 0,
    collisionRect,
    1,
    height,
  );
  // During rotation even an async host rect may carry portrait dimensions
  // with a landscape top. Keep the last actual overlap until retries settle.
  const localEdge = useRef<PortraitEdge | null>(null);
  const lastEdge = portraitEdge ?? localEdge;
  const [settled, setSettled] = useState(window);
  const padding = layout.collisionPaddingRight > 0 ? layout.collisionPaddingRight + 16 : 0;
  useLayoutEffect(() => {
    if (!playerOrigin) return;
    if (padding > 0) {
      lastEdge.current = { width: origin.width, left: capsuleOnLeft, padding };
    } else if (settled === window) {
      lastEdge.current = null;
    }
  }, [lastEdge, window, settled, playerOrigin, origin.width, capsuleOnLeft, padding]);
  useEffect(() => {
    if (settled === window) return;
    const timer = setTimeout(() => setSettled(window), lastRotationRead + 250);
    return () => clearTimeout(timer);
  }, [window, settled]);
  // Fullscreen can switch before either the window or the native capsule.
  // Carry only the occupied edge distance, never the old absolute coordinates.
  const previousEdge = lastEdge.current;
  // During the safe-area animation a landscape rect may already fit the
  // window but still sit closer to the edge than its final position.
  const fallback = settled !== window && previousEdge &&
    (playerOrigin
      ? padding === 0 && previousEdge.width === origin.width
      : fullscreen && previousEdge.width === Math.min(window.width, window.height) &&
        (padding === 0 || (previousEdge.left === capsuleOnLeft && padding < previousEdge.padding)))
    ? previousEdge
    : null;
  const reserveLeft = fallback?.left ?? capsuleOnLeft;
  // iOS can publish the notch inset one frame before the opposite inset.
  // While the host still reports portrait coordinates, cover that gap once.
  const missingInset = fallback && !local && fullscreen && window.width > window.height
    ? Math.max(0, reserveLeft ? insets.right - insets.left : insets.left - insets.right)
    : 0;
  return (
    <View
      ref={ref}
      collapsable={false}
      onLayout={measure}
      style={{
        paddingTop: layout.paddingTop,
        // ScreenHeader includes a 16pt outer gutter; this edge-to-edge video row does not.
        [reserveLeft === I18nManager.isRTL ? 'paddingEnd' : 'paddingStart']:
          (fallback?.padding ?? padding) + missingInset,
      }}
    >
      <View
        onLayout={e => setHeight(e.nativeEvent.layout.height)}
        style={style}
      >
        {children}
      </View>
    </View>
  );
}
