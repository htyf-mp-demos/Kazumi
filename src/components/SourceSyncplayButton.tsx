import { useState } from 'react';
import {
  I18nManager,
  Text as NativeText,
  View,
  useWindowDimensions,
} from 'react-native';
import { RuleDialogButton, type RuleDialogAction } from './SourceRuleDialog';
import { useSourceSystemFont } from '@/hooks/useSourceSystemFont';
import { measureRuleDialogText } from '@/services/source-rule-dialog-text';
import { sourceRuleActionMetrics } from '@/utils/source-rule-dialog';
/** Same M3 button metrics/paint as the Source dialog renderer,without a dialog
 * or its action-position controller. Native paragraph/ink/frame gates remain. */
export function SourceSyncplayButton({ action }: { action: RuleDialogAction }) {
  const system = useSourceSystemFont(),
    { fontScale } = useWindowDimensions();
  const key = `${action.label}:${fontScale}:${system}`,
    [native, setNative] = useState({ key: '', width: 0, height: 0 });
  const shaped = system
      ? undefined
      : measureRuleDialogText(
          action.label,
          100000,
          14 * fontScale,
          20.02 * fontScale,
          0.1 * fontScale,
          500,
        ),
    valid = native.key === key;
  const labelWidth =
      shaped?.width ??
      (valid ? native.width : action.label.length * 14 * fontScale),
    labelHeight = shaped?.height ?? (valid ? native.height : 20.02 * fontScale);
  const metric = {
    ...sourceRuleActionMetrics({
      kind: action.kind ?? 'filled',
      iconSize: action.icon ? 18 : 0,
      labelWidth,
      labelHeight,
      fontScale,
    }),
    unwrapped: true,
  };
  return (
    <View style={{ width: metric.width, height: metric.height }}>
      <RuleDialogButton
        action={action}
        metric={metric}
        position={[0, 0]}
        textDirection={I18nManager.isRTL ? 'rtl' : 'ltr'}
      />
      <NativeText
        pointerEvents="none"
        accessible={false}
        style={{
          position: 'absolute',
          opacity: 0,
          width: 100000,
          fontSize: 14,
          lineHeight: 20.02,
          letterSpacing: 0.1,
          fontWeight: '500',
          fontFamily: system ? undefined : 'MI_Sans_Regular',
        }}
        onTextLayout={event => {
          const line = event.nativeEvent.lines[0];
          if (!line) return;
          const width = line.width,
            height = line.height;
          setNative(old =>
            old.key === key && old.width === width && old.height === height
              ? old
              : { key, width, height },
          );
        }}
      >
        {action.label}
      </NativeText>
    </View>
  );
}
