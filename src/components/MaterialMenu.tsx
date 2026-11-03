import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlutterText as Text } from '@/components/FlutterText';
import { AppIcon } from '@/components/AppIcon';
import {
  materialMenuPosition,
  materialSubmenuPosition,
  cupertinoMenuScrollbar,
} from '@/components/material-menu-layout';
import type { MenuAnchor } from '@/components/RuleCard';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { colors, useThemeColors } from '@/theme/colors';
export type MaterialMenuItem = {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  danger?: boolean;
  divider?: boolean;
  selected?: boolean;
  children?: MaterialMenuItem[];
};
/** Source top-level MenuAnchor: local bounds, bottomStart, 500/150ms motion. */
export function MaterialMenu({
  anchor,
  items,
  onClose,
  width = 192,
  maxHeight = 450,
  animated = false,
  screenPadding = 8,
  viewportBounds,
  submenu = false,
  onSelectClose = onClose,
  cornerRadius = 4,
}: {
  anchor: MenuAnchor | null;
  items: MaterialMenuItem[];
  onClose: () => void;
  width?: number;
  maxHeight?: number;
  animated?: boolean;
  screenPadding?: number;
  viewportBounds?: { left: number; top: number; right: number; bottom: number };
  submenu?: boolean;
  onSelectClose?: () => void;
  cornerRadius?: number;
}) {
  useThemeColors();
  const insets = useSafeAreaInsets(),
    dimensions = useWindowDimensions();
  const reduced = useReducedMotion();
  const root = useRef<View>(null);
  const rowRefs = useRef(new Map<number, View>());
  const [child, setChild] = useState<{
    index: number;
    anchor: MenuAnchor;
  } | null>(null);
  useEffect(() => setChild(null), [anchor]);
  const [retained, setRetained] = useState(anchor);
  const [complete, setComplete] = useState(Boolean(anchor));
  const [scrollOffset, setScrollOffset] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [origin, setOrigin] = useState({
    x: 0,
    y: 0,
    width: dimensions.width,
    height: dimensions.height,
  });
  const factor = useRef(new Animated.Value(anchor ? 1 : 0)).current;
  const opacity = useRef(new Animated.Value(anchor ? 1 : 0)).current;
  const itemOpacity = useRef<Animated.Value[]>([]).current;
  while (itemOpacity.length < items.length)
    itemOpacity.push(new Animated.Value(0));
  const last = useRef(anchor);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!anchor && !last.current) return;
    const opening = Boolean(anchor);
    setComplete(false);
    if (anchor) {
      last.current = anchor;
      setRetained(anchor);
    }
    const motion = animated && !reduced;
    if (!motion) {
      setComplete(opening);
      factor.setValue(opening ? 1 : 0);
      opacity.setValue(opening ? 1 : 0);
      itemOpacity.forEach(value => value.setValue(opening ? 1 : 0));
      if (!opening) {
        last.current = null;
        setRetained(null);
      }
      return;
    }
    if (opening) {
      factor.setValue(0);
      opacity.setValue(0);
      itemOpacity.forEach(value => value.setValue(0));
    }
    const animation = Animated.parallel([
      Animated.timing(factor, {
        toValue: opening ? 1 : 0.35,
        duration: opening ? 500 : 150,
        easing: opening
          ? Easing.bezier(0.3, 0, 0, 1)
          : Easing.bezier(0.3, 0, 0.8, 0.15),
        useNativeDriver: false,
      }),
      Animated.timing(opacity, {
        toValue: opening ? 1 : 0,
        duration: 50,
        delay: opening ? 0 : 100,
        easing: Easing.linear,
        useNativeDriver: false,
      }),
      ...itemOpacity.slice(0, items.length).map((value, i) =>
        Animated.timing(value, {
          toValue: opening ? 1 : 0,
          duration: opening ? 250 : 50,
          delay: opening
            ? (i * 250) / Math.max(1, items.length - 1)
            : 100 - (i * 50) / Math.max(1, items.length - 1),
          easing: Easing.linear,
          useNativeDriver: false,
        }),
      ),
    ]);
    animation.start(({ finished }) => {
      if (finished && opening) setComplete(true);
      if (finished && !opening) {
        last.current = null;
        setRetained(null);
      }
    });
    return () => animation.stop();
  }, [anchor, animated, reduced, factor, opacity, itemOpacity, items.length]);
  useEffect(() => {
    if (!retained) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onCloseRef.current();
      return true;
    });
    return () => sub.remove();
  }, [retained]);
  const measure = () =>
    root.current?.measureInWindow((x, y, nextWidth, nextHeight) => {
      if (nextWidth > 0 && nextHeight > 0)
        setOrigin(old =>
          old.x === x &&
          old.y === y &&
          old.width === nextWidth &&
          old.height === nextHeight
            ? old
            : { x, y, width: nextWidth, height: nextHeight },
        );
    });
  if (!retained) return null;
  const topInset = Math.max(0, insets.top - origin.y);
  const bottomInset = Math.max(
    0,
    insets.bottom - (dimensions.height - origin.y - origin.height),
  );
  const bounds = viewportBounds
    ? {
        left: Math.max(0, viewportBounds.left - origin.x) + screenPadding,
        top: Math.max(0, viewportBounds.top - origin.y) + screenPadding,
        right:
          Math.min(origin.width, viewportBounds.right - origin.x) -
          screenPadding,
        bottom:
          Math.min(origin.height, viewportBounds.bottom - origin.y) -
          screenPadding,
      }
    : {
        left: Math.max(0, insets.left - origin.x) + screenPadding,
        top: topInset + screenPadding,
        right:
          origin.width -
          Math.max(
            0,
            insets.right - (dimensions.width - origin.x - origin.width),
          ) -
          screenPadding,
        bottom: origin.height - bottomInset - screenPadding,
      };
  const menuWidth = Math.min(width, bounds.right - bounds.left);
  const menuHeight = Math.min(
    maxHeight,
    items.reduce((n, item) => n + (item.divider ? 16 : 48), 16),
    bounds.bottom - bounds.top,
  );
  const local = {
    ...retained,
    x: retained.x - origin.x,
    y: retained.y - origin.y,
  };
  const position = submenu
    ? materialSubmenuPosition(local, menuWidth, menuHeight, bounds)
    : materialMenuPosition(local, menuWidth, menuHeight, bounds);
  const thumb = cupertinoMenuScrollbar(
    menuHeight - 16,
    contentHeight,
    scrollOffset,
    insets.top,
    insets.bottom,
  );
  const panelTop = submenu
    ? position.top
    : position.growsUp
      ? factor.interpolate({
          inputRange: [0, 1],
          outputRange: [position.top + menuHeight, position.top],
        })
      : factor.interpolate({
          inputRange: [0, 1],
          outputRange: [local.y + local.height, position.top],
        });
  return (
    <View
      ref={root}
      onLayout={measure}
      style={[StyleSheet.absoluteFill, { zIndex: 8000, elevation: 8000 }]}
      pointerEvents="box-none"
      accessibilityViewIsModal={!submenu}
    >
      {!submenu ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="关闭菜单"
          onPress={onSelectClose}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <Animated.View
        style={{
          position: 'absolute',
          left: position.left,
          top: panelTop,
          width: menuWidth,
          height: Animated.multiply(factor, menuHeight),
          opacity,
          borderRadius: cornerRadius,
          backgroundColor: colors.surfaceContainer,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.2,
          shadowRadius: 6,
          elevation: 3,
        }}
      >
        <View
          style={{ flex: 1, overflow: 'hidden', borderRadius: cornerRadius }}
        >
          <View style={{ height: menuHeight, paddingVertical: 8 }}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              style={{ flexGrow: 0, height: menuHeight - 16 }}
              showsVerticalScrollIndicator={false}
              onContentSizeChange={(_width, nextHeight) =>
                setContentHeight(nextHeight)
              }
              onScroll={event =>
                setScrollOffset(event.nativeEvent.contentOffset.y)
              }
              scrollEventThrottle={16}
            >
              {items.map((item, i) =>
                item.divider ? (
                  <View
                    key={i}
                    style={{
                      height: 1,
                      backgroundColor: colors.border,
                      marginVertical: 7.5,
                    }}
                  />
                ) : (
                  <Animated.View key={i} style={{ opacity: itemOpacity[i] }}>
                    <Pressable
                      ref={node => {
                        if (node) rowRefs.current.set(i, node);
                        else rowRefs.current.delete(i);
                      }}
                      collapsable={false}
                      accessibilityRole="menuitem"
                      accessibilityLabel={item.label}
                      accessibilityState={{
                        disabled: item.disabled,
                        selected: item.selected,
                        expanded: item.children
                          ? child?.index === i
                          : undefined,
                      }}
                      disabled={item.disabled || !anchor}
                      onPress={() => {
                        if (item.children?.length) {
                          if (child?.index === i) setChild(null);
                          else
                            rowRefs.current
                              .get(i)
                              ?.measureInWindow((x, y, width, height) =>
                                setChild({
                                  index: i,
                                  anchor: { x, y, width, height },
                                }),
                              );
                        } else {
                          onSelectClose();
                          item.onPress?.();
                        }
                      }}
                      style={({ pressed }) => ({
                        minHeight: 48,
                        paddingHorizontal: 16,
                        justifyContent: 'center',
                        flexDirection: 'row',
                        alignItems: 'center',
                        backgroundColor: pressed
                          ? colors.text + '14'
                          : 'transparent',
                        opacity: item.disabled ? 0.38 : 1,
                      })}
                    >
                      <Text
                        variant="labelLarge"
                        style={{
                          fontSize: 14,
                          lineHeight: 20,
                          flex: 1,
                          color: item.danger
                            ? colors.danger
                            : item.selected
                              ? colors.primary
                              : colors.text,
                        }}
                      >
                        {item.label}
                      </Text>
                      {item.children?.length ? (
                        <AppIcon
                          name="submenuArrow"
                          size={24}
                          color={colors.text}
                        />
                      ) : null}
                    </Pressable>
                  </Animated.View>
                ),
              )}
            </ScrollView>
          </View>
          {complete && contentHeight > menuHeight - 16 ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                right: 3,
                top: thumb.top,
                width: 3,
                height: thumb.height,
                borderRadius: 1.5,
                backgroundColor: colors.scrollbarThumb,
              }}
            />
          ) : null}
        </View>
      </Animated.View>
      {child && anchor && items[child.index]?.children ? (
        <MaterialMenu
          submenu
          anchor={child.anchor}
          items={items[child.index].children!}
          width={144}
          maxHeight={maxHeight}
          screenPadding={screenPadding}
          viewportBounds={viewportBounds}
          onClose={() => setChild(null)}
          onSelectClose={onSelectClose}
        />
      ) : null}
    </View>
  );
}
