import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, TextInput, View } from 'react-native';
import { FlutterText } from './FlutterText';
import { SourceRuleDialog } from './SourceRuleDialog';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { useThemeColors } from '@/theme/colors';
import { useSettingsStore } from '@/stores/settings-store';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useKeyboardAppearance } from '@/hooks/useKeyboardAppearance';
import {
  filterSourceSkipDigits,
  parseSourceSkipSeconds,
  type SourceSkipSeconds,
} from '@/utils/source-player-panel';
import { log } from '@/services/logger';

export function showSourcePlayerSkipDialog(
  seconds: SourceSkipSeconds,
  onChange: (value: SourceSkipSeconds) => void,
  isCurrent: () => boolean,
) {
  void sourceDialogRoutes.show(handle => (
    <SourcePlayerSkipDialog
      seconds={seconds}
      onChange={value => {
        if (isCurrent()) onChange(value);
      }}
      isCurrent={isCurrent}
      onClose={() => handle.dismiss()}
    />
  ));
}
/** Original unfilled underline TextField with floatingLabelBehavior.never.
 * Native IME/selection, baseline and167ms label/rule raster remain acceptance gates. */
export function SourcePlayerSkipDialog({
  seconds,
  onChange,
  isCurrent,
  onClose,
}: {
  seconds: SourceSkipSeconds;
  onChange: (value: SourceSkipSeconds) => void;
  isCurrent: () => boolean;
  onClose: () => void;
}) {
  const p = useThemeColors(),
    system = useSettingsStore(s => s.settings.useSystemFont),
    reduce = useReducedMotion(),
    keyboardAppearance = useKeyboardAppearance();
  const [input, setInput] = useState(''),
    [focused, setFocused] = useState(false);
  const label = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const a = Animated.timing(label, {
      toValue: !focused && input === '' ? 1 : 0,
      duration: 167 * (reduce ? 0.05 : 1),
      easing: Easing.bezier(0.4, 0, 0.2, 1),
      useNativeDriver: true,
    });
    a.start();
    return () => a.stop();
  }, [focused, input, label, reduce]);
  const confirm = () => {
    if (!isCurrent()) {
      onClose();
      return;
    }
    try {
      const value = parseSourceSkipSeconds(input);
      if (value !== null) onChange(value);
      onClose();
    } catch (error) {
      log(`PlayerController: invalid skip seconds ${String(error)}`, 'warning');
    }
  };
  return (
    <SourceRuleDialog
      variant="collectSync"
      title="跳过秒数"
      onClose={onClose}
      actions={[
        {
          label: '取消',
          kind: 'text',
          foregroundColor: p.outline,
          onPress: onClose,
        },
        { label: '确定', kind: 'text', onPress: confirm },
      ]}
    >
      <View style={{ minHeight: 56 }}>
        <TextInput
          accessibilityLabel="跳过秒数"
          value={input}
          onChangeText={value => setInput(filterSourceSkipDigits(value))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          keyboardAppearance={keyboardAppearance}
          style={{
            minHeight: 56,
            paddingHorizontal: 0,
            paddingTop: 24,
            paddingBottom: 8,
            fontSize: 16,
            lineHeight: 24,
            letterSpacing: 0.5,
            fontFamily: system ? undefined : 'MI_Sans_Regular',
            includeFontPadding: false,
            color: p.text,
            borderBottomWidth: focused ? 2 : 1,
            borderBottomColor: focused ? p.primary : p.textSecondary,
          }}
        />
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 24,
            opacity: label,
          }}
        >
          <FlutterText variant="bodyLarge" style={{ color: p.textSecondary }}>
            {String(seconds)}
          </FlutterText>
        </Animated.View>
      </View>
    </SourceRuleDialog>
  );
}
