import { useState } from 'react';
import { View } from 'react-native';
import { FlutterText } from './FlutterText';
import { SourceRuleDialog } from './SourceRuleDialog';
import { SourceTimerWheel } from './SourceTimerWheel';
import {
  SourceDialogHandle,
  sourceDialogRoutes,
} from '@/services/source-dialog-routes';
import {
  sourceTimedShutdown,
  type SourceTimedShutdownService,
} from '@/services/source-timed-shutdown';
import { useThemeColors } from '@/theme/colors';
export function showSourceTimerExpiryDialog(
  handle: SourceDialogHandle<void>,
  repeat: () => void,
  onDismiss: () => void,
) {
  void sourceDialogRoutes.show(
    () => (
      <SourceTimerExpiryDialog
        repeat={() => {
          if (handle.isActive) repeat();
        }}
        onClose={() => handle.dismiss()}
      />
    ),
    handle,
    onDismiss,
  );
}
export function SourceTimerExpiryDialog({
  repeat,
  onClose,
}: {
  repeat: () => void;
  onClose: () => void;
}) {
  const p = useThemeColors();
  return (
    <SourceRuleDialog
      variant="collectSync"
      title="定时关闭"
      maskDismiss={false}
      onClose={onClose}
      actions={[
        { label: '重复', kind: 'text', onPress: repeat },
        {
          label: '关闭',
          kind: 'text',
          onPress: onClose,
          foregroundColor: p.outline,
        },
      ]}
    >
      <FlutterText variant="bodyMedium">定时时间已到，视频已暂停</FlutterText>
    </SourceRuleDialog>
  );
}
export function showSourceCustomTimerDialog(
  onExpired: () => void,
  isCurrent: () => boolean,
) {
  void sourceDialogRoutes.show(handle => (
    <SourceCustomTimerDialog
      onExpired={onExpired}
      isCurrent={isCurrent}
      onClose={() => handle.dismiss()}
    />
  ));
}
export function SourceCustomTimerDialog({
  onExpired,
  onClose,
  isCurrent = () => true,
  service = sourceTimedShutdown,
}: {
  onExpired: () => void;
  onClose: () => void;
  isCurrent?: () => boolean;
  service?: SourceTimedShutdownService;
}) {
  const p = useThemeColors(),
    [hours, setHours] = useState(0),
    [minutes, setMinutes] = useState(0);
  return (
    <SourceRuleDialog
      variant="collectSync"
      title="自定义定时"
      onClose={onClose}
      actions={[
        {
          label: '取消',
          kind: 'text',
          onPress: onClose,
          foregroundColor: p.outline,
        },
        {
          label: '确定',
          kind: 'text',
          onPress: () => {
            if (isCurrent())
              service.confirmCustom(hours, minutes, onExpired, onClose);
          },
        },
      ]}
    >
      <View style={{ height: 200, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, height: '100%' }}>
          <FlutterText
            variant="bodyMedium"
            style={{ fontSize: 14, textAlign: 'center' }}
          >
            时
          </FlutterText>
          <View style={{ height: 8 }} />
          <SourceTimerWheel
            label="时"
            count={25}
            value={hours}
            onChange={setHours}
          />
        </View>
        <FlutterText style={{ fontSize: 24, fontWeight: '700' }}>:</FlutterText>
        <View style={{ flex: 1, height: '100%' }}>
          <FlutterText
            variant="bodyMedium"
            style={{ fontSize: 14, textAlign: 'center' }}
          >
            分
          </FlutterText>
          <View style={{ height: 8 }} />
          <SourceTimerWheel
            label="分"
            count={60}
            value={minutes}
            onChange={setMinutes}
          />
        </View>
      </View>
    </SourceRuleDialog>
  );
}
