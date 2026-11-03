import { useEffect, useLayoutEffect, useState } from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import Motion, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlutterText } from './FlutterText';
import { AppIcon } from './AppIcon';
import { MaterialButton } from './MaterialUi';
import { useSourceDialogRoute } from './SourceDialogRouteContext';
import { useSourceTileHighlight } from './SourceRuleOption';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import {
  sourceDialogBarrierAlpha,
  sourceDialogContentOpacity,
} from '@/utils/source-dialog-transition';
import { sourceListTileLayout } from '@/utils/source-list-tile';
import { measureRuleFieldText } from '@/services/source-rule-field-text';
import {
  sourceCommentEpisodeType,
  type SourceCommentEpisode,
} from '@/services/source-episode-comments';
import { useSettingsStore } from '@/stores/settings-store';
import { useThemeColors } from '@/theme/colors';
import { useKeyboardAppearance } from '@/hooks/useKeyboardAppearance';
type Metric = { height: number; baseline?: number };

/** Original EpisodeCommentsPicker in the existing root dialog route. Its
 * scroll viewport alone flexes between the fixed header/footer, with20x24insets,
 *480x600maximum and28corners. Back/mask/cancel return no choice; a row returns its
 *1based list index, independently of the episode's displayed sort number. */
export function SourceEpisodeCommentsPicker({
  episodes,
  selected,
  onSelect,
  onClose,
}: {
  episodes: SourceCommentEpisode[];
  selected: number | string;
  onSelect: (index: number) => void;
  onClose: () => void;
}) {
  const palette = useThemeColors(),
    safe = useSafeAreaInsets(),
    window = useWindowDimensions();
  const route = useSourceDialogRoute(),
    id = route?.id,
    progress = route?.progress;
  useLayoutEffect(
    () =>
      id === undefined ? undefined : sourceDialogRoutes.setClose(id, onClose),
    [id, onClose],
  );
  useEffect(() => {
    if (id !== undefined) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => listener.remove();
  }, [id, onClose]);
  const barrier = useAnimatedStyle(() => ({
    backgroundColor: `#000000${(progress ? sourceDialogBarrierAlpha(progress.value) : 138).toString(16).padStart(2, '0')}`,
  }));
  const content = useAnimatedStyle(() => ({
    opacity: progress ? sourceDialogContentOpacity(progress.value) : 1,
  }));
  return (
    <View
      accessibilityViewIsModal
      style={[
        StyleSheet.absoluteFill,
        {
          paddingTop: safe.top + 24,
          paddingBottom: safe.bottom + 24,
          paddingLeft: safe.left + 20,
          paddingRight: safe.right + 20,
          alignItems: 'center',
          justifyContent: 'center',
        },
      ]}
    >
      <Pressable
        testID="episode-picker-barrier"
        accessibilityRole="button"
        accessibilityLabel="关闭"
        onPress={onClose}
        style={StyleSheet.absoluteFill}
      >
        <Motion.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, barrier]}
        />
      </Pressable>
      <Motion.View
        testID="episode-picker-surface"
        style={[
          {
            width: Math.max(
              0,
              Math.min(480, window.width - safe.left - safe.right - 40),
            ),
            maxHeight: Math.max(
              0,
              Math.min(600, window.height - safe.top - safe.bottom - 48),
            ),
            borderRadius: 28,
            backgroundColor: palette.surface,
            overflow: 'hidden',
          },
          content,
        ]}
      >
        <View
          style={{
            paddingLeft: 24,
            paddingRight: 24,
            paddingTop: 24,
            paddingBottom: 20,
          }}
        >
          <FlutterText
            variant="headlineSmall"
            accessibilityRole="header"
            style={{ color: palette.text, fontWeight: '700' }}
          >
            选择讨论分集
          </FlutterText>
          <FlutterText
            variant="bodyMedium"
            style={{ marginTop: 8, color: palette.textSecondary }}
          >
            切换想看的讨论，视频会继续播放。
          </FlutterText>
        </View>
        <ScrollView
          testID="episode-picker-list"
          style={{ flexShrink: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 12 }}
        >
          {episodes.map((info, index) => (
            <EpisodeChoice
              key={index}
              info={info}
              selected={index + 1 === selected}
              first={index === 0}
              last={index === episodes.length - 1}
              onPress={() => onSelect(index + 1)}
            />
          ))}
        </ScrollView>
        <View style={{ padding: 12, alignItems: 'flex-end' }}>
          <MaterialButton label="取消" kind="text" onPress={onClose} />
        </View>
      </Motion.View>
    </View>
  );
}

/** Source two-line ListTile uses labelLarge/bodyLarge and no leading icon.
 * Native/SkParagraph baselines feed the unchanged RenderListTile translation;
 * row highlight lifetime is shared with existing Source controls. */
