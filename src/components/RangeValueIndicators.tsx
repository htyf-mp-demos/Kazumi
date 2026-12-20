import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  measure,
  useDerivedValue,
  useAnimatedRef,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  type AnimatedRef,
  type SharedValue,
} from 'react-native-reanimated';
import jssdk from '@htyf-mp/js-sdk';
import { PageOverlay } from '@/components/PageOverlay';
import { FlutterLabel } from '@/components/FlutterLabel';
import { measureFlutterLabelMetrics } from '@/services/flutter-font';
import { useSettingsStore } from '@/stores/settings-store';
import { useThemeColors } from '@/theme/colors';
import { cubic } from '@/theme/source-motion';
import {
  avoidRangeIndicatorCapsule,
  sourceRangeIndicatorColor,
  sourceRangeIndicatorLayout,
  sourceRangeIndicatorOverlap,
  sourceRangeIndicatorPath,
  sourceRangeThumbCenter,
  type IndicatorCapsule,
  type RangeIndicatorLayout,
  type RangeLabelMetrics,
} from '@/utils/source-range-indicator';
import type { RangeThumb } from '@/utils/source-range-interaction';
type Frame = {
  layouts: [RangeIndicatorLayout, RangeIndicatorLayout] | null;
  overlap: boolean;
};

/** Source indicator geometry escapes the scroll/sheet clip through PageOverlay.
 * Both source and overlay roots are measured on the UI thread while visible;
 * their window-origin difference supplies root-local logical coordinates.
 * Native layer order/measurement/raster and system-font acceptance remain open. */
export function RangeValueIndicators({
  source,
  a,
  b,
  progress,
  rtl = false,
  last,
  labels,
}: {
  source: AnimatedRef<View>;
  a: SharedValue<number>;
  b: SharedValue<number>;
  progress: SharedValue<number>;
  rtl?: boolean;
  last: RangeThumb | null;
  labels: [string, string];
}) {
  const palette = useThemeColors(),
    dimensions = useWindowDimensions();
  const system = useSettingsStore(s => s.settings.useSystemFont);
  const textScale = dimensions.fontScale;
  const style = {
    fontSize: 16 * textScale,
    lineHeight: 24 * textScale,
    letterSpacing: 0.5 * textScale,
    color: palette.onPrimary,
  };
  const key = JSON.stringify([labels, textScale, system]);
  const shaped = useMemo(
    () =>
      system
        ? [undefined, undefined]
        : labels.map(text =>
            measureFlutterLabelMetrics(
              text,
              16 * textScale,
              1.5,
              0.5 * textScale,
            ),
          ),
    // String label values, rather than the caller's array identity, own shaping.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [labels[0], labels[1], textScale, system],
  );
  const [nativeMetrics, setNativeMetrics] = useState<{
    key: string;
    values: (RangeLabelMetrics | null)[];
  }>({ key, values: [null, null] });
  const metrics = shaped.map(
    (value, i) =>
      value ?? (nativeMetrics.key === key ? nativeMetrics.values[i] : null),
  );
  const root = useAnimatedRef<View>(),
    frame = useSharedValue<Frame>({ layouts: null, overlap: false });
  const capsule = useIndicatorCapsule(dimensions.width, dimensions.height);
  const background = useMemo(
    () =>
      Float32Array.from(
        sourceRangeIndicatorColor(palette.text, palette.background).rgba,
      ),
    [palette.text, palette.background],
  );
  useFrameCallback(() => {
    const scale = cubic(progress.value, 0.4, 0, 0.2, 1);
    if (scale <= 0 || !metrics[0] || !metrics[1]) {
      if (frame.value.layouts) frame.value = { layouts: null, overlap: false };
      return;
    }
    const box = measure(source),
      viewport = measure(root);
    if (!box || !viewport || viewport.width <= 0 || viewport.height <= 0) {
      if (frame.value.layouts) frame.value = { layouts: null, overlap: false };
      return;
    }
    const x = box.pageX - viewport.pageX,
      y = box.pageY - viewport.pageY + box.height / 2;
    const first = sourceRangeIndicatorLayout(
      x + sourceRangeThumbCenter(a.value, box.width, rtl),
      y,
      metrics[0],
      textScale,
      viewport.width,
      scale,
    );
    const second = sourceRangeIndicatorLayout(
      x + sourceRangeThumbCenter(b.value, box.width, rtl),
      y,
      metrics[1],
      textScale,
      viewport.width,
      scale,
    );
    const local = capsule
      ? {
          left: capsule.left - viewport.pageX,
          right: capsule.right - viewport.pageX,
          top: capsule.top - viewport.pageY,
          bottom: capsule.bottom - viewport.pageY,
        }
      : null;
    frame.value = {
      layouts: [
        avoidRangeIndicatorCapsule(first, local, viewport.width),
        avoidRangeIndicatorCapsule(second, local, viewport.width),
      ],
      overlap: rtl
        ? sourceRangeIndicatorOverlap(second, first)
        : sourceRangeIndicatorOverlap(first, second),
    };
  });
  const order = last === 0 ? [1, 0] : [0, 1];
  return (
    <PageOverlay>
      <Animated.View
        ref={root}
        collapsable={false}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        testID="range-indicator-layer"
        style={[
          StyleSheet.absoluteFill,
          { zIndex: 9000, elevation: 9000, overflow: 'hidden' },
        ]}
      >
        {labels.map((text, index) =>
          !shaped[index] ? (
            <View key={index} style={{ opacity: 0, alignSelf: 'flex-start' }}>
              <FlutterLabel
                allowFontScaling={false}
                style={style}
                onTextLayout={event => {
                  const lines = event.nativeEvent.lines;
                  if (!lines.length) return;
                  const value = {
                    width: Math.max(...lines.map(line => line.width)),
                    height: lines.reduce((n, line) => n + line.height, 0),
                  };
                  setNativeMetrics(old => {
                    const values =
                      old.key === key ? [...old.values] : [null, null];
                    if (
                      values[index]?.width === value.width &&
                      values[index]?.height === value.height
                    )
                      return old;
                    values[index] = value;
                    return { key, values };
                  });
                }}
              >
                {text}
              </FlutterLabel>
            </View>
          ) : null,
        )}
        {order.map(index => (
          <ValueLobe
            key={index}
            index={index as RangeThumb}
            frame={frame}
            top={last === index}
            background={background}
            stroke={palette.background}
            text={labels[index]}
            textStyle={style}
          />
        ))}
      </Animated.View>
    </PageOverlay>
  );
}

