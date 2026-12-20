import { SOURCE_SPLIT_ROW_OUTER } from '@/utils/source-split-row';
import { useSourceSplitRow } from '@/hooks/useSourceSplitRow';
import { useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Motion from 'react-native-reanimated';
import { useSourceTileHighlight } from '@/components/SourceRuleOption';
import { useKeyboardAppearance } from '@/hooks/useKeyboardAppearance';
import { AppIcon } from '@/components/AppIcon';
import { FlutterText } from '@/components/FlutterText';
import { measureRuleFieldText } from '@/services/source-rule-field-text';
import { sourceListTileLayout } from '@/utils/source-list-tile';
import { useSettingsStore } from '@/stores/settings-store';
import { useThemeColors } from '@/theme/colors';
import type { CollectSyncDestination } from '@/components/CollectSyncDialog';
type Metric = { height: number; baseline?: number };
/** CollectSyncDialog's two-line M3 ListTile: explicit16x8outer padding,
 * titleSmall14/500,24point leading/trailing, and default8vertical tile minimum.
 * Original RenderListTile positions consume measured glyph baselines. */
export function CollectSyncSetupRow({
  destination,
  first,
  onPress,
}: {
  destination: CollectSyncDestination;
  first: boolean;
  onPress: () => void;
}) {
  const palette = useThemeColors(),
    { fontScale } = useWindowDimensions(),
    system = useSettingsStore(s => s.settings.useSystemFont);
  const dark = useKeyboardAppearance() === 'dark';
  const [down, setDown] = useState(false),
    [hover, setHover] = useState(false),
    [focus, setFocus] = useState(false);
  const { surface } = useSourceSplitRow({
    topRadius: first ? SOURCE_SPLIT_ROW_OUTER : 4,
    bottomRadius: first ? 4 : SOURCE_SPLIT_ROW_OUTER,
    pressed: down,
    hovered: hover,
    focused: focus,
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
  const [width, setWidth] = useState(0),
    [native, setNative] = useState<{
      key: string;
      title?: Metric;
      subtitle?: Metric;
    }>({ key: '' });
  const title = first ? 'WebDAV' : 'Bangumi',
    subtitle = first ? '设置服务器，开启收藏同步' : '连接账号，开启状态同步',
    textWidth = Math.max(0, width - 112),
    key = `${system}:${fontScale}:${textWidth}:${title}:${subtitle}`;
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
    sh = !system
      ? measureRuleFieldText(
          subtitle,
          textWidth,
          14 * fontScale,
          1.43,
          0.25 * fontScale,
        )
      : undefined,
    local = native.key === key ? native : undefined;
  const layout = sourceListTileLayout({
    width: Math.max(0, width - 32),
    titleHeight: th?.height ?? local?.title?.height ?? 20.02 * fontScale,
    titleBaseline: th?.baseline ?? local?.title?.baseline,
    subtitleHeight: sh?.height ?? local?.subtitle?.height ?? 20.02 * fontScale,
    subtitleBaseline: sh?.baseline ?? local?.subtitle?.baseline,
    trailingSize: 24,
    minVerticalPadding: 8,
  });
  const record = (
    which: 'title' | 'subtitle',
    lines: { y: number; height: number; ascender: number }[],
  ) => {
    if (!lines.length) return;
    const m = {
      height: Math.max(...lines.map(l => l.y + l.height)),
      baseline: lines[0].y + lines[0].ascender,
    };
    setNative(old =>
      old.key === key &&
      old[which]?.height === m.height &&
      old[which]?.baseline === m.baseline
        ? old
        : { ...(old.key === key ? old : {}), key, [which]: m },
    );
  };
  return (
    <Motion.View style={[{ overflow: 'hidden' }, surface]}>
      <Pressable
        testID={`collect-sync-setup-${destination}`}
        accessibilityRole="button"
        accessibilityLabel={`${title}，${subtitle}`}
        onPress={onPress}
        onPressIn={() => setDown(true)}
        onPressOut={() => setDown(false)}
        onHoverIn={() => setHover(true)}
        onHoverOut={() => setHover(false)}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        onLayout={e => setWidth(e.nativeEvent.layout.width)}
        style={{ height: layout.size[1] + 16 }}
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
        <View
          testID="collect-sync-setup-leading"
          style={{
            position: 'absolute',
            left: 16 + layout.leading!.offset[0],
            top: 8 + layout.leading!.offset[1],
          }}
        >
          <AppIcon
            name={first ? 'cloud' : 'bookmarksRounded'}
            size={24}
            color={palette.primary}
          />
        </View>
        <FlutterText
          testID="collect-sync-setup-title"
          variant="titleSmall"
          style={{
            position: 'absolute',
            left: 16 + layout.title.offset[0],
            top: 8 + layout.title.offset[1],
            width: layout.textWidth,
            color: palette.text,
          }}
          onTextLayout={e => {
            if (!th?.baseline) record('title', e.nativeEvent.lines);
          }}
        >
          {title}
        </FlutterText>
        <FlutterText
          testID="collect-sync-setup-subtitle"
          variant="bodyMedium"
          style={{
            position: 'absolute',
            left: 16 + layout.subtitle!.offset[0],
            top: 8 + layout.subtitle!.offset[1],
            width: layout.textWidth,
            color: palette.textSecondary,
          }}
          onTextLayout={e => {
            if (!sh?.baseline) record('subtitle', e.nativeEvent.lines);
          }}
        >
          {subtitle}
        </FlutterText>
        <View
          testID="collect-sync-setup-trailing"
          style={{
            position: 'absolute',
            left: 16 + layout.trailing!.offset[0],
            top: 8 + layout.trailing!.offset[1],
          }}
        >
          <AppIcon
            name="chevronRight"
            size={24}
            color={palette.textSecondary}
          />
        </View>
      </Pressable>
    </Motion.View>
  );
}
