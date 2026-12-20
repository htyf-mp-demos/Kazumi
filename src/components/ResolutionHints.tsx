import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { useMenuCapsule } from '@/hooks/useMenuCapsule';
import {
  materialMenuBoundsAroundCapsule,
  type MenuBounds,
} from './material-menu-layout';
import { AppText } from './AppText';
import { materialText } from '@/theme/material-text';
import { useContext, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  ScrollView,
  View,
  useWindowDimensions,
} from 'react-native';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useThemeColors } from '@/theme/colors';
import { modes, shaders } from '@/utils/resolution-options';
import { AppIcon } from './AppIcon';
import { FlutterText } from './FlutterText';

export type HintAnchor = {
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export function hintPosition(
  anchor: HintAnchor,
  windowWidth: number,
  windowHeight: number,
  w: number,
  h: number,
) {
  const { left, top } = hintFrame(
    anchor,
    {
      left: 0,
      top: 0,
      right: windowWidth,
      bottom: windowHeight,
    },
    w,
    h,
    null,
  );
  return { left, top };
}

export function hintFrame(
  anchor: HintAnchor,
  area: MenuBounds,
  width: number,
  height: number,
  capsule: MenuBounds | null,
) {
  const x =
    anchor.x + width <= area.right ? anchor.x : anchor.x + anchor.width - width;
  const left = Math.max(area.left, Math.min(x, area.right - width));
  const candidate = (above: boolean) => {
    const bounds = above
      ? { ...area, bottom: Math.min(area.bottom, anchor.y - 4) }
      : { ...area, top: Math.max(area.top, anchor.y + anchor.height + 4) };
    const safe = capsule
      ? materialMenuBoundsAroundCapsule(
          bounds,
          capsule,
          { left, top: bounds.top },
          width,
          bounds.bottom - bounds.top,
        )
      : bounds;
    const maxHeight = Math.max(0, safe.bottom - safe.top);
    const top = above ? safe.bottom - Math.min(height, maxHeight) : safe.top;
    return { left, top, maxHeight };
  };
  const above = candidate(true);
  if (height > 0 && above.maxHeight >= height) return above;
  const below = candidate(false);
  return below.maxHeight >= above.maxHeight ? below : above;
}

export function ResolutionHint({
  anchor,
  onReading,
}: {
  anchor: HintAnchor;
  onReading?: (reading: boolean) => void;
}) {
  const p = useThemeColors();
  const { width, height } = useWindowDimensions();
  const insets = useContext(SafeAreaInsetsContext);
  const capsule = useMenuCapsule(anchor, { width, height });
  const area = {
    left: insets?.left ?? 0,
    top: insets?.top ?? 0,
    right: width - (insets?.right ?? 0),
    bottom: height - (insets?.bottom ?? 0),
  };
  const [size, setSize] = useState({ width: 0, height: 0 });
  const entries = anchor.title === '档位' ? modes : shaders;
  const frame = hintFrame(anchor, area, size.width, size.height, capsule);
  const scroll = size.height > frame.maxHeight;
  return (
    <View
      pointerEvents={scroll ? 'auto' : 'none'}
      accessibilityLiveRegion="polite"
      testID="resolution-hint"
      style={{
        position: 'absolute',
        zIndex: 10000,
        maxWidth: Math.max(0, Math.min(312, area.right - area.left)),
        backgroundColor: p.surfaceContainer,
        borderRadius: 12,
        elevation: 3,
        shadowColor: '#000',
        shadowOpacity: 0.22,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 2 },
        opacity: size.height ? 1 : 0,
        ...frame,
      }}
    >
      <ScrollView
        style={{ flexGrow: 0, borderRadius: 12 }}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingVertical: 12,
          gap: 6,
        }}
        scrollEnabled={scroll}
        onTouchStart={() => onReading?.(true)}
        onTouchEnd={() => onReading?.(false)}
        onTouchCancel={() => onReading?.(false)}
        onContentSizeChange={(w, h) =>
          setSize(old =>
            old.width === w && old.height === h ? old : { width: w, height: h },
          )
        }
      >
        {entries.map(entry =>
          entry.description ? (
            <View key={entry.value}>
              <AppText style={[materialText.titleSmall, { color: p.text }]}>
                {entry.label}
              </AppText>
              <AppText
                style={[materialText.bodyMedium, { color: p.textSecondary }]}
              >
                {entry.description}
              </AppText>
            </View>
          ) : null,
        )}
      </ScrollView>
    </View>
  );
}

export function ResolutionWarning({
  visible,
  text,
}: {
  visible: boolean;
  text: string;
}) {
  const p = useThemeColors();
  const reduced = useReducedMotion();
  const [height, setHeight] = useState(0);
  const initial = useRef(visible);
  const extent = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!height) return;
    const toValue = visible ? height : 0;
    if (initial.current || reduced) {
      initial.current = false;
      extent.setValue(toValue);
      return;
    }
    const animation = Animated.timing(extent, {
      toValue,
      duration: 250,
      easing: Easing.bezier(0.645, 0.045, 0.355, 1),
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [extent, height, visible, reduced]);
  return (
    <Animated.View
      testID="resolution-warning"
      style={{ overflow: 'hidden', height: extent }}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
    >
      <View
        onLayout={e => setHeight(e.nativeEvent.layout.height)}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          paddingTop: 8,
          paddingHorizontal: 4,
          flexDirection: 'row',
          gap: 8,
          alignItems: 'center',
        }}
      >
        <AppIcon name="warningAmberOutline" size={16} />
        <FlutterText
          variant="bodySmall"
          style={{ flex: 1, color: p.textSecondary }}
        >
          {text}
        </FlutterText>
      </View>
    </Animated.View>
  );
}
