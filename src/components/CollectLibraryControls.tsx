import {
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import {
  Animated,
  Easing,
  Pressable,
  ScrollView,
  TextInput,
  View,
  useWindowDimensions,
  type TextStyle,
} from 'react-native';
import { FlutterLabel } from '@/components/FlutterLabel';
import { FlutterText as Text } from '@/components/FlutterText';
import { AppIcon } from '@/components/AppIcon';
import { PageOverlay } from '@/components/PageOverlay';
import { MaterialMenu } from '@/components/MaterialMenu';
import type { MenuAnchor } from '@/components/RuleCard';
import { useSourceTabStrip } from '@/hooks/useSourceTabStrip';
import { useKeyboardAppearance } from '@/hooks/useKeyboardAppearance';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useSettingsStore } from '@/stores/settings-store';
import { measureFlutterTextWidth } from '@/services/flutter-font';
import { useThemeColors } from '@/theme/colors';
import {
  collectCategories,
  collectStatusLabels,
  collectSortLabels,
  type CollectLayout,
  type CollectSort,
} from '@/utils/source-collect';
import {
  sourceElasticTabEdges,
  sourceTabColorWeight,
  sourceTabLabelColor,
  type SourceTabMotion,
} from '@/utils/source-tab-motion';
type Tabs = {
  position: Animated.Value;
  controller: RefObject<SourceTabMotion>;
  current: RefObject<number>;
  selected: number;
  select: (index: number) => void;
};
export function CollectCategories({
  tabs,
  count,
}: {
  tabs: Tabs;
  count: (type: (typeof collectCategories)[number]) => number;
}) {
  const { position, controller, current, selected } = tabs;
  const palette = useThemeColors(),
    { fontScale } = useWindowDimensions(),
    system = useSettingsStore(s => s.settings.useSystemFont),
    ref = useRef<ScrollView>(null);
  const [viewport, setViewport] = useState(0),
    [nativeWidth, setNativeWidth] = useState(0);
  const measured = system
    ? undefined
    : measureFlutterTextWidth('全部', 14 * fontScale, 700, 0.1 * fontScale);
  const tabWidth = Math.max(64, (measured ?? nativeWidth) + 32) + 4;
  const strip = useSourceTabStrip({
    scrollView: ref,
    index: tabs.current,
    enabled: true,
    tabWidth,
    viewport,
    count: 6,
  });
  const { follow, center } = strip;
  const [edges, setEdges] = useState(() =>
    sourceElasticTabEdges(tabs.selected, tabs.controller.current, tabWidth, 6),
  );
  const last = useRef(tabs.selected),
    previous = useRef(tabs.selected);
  useLayoutEffect(() => {
    const id = position.addListener(({ value }) => {
      last.current = value;
      setEdges(sourceElasticTabEdges(value, controller.current, tabWidth, 6));
      if (!controller.current.indexIsChanging) follow(current.current, value);
    });
    return () => position.removeListener(id);
  }, [position, controller, current, tabWidth, follow]);
  useLayoutEffect(() => {
    setEdges(
      sourceElasticTabEdges(last.current, controller.current, tabWidth, 6),
    );
    if (previous.current !== selected) {
      previous.current = selected;
      center(selected);
    }
  }, [selected, controller, tabWidth, center]);
  return (
    <View
      onLayout={e => setViewport(e.nativeEvent.layout.width)}
      style={{ height: 50, flex: 1 }}
      testID="collect-categories"
    >
      {measured === undefined ? (
        <Text
          numberOfLines={1}
          allowFontScaling={false}
          style={{
            position: 'absolute',
            opacity: 0,
            fontSize: 14 * fontScale,
            lineHeight: 20.02 * fontScale,
            fontWeight: '700',
            letterSpacing: 0.1 * fontScale,
          }}
          onTextLayout={e => {
            const l = e.nativeEvent.lines[0];
            if (l) setNativeWidth(l.width);
          }}
        >
          全部
        </Text>
      ) : null}
      <ScrollView
        ref={ref}
        horizontal
        keyboardShouldPersistTaps="handled"
        showsHorizontalScrollIndicator={false}
        overScrollMode="never"
        {...strip}
      >
        <View style={{ width: tabWidth * 6, height: 50, flexDirection: 'row' }}>
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: edges.left + 2,
              width: Math.max(0, edges.right - edges.left - 4),
              height: 50,
              borderRadius: 24,
              backgroundColor: palette.primarySoft,
            }}
          />
          {collectCategories.map((type, index) => {
            const label = type === null ? '全部' : collectStatusLabels[type];
            return (
              <Pressable
                key={String(type)}
                accessibilityRole="tab"
                accessibilityState={{ selected: tabs.selected === index }}
                accessibilityLabel={`${label}，${count(type)} 部`}
                onPress={() => tabs.select(index)}
                style={({ pressed }) => ({
                  width: tabWidth,
                  height: 50,
                  paddingHorizontal: 18,
                  paddingBottom: 2,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 24,
                  backgroundColor: pressed
                    ? palette.primary + '14'
                    : 'transparent',
                })}
              >
                <CollectCategoryLabel tabs={tabs} index={index} label={label} />
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}
const CollectCategoryLabel = memo(function CollectCategoryLabel({
  tabs,
  index,
  label,
}: {
  tabs: Tabs;
  index: number;
  label: string;
}) {
  const palette = useThemeColors(),
    [weight, setWeight] = useState(index === tabs.selected ? 1 : 0);
  useLayoutEffect(() => {
    const id = tabs.position.addListener(({ value }) =>
      setWeight(sourceTabColorWeight(value, tabs.controller.current, index, 6)),
    );
    return () => tabs.position.removeListener(id);
  }, [tabs.position, tabs.controller, index]);
  return (
    <FlutterLabel
      variant="titleSmall"
      numberOfLines={1}
      style={{
        color: sourceTabLabelColor(
          palette.textSecondary,
          palette.onPrimaryContainer,
          weight,
        ),
        fontWeight: String(
          Math.max(
            100,
            Math.min(900, Math.round((500 + 200 * weight) / 100) * 100),
          ),
        ) as TextStyle['fontWeight'],
        textAlign: 'center',
      }}
    >
      {label}
    </FlutterLabel>
  );
});
export function CollectSearchBar({
  value,
  onChange,
  onSubmit,
  inputRef,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  inputRef: RefObject<TextInput | null>;
}) {
  const palette = useThemeColors(),
    keyboard = useKeyboardAppearance(),
    system = useSettingsStore(s => s.settings.useSystemFont);
  return (
    <View
      style={{
        minHeight: 48,
        paddingHorizontal: 16,
        borderRadius: 999,
        backgroundColor: palette.surface,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <AppIcon name="search" size={22} color={palette.textSecondary} />
      <TextInput
        ref={inputRef}
        testID="collect-search-input"
        accessibilityLabel="搜索收藏"
        value={value}
        onChangeText={onChange}
        onSubmitEditing={onSubmit}
        keyboardAppearance={keyboard}
        returnKeyType="search"
        style={{
          flex: 1,
          minHeight: 48,
          paddingHorizontal: 8,
          paddingVertical: 8,
          fontFamily: system ? undefined : 'MI_Sans_Regular',
          fontSize: 16,
          lineHeight: 24,
          letterSpacing: 0.5,
          color: palette.text,
        }}
      />
      {value.length ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="清除搜索"
          onPress={() => onChange('')}
          style={{
            width: 48,
            height: 48,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppIcon name="close" size={24} color={palette.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}
export function CollectSortMenu({
  value,
  showLabel,
  onChange,
}: {
  value: CollectSort;
  showLabel: boolean;
  onChange: (v: CollectSort) => void;
}) {
  const palette = useThemeColors(),
    ref = useRef<View>(null),
    [anchor, setAnchor] = useState<MenuAnchor | null>(null);
  return (
    <>
      <Pressable
        ref={ref}
        collapsable={false}
        accessibilityRole="button"
        accessibilityLabel={`排序：${collectSortLabels[value]}`}
        onPress={() =>
          anchor
            ? setAnchor(null)
            : ref.current?.measureInWindow((x, y, width, height) =>
                setAnchor({ x, y, width, height }),
              )
        }
        style={({ pressed }) => ({
          minWidth: 48,
          minHeight: 48,
          paddingLeft: showLabel ? 12 : 0,
          paddingRight: showLabel ? 16 : 0,
          borderRadius: 24,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          backgroundColor: pressed
            ? palette.textSecondary + '1a'
            : 'transparent',
        })}
      >
        <AppIcon
          name="sort"
          size={showLabel ? 20 : 24}
          color={palette.textSecondary}
        />
        {showLabel ? (
          <FlutterLabel
            variant="labelLarge"
            style={{ color: palette.textSecondary }}
          >
            {collectSortLabels[value]}
          </FlutterLabel>
        ) : null}
      </Pressable>
      {anchor ? (
        <PageOverlay>
          <MaterialMenu
            anchor={anchor}
            animated
            onClose={() => setAnchor(null)}
            items={(Object.keys(collectSortLabels) as CollectSort[]).map(v => ({
              label: collectSortLabels[v],
              selected: v === value,
              onPress: () => onChange(v),
            }))}
          />
        </PageOverlay>
      ) : null}
    </>
  );
}
export function CollectLayoutSwitch({
  value,
  onChange,
}: {
  value: CollectLayout;
  onChange: (v: CollectLayout) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {(['cards', 'list'] as const).map(v => (
        <CollectLayoutButton
          key={v}
          value={v}
          selected={v === value}
          onPress={() => onChange(v)}
        />
      ))}
    </View>
  );
}
function CollectLayoutButton({
  value,
  selected,
  onPress,
}: {
  value: CollectLayout;
  selected: boolean;
  onPress: () => void;
}) {
  const palette = useThemeColors(),
    reduced = useReducedMotion(),
    [pressed, setPressed] = useState(false),
    left = useRef(
      new Animated.Value(selected || value === 'cards' ? 24 : 8),
    ).current,
    right = useRef(
      new Animated.Value(selected || value === 'list' ? 24 : 8),
    ).current;
  useEffect(() => {
    const animate = (v: Animated.Value, toValue: number) =>
      Animated.timing(v, {
        toValue,
        duration: reduced ? 0 : 200,
        easing: Easing.bezier(0.4, 0, 0.2, 1),
        useNativeDriver: false,
      });
    Animated.parallel([
      animate(left, pressed ? 12 : selected || value === 'cards' ? 24 : 8),
      animate(right, pressed ? 12 : selected || value === 'list' ? 24 : 8),
    ]).start();
    return () => {
      left.stopAnimation();
      right.stopAnimation();
    };
  }, [selected, pressed, value, reduced, left, right]);
  return (
    <Animated.View
      style={{
        borderTopLeftRadius: left,
        borderBottomLeftRadius: left,
        borderTopRightRadius: right,
        borderBottomRightRadius: right,
        overflow: 'hidden',
        backgroundColor: selected
          ? palette.secondaryContainer
          : palette.surface,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={value === 'cards' ? '卡片布局' : '列表布局'}
        accessibilityState={{ selected }}
        onPress={onPress}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={{
          width: 48,
          height: 48,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed
            ? (selected
                ? palette.onSecondaryContainer
                : palette.textSecondary) + '1a'
            : 'transparent',
        }}
      >
        <AppIcon
          name={value === 'cards' ? 'gridViewRounded' : 'viewListRounded'}
          size={24}
          color={
            selected ? palette.onSecondaryContainer : palette.textSecondary
          }
        />
      </Pressable>
    </Animated.View>
  );
}