function ValueLobe({
  index,
  frame,
  top,
  background,
  stroke,
  text,
  textStyle,
}: {
  index: RangeThumb;
  frame: SharedValue<Frame>;
  top: boolean;
  background: Float32Array;
  stroke: string;
  text: string;
  textStyle: {
    fontSize: number;
    lineHeight: number;
    letterSpacing: number;
    color: string;
  };
}) {
  const { Canvas, Path, Skia } =
    require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
  const path = useDerivedValue(() => {
    const value = frame.value.layouts?.[index];
    return value
      ? (Skia.Path.MakeFromSVGString(sourceRangeIndicatorPath(value)) ??
          Skia.Path.Make())
      : Skia.Path.Make();
  });
  const strokeWidth = useDerivedValue(
    () => frame.value.layouts?.[index]?.scale ?? 0,
  );
  const strokeOpacity = useDerivedValue(() =>
    top && frame.value.overlap ? 1 : 0,
  );
  const labelStyle = useAnimatedStyle(() => {
    const value = frame.value.layouts?.[index],
      s = value?.scale ?? 0;
    return {
      opacity: value ? 1 : 0,
      transform: [
        { translateX: value ? value.x + value.labelX * s : 0 },
        { translateY: value ? value.y + value.labelY * s : 0 },
        { scale: s },
      ],
    };
  });
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      testID={`range-indicator-${index}`}
    >
      <Canvas style={StyleSheet.absoluteFill} accessible={false}>
        <Path
          path={path}
          style="stroke"
          color={stroke}
          strokeWidth={strokeWidth}
          opacity={strokeOpacity}
        />
        <Path path={path} style="fill" color={background} />
      </Canvas>
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: 0,
            top: 0,
            transformOrigin: 'top left',
          },
          labelStyle,
        ]}
      >
        <FlutterLabel allowFontScaling={false} style={textStyle}>
          {text}
        </FlutterLabel>
      </Animated.View>
    </View>
  );
}

/** SDK rectangles are window logical points. Missing/invalid data makes no
 * exclusion; orientation/window changes refresh actual SDK layout. */
function useIndicatorCapsule(width: number, height: number) {
  const [rect, setRect] = useState<IndicatorCapsule | null>(() =>
    jssdk.getMenuButtonBoundingClientRect(),
  );
  useEffect(() => {
    let live = true;
    const refresh = () => {
      setRect(jssdk.getMenuButtonBoundingClientRect());
      void jssdk
        .getMenuButtonBoundingClientRectAsync()
        .then(value => {
          if (live) setRect(value);
        })
        .catch(() => undefined);
    };
    refresh();
    const off = jssdk.addOrientationListener(refresh);
    return () => {
      live = false;
      off?.();
    };
  }, [width, height]);
  return rect;
}
