import { useLayoutEffect, useRef, useState } from 'react';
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
      variant="alert"
      nativePaint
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
      <FlutterText nativePaint variant="bodyMedium" style={{ color: p.text }}>
        定时时间已到，视频已暂停
      </FlutterText>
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
      isCurrent={() => handle.isActive && isCurrent()}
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
    [minutes, setMinutes] = useState(0),
    selection = useRef({ hours: 0, minutes: 0 }),
    resolved = useRef(false),
    mounted = useRef(true);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const cancel = () => {
    if (!mounted.current || resolved.current) return;
    resolved.current = true;
    onClose();
  };
  return (
    <SourceRuleDialog
      variant="customTimer"
      nativePaint
      title="自定义定时"
      onClose={cancel}
      actions={[
        {
          label: '取消',
          kind: 'text',
          stateAction: true,
          onPress: cancel,
        },
        {
          label: '开始',
          kind: 'filled',
          stateAction: true,
          disabled: hours === 0 && minutes === 0,
          onPress: () => {
            const { hours, minutes } = selection.current;
            if (!mounted.current || resolved.current || (hours === 0 && minutes === 0) || !isCurrent())
              return;
            resolved.current = true;
            service.confirmCustom(hours, minutes, onExpired, onClose);
          },
        },
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', alignSelf: 'center' }}>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <SourceTimerWheel
            label="小时"
            count={25}
            value={hours}
            onChange={value => {
              selection.current.hours = value;
              setHours(value);
            }}
          />
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <FlutterText nativePaint variant="bodySmall" style={{ color: p.textSecondary }}>
              小时
            </FlutterText>
          </View>
        </View>
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ width: 16, height: 120, alignItems: 'center', justifyContent: 'center' }}
        >
          <FlutterText
            nativePaint
            maxFontSizeMultiplier={1.3}
            numberOfLines={1}
            style={{
              width: 64,
              fontSize: 57,
              lineHeight: 64,
              letterSpacing: -0.25,
              color: p.text,
              textAlign: 'center',
              transform: [{ translateY: -4 }],
            }}
          >
            :
          </FlutterText>
        </View>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <SourceTimerWheel
            label="分钟"
            count={60}
            value={minutes}
            onChange={value => {
              selection.current.minutes = value;
              setMinutes(value);
            }}
          />
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <FlutterText nativePaint variant="bodySmall" style={{ color: p.textSecondary }}>
              分钟
            </FlutterText>
          </View>
        </View>
      </View>
    </SourceRuleDialog>
  );
}