function EpisodeChoice({
  info,
  selected,
  first,
  last,
  onPress,
}: {
  info: SourceCommentEpisode;
  selected: boolean;
  first: boolean;
  last: boolean;
  onPress: () => void;
}) {
  const palette = useThemeColors(),
    { fontScale } = useWindowDimensions(),
    system = useSettingsStore(s => s.settings.useSystemFont),
    dark = useKeyboardAppearance() === 'dark';
  const [width, setWidth] = useState(0),
    [down, setDown] = useState(false),
    [hover, setHover] = useState(false),
    [focus, setFocus] = useState(false);
  const title = `${sourceCommentEpisodeType(info.type)} ${info.episode}`.trim(),
    subtitle = info.nameCn || info.name,
    textWidth = Math.max(0, width - 72),
    key = `${title}:${subtitle}:${textWidth}:${fontScale}:${system}`;
  const [native, setNative] = useState<{
    key: string;
    title?: Metric;
    subtitle?: Metric;
  }>({ key: '' });
  const th = !system
      ? measureRuleFieldText(
          title,
          textWidth,
          14 * fontScale,
          1.43,
          0.1 * fontScale,
          undefined,
          500,
        )
      : undefined,
    sh =
      !system && subtitle
        ? measureRuleFieldText(
            subtitle,
            textWidth,
            16 * fontScale,
            1.5,
            0.5 * fontScale,
          )
        : undefined,
    local = native.key === key ? native : undefined;
  const layout = sourceListTileLayout({
    width: Math.max(0, width - 32),
    leading: false,
    trailingSize: 24,
    minVerticalPadding: 8,
    titleHeight: th?.height ?? local?.title?.height ?? 20.02 * fontScale,
    titleBaseline: th?.baseline ?? local?.title?.baseline,
    subtitleHeight: subtitle
      ? (sh?.height ?? local?.subtitle?.height ?? 24 * fontScale)
      : null,
    subtitleBaseline: sh?.baseline ?? local?.subtitle?.baseline,
  });
  const pressed = useSourceTileHighlight(
      down,
      dark ? 64 : 102,
      200,
      dark ? '#cccccc' : '#bcbcbc',
    ),
    hovering = useSourceTileHighlight(
      hover,
      10,
      50,
      dark ? '#ffffff' : '#000000',
    ),
    focusing = useSourceTileHighlight(
      focus,
      31,
      50,
      dark ? '#ffffff' : '#000000',
    );
  const record = (
    which: 'title' | 'subtitle',
    lines: { y: number; height: number; ascender: number }[],
  ) => {
    if (!lines.length) return;
    const metric = {
      height: Math.max(...lines.map(l => l.y + l.height)),
      baseline: lines[0].y + lines[0].ascender,
    };
    setNative(old =>
      old.key === key &&
      old[which]?.height === metric.height &&
      old[which]?.baseline === metric.baseline
        ? old
        : { ...(old.key === key ? old : {}), key, [which]: metric },
    );
  };
  return (
    <Pressable
      testID={`episode-picker-row-${info.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${title}${subtitle ? `，${subtitle}` : ''}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      onLayout={e => setWidth(e.nativeEvent.layout.width)}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      style={{
        marginTop: first ? 0 : 3,
        height: layout.size[1] + 16,
        borderTopLeftRadius: first ? 20 : 4,
        borderTopRightRadius: first ? 20 : 4,
        borderBottomLeftRadius: last ? 20 : 4,
        borderBottomRightRadius: last ? 20 : 4,
        backgroundColor: selected
          ? palette.primarySoft
          : palette.surfaceHighest,
        overflow: 'hidden',
      }}
    >
      <Motion.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, hovering]}
      />
      <Motion.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, focusing]}
      />
      <Motion.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, pressed]}
      />
      <FlutterText
        variant="labelLarge"
        testID="episode-picker-row-title"
        style={{
          position: 'absolute',
          left: 16 + layout.title.offset[0],
          top: 8 + layout.title.offset[1],
          width: layout.textWidth,
          color: selected ? palette.onPrimaryContainer : palette.primary,
        }}
        onTextLayout={e => {
          if (!th?.baseline) record('title', e.nativeEvent.lines);
        }}
      >
        {title}
      </FlutterText>
      {subtitle ? (
        <FlutterText
          variant="bodyLarge"
          testID="episode-picker-row-subtitle"
          style={{
            position: 'absolute',
            left: 16 + layout.subtitle!.offset[0],
            top: 8 + layout.subtitle!.offset[1],
            width: layout.textWidth,
            color: selected ? palette.onPrimaryContainer : palette.text,
          }}
          onTextLayout={e => {
            if (!sh?.baseline) record('subtitle', e.nativeEvent.lines);
          }}
        >
          {subtitle}
        </FlutterText>
      ) : null}
      <View
        style={{
          position: 'absolute',
          left: 16 + layout.trailing!.offset[0],
          top: 8 + layout.trailing!.offset[1],
        }}
      >
        <AppIcon
          name={selected ? 'checkCircle' : 'chevronRight'}
          size={24}
          color={selected ? palette.primary : palette.textSecondary}
        />
      </View>
    </Pressable>
  );
}
