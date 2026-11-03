import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import Motion, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  runOnUI,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { FlutterText } from '@/components/FlutterText';
import { ImageFieldLabelPaint } from '@/components/SourceImageFieldPaint';
import { SourceRuleFieldPaint } from '@/components/SourceRuleFieldPaint';
import { getFlutterFont } from '@/services/flutter-font';
import { measureRuleFieldText } from '@/services/source-rule-field-text';
import {
  sourceRuleFieldLayout,
  sourceRuleInputHeight,
  sourceRuleLabelShake,
} from '@/utils/source-rule-field';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useKeyboardAppearance } from '@/hooks/useKeyboardAppearance';
import { useSettingsStore } from '@/stores/settings-store';
import { useThemeColors } from '@/theme/colors';
import { cubic } from '@/theme/source-motion';
const rgba = (hex: string) =>
  [1, 3, 5]
    .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .concat(hex.length === 9 ? parseInt(hex.slice(7, 9), 16) / 255 : 1);
function ruleFieldEasing(t: number) {
  'worklet';
  return cubic(t, 0.4, 0, 0.2, 1);
}
type NativeMetric = {
  key: string;
  content?: number;
  label?: { width: number; height: number; baseline: number };
  hint?: { height: number; baseline: number };
  error?: number;
};

/** Source ruleInputDecoration: filled outline, baseline-aligned floating label,
 * original 4–8-line editable-height seam and Source error/hover animations.
 * Native glyphs, selection and IME remain device acceptance boundaries. */
