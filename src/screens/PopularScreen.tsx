import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  FlatList,
  Pressable,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { BangumiCard } from '@/components/BangumiCard';
import { ScreenHeader } from '@/components/ScreenHeader';
import { HeaderAction } from '@/components/HeaderAction';
import { FlutterText as Text } from '@/components/FlutterText';
import { AppIcon } from '@/components/AppIcon';
import { StateIconBadge } from '@/components/StateIconBadge';
import { MaterialButton, MaterialMenu } from '@/components/MaterialUi';
import { fetchPopularSubjects } from '@/services/bangumi-api';
import { useSettingsStore } from '@/stores/settings-store';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { RootStackParamList } from '@/navigation/types';
import type { BangumiItem } from '@/types/bangumi';
import { colors, useThemeColors } from '@/theme/colors';
const TAGS = [
  '',
  '日常',
  '原创',
  '校园',
  '搞笑',
  '奇幻',
  '百合',
  '恋爱',
  '悬疑',
  '热血',
  '后宫',
  '机战',
  '轻改',
  '偶像',
  '治愈',
  '异世界',
];
/** Source PopularPage: pinned 120→56pt header, rank menu, 3/5/6 columns and FAB. */
export function PopularScreen() {
  useThemeColors();
  const nav = useNavigation<StackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets(),
    dimensions = useWindowDimensions();
  const reduced = useReducedMotion();
  const mode = useSettingsStore(s => s.settings.bangumiAcceleration);
  const [tag, setTag] = useState(''),
    [menu, setMenu] = useState(false);
  const [items, setItems] = useState<BangumiItem[]>([]);
  const [loading, setLoading] = useState(false),
    [error, setError] = useState(false);
  const [collapse, setCollapse] = useState(0),
    [viewport, setViewport] = useState(dimensions.width);
  const [titleBox, setTitleBox] = useState({
    x: 16,
    y: insets.top + 38,
    width: 144,
    height: 44,
  });
  const [actionsStart, setActionsStart] = useState<number | null>(null);
  const offset = useRef(0),
    scrollOffset = useRef(0),
    busy = useRef(false),
    generation = useRef(0);
  const trends = useRef<BangumiItem[]>([]),
    trendOffset = useRef(0);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const list = useRef<FlatList<BangumiItem>>(null);
  const titleAnchor = useRef<View>(null);
  const scrollAnimation = useRef<Animated.CompositeAnimation | null>(null);
  const progress = useRef(new Animated.Value(0)).current;
  const columns = dimensions.width > 840 ? 6 : dimensions.width > 600 ? 5 : 3;
  const rowHeight =
    dimensions.width / columns / 0.65 + 32 * dimensions.fontScale;
  const cardWidth = (viewport - 32 - (columns - 1) * 8) / columns;
  const load = useCallback(
    async (append = false) => {
      if (busy.current) return;
      const session = generation.current;
      busy.current = true;
      setLoading(true);
      setError(false);
      try {
        const rows = await fetchPopularSubjects(tag, offset.current);
        if (session !== generation.current) return;
        if (rows.length) offset.current += 24;
        const previous = append ? itemsRef.current : [];
        const ids = new Set(previous.map(item => item.id));
        const next = [
          ...previous,
          ...rows.filter(
            item => !ids.has(item.id) && Boolean(ids.add(item.id)),
          ),
        ];
        if (!tag) {
          trends.current = next;
          trendOffset.current = offset.current;
        }
        itemsRef.current = next;
        setItems(next);
        setError(next.length === 0);
      } catch {
        if (session === generation.current)
          setError(!tag ? trends.current.length === 0 : !append);
      } finally {
        if (session === generation.current) {
          setLoading(false);
          busy.current = false;
        }
      }
    },
    [tag],
  );
  useEffect(() => {
    generation.current++;
    busy.current = false;
    offset.current = 0;
    if (!tag && trends.current.length) {
      setItems(trends.current);
      offset.current = trendOffset.current;
      setError(false);
      setLoading(false);
    } else {
      setItems([]);
      void load();
    }
    const generationCounter = generation;
    return () => {
      generationCounter.current++;
    };
  }, [tag, load, mode]);
  useEffect(() => () => scrollAnimation.current?.stop(), []);
  const toTop = (duration = 350) => {
    scrollAnimation.current?.stop();
    if (reduced) {
      list.current?.scrollToOffset({ offset: 0, animated: false });
      return;
    }
    const value = new Animated.Value(scrollOffset.current);
    const listener = value.addListener(({ value: next }) =>
      list.current?.scrollToOffset({ offset: next, animated: false }),
    );
    const animation = Animated.timing(value, {
      toValue: 0,
      duration,
      easing: Easing.bezier(0, 0, 0.58, 1),
      useNativeDriver: false,
    });
    scrollAnimation.current = animation;
    animation.start(() => value.removeListener(listener));
  };
  useEffect(() => {
    if (!loading || reduced) {
      progress.setValue(0);
      return;
    }
    const animation = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 1800,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    animation.start();
    return () => animation.stop();
  }, [loading, reduced, progress]);
  const barHeight = 120 - collapse;
  // Flutter's LayoutBuilder uses 120-safeTop as the interpolation extent.
  const maxExtent = 120 - insets.top;
  const fraction = Math.max(
    0,
    Math.min(1, (maxExtent - barHeight) / Math.max(1, maxExtent - 56)),
  );
  const titleSize = 28 - 8 * fraction;
  return (
    <View
      onLayout={event => setViewport(event.nativeEvent.layout.width)}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <FlatList
        ref={list}
        key={columns}
        numColumns={columns}
        data={error ? [] : items}
        keyExtractor={item => String(item.id)}
        onScroll={event => {
          scrollOffset.current = event.nativeEvent.contentOffset.y;
          const next = Math.max(0, Math.min(64, scrollOffset.current));
          setCollapse(old => (old === next ? old : next));
        }}
        onScrollBeginDrag={() => scrollAnimation.current?.stop()}
        scrollEventThrottle={16}
        onEndReached={() => {
          if (items.length && !error) void load(true);
        }}
        onEndReachedThreshold={200 / Math.max(1, dimensions.height - 114)}
        columnWrapperStyle={{ gap: 8 }}
        ItemSeparatorComponent={() => <View style={{ height: 6 }} />}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: insets.top + 120 + 12,
          paddingBottom: 8,
        }}
        ListEmptyComponent={
          error ? (
            <View
              style={{
                height: 400,
                justifyContent: 'center',
                alignItems: 'center',
                padding: 24,
                gap: 24,
              }}
            >
              <StateIconBadge
                icon="cloudOff"
                background={colors.errorContainer}
                foreground={colors.onErrorContainer}
              />
              <View style={{ gap: 8 }}>
                <Text
                  accessibilityRole="header"
                  style={{
                    fontSize: 24,
                    lineHeight: 32,
                    fontWeight: '700',
                    color: colors.text,
                    textAlign: 'center',
                  }}
                >
                  暂时无法加载番剧
                </Text>
                <Text
                  style={{
                    fontSize: 14,
                    lineHeight: 20,
                    color: colors.textSecondary,
                    textAlign: 'center',
                  }}
                >{`请检查网络连接，或调整加速设置后重试。\n番剧条目加速：${mode === 'mirror' ? '镜像' : mode === 'ech' ? 'ECH' : '直连'}`}</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <MaterialButton
                  label="重试"
                  icon="refresh"
                  onPress={() => void load()}
                />
                <MaterialButton
                  kind="tonal"
                  label="加速设置"
                  icon="tune"
                  onPress={() => nav.navigate('BangumiProxy')}
                />
              </View>
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <BangumiCard
            sourceGrid={{
              width: cardWidth,
              height: rowHeight,
              fontScale: dimensions.fontScale,
            }}
            item={item}
            onPress={() => nav.navigate('Info', { bangumi: item })}
          />
        )}
      />
      <View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          right: 0,
          height: insets.top + barHeight,
          backgroundColor: colors.background,
        }}
      >
        <ScreenHeader
          title=""
          onActionsStartChange={setActionsStart}
          right={
            <>
              {dimensions.height >= dimensions.width ? (
                <HeaderAction
                  icon="search"
                  label="搜索"
                  onPress={() => nav.navigate('Search')}
                />
              ) : null}
              <HeaderAction
                icon="historyPlain"
                label="历史记录"
                onPress={() => nav.navigate('History')}
              />
            </>
          }
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${tag || '热门番组'}，选择分类`}
          accessibilityState={{ expanded: menu }}
          ref={titleAnchor}
          onPress={() => {
            if (menu) {
              setMenu(false);
              return;
            }
            titleAnchor.current?.measureInWindow((x, y, width, height) => {
              setTitleBox({ x, y, width, height });
              setMenu(true);
            });
          }}
          style={({ pressed }) => ({
            position: 'absolute',
            left: 16,
            top: insets.top + (barHeight - 44) / 2,
            height: 44,
            maxWidth: Math.max(0, (actionsStart ?? viewport) - 24),
            borderRadius: 8,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            backgroundColor: pressed ? colors.text + '14' : 'transparent',
          })}
        >
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={{
              flexShrink: 1,
              minWidth: 0,
              fontSize: titleSize,
              lineHeight: (titleSize * 36) / 28,
              fontWeight: fraction < 0.5 ? '700' : '500',
              color: colors.text,
            }}
          >
            {tag || '热门番组'}
          </Text>
          <AppIcon
            name="chevronDown"
            size={titleSize}
            color={colors.textSecondary}
          />
        </Pressable>
        {loading ? (
          <View
            accessibilityRole="progressbar"
            accessibilityLabel="正在加载番剧"
            style={{
              position: 'absolute',
              top: insets.top + barHeight,
              left: 0,
              right: 0,
              height: 4,
              backgroundColor: colors.secondaryContainer,
              overflow: 'hidden',
            }}
          >
            <Animated.View
              style={{
                width: viewport * 0.45,
                height: 4,
                backgroundColor: colors.primary,
                transform: [
                  {
                    translateX: progress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [-viewport * 0.45, viewport],
                    }),
                  },
                ],
              }}
            />
          </View>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="回到顶部"
        onPress={() => toTop()}
        style={({ pressed }) => ({
          position: 'absolute',
          right: 16,
          bottom: 16,
          width: 56,
          height: 56,
          borderRadius: 16,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.primarySoft,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: pressed ? 2 : 3 },
          shadowRadius: 4,
          shadowOpacity: 0.18,
          elevation: pressed ? 6 : 3,
        })}
      >
        <AppIcon name="arrowUp" size={24} color={colors.onPrimaryContainer} />
      </Pressable>
      <MaterialMenu
        animated
        anchor={menu ? titleBox : null}
        width={144}
        maxHeight={350}
        onClose={() => setMenu(false)}
        items={TAGS.map(value => ({
          label: value || '热门番组',
          selected: value === tag,
          onPress: () => {
            if (value !== tag) {
              toTop(250);
              setTag(value);
            }
          },
        }))}
      />
    </View>
  );
}
