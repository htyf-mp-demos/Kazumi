import { useMenuCapsule } from '@/hooks/useMenuCapsule';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Easing,
  I18nManager,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import { materialText } from '@/theme/material-text';
import { AppIcon } from '@/components/AppIcon';
import {
  materialMenuBounds,
  materialMenuBoundsAroundCapsule,
  materialMenuPosition,
  materialSubmenuPosition,
  cupertinoMenuScrollbar,
  type MenuBounds,
} from '@/components/material-menu-layout';
import type { MenuAnchor } from '@/components/RuleCard';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useThemeColors } from '@/theme/colors';
export type MaterialMenuItem = {
  label: string;
  id?: string;
  onPress?: () => void;
  disabled?: boolean;
  requestFocusOnHover?: boolean;
  danger?: boolean;
  divider?: boolean;
  selected?: boolean;
  children?: MaterialMenuItem[];
};
type MenuRow = { index: number; id: string };
function matchesRow(row: MenuRow | null, index: number, id: string) {
  return row?.index === index && row.id === id;
}
function enabledMenuItem(items: MaterialMenuItem[], index: number, id: string) {
  const item = items[index];
  if (item && (item.id ?? item.label) === id && !item.disabled && !item.divider) return item;
}
/** Source top-level MenuAnchor: local bounds, bottomStart, 500/150ms motion. */
export function MaterialMenu({
  anchor,
  items,
  onClose,
  onDismissed,
  width = 192,
  maxHeight = 450,
  animated = false,
  screenPadding = 8,
  viewportBounds,
  capsuleBounds: suppliedCapsule,
  submenu = false,
  anchorFrame,
  anchorOffsetX = 0,
  anchorOffsetY = 0,
  onSelectClose = onClose,
  cornerRadius = 4,
  measureSubmenuWidth,
  isCurrent,
}: {
  anchor: MenuAnchor | null;
  items: MaterialMenuItem[];
  onClose: () => void;
  onDismissed?: () => void;
  width?: number;
  maxHeight?: number;
  animated?: boolean;
  screenPadding?: number;
  viewportBounds?: MenuBounds;
  capsuleBounds?: MenuBounds | null;
  submenu?: boolean;
  anchorFrame?: MenuAnchor;
  anchorOffsetX?: number;
  anchorOffsetY?: number;
  onSelectClose?: () => void;
  cornerRadius?: number;
  measureSubmenuWidth?: (items: MaterialMenuItem[]) => number;
  isCurrent?: () => boolean;
}) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets(),
    dimensions = useWindowDimensions();
  const reduced = useReducedMotion();
  // Only the root queries the host. Children inherit even an empty snapshot.
  const measuredCapsule = useMenuCapsule(
    !submenu && suppliedCapsule === undefined ? anchor : null,
    dimensions,
  );
  const capsuleBounds = suppliedCapsule === undefined ? measuredCapsule : suppliedCapsule;
  const current = useRef(isCurrent);
  current.current = isCurrent;
  const currentItems = useRef(items);
  currentItems.current = items;
  const enabledItem = (index: number, id: string) =>
    enabledMenuItem(currentItems.current, index, id);
  const root = useRef<View>(null);
  const rowRefs = useRef(new Map<number, View>());
  const [hoveredRow, setHoveredRow] = useState<MenuRow | null>(null);
  const [focusedRow, setFocusedRow] = useState<MenuRow | null>(null);
  useLayoutEffect(() => {
    const retainEnabled = (row: MenuRow | null) => {
      if (!row) return null;
      return enabledMenuItem(items, row.index, row.id) ? row : null;
    };
    setHoveredRow(retainEnabled);
    setFocusedRow(retainEnabled);
  }, [items]);
  const [child, setChild] = useState<(MenuRow & {
    anchor: MenuAnchor;
    frame: MenuAnchor;
    panel: { x: number; y: number };
    scrollOffset: number;
  }) | null>(null);
  const submenuRequest = useRef({
    revision: 0,
    row: null as MenuRow | null,
    remeasure: null as (() => void) | null,
  }).current;
  const closeSubmenu = useCallback(() => {
    submenuRequest.revision++;
    submenuRequest.row = null;
    submenuRequest.remeasure = null;
    setChild(null);
  }, [submenuRequest]);
  useLayoutEffect(() => {
    const row = submenuRequest.row;
    if (row && !enabledMenuItem(items, row.index, row.id)?.children?.length)
      closeSubmenu();
  }, [items, submenuRequest, closeSubmenu]);
  useLayoutEffect(() => {
    setChild(null);
    setHoveredRow(null);
    setFocusedRow(null);
    return () => {
      submenuRequest.revision++;
      submenuRequest.row = null;
      submenuRequest.remeasure = null;
    };
  }, [anchor, submenuRequest]);
  const [retained, setRetained] = useState(anchor);
  const [complete, setComplete] = useState(Boolean(anchor));
  const [scrollOffset, setScrollOffset] = useState(0);
  // Identity also changes when scrolling away and back to the same offset.
  const latestScroll = useRef({ offset: 0 });
  const [contentHeight, setContentHeight] = useState(0);
  const scrollView = useRef<ScrollView>(null);
  const selection = useRef({
    top: 0, height: 0, viewport: 0, offset: 0, manual: false,
  });
  const [menuSession, setMenuSession] = useState(0);
  const currentMenuSession = useRef(0);
  const wasOpen = useRef(Boolean(anchor));
  useLayoutEffect(() => {
    const open = Boolean(anchor);
    if (open && !wasOpen.current) {
      selection.current = { top: 0, height: 0, viewport: 0, offset: 0, manual: false };
      setMenuSession(++currentMenuSession.current);
      latestScroll.current = { offset: 0 };
      setScrollOffset(0);
      setContentHeight(0);
    }
    wasOpen.current = open;
  }, [anchor]);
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
  const exit = useRef({ anchor, onDismissed });
  exit.current = { anchor, onDismissed };
  const mounted = useRef(true);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const isMenuSession = () =>
    Boolean(
      mounted.current && anchor && exit.current.anchor === anchor &&
        menuSession === currentMenuSession.current,
    );
  const acceptsPress = () => isMenuSession() && current.current?.() !== false;
  // The capsule can shrink the viewport after opening. Use the native row
  // bounds (including wrapped labels), and yield permanently to a user drag.
  const revealSelection = (contentResized = false) => {
    const row = selection.current;
    if (!acceptsPress() || row.manual || row.height <= 0 || row.viewport <= 0) return;
    const y = Math.max(0, row.top + Math.min(row.height, row.viewport) - row.viewport);
    if (y === row.offset && (!contentResized || !y)) return;
    row.offset = y;
    scrollView.current?.scrollTo({ y, animated: false });
  };
  const entered = useRef<MenuAnchor | null>(null);
  const returning = useRef<MenuRow | null>(null);
  const dismissSubmenu = () => {
    returning.current = child;
    closeSubmenu();
  };
  // Wait until the parent rows are exposed again. Invalidating a row or
  // selecting a command must not steal focus from the next dialog.
  useLayoutEffect(() => {
    const restore = returning.current;
    returning.current = null;
    if (!anchor) entered.current = null;
    if (!acceptsPress() || child) return;
    let index = -1;
    if (restore) {
      if (!enabledItem(restore.index, restore.id)?.children?.length) return;
      index = restore.index;
    } else if (submenu && entered.current !== anchor) {
      const enabled = (item: MaterialMenuItem) => !item.disabled && !item.divider;
      index = items.findIndex(item => enabled(item) && item.selected);
      if (index < 0) index = items.findIndex(enabled);
    }
    const node = rowRefs.current.get(index);
    if (!node) return;
    entered.current = anchor;
    AccessibilityInfo.sendAccessibilityEvent(node, 'focus');
  });
  const onCloseRef = useRef<() => boolean>(() => false);
  onCloseRef.current = () => {
    if (!acceptsPress()) return false;
    if (submenuRequest.row) dismissSubmenu();
    else onClose();
    return true;
  };
  const escape = () => {
    if (acceptsPress()) onCloseRef.current();
  };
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
        if (!exit.current.anchor) exit.current.onDismissed?.();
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
    let running = true;
    animation.start(({ finished }) => {
      if (!finished || !running || !mounted.current || exit.current.anchor !== anchor)
        return;
      running = false;
      if (opening) setComplete(true);
      else {
        last.current = null;
        setRetained(null);
        if (!exit.current.anchor) exit.current.onDismissed?.();
      }
    });
    return () => {
      running = false;
      animation.stop();
    };
  }, [anchor, animated, reduced, factor, opacity, itemOpacity, items.length]);
  const open = Boolean(anchor);
  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () =>
      onCloseRef.current(),
    );
    return () => sub.remove();
  }, [open]);
  const originRequest = useRef(0);
  const measure = () => {
    const request = ++originRequest.current;
    root.current?.measureInWindow((x, y, nextWidth, nextHeight) => {
      if (request !== originRequest.current || !isMenuSession()) return;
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
  };
  let bounds = materialMenuBounds(origin, dimensions, insets, screenPadding, viewportBounds);
  const menuWidth = Math.max(0, Math.min(width, bounds.right - bounds.left));
  const minimumContentHeight = items.reduce(
    (height, item) => height + (item.divider ? 16 : 48),
    0,
  );
  // Text can stretch rows past their 48 pt minimum at larger font scales.
  // Keep the measurement separate from the scroll viewport so the panel can
  // grow to its content and scroll only once it reaches the available height.
  let menuHeight = Math.max(0, Math.min(
    maxHeight,
    Math.max(minimumContentHeight, contentHeight) + 16,
    bounds.bottom - bounds.top,
  ));
  const frame = anchorFrame ?? retained;
  const local = frame ? {
    ...frame,
    x: frame.x - origin.x + anchorOffsetX,
    y: frame.y - origin.y + anchorOffsetY,
  } : origin;
  const rtl = I18nManager.isRTL;
  const placeMenu = submenu ? materialSubmenuPosition : materialMenuPosition;
  let position = placeMenu(local, menuWidth, menuHeight, bounds, rtl);
  if (capsuleBounds && menuWidth > 0 && menuHeight > 0) {
    const safeBounds = materialMenuBoundsAroundCapsule(bounds, {
      left: capsuleBounds.left - origin.x,
      right: capsuleBounds.right - origin.x,
      top: capsuleBounds.top - origin.y,
      bottom: capsuleBounds.bottom - origin.y,
    }, position, menuWidth, menuHeight);
    if (safeBounds !== bounds) {
      bounds = safeBounds;
      menuHeight = Math.min(menuHeight, bounds.bottom - bounds.top);
      position = placeMenu(local, menuWidth, menuHeight, bounds, rtl);
    }
  }
  // A late capsule or wrapped label can move the panel without scrolling it.
  // Keep the child's anchor identity so its focus and scroll state survive.
  const panelX = origin.x + position.left;
  const panelY = origin.y + position.top;
  const panelOrigin = useRef({ x: panelX, y: panelY });
  useLayoutEffect(() => {
    panelOrigin.current = { x: panelX, y: panelY };
  }, [panelX, panelY, menuWidth]);
  if (!retained) return null;
  const scrollHeight = Math.max(0, menuHeight - 16);
  const thumb = cupertinoMenuScrollbar(
    scrollHeight,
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
  const childItems = child && anchor
    ? enabledMenuItem(items, child.index, child.id)?.children
    : undefined;
  return (
    <View
      ref={root}
      collapsable={false}
      onLayout={measure}
      style={[StyleSheet.absoluteFill, { zIndex: 8000, elevation: 8000 }]}
      pointerEvents={open ? 'box-none' : 'none'}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      accessibilityViewIsModal={open && !submenu}
      onAccessibilityEscape={escape}
    >
      {!submenu ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="关闭菜单"
          onPress={() => { if (acceptsPress()) onSelectClose(); }}
          onAccessibilityEscape={escape}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <Animated.View
        testID="material-menu-panel"
        accessibilityElementsHidden={Boolean(childItems?.length)}
        importantForAccessibility={childItems?.length ? 'no-hide-descendants' : 'auto'}
        style={{
          position: 'absolute',
          start: rtl ? origin.width - position.left - menuWidth : position.left,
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
              key={menuSession}
              ref={scrollView}
              onLayout={event => {
                if (!isMenuSession()) return;
                selection.current.viewport = event.nativeEvent.layout.height;
                revealSelection();
              }}
              onScrollBeginDrag={() => {
                if (isMenuSession()) selection.current.manual = true;
              }}
              keyboardShouldPersistTaps="handled"
              style={{ flexGrow: 0, height: scrollHeight }}
              showsVerticalScrollIndicator={false}
              onContentSizeChange={(_width, nextHeight) => {
                if (!isMenuSession()) return;
                setContentHeight(nextHeight);
                revealSelection(true);
              }}
              onScroll={event => {
                if (menuSession !== currentMenuSession.current) return;
                const offset = event.nativeEvent.contentOffset.y;
                if (latestScroll.current.offset === offset) return;
                latestScroll.current = { offset };
                setScrollOffset(offset);
              }}
              scrollEventThrottle={16}
            >
              {items.map((item, i) => {
                const id = item.id ?? item.label;
                return item.divider ? (
                  <View
                    key={i}
                    style={{
                      height: 1,
                      backgroundColor: colors.border,
                      marginVertical: 7.5,
                    }}
                  />
                ) : (
                  <Animated.View
                    key={i}
                    style={{ opacity: itemOpacity[i] }}
                    testID={item.selected ? 'material-menu-selected-row' :
                      item.children?.length ? 'material-menu-trigger-row' : undefined}
                    onLayout={(item.selected || item.children?.length) && !item.disabled ? event => {
                      if (!isMenuSession()) return;
                      if (matchesRow(submenuRequest.row, i, id)) submenuRequest.remeasure?.();
                      if (!enabledItem(i, id)?.selected) return;
                      const { y, height } = event.nativeEvent.layout;
                      selection.current.top = y;
                      selection.current.height = height;
                      revealSelection();
                    } : undefined}
                  >
                    <Pressable
                      ref={node => {
                        if (node) rowRefs.current.set(i, node);
                        else rowRefs.current.delete(i);
                      }}
                      collapsable={false}
                      accessibilityRole="menuitem"
                      onAccessibilityEscape={escape}
                      accessibilityLabel={item.label}
                      accessibilityState={{
                        disabled: item.disabled,
                        selected: item.selected,
                        expanded: item.children
                          ? Boolean(childItems?.length && matchesRow(child, i, id))
                          : undefined,
                      }}
                      disabled={item.disabled || !anchor}
                      focusable={!item.disabled && Boolean(anchor)}
                      onHoverIn={() => {
                        if (!acceptsPress() || !enabledItem(i, id)) return;
                        setHoveredRow({ index: i, id });
                        if (enabledItem(i, id)?.requestFocusOnHover !== false)
                          rowRefs.current.get(i)?.focus?.();
                      }}
                      onHoverOut={() => {
                        if (isMenuSession())
                          setHoveredRow(previous => matchesRow(previous, i, id) ? null : previous);
                      }}
                      onFocus={() => {
                        if (acceptsPress() && enabledItem(i, id))
                          setFocusedRow({ index: i, id });
                      }}
                      onBlur={() => {
                        if (isMenuSession())
                          setFocusedRow(previous => matchesRow(previous, i, id) ? null : previous);
                      }}
                      onPress={() => {
                        const live = enabledItem(i, id);
                        if (!acceptsPress() || !live) return;
                        if (live.children?.length) {
                          if (matchesRow(submenuRequest.row, i, id)) {
                            closeSubmenu();
                            return;
                          }
                          submenuRequest.row = { index: i, id };
                          setChild(null);
                          const measureTrigger = () => {
                            const revision = ++submenuRequest.revision;
                            const row = rowRefs.current.get(i);
                            if (!row) {
                              closeSubmenu();
                              return;
                            }
                            const measuredScroll = latestScroll.current;
                            const panel = panelOrigin.current;
                            row.measureInWindow((x, y, width, height) => {
                              if (submenuRequest.revision !== revision) return;
                              if (!acceptsPress() || !enabledItem(i, id)?.children?.length ||
                                  width <= 0 || height <= 0) {
                                closeSubmenu();
                                return;
                              }
                              if (measuredScroll !== latestScroll.current || panel !== panelOrigin.current) {
                                measureTrigger();
                                return;
                              }
                              const measured = { x, y, width, height };
                              setChild(previous => ({
                                index: i,
                                id,
                                anchor: previous?.anchor ?? measured,
                                frame: measured,
                                panel,
                                scrollOffset: measuredScroll.offset,
                              }));
                            });
                          };
                          submenuRequest.remeasure = measureTrigger;
                          measureTrigger();
                        } else {
                          closeSubmenu();
                          onSelectClose();
                          live.onPress?.();
                        }
                      }}
                      style={({ pressed }) => ({
                        minHeight: 48,
                        paddingHorizontal: 16,
                        justifyContent: 'center',
                        flexDirection: 'row',
                        alignItems: 'center',
                        backgroundColor:
                          item.disabled || !anchor
                            ? 'transparent'
                            : pressed || matchesRow(focusedRow, i, id)
                              ? colors.text + '1a'
                              : matchesRow(hoveredRow, i, id)
                                ? colors.text + '14'
                                : 'transparent',
                        opacity: item.disabled ? 0.38 : 1,
                      })}
                    >
                      {/* A single native label avoids a blank frame between
                          measuring the menu and presenting a separate canvas. */}
                      <AppText
                        style={{
                          ...materialText.labelLarge,
                          lineHeight: 20,
                          flex: 1,
                          color: item.disabled
                            ? colors.text
                            : item.danger
                              ? colors.danger
                              : item.selected
                                ? colors.primary
                                : colors.text,
                        }}
                      >
                        {item.label}
                      </AppText>
                      {item.children?.length ? (
                        <View style={rtl ? { transform: [{ scaleX: -1 }] } : undefined}>
                          <AppIcon name="submenuArrow" size={24} color={colors.text} />
                        </View>
                      ) : null}
                    </Pressable>
                  </Animated.View>
                );
              })}
            </ScrollView>
          </View>
          {complete && contentHeight > scrollHeight ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                end: 3,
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
      {child && childItems?.length ? (
        <MaterialMenu
          submenu
          anchor={child.anchor}
          anchorFrame={child.frame}
          anchorOffsetX={panelX - child.panel.x}
          anchorOffsetY={panelY - child.panel.y + child.scrollOffset - scrollOffset}
          items={childItems}
          width={measureSubmenuWidth?.(childItems) ?? 144}
          measureSubmenuWidth={measureSubmenuWidth}
          maxHeight={maxHeight}
          screenPadding={screenPadding}
          viewportBounds={viewportBounds}
          capsuleBounds={capsuleBounds}
          onClose={dismissSubmenu}
          onSelectClose={onSelectClose}
          isCurrent={isCurrent}
        />
      ) : null}
    </View>
  );
}
