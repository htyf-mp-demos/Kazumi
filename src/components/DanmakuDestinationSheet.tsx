import { useLayoutEffect } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { SourceRouteBottomSheet } from './SourceRouteBottomSheet';
import { DanmakuSourceRow } from './DanmakuSourceRow';
import { FlutterText } from './FlutterText';
import { SourceIconButton } from './SourceIconButton';
import { sourceSheetSize } from './SourcePickerSheet';
import { useSourceDialogAction, useSourceDialogRoute } from './SourceDialogRouteContext';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { useThemeColors } from '@/theme/colors';
import { SOURCE_SPLIT_ROW_GAP } from '@/utils/source-split-row';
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
    dismiss = useSourceDialogAction(onClose),
    width = sourceSheetSize(window.width, window.height, 0.75).width - 48,
    id = route?.id;
  useLayoutEffect(
    () =>
      id === undefined
        ? undefined
        : sourceDialogRoutes.setClose(id, dismiss),
    [id, dismiss],
  );
  return (
    <SourceRouteBottomSheet
      expanded={false}
      heightFactor={0.75}
      onClose={dismiss}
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
        <SourceIconButton
          label="关闭"
          icon="close"
          onPress={() => dismiss()}
        />
      </View>
      <ScrollView
        style={{ flexShrink: 1 }}
        contentContainerStyle={{
          paddingHorizontal: 24,
          paddingBottom: 24,
          gap: SOURCE_SPLIT_ROW_GAP,
        }}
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
          onPress={() => dismiss('chatRoom')}
        />
        <DanmakuSourceRow
          first={false}
          last
          width={width}
          leading="subtitlesOutlined"
          trailing={false}
          title="视频弹幕"
          subtitle="发送至远程弹幕库"
          onPress={() => dismiss('remoteDanmaku')}
        />
      </ScrollView>
    </SourceRouteBottomSheet>
  );
}
