import { useLayoutEffect } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { EpisodeOption } from './EpisodeOption';
import type { Road } from '@/collector/models/road';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { useThemeColors } from '@/theme/colors';
import { AppIcon } from './AppIcon';
import { FlutterText } from './FlutterText';
import { SourceIconButton } from './SourceIconButton';
import { SourceRouteBottomSheet } from './SourceRouteBottomSheet';
import {
  useSourceDialogAction,
  useSourceDialogRoute,
} from './SourceDialogRouteContext';
import { useEpisodeSelectorInk } from './useEpisodeSelectorInk';

function roadName(roads: Road[], index: number) {
  return roads[index]
    ? roads[index].name.trim() || `线路 ${index + 1}`
    : '暂无线路';
}

export function EpisodeRoadSelector({
  roads,
  visibleRoad,
  onPress,
}: {
  roads: Road[];
  visibleRoad: number;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  const ink = useEpisodeSelectorInk(colors.text);
  const name = roadName(roads, visibleRoad);
  return (
    <Pressable
      {...ink.handlers}
      accessibilityRole="button"
      accessibilityLabel={`切换播放线路，当前 ${name}，共 ${roads.length} 条线路`}
      onPress={() => {
        ink.confirm();
        onPress();
      }}
      style={{
        paddingStart: 14,
        paddingEnd: 12,
        paddingVertical: 12,
        borderRadius: 16,
        overflow: 'hidden',
        backgroundColor: colors.surface,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      {ink.layer}
      <View
        style={{
          minWidth: 34,
          minHeight: 34,
          paddingHorizontal: 10,
          paddingVertical: 6,
          borderRadius: 12,
          backgroundColor: colors.primarySoft,
          justifyContent: 'center',
        }}
      >
        <AppIcon
          name="altRouteRounded"
          size={18}
          color={colors.onPrimaryContainer}
        />
      </View>
      <View style={{ flex: 1, marginStart: 12, marginEnd: 4, gap: 2 }}>
        <FlutterText
          variant="titleMedium"
          numberOfLines={1}
          style={{ color: colors.text, fontWeight: '700', lineHeight: 20 }}
        >
          {name}
        </FlutterText>
        <FlutterText
          variant="bodySmall"
          numberOfLines={1}
          style={{ color: colors.textSecondary }}
        >{`播放线路 · 共 ${roads.length} 条`}</FlutterText>
      </View>
      <AppIcon name="unfoldMore" size={20} color={colors.textSecondary} />
    </Pressable>
  );
}

export function EpisodeRoadPicker({
  roads,
  visibleRoad,
  onSelect,
  onClose,
}: {
  roads: Road[];
  visibleRoad: number;
  onSelect: (index: number) => void;
  onClose: () => void;
}) {
  const colors = useThemeColors();
  const route = useSourceDialogRoute();
  const choose = useSourceDialogAction(onSelect);
  const dismiss = useSourceDialogAction(onClose);
  const id = route?.id;
  useLayoutEffect(
    () =>
      id === undefined ? undefined : sourceDialogRoutes.setClose(id, dismiss),
    [id, dismiss],
  );
  return (
    <SourceRouteBottomSheet
      expanded={false}
      heightFactor={0.72}
      onClose={dismiss}
    >
      <View style={{ paddingHorizontal: 24, paddingBottom: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <FlutterText
            variant="titleLarge"
            accessibilityRole="header"
            style={{ flex: 1, fontWeight: '700', color: colors.text }}
          >
            选择播放线路
          </FlutterText>
          <SourceIconButton label="关闭" icon="close" onPress={dismiss} />
        </View>
        <FlutterText
          variant="bodyMedium"
          style={{ marginTop: 4, color: colors.textSecondary }}
        >{`共 ${roads.length} 条线路`}</FlutterText>
      </View>
      <FlatList
        style={{ flexGrow: 0, flexShrink: 1 }}
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}
        data={roads}
        extraData={visibleRoad}
        keyExtractor={(_, i) => String(i)}
        renderItem={({ item, index }) => (
          <EpisodeOption
            name={roadName(roads, index)}
            index={index}
            badge={String(index + 1).padStart(2, '0')}
            subtitle={`${item.data.length} 集`}
            label={`${roadName(roads, index)}，${item.data.length} 集`}
            last={index === roads.length - 1}
            selected={index === visibleRoad}
            onPress={() => choose(index)}
          />
        )}
      />
    </SourceRouteBottomSheet>
  );
}
