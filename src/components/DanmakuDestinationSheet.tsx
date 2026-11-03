import { useLayoutEffect } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { SourceRouteBottomSheet } from './SourceRouteBottomSheet';
import { DanmakuSourceRow } from './DanmakuSourceRow';
import { FlutterText } from './FlutterText';
import { AppIcon } from './AppIcon';
import { sourceSheetSize } from './SourcePickerSheet';
import { useSourceDialogRoute } from './SourceDialogRouteContext';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { useThemeColors } from '@/theme/colors';
import type { SourceDanmakuDestination } from '@/services/source-danmaku-composer';
/** Source uses the same adaptive bottom surface in both orientations. Selecting
 * returns on pop; reverse animation/native focus remain separate boundaries. */
export function showDanmakuDestinationSheet() {
  return sourceDialogRoutes.show<SourceDanmakuDestination>(
    handle => (
      <DanmakuDestinationSheet onClose={value => handle.dismiss(value)} />
    ),
    undefined,
    undefined,
    {
      forwardMs: 250,
      reverseMs: 200,
      zeroWhenReduced: true,
      nativeExit: false,
    },
  );
}
export function DanmakuDestinationSheet({
  onClose,
}: {
  onClose: (value?: SourceDanmakuDestination) => void;
}) {
  const palette = useThemeColors(),
    window = useWindowDimensions(),
    route = useSourceDialogRoute(),
    width = sourceSheetSize(window.width, window.height, 0.75).width - 48,
    id = route?.id;
  useLayoutEffect(
    () =>
      id === undefined
        ? undefined
        : sourceDialogRoutes.setClose(id, () => onClose()),
    [id, onClose],
  );
  return (
    <SourceRouteBottomSheet
      expanded={false}
      heightFactor={0.75}
      onClose={() => onClose()}
    >
      <View
        style={{
          paddingHorizontal: 24,
          paddingBottom: 16,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <FlutterText
          variant="titleLarge"
          accessibilityRole="header"
          style={{ flex: 1, fontWeight: '700', color: palette.text }}
        >
          发送到
        </FlutterText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="关闭"
          onPress={() => onClose()}
          style={{
            width: 48,
            height: 48,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 24,
          }}
        >
          <AppIcon name="close" size={24} />
        </Pressable>
      </View>
      <ScrollView
        style={{ flexShrink: 1 }}
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
      >
        <DanmakuSourceRow
          first
          last={false}
          width={width}
          leading="groups"
          trailing={false}
          title="一起看聊天室"
          subtitle="与同房间的朋友聊天"
          onPress={() => onClose('chatRoom')}
        />
        <View style={{ height: 2 }} />
        <DanmakuSourceRow
          first={false}
          last
          width={width}
          leading="subtitlesOutlined"
          trailing={false}
          title="视频弹幕"
          subtitle="发送至远程弹幕库"
          onPress={() => onClose('remoteDanmaku')}
        />
      </ScrollView>
    </SourceRouteBottomSheet>
  );
}