export function SourceRuleInputField({
  value,
  onChange,
  errorText,
  enabled = true,
}: {
  value: string;
  onChange: (text: string) => void;
  errorText?: string | null;
  enabled?: boolean;
}) {
  const palette = useThemeColors(),
    { fontScale } = useWindowDimensions(),
    reduced = useReducedMotion(),
    keyboard = useKeyboardAppearance();
  const system = useSettingsStore(s => s.settings.useSystemFont);
  const inputRef = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false),
    [hovered, setHovered] = useState(false),
    [width, setWidth] = useState(0);
  const [native, setNative] = useState<NativeMetric>({ key: '' });
  const label = '规则内容',
    hint = '在这里粘贴规则链接或 JSON';
  // Editing/error changes keep native measurements until their next layout event.
  const key = `${fontScale}:${system}`;
  const measured = useMemo(() => {
    if (system) return undefined;
    const body = (text: string, w: number) =>
      measureRuleFieldText(text, w, 16 * fontScale, 1.5, 0.5 * fontScale);
    return {
      label: measureRuleFieldText(
        label,
        100000,
        16 * fontScale,
        1,
        0.5 * fontScale,
        1,
      ),
      input: body(value, Math.max(0, width - 51)),
      space: body(' ', 100000),
      hint: body(hint, Math.max(0, width - 48)),
      error: errorText
        ? measureRuleFieldText(
            errorText,
            Math.max(0, width - 48),
            12 * fontScale,
            1.33,
            0.4 * fontScale,
            4,
          )
        : undefined,
    };
  }, [system, width, fontScale, value, errorText]);
  const local = native.key === key ? native : undefined;
  const lineHeight = measured?.space?.height ?? 24 * fontScale;
  const textHeight =
    measured?.input?.height ??
    local?.content ??
    Math.max(1, value.split('\n').length) * lineHeight;
  const inputHeight = sourceRuleInputHeight(textHeight, lineHeight);
  const labelMetrics = measured?.label ?? local?.label;
  const labelHeight = labelMetrics?.height ?? 16 * fontScale,
    labelWidth = labelMetrics?.width ?? 0;
  const labelBaseline = labelMetrics?.baseline ?? 12.5 * fontScale;
  const hintHeight =
    measured?.hint?.height ?? local?.hint?.height ?? lineHeight;
  const hintBaseline =
    measured?.hint?.baseline ?? local?.hint?.baseline ?? 18 * fontScale;
  const inputBaseline =
    measured?.input?.baseline ?? local?.hint?.baseline ?? 18 * fontScale;
  const errorHeight = errorText
    ? (measured?.error?.height ?? local?.error ?? 15.96 * fontScale)
    : 0;
  const floating = (enabled && focused) || value.length > 0;
  // Source custom focusedBorder is used only without error. Its default border
  // has BorderSide.none, including error and disabled states.
  const targetStroke = enabled && focused && !errorText ? 2 : 0;
  const targetBorder = useMemo(
    () => (targetStroke ? rgba(palette.primary) : [0, 0, 0, 0]),
    [targetStroke, palette.primary],
  );
  const labelHex = !enabled
    ? palette.text + '61'
    : errorText
      ? hovered && !focused
        ? palette.onErrorContainer
        : palette.danger
      : focused
        ? palette.primary
        : palette.textSecondary;
  const raw = useSharedValue(floating ? 1 : 0),
    direction = useSharedValue(0),
    shake = useSharedValue(1),
    errorOpacity = useSharedValue(errorText ? 1 : 0);
  const borderTime = useSharedValue(1),
    fromStroke = useSharedValue(targetStroke),
    toStroke = useSharedValue(targetStroke);
  const fromColor = useSharedValue(targetBorder),
    toColor = useSharedValue(targetBorder),
    glyph = useSharedValue(rgba(labelHex));
  const hintOpacity = useSharedValue(!value && floating ? 1 : 0),
    hover = useSharedValue(hovered && enabled ? 1 : 0);
  const prior = useRef({
    stroke: targetStroke,
    color: targetBorder.join(','),
    error: errorText,
  });
  useEffect(() => {
    runOnUI((target: number, reduce: boolean) => {
      'worklet';
      cancelAnimation(raw);
      const from = raw.value;
      if (from === 0 || from === 1) direction.value = target > from ? 1 : -1;
      raw.value = withTiming(
        target,
        {
          duration:
            (Math.round(167000 * Math.abs(target - from)) / 1000) *
            (reduce ? 0.05 : 1),
          easing: Easing.linear,
          reduceMotion: ReduceMotion.Never,
        },
        done => {
          if (done) direction.value = 0;
        },
      );
    })(floating ? 1 : 0, reduced);
  }, [floating, reduced, raw, direction]);
  useEffect(() => {
    if (
      prior.current.stroke !== targetStroke ||
      prior.current.color !== targetBorder.join(',')
    ) {
      fromStroke.value = prior.current.stroke;
      toStroke.value = targetStroke;
      fromColor.value = prior.current.color.split(',').map(Number);
      toColor.value = targetBorder;
      borderTime.value = 0;
      borderTime.value = withTiming(1, {
        duration: 167 * (reduced ? 0.05 : 1),
        easing: Easing.linear,
        reduceMotion: ReduceMotion.Never,
      });
      prior.current.stroke = targetStroke;
      prior.current.color = targetBorder.join(',');
    }
  }, [
    targetStroke,
    palette.primary,
    targetBorder,
    reduced,
    fromStroke,
    toStroke,
    fromColor,
    toColor,
    borderTime,
  ]);
  useEffect(() => {
    glyph.value = withTiming(rgba(labelHex), {
      duration: 167 * (reduced ? 0.05 : 1),
      easing: ruleFieldEasing,
      reduceMotion: ReduceMotion.Never,
    });
  }, [labelHex, reduced, glyph]);
  useEffect(() => {
    hintOpacity.value = withTiming(!value && floating ? 1 : 0, {
      duration: 20 * (reduced ? 0.05 : 1),
      easing: ruleFieldEasing,
      reduceMotion: ReduceMotion.Never,
    });
  }, [value, floating, reduced, hintOpacity]);
  useEffect(() => {
    if (Boolean(errorText) !== Boolean(prior.current.error)) {
      runOnUI((target: number, reduce: boolean) => {
        'worklet';
        cancelAnimation(errorOpacity);
        const from = errorOpacity.value;
        errorOpacity.value = withTiming(target, {
          duration:
            (Math.round(167000 * Math.abs(target - from)) / 1000) *
            (reduce ? 0.05 : 1),
          easing: Easing.linear,
          reduceMotion: ReduceMotion.Never,
        });
      })(errorText ? 1 : 0, reduced);
    }
    if (errorText && errorText !== prior.current.error && raw.value === 1) {
      shake.value = 0;
      shake.value = withTiming(1, {
        duration: 167 * (reduced ? 0.05 : 1),
        easing: Easing.linear,
        reduceMotion: ReduceMotion.Never,
      });
    }
    prior.current.error = errorText;
  }, [errorText, reduced, errorOpacity, raw, shake]);
  useEffect(() => {
    runOnUI((target: number, reduce: boolean) => {
      'worklet';
      cancelAnimation(hover);
      hover.value = withTiming(target, {
        duration: 15 * Math.abs(target - hover.value) * (reduce ? 0.05 : 1),
        easing: Easing.linear,
        reduceMotion: ReduceMotion.Never,
      });
    })(hovered && enabled ? 1 : 0, reduced);
  }, [hovered, enabled, reduced, hover]);
  useEffect(
    () => () => {
      for (const v of [
        raw,
        shake,
        errorOpacity,
        borderTime,
        hintOpacity,
        hover,
      ])
        cancelAnimation(v);
      cancelAnimation(glyph);
    },
    [raw, shake, errorOpacity, borderTime, glyph, hintOpacity, hover],
  );
  const progress = useDerivedValue(() =>
    direction.value === -1
      ? 1 - cubic(1 - raw.value, 0.4, 0, 0.2, 1)
      : cubic(raw.value, 0.4, 0, 0.2, 1),
  );
  const metrics = {
    width,
    labelWidth,
    labelHeight,
    labelBaseline,
    inputHeight,
    inputBaseline,
    hintHeight,
    hintBaseline,
    errorHeight,
    progress: 0,
    stroke: targetStroke,
  };
  const layout = sourceRuleFieldLayout(metrics);
  const geometry = useDerivedValue(() =>
    sourceRuleFieldLayout({ ...metrics, progress: progress.value }),
  );
  const gap = useDerivedValue(() => geometry.value.gap[1]),
    paintWidth = useDerivedValue(() => geometry.value.labelSize[0]);
  const stroke = useDerivedValue(() => {
    const t = ruleFieldEasing(borderTime.value);
    return fromStroke.value * (1 - t) + toStroke.value * t;
  });
  const borderColor = useDerivedValue<Float32Array>(() => {
    const t = ruleFieldEasing(borderTime.value);
    return Float32Array.from(
      fromColor.value.map((n, i) => n * (1 - t) + toColor.value[i] * t),
    );
  });
  const fill = rgba(palette.surfaceHighest),
    hoverChannel = keyboard === 'dark' ? 1 : 0;
  const fillColor = useDerivedValue<Float32Array>(() => {
    const a = (hover.value * 10) / 255;
    return Float32Array.from(
      fill
        .slice(0, 3)
        .map(n => n * (1 - a) + hoverChannel * a)
        .concat(1),
    );
  });
  const glyphColor = useDerivedValue<Float32Array>(() =>
    Float32Array.from(glyph.value),
  );
  const labelStyle = useAnimatedStyle(() => ({
    width: geometry.value.labelSize[0],
    height: labelHeight,
    transform: [
      { translateX: geometry.value.label[0] },
      { translateY: geometry.value.label[1] },
      { scale: geometry.value.label[2] },
    ],
  }));
  const shakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: sourceRuleLabelShake(shake.value) }],
  }));
  const customGlyphs = !system && !!getFlutterFont();
  const nativeLabel = useAnimatedStyle(() => ({
    color: customGlyphs
      ? 'transparent'
      : `rgba(${glyph.value
          .slice(0, 3)
          .map(n => Math.round(n * 255))
          .join(',')},${glyph.value[3]})`,
  }));
  const hintStyle = useAnimatedStyle(() => ({ opacity: hintOpacity.value }));
  const errorStyle = useAnimatedStyle(() => ({
    opacity: errorOpacity.value,
    transform: [
      {
        translateY:
          (-0.25 * (1 - errorOpacity.value) + 0 * errorOpacity.value) *
          errorHeight,
      },
    ],
  }));
  useEffect(() => {
    if (!enabled) inputRef.current?.blur();
  }, [enabled]);
  const caret = errorText ? palette.danger : palette.primary;
  const base = {
    fontFamily: system ? undefined : 'MI_Sans_Regular',
    fontSize: 16 * fontScale,
    letterSpacing: 0.5 * fontScale,
    includeFontPadding: false,
  };
  const updateNative = (patch: Omit<NativeMetric, 'key'>) =>
    setNative(old => ({ ...(old.key === key ? old : {}), key, ...patch }));
  return (
    <View>
      <Pressable
        accessible={false}
        testID="rule-import-content-field"
        onPress={() => {
          if (enabled) inputRef.current?.focus();
        }}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        onLayout={e => setWidth(e.nativeEvent.layout.width)}
        style={{
          height: layout.containerHeight,
          borderRadius: 16,
          backgroundColor: palette.surfaceHighest,
        }}
      >
        <SourceRuleFieldPaint
          width={width}
          height={layout.containerHeight}
          gapExtent={gap}
          progress={progress}
          stroke={stroke}
          borderColor={borderColor}
          fillColor={fillColor}
        />
        <TextInput
          ref={inputRef}
          testID="rule-import-content"
          accessibilityLabel={label}
          accessibilityState={{ disabled: !enabled }}
          pointerEvents={enabled ? 'auto' : 'none'}
          value={value}
          onChangeText={onChange}
          editable={enabled}
          readOnly={!enabled}
          showSoftInputOnFocus={enabled}
          caretHidden={!enabled}
          multiline
          submitBehavior="newline"
          scrollEnabled={textHeight > inputHeight}
          keyboardAppearance={keyboard}
          selectionColor={
            Platform.OS === 'ios' ? caret : palette.primary + '66'
          }
          cursorColor={caret}
          selectionHandleColor={palette.primary}
          allowFontScaling={false}
          autoCapitalize="none"
          autoCorrect
          spellCheck
          autoComplete="off"
          textContentType="none"
          importantForAutofill="no"
          placeholder=""
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onContentSizeChange={e =>
            updateNative({ content: e.nativeEvent.contentSize.height })
          }
          style={{
            ...base,
            position: 'absolute',
            left: layout.input[0],
            top: layout.input[1],
            width: layout.inputSize[0],
            height: inputHeight,
            padding: 0,
            lineHeight,
            textAlignVertical: 'top',
            color: enabled ? palette.text : palette.text + '61',
          }}
        />
        <Motion.View
          pointerEvents="none"
          testID="rule-import-content-hint"
          style={[
            {
              position: 'absolute',
              left: layout.hint[0],
              top: layout.hint[1],
              width: layout.inputSize[0],
            },
            hintStyle,
          ]}
        >
          <FlutterText
            allowFontScaling={false}
            style={{ ...base, lineHeight, color: palette.textSecondary }}
          >
            {hint}
          </FlutterText>
        </Motion.View>
        <Motion.View
          pointerEvents="none"
          testID="rule-import-content-label"
          style={[
            {
              position: 'absolute',
              left: 0,
              top: 0,
              transformOrigin: 'top left',
            },
            labelStyle,
          ]}
        >
          <Motion.View style={shakeStyle}>
            <Motion.Text
              accessible={false}
              importantForAccessibility="no"
              allowFontScaling={false}
              numberOfLines={1}
              style={[{ ...base, lineHeight: labelHeight }, nativeLabel]}
            >
              {label}
            </Motion.Text>
            {customGlyphs ? (
              <ImageFieldLabelPaint
                text={label}
                width={paintWidth}
                height={labelHeight}
                fontSize={16 * fontScale}
                letterSpacing={0.5 * fontScale}
                color={glyphColor}
              />
            ) : null}
          </Motion.View>
        </Motion.View>
      </Pressable>
      {errorText ? (
        <Motion.View
          testID="rule-import-content-error"
          style={[
            { marginTop: 4, marginHorizontal: 24, height: errorHeight },
            errorStyle,
          ]}
        >
          <FlutterText
            variant="bodySmall"
            accessibilityLiveRegion="polite"
            numberOfLines={4}
            style={{ color: palette.danger }}
            onTextLayout={e => {
              if (!measured?.error)
                updateNative({
                  error: e.nativeEvent.lines
                    .slice(0, 4)
                    .reduce((h, l) => Math.max(h, l.y + l.height), 0),
                });
            }}
          >
            {errorText}
          </FlutterText>
        </Motion.View>
      ) : null}
      {!measured?.label ? (
        <View
          pointerEvents="none"
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={{
            position: 'absolute',
            opacity: 0,
            width: Math.max(0, width - 48),
          }}
        >
          <Text
            allowFontScaling={false}
            style={{ ...base, lineHeight: 16 * fontScale, width: 10000 }}
            onTextLayout={e => {
              const l = e.nativeEvent.lines[0];
              if (l)
                updateNative({
                  label: {
                    width: l.width,
                    height: l.height,
                    baseline: l.ascender,
                  },
                });
            }}
          >
            {label}
          </Text>
          <Text
            allowFontScaling={false}
            style={{ ...base, lineHeight }}
            onTextLayout={e => {
              const l = e.nativeEvent.lines[0];
              if (l)
                updateNative({
                  hint: {
                    height: e.nativeEvent.lines.reduce(
                      (h, n) => Math.max(h, n.y + n.height),
                      0,
                    ),
                    baseline: l.ascender,
                  },
                });
            }}
          >
            {hint}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
