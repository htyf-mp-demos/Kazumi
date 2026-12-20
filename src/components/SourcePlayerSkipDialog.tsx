import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, TextInput, View } from 'react-native';
import Motion, {
  cancelAnimation, useAnimatedStyle, useSharedValue, withTiming,
} from 'react-native-reanimated';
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
import { cubic } from '@/theme/source-motion';

function decorationCurve(t: number) {
  'worklet';
  return cubic(t, 0.4, 0, 0.2, 1);
}

export function showSourcePlayerSkipDialog(
  seconds: SourceSkipSeconds,
  onChange: (value: SourceSkipSeconds) => void,
  isCurrent: () => boolean,
) {
  void sourceDialogRoutes.show<SourceSkipSeconds>(handle => (
    <SourcePlayerSkipDialog
      seconds={seconds}
      onClose={value => handle.dismiss(value)}
    />
  )).then(value => {
    // The modal owns input until it returns its result to the player route.
    if (value !== undefined && isCurrent()) onChange(value);
  });
}
/** Original unfilled underline TextField with floatingLabelBehavior.never. */
export function SourcePlayerSkipDialog({
  seconds,
  onClose,
}: {
  seconds: SourceSkipSeconds;
  onClose: (value?: SourceSkipSeconds) => void;
}) {
  const p = useThemeColors(),
    system = useSettingsStore(s => s.settings.useSystemFont),
    reduce = useReducedMotion(),
    keyboardAppearance = useKeyboardAppearance();
  const [input, setInput] = useState(''),
    [focused, setFocused] = useState(false),
    [hovered, setHovered] = useState(false);
  const latestInput = useRef('');
  const label = useRef(new Animated.Value(1)).current;
  const borderWidth = useSharedValue(1),
    borderColor = useSharedValue(p.textSecondary);
  const duration = 167 * (reduce ? 0.05 : 1);
  const underline = useAnimatedStyle(() => ({
    height: borderWidth.value,
    backgroundColor: borderColor.value,
  }));
  useEffect(() => {
    const config = { duration, easing: decorationCurve };
    borderWidth.value = withTiming(focused ? 2 : 1, config);
    borderColor.value = withTiming(
      focused ? p.primary : hovered ? p.text : p.textSecondary,
      config,
    );
    return () => {
      cancelAnimation(borderWidth);
      cancelAnimation(borderColor);
    };
  }, [borderColor, borderWidth, duration, focused, hovered, p.primary, p.text, p.textSecondary]);
  useEffect(() => {
    const a = Animated.timing(label, {
      toValue: !focused && input === '' ? 1 : 0,
      duration,
      easing: Easing.bezier(0.4, 0, 0.2, 1),
      useNativeDriver: true,
    });
    a.start();
    return () => a.stop();
  }, [focused, input, label, duration]);
  const confirm = () => {
    try {
      const value = parseSourceSkipSeconds(latestInput.current);
      onClose(value ?? undefined);
    } catch (error) {
      log(`PlayerController: invalid skip seconds ${String(error)}`, 'warning');
    }
  };
  return (
    <SourceRuleDialog
      variant="alert"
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
      <View
        style={{ minHeight: 56 }}
        onPointerEnter={event => {
          if (event.nativeEvent.pointerType === 'mouse') setHovered(true);
        }}
        onPointerLeave={() => setHovered(false)}
      >
        <TextInput
          accessibilityLabel="跳过秒数"
          value={input}
          onChangeText={value => {
            latestInput.current = filterSourceSkipDigits(value);
            setInput(latestInput.current);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          keyboardAppearance={keyboardAppearance}
          cursorColor={p.primary}
          selectionColor={Platform.OS === 'ios' ? p.primary : p.primary + '66'}
          selectionHandleColor={p.primary}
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
          }}
        />
        <Motion.View
          pointerEvents="none"
          testID="source-skip-seconds-underline"
          style={[{ position: 'absolute', left: 0, right: 0, bottom: 0 }, underline]}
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
          <FlutterText showWhileMeasuring variant="bodyLarge" style={{ color: p.textSecondary }}>
            {String(seconds)}
          </FlutterText>
        </Animated.View>
      </View>
    </SourceRuleDialog>
  );
}
