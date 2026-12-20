import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react';
import {
  I18nManager,
  Platform,
  Pressable,
  useWindowDimensions,
  View,
  type Text as NativeText,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  NavigationContext,
  type ParamListBase,
} from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import jssdk from '@htyf-mp/js-sdk';
import { FlutterText as Text } from '@/components/FlutterText';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { colors, spacing, typography, useThemeColors } from '@/theme/colors';
import { useSettingsStore } from '@/stores/settings-store';
import { measureFlutterTextWidth } from '@/services/flutter-font';
import { layoutNavigationToolbarMiddle } from '@/utils/navigation-toolbar';
import { useSettingsPane } from '@/navigation/SettingsPaneContext';

type CapsuleRect = ReturnType<typeof jssdk.getMenuButtonBoundingClientRect>;
type ScreenHeaderProps = {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  onBack?: () => void;
  right?: ReactNode;
  /** Leading edge of the trailing actions, in header-local logical points. */
  onActionsStartChange?: (x: number) => void;
  titleContent?: ReactNode;
  /** Opt-in custom middle, sized in logical points and clamped like Flutter's
   * NavigationToolbar; its own controls remain interactive. */
  centerTitleContent?: boolean;
  titleContentWidth?: number;
  titleContentHeight?: number;
  backgroundColor?: string;
  large?: boolean;
  includeSafeArea?: boolean;
  layoutRevision?: number;
  titleRef?: Ref<NativeText>;
  onTitlePress?: () => void;
  titleSize?: number;
  titleWeight?: '400' | '500' | '600' | '700';
  toolbarHeight?: number;
  backIcon?: AppIconName;
  backColor?: string;
  backLabel?: string;
  centerTitle?: boolean;
  contentGap?: number;
  forceBack?: boolean;
  scrolledUnder?: boolean;
  /** Trailing action inset in logical points; Source AppBar uses0 plus any action-owned padding. */
  actionInset?: number;
};
/** Reserve the intersecting row at the capsule's measured physical edge. */
export function getCapsuleHeaderLayout(
  screenWidth: number,
  safeAreaTop: number,
  capsule: CapsuleRect | null | undefined,
  _pixelRatio = 1,
  rowHeight = 44,
  rightInset = 16,
  leftInset = 16,
) {
  const paddingTop = safeAreaTop + spacing.xxs;
  const rowBottom = paddingTop + rowHeight;
  const valid =
    capsule &&
    [
      capsule.left,
      capsule.top,
      capsule.right,
      capsule.bottom,
      capsule.width,
      capsule.height,
    ].every(Number.isFinite) &&
    capsule.width > 0 &&
    capsule.height > 0 &&
    capsule.right > capsule.left &&
    capsule.right > 0 &&
    capsule.left < screenWidth &&
    ((capsule.left >= 0 && capsule.right <= screenWidth + 1) ||
      Math.abs(capsule.right - capsule.left - capsule.width) <= 1) &&
    capsule.bottom > capsule.top;
  const overlaps =
    valid &&
    capsule.bottom + 8 > paddingTop &&
    capsule.top - 8 < rowBottom &&
    capsule.right + 8 > spacing.md &&
    capsule.left - 8 < screenWidth - spacing.md;
  const onLeft = overlaps && capsule.left + capsule.right < screenWidth;
  const collisionPaddingLeft = onLeft
    ? Math.max(0, capsule.right + 8 - leftInset)
    : 0;
  const collisionPaddingRight = overlaps && !onLeft
    ? Math.max(0, screenWidth - capsule.left + 8 - rightInset)
    : 0;
  return {
    paddingTop,
    collisionMinHeight: 44,
    collisionPaddingLeft,
    collisionPaddingRight,
    collisionRightEdge: screenWidth - rightInset - collisionPaddingRight,
    fullWidthRightEdge: screenWidth - rightInset,
  };
}
/** 测量窗口原点后转换 SDK 坐标；异步就绪、旋转、安全区和面板 snap 都重新测量。 */
export function ScreenHeader({
  title,
  subtitle,
  showBack,
  onBack,
  right,
  onActionsStartChange,
  titleContent,
  centerTitleContent = false,
  titleContentWidth,
  titleContentHeight,
  backgroundColor,
  large,
  includeSafeArea = true,
  layoutRevision = 0,
  titleRef,
  onTitlePress,
  titleSize,
  titleWeight,
  toolbarHeight = 56,
  backIcon = 'back',
  backColor,
  backLabel = '返回',
  centerTitle = Platform.OS === 'ios',
  contentGap = 16,
  forceBack = false,
  scrolledUnder = false,
  actionInset = 16,
}: ScreenHeaderProps) {
  useThemeColors();
  const pane = useSettingsPane();
  if (pane?.embedded) {
    includeSafeArea = false;
    toolbarHeight = 64;
    titleSize ??= 24;
    large = false;
    showBack = showBack && (pane.secondary || forceBack);
  }
  const root = useRef<View>(null);
  const navigation = useContext(NavigationContext) as
    | StackNavigationProp<ParamListBase>
    | undefined;
  const insets = useSafeAreaInsets();
  const dimensions = useWindowDimensions();
  const safeLeft = pane ? 0 : insets.left;
  const safeRight = pane ? 0 : insets.right;
  const [capsule, setCapsule] = useState<CapsuleRect | null>(() =>
    jssdk.getMenuButtonBoundingClientRect(),
  );
  const [origin, setOrigin] = useState({ x: 0, y: 0, width: dimensions.width });
  // The shell supplies settled pane bounds. Native measurements during a nested
  // card transition can remain outside the viewport and must not size the title.
  const frame = pane?.bounds ?? origin;
  const [rowHeight, setRowHeight] = useState(44);
  const [rightWidth, setRightWidth] = useState(right ? 44 : 0);
  const measurementRevision = useRef(0);
  const measure = useCallback(
    () => {
      const request = ++measurementRevision.current;
      root.current?.measureInWindow((x, y, width) => {
        if (request !== measurementRevision.current) return;
        // measureInWindow includes the stack transition's transform. Retain the
        // last settled origin while the incoming page is outside the viewport.
        if (width > 0 && x >= -1 && x + width <= dimensions.width + 1) {
          setOrigin(old =>
            old.x === x && old.y === y && old.width === width
              ? old
              : { x, y, width },
          );
        }
      });
    },
    [dimensions.width],
  );
  useEffect(() => {
    let generation = 0;
    let timers: ReturnType<typeof setTimeout>[] = [];
    const clearRetries = () => timers.forEach(clearTimeout);
    const update = () => {
      clearRetries();
      const current = ++generation;
      let issued = 0;
      let accepted = 0;
      const refresh = () => {
        measure();
        const request = ++issued;
        void jssdk
          .getMenuButtonBoundingClientRectAsync()
          .then(rect => {
            if (current !== generation || request <= accepted) return;
            if (
              rect.windowWidth !== undefined &&
              Math.abs(rect.windowWidth - dimensions.width) > 1
            ) return;
            accepted = request;
            setCapsule(rect);
            measure();
          })
          .catch(() => undefined);
      };
      refresh();
      // The underlying details screen can be reattached before the host
      // publishes its portrait capsule.
      timers = [32, 125, 350, 750, 1500].map(delay => setTimeout(refresh, delay));
    };
    update();
    const unsubscribe = jssdk.addOrientationListener(update);
    const unsubscribeTransition = navigation?.addListener('transitionEnd', update);
    return () => {
      generation++;
      clearRetries();
      unsubscribe?.();
      unsubscribeTransition?.();
    };
  }, [
    measure,
    navigation,
    dimensions.width,
    dimensions.height,
    insets.top,
    insets.left,
    insets.right,
    layoutRevision,
  ]);
  const local = capsule &&
    (capsule.windowWidth === undefined ||
      Math.abs(capsule.windowWidth - dimensions.width) <= 1)
    ? {
        ...capsule,
        left: capsule.left - frame.x,
        right: capsule.right - frame.x,
        top: capsule.top - frame.y,
        bottom: capsule.bottom - frame.y,
      }
    : null;
  const rightInset = right ? actionInset : 16;
  const leftInset = pane?.embedded && !showBack ? 24 : 16;
  const rtl = I18nManager.isRTL;
  const safeStart = rtl ? safeRight : safeLeft;
  const safeEnd = rtl ? safeLeft : safeRight;
  const layout = getCapsuleHeaderLayout(
    frame.width,
    (includeSafeArea ? insets.top : 0) - spacing.xxs,
    local,
    1,
    rowHeight,
    rtl ? leftInset : rightInset,
    rtl ? rightInset : leftInset,
  );
  const resolvedTitleSize =
    titleSize ?? (large ? typography.largeTitle : typography.title);
  const titleLineHeight =
    resolvedTitleSize * (large ? 1.29 : resolvedTitleSize === 24 ? 1.33 : 1.27);
  const systemFont = useSettingsStore(state => state.settings.useSystemFont);
  const titleWidth = useMemo(() => {
    const fontSize = resolvedTitleSize * dimensions.fontScale;
    return (
      (!systemFont
        ? measureFlutterTextWidth(
            title,
            fontSize,
            Number(titleWeight ?? (large ? '700' : '400')),
          )
        : undefined) ?? Array.from(title).length * fontSize
    );
  }, [
    title,
    resolvedTitleSize,
    dimensions.fontScale,
    systemFont,
    titleWeight,
    large,
  ]);
  const viewportWidth = frame.width - safeLeft - safeRight;
  const startClearance = Math.max(
    0,
    (rtl ? layout.collisionPaddingRight : layout.collisionPaddingLeft) - safeStart,
  );
  const endClearance = Math.max(
    0,
    (rtl ? layout.collisionPaddingLeft : layout.collisionPaddingRight) - safeEnd,
  );
  // The back button normally extends 12pt into the start gutter.
  const rowStartPadding = startClearance + (showBack && startClearance > 0 ? 12 : 0);
  const rowEnd = viewportWidth - rightInset - endClearance;
  const actionsStart = safeStart + rowEnd - rightWidth;
  useEffect(() => {
    if (right) onActionsStartChange?.(actionsStart);
  }, [actionsStart, onActionsStartChange, right]);
  // Keep Flutter's full-toolbar center and clamp against the occupied edges.
  const middle = layoutNavigationToolbarMiddle({
    width: viewportWidth,
    leading: rowStartPadding + (showBack ? leftInset + 40 : 0),
    trailing: right
      ? viewportWidth - rowEnd + rightWidth
      : endClearance > 0
        ? viewportWidth - rowEnd
        : 0,
    middle: titleContentWidth ?? titleWidth,
    spacing: showBack ? contentGap : leftInset,
  });
  const centered =
    centerTitle &&
    !large &&
    (centerTitleContent || (!onTitlePress && !titleContent));
  return (
    <View
      ref={root}
      onLayout={event => {
        const width = event.nativeEvent.layout.width;
        if (width > 0)
          setOrigin(old => (old.width === width ? old : { ...old, width }));
        measure();
      }}
      style={{
        paddingStart: leftInset + safeStart,
        paddingEnd: rightInset + safeEnd,
        paddingTop: layout.paddingTop,
        paddingBottom: 0,
        backgroundColor:
          backgroundColor ??
          (scrolledUnder && !pane?.embedded
            ? colors.surfaceContainer
            : colors.background),
      }}
    >
      <View
        onLayout={e => setRowHeight(e.nativeEvent.layout.height)}
        style={{
          minHeight: toolbarHeight,
          paddingStart: rowStartPadding,
          paddingEnd: endClearance,
          flexDirection: 'row',
          alignItems: 'center',
          gap: contentGap,
        }}
      >
        {showBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={backLabel}
            onPress={onBack}
            hitSlop={4}
            style={() => ({
              minWidth: 48,
              minHeight: 48,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 24,
              backgroundColor: 'transparent',
              marginStart: -12,
              marginEnd: 4,
            })}
          >
            {({ pressed }) => (
              <>
                {pressed ? (
                  <View
                    style={{
                      position: 'absolute',
                      width: 40,
                      height: 40,
                      borderRadius: 20,
                      backgroundColor: colors.text + '1a',
                    }}
                  />
                ) : null}
                <AppIcon
                  name={backIcon}
                  color={backColor ?? colors.text}
                  size={24}
                />
              </>
            )}
          </Pressable>
        ) : null}
        {(centerTitleContent && centerTitle && !large
          ? undefined
          : titleContent) ??
          (onTitlePress ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${title}，选择分类`}
              onPress={onTitlePress}
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: 44,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <Text
                ref={titleRef}
                accessibilityRole="header"
                numberOfLines={1}
                ellipsizeMode="tail"
                style={{
                  flex: 1,
                  flexShrink: 1,
                  minWidth: 0,
                  fontSize: resolvedTitleSize,
                  lineHeight: titleLineHeight,
                  fontWeight: titleWeight ?? (large ? '700' : '400'),
                  color: colors.text,
                }}
              >
                {title}
              </Text>
              <AppIcon name="chevronDown" size={large ? 28 : 20} />
            </Pressable>
          ) : title && !centered ? (
            <Text
              ref={titleRef}
              accessibilityRole="header"
              numberOfLines={1}
              ellipsizeMode="tail"
              style={{
                flex: 1,
                flexShrink: 1,
                minWidth: 0,
                fontSize: resolvedTitleSize,
                lineHeight: titleLineHeight,
                fontWeight: titleWeight ?? (large ? '700' : '400'),
                color: colors.text,
              }}
            >
              {title}
            </Text>
          ) : (
            <View style={{ flex: 1 }} />
          ))}
        {right ? (
          <View
            onLayout={event => setRightWidth(event.nativeEvent.layout.width)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
          >
            {right}
          </View>
        ) : null}
      </View>
      {centered && title ? (
        <View
          pointerEvents={centerTitleContent ? 'box-none' : 'none'}
          style={{
            position: 'absolute',
            start: safeStart + middle.left,
            top:
              layout.paddingTop +
              (toolbarHeight -
                (centerTitleContent && titleContentHeight !== undefined
                  ? titleContentHeight
                  : titleLineHeight * dimensions.fontScale)) /
                2,
            width: middle.width,
          }}
        >
          {centerTitleContent ? (
            titleContent
          ) : (
            <Text
              ref={titleRef}
              accessibilityRole="header"
              intrinsic={titleWidth <= middle.width}
              numberOfLines={1}
              ellipsizeMode="tail"
              style={{
                fontSize: resolvedTitleSize,
                lineHeight: titleLineHeight,
                fontWeight: titleWeight ?? '400',
                color: colors.text,
                textAlign: 'center',
              }}
            >
              {title}
            </Text>
          )}
        </View>
      ) : null}
      {subtitle ? (
        <Text
          style={{
            marginTop: 4,
            fontSize: 14,
            color: colors.textSecondary,
            lineHeight: 20,
          }}
        >
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}
