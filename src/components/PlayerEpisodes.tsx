import { FlutterLabel } from '@/components/FlutterLabel';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SourceState } from '@/components/SourceState';
import { FlutterText } from '@/components/FlutterText';
import { AppIcon } from '@/components/AppIcon';
import { MaterialMenu } from '@/components/MaterialMenu';
import { PageOverlay } from '@/components/PageOverlay';
import type { MenuAnchor } from '@/components/RuleCard';
import type { Road } from '@/collector/models/road';
import { useSettingsStore } from '@/stores/settings-store';
import type { DownloadTask } from '@/services/download-manager';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { colors, useThemeColors } from '@/theme/colors';

export function PlayerContentTabs({
  selected,
  onChange,
}: {
  selected: number;
  onChange: (index: number) => void;
}) {
  useThemeColors();
  const { fontScale } = useWindowDimensions();
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        height: Math.max(48, 14 * fontScale * 1.5 + 16) + 4,
        backgroundColor: colors.background,
      }}
    >
      {['选集', '评论'].map((label, index) => (
        <Pressable
          key={label}
          accessibilityRole="tab"
          accessibilityState={{ selected: selected === index }}
          onPress={() => onChange(index)}
          style={({ pressed }) => ({
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingBottom: 4,
            backgroundColor: pressed ? colors.primary + '14' : 'transparent',
          })}
        >
          <View
            style={{
              alignItems: 'center',
              height: '100%',
              justifyContent: 'center',
            }}
          >
            <FlutterLabel
              variant="titleSmall"
              style={{
                color:
                  selected === index ? colors.primary : colors.textSecondary,
                fontWeight: selected === index ? '700' : '500',
              }}
            >
              {label}
            </FlutterLabel>
            {selected === index ? (
              <View
                style={{
                  position: 'absolute',
                  bottom: 0,
                  height: 4,
                  left: 0,
                  right: 0,
                  backgroundColor: colors.primary,
                  borderTopLeftRadius: 4,
                  borderTopRightRadius: 4,
                }}
              />
            ) : null}
          </View>
        </Pressable>
      ))}
    </View>
  );
}

