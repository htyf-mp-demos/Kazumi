import {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { View, useWindowDimensions, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import jssdk from '@htyf-mp/js-sdk';
import {
  NavigationContext,
  type ParamListBase,
} from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { getCapsuleHeaderLayout } from '@/components/ScreenHeader';
/** 播放器顶部局部行：窗口胶囊转换成本地坐标，只有相交的控件行让位。 */
export function CapsuleRow({
  children,
  fullscreen,
  style,
  layoutRevision = 0,
}: {
  fullscreen?: boolean;
  style?: ViewStyle;
  layoutRevision?: number;
} & PropsWithChildren) {
  const navigation = useContext(NavigationContext) as
    | StackNavigationProp<ParamListBase>
    | undefined;
  const ref = useRef<View>(null);
  const insets = useSafeAreaInsets();
  const size = useWindowDimensions();
  const [origin, setOrigin] = useState({ x: 0, y: 0, width: size.width });
  const [height, setHeight] = useState(44);
  const [capsule, setCapsule] = useState(
    jssdk.getMenuButtonBoundingClientRect(),
  );
  const measure = useCallback(
    () =>
      ref.current?.measureInWindow((x, y, width) => {
        if (width > 0)
          setOrigin(old =>
            old.x === x && old.y === y && old.width === width
              ? old
              : { x, y, width },
          );
      }),
    [],
  );
  useEffect(
    () => navigation?.addListener('transitionEnd', measure),
    [navigation, measure],
  );
  useEffect(measure, [measure, layoutRevision]);
  useEffect(() => {
    let live = true;
    const update = () => {
      measure();
      setCapsule(jssdk.getMenuButtonBoundingClientRect());
      void jssdk
        .getMenuButtonBoundingClientRectAsync()
        .then(r => {
          if (live) {
            setCapsule(r);
            measure();
          }
        })
        .catch(() => undefined);
    };
    update();
    const off = jssdk.addOrientationListener(update);
    return () => {
      live = false;
      off?.();
    };
  }, [measure, size.width, size.height, fullscreen]);
  const local = {
    ...capsule,
    // PlayerScreen pins its ordinary video to x=0, y=safe.top. Its animated
    // ancestors can temporarily report translated coordinates during entry
    // and control fades; those coordinates must not change capsule avoidance.
    left: capsule.left - (fullscreen ? origin.x : 0),
    right: capsule.right - (fullscreen ? origin.x : 0),
    top: capsule.top - (fullscreen ? origin.y : insets.top),
    bottom: capsule.bottom - (fullscreen ? origin.y : insets.top),
  };
  const layout = getCapsuleHeaderLayout(
    origin.width,
    fullscreen ? Math.max(0, insets.top - 12) : 0,
    local,
    1,
    height,
  );
  return (
    <View
      ref={ref}
      onLayout={measure}
      style={{
        paddingTop: layout.paddingTop,
        // ScreenHeader includes a 16pt outer gutter; this edge-to-edge video row does not.
        paddingRight:
          layout.collisionPaddingRight > 0
            ? layout.collisionPaddingRight + 16
            : 0,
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