function EpisodeRow({
  name,
  selected,
  playing,
  download,
  offline,
  first,
  last,
  onPress,
  onLayout,
  disableAnimations,
}: {
  disableAnimations?: boolean;
  name: string;
  selected: boolean;
  playing: boolean;
  download?: DownloadTask;
  offline?: boolean;
  first: boolean;
  last: boolean;
  onPress: () => void;
  onLayout: (y: number) => void;
}) {
  const reduced = useReducedMotion(),
    preference = useSettingsStore(
      state => state.settings.playerDisableAnimations,
    ),
    disable = disableAnimations ?? preference;
  const press = useRef(new Animated.Value(0)).current;
  const animate = (pressed: boolean) => {
    press.stopAnimation();
    if (reduced || disable) press.setValue(pressed ? 1 : 0);
    else
      Animated.spring(press, {
        toValue: pressed ? 1 : 0,
        mass: 1,
        stiffness: 500,
        damping: 2 * 0.8 * Math.sqrt(500),
        useNativeDriver: false,
      }).start();
  };
  const color = selected ? colors.onPrimary : colors.text;
  const cacheLabel = offline
    ? '已缓存'
    : download
      ? (
          {
            complete: '已缓存',
            downloading: '正在缓存',
            failed: '缓存失败',
            paused: '缓存已暂停',
            queued: '等待缓存',
            resolving: '正在解析',
          } as const
        )[download.state]
      : '';
  const supporting = [
    selected ? (playing ? '正在播放' : '当前选集') : '',
    !offline && cacheLabel
      ? download?.state === 'downloading'
        ? `缓存 ${Math.round(Math.max(0, Math.min(download.progress, 1)) * 100)}%`
        : cacheLabel
      : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const corners = (value: number) =>
    press.interpolate({
      inputRange: [0, 1],
      outputRange: [value, 12],
      extrapolate: 'clamp',
    });
  return (
    <Animated.View
      onLayout={event => onLayout(event.nativeEvent.layout.y)}
      style={{
        borderTopLeftRadius: corners(selected || first ? 20 : 4),
        borderTopRightRadius: corners(selected || first ? 20 : 4),
        borderBottomLeftRadius: corners(selected || last ? 20 : 4),
        borderBottomRightRadius: corners(selected || last ? 20 : 4),
        overflow: 'hidden',
        marginBottom: last ? 0 : 2,
        backgroundColor: selected ? colors.primary : colors.surface,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={`${name}，${selected ? (playing ? '正在播放' : '当前选集') : '播放'}${cacheLabel ? `，${cacheLabel}` : ''}`}
        onPress={onPress}
        onPressIn={() => animate(true)}
        onPressOut={() => animate(false)}
        style={({ pressed }) => ({
          minHeight: 56,
          paddingHorizontal: 20,
          paddingVertical: 16,
          gap: 4,
          backgroundColor: pressed ? color + '1a' : 'transparent',
        })}
      >
        <FlutterText
          variant="bodyLarge"
          numberOfLines={2}
          style={{ color, fontWeight: selected ? '700' : '500' }}
        >
          {name}
        </FlutterText>
        {supporting ? (
          <FlutterText
            variant="bodySmall"
            style={{
              color: selected
                ? color
                : download?.state === 'failed'
                  ? colors.danger
                  : colors.textSecondary,
            }}
          >
            {supporting}
          </FlutterText>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

/** Source EpisodeSelectionPanel: browsing another road never interrupts playback. */
export function PlayerEpisodes({
  title,
  roads,
  selectedRoad,
  selectedEpisode,
  playing,
  offline,
  onSelect,
  onDownload,
  downloads = {},
  revealSignal,
  disableAnimations,
}: {
  title: string;
  roads: Road[];
  selectedRoad: number;
  selectedEpisode: number;
  playing: boolean;
  offline: boolean;
  onSelect: (episode: number, road: number) => void;
  onDownload: (road: number) => void;
  downloads?: Record<string, DownloadTask>;
  /** Page requests original post-layout reveal on open/tab/episode changes. */
  revealSignal?: number;
  disableAnimations?: boolean;
}) {
  useThemeColors();
  const [visibleRoad, setVisibleRoad] = useState(selectedRoad),
    [menu, setMenu] = useState<MenuAnchor | null>(null);
  const selector = useRef<View>(null),
    scroll = useRef<ScrollView>(null),
    headerHeight = useRef(0),
    rowPositions = useRef(new Map<string, number>()),
    pendingReveal = useRef<string | null>(null);
  const { fontScale, width } = useWindowDimensions(),
    safe = useSafeAreaInsets();
  const road = roads[visibleRoad],
    count = road?.data.length ?? 0;
  const toolbarHeight = Math.max(56, 20 * fontScale + 8);
  const scrollToEpisode = (y: number) =>
    scroll.current?.scrollTo({
      y: Math.max(0, headerHeight.current + y),
      animated: false,
    });
  const reveal = () => {
    const key = `${selectedRoad}:${selectedEpisode}`;
    if (visibleRoad === selectedRoad && rowPositions.current.has(key)) {
      scrollToEpisode(rowPositions.current.get(key)!);
    } else {
      pendingReveal.current = key;
      setVisibleRoad(selectedRoad);
    }
  };
  const latestReveal = useRef(reveal);
  latestReveal.current = reveal;
  useEffect(() => {
    if (revealSignal === undefined) return;
    const id = requestAnimationFrame(() => latestReveal.current());
    return () => cancelAnimationFrame(id);
  }, [revealSignal, selectedRoad, selectedEpisode]);
  return (
    <>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        ref={scroll}
        stickyHeaderIndices={[1]}
        style={{ backgroundColor: colors.background }}
      >
        <View
          onLayout={event => {
            headerHeight.current = event.nativeEvent.layout.height;
          }}
          style={{
            paddingHorizontal: 16,
            paddingTop: 20,
            paddingBottom: 4,
            gap: 16,
          }}
        >
          <FlutterText
            accessibilityRole="header"
            variant="titleLarge"
            numberOfLines={2}
            style={{ color: colors.text, fontWeight: '700' }}
          >
            {title || '剧集列表'}
          </FlutterText>
          <Pressable
            ref={selector}
            collapsable={false}
            accessibilityRole={roads.length > 1 ? 'button' : 'text'}
            accessibilityLabel={roads.length > 1 ? '切换播放线路' : undefined}
            onPress={
              roads.length > 1
                ? () =>
                    selector.current?.measureInWindow((x, y, w, height) =>
                      setMenu({ x, y, width: w, height }),
                    )
                : undefined
            }
            style={{
              paddingHorizontal: 16,
              paddingVertical: 12,
              borderRadius: menu ? 16 : 20,
              backgroundColor: menu
                ? colors.secondaryContainer
                : colors.surface,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <FlutterText variant="labelMedium" style={{ color: colors.text }}>
                {offline ? '离线观看' : '播放线路'}
              </FlutterText>
              <FlutterText
                variant="titleSmall"
                numberOfLines={1}
                style={{ color: colors.text, fontWeight: '700' }}
              >
                {road?.name || `播放线路 ${visibleRoad + 1}`}
              </FlutterText>
            </View>
            {roads.length > 1 ? (
              <AppIcon
                name={menu ? 'keyboardUp' : 'chevronDown'}
                size={24}
                color={colors.text}
              />
            ) : null}
          </Pressable>
        </View>
        <View
          style={{ height: toolbarHeight, backgroundColor: colors.background }}
        >
          <View
            style={{
              flex: 1,
              paddingLeft: 16,
              paddingRight: 8,
              paddingVertical: 4,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <FlutterText
              variant="labelLarge"
              numberOfLines={1}
              style={{ color: colors.textSecondary, flex: 1 }}
            >
              {14 * fontScale > 21 || width < 320
                ? `${count} 集`
                : `${offline ? '已缓存' : '全部剧集'} · ${count} 集`}
            </FlutterText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="定位当前集"
              onPress={reveal}
              style={{
                width: 48,
                height: 48,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppIcon name="myLocation" size={20} />
            </Pressable>
            {!offline ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="缓存剧集"
                disabled={!count}
                onPress={() => onDownload(visibleRoad)}
                style={{
                  width: 48,
                  height: 48,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    backgroundColor: colors.secondaryContainer,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AppIcon
                    name="download"
                    size={20}
                    color={colors.onSecondaryContainer}
                  />
                </View>
              </Pressable>
            ) : null}
          </View>
        </View>
        {!count ? (
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <SourceState title="这条线路暂无剧集" icon="collectionOutline" />
          </View>
        ) : null}
        <View
          style={{ paddingHorizontal: 16, paddingBottom: 16 + safe.bottom }}
        >
          {road?.data.map((href, index) => (
            <EpisodeRow
              disableAnimations={disableAnimations}
              key={`${visibleRoad}:${href}:${index}`}
              name={road.identifier[index]?.trim() || `第${index + 1}集`}
              selected={
                visibleRoad === selectedRoad && index === selectedEpisode
              }
              playing={playing}
              offline={offline}
              download={downloads[road.data[index]]}
              first={index === 0}
              last={index === count - 1}
              onPress={() => onSelect(index, visibleRoad)}
              onLayout={y => {
                const key = `${visibleRoad}:${index}`;
                rowPositions.current.set(key, y);
                if (pendingReveal.current === key) {
                  pendingReveal.current = null;
                  scrollToEpisode(y);
                }
              }}
            />
          ))}
        </View>
      </ScrollView>
      {menu ? (
        <PageOverlay>
          <MaterialMenu
            anchor={menu}
            width={menu.width}
            onClose={() => setMenu(null)}
            items={roads.map((option, index) => ({
              label: option.name || `播放线路 ${index + 1}`,
              selected: index === visibleRoad,
              onPress: () => {
                setVisibleRoad(index);
                pendingReveal.current = null;
                scroll.current?.scrollTo({ y: 0, animated: false });
              },
            }))}
          />
        </PageOverlay>
      ) : null}
    </>
  );
}
