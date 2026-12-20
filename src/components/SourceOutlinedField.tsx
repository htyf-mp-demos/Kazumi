import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  Platform,
  TextInput,
  View,
  useWindowDimensions,
  type TextInputProps,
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
import { FlutterText as Text } from '@/components/FlutterText';
import { AppIcon } from '@/components/AppIcon';
import {
  ImageFieldBorderPaint,
  ImageFieldLabelPaint,
} from '@/components/SourceImageFieldPaint';
import {
  getFlutterFont,
  measureFlutterLabelMetrics,
} from '@/services/flutter-font';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useKeyboardAppearance } from '@/hooks/useKeyboardAppearance';
import { useSettingsStore } from '@/stores/settings-store';
import { cubic } from '@/theme/source-motion';
import { useThemeColors } from '@/theme/colors';
import { sourceImageFieldLayout } from '@/utils/source-image-field';
const rgba = (hex: string) =>
  [1, 3, 5]
    .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .concat(hex.length === 9 ? parseInt(hex.slice(7, 9), 16) / 255 : 1);
const fieldDuration = 167;
function inputEasing(t: number) {
  'worklet';
  return cubic(t, 0.4, 0, 0.2, 1);
}
/** Source M3 outline URL field. Labels retain their16pt/height1 paragraph and
 * scale geometrically to75%; outline paint owns a real animated gap. Native
 * input/caret/shaping/frames still require same-device comparison. */
export function SourceOutlinedField({
  value,
  readOnly = false,
  onChange,
  onSubmit,
  onSuffixPress,
  inputRef,
  tapRegionRef,
  labelText,
  helperText,
  errorText,
  enabled = true,
  secret = false,
  suffixLabel,
  suffixIcon = 'pasteRounded',
  suffixDisabled = readOnly,
  radius = 16,
  helperGap = 4,
  helperPadding = 16,
  hintText = 'https://…',
  fieldId = 'image-search-url',
  keyboardType,
  returnKeyType,
  submitBehavior,
  onFocusChange,
  errorMaxLines = 5,
  floatingAlways = false,
  filled = true,
}: {
  value: string;
  readOnly?: boolean;
  labelText: string;
  helperText?: string | null;
  errorText?: string | null;
  enabled?: boolean;
  secret?: boolean;
  suffixLabel?: string;
  suffixIcon?: import('@/components/AppIcon').AppIconName;
  suffixDisabled?: boolean;
  radius?: number;
  helperGap?: number;
  helperPadding?: number;
  hintText?: string;
  fieldId?: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onSuffixPress?: () => void;
  keyboardType?: TextInputProps['keyboardType'];
  returnKeyType?: TextInputProps['returnKeyType'];
  submitBehavior?: TextInputProps['submitBehavior'];
  onFocusChange?: (focused: boolean) => void;
  errorMaxLines?: number;
  /** Source captcha TextField overrides the shared filled URL-field defaults. */
  floatingAlways?: boolean;
  filled?: boolean;
  inputRef: React.RefObject<TextInput | null>;
  tapRegionRef?: React.RefObject<View | null>;
}) {
  const palette = useThemeColors(),
    { fontScale } = useWindowDimensions(),
    reduced = useReducedMotion();
  const keyboardAppearance = useKeyboardAppearance(),
    system = useSettingsStore(s => s.settings.useSystemFont);
  const [focused, setFocused] = useState(false),
    [width, setWidth] = useState(0);
  const float = floatingAlways || (focused && enabled) || value.length > 0,
    targetStroke = focused && enabled ? 2 : 1;
  const metricKey = `${fontScale}:${system}:${labelText}`;
  const shaped = useMemo(
    () =>
      system
        ? undefined
        : measureFlutterLabelMetrics(
            labelText,
            16 * fontScale,
            1,
            0.5 * fontScale,
          ),
    [system, fontScale, labelText],
  );
  const [nativeMetric, setNativeMetric] = useState({
    key: '',
    width: 0,
    height: 0,
  });
  const metrics =
    shaped ?? (nativeMetric.key === metricKey ? nativeMetric : null);
  const labelHeight = metrics?.height ?? 16 * fontScale;
  const inputHeight = 24 * fontScale;
  const raw = useSharedValue(float ? 1 : 0),
    direction = useSharedValue(0);
  const borderTime = useSharedValue(1),
    fromStroke = useSharedValue(targetStroke),
    toStroke = useSharedValue(targetStroke);
  const baseColor = !enabled
    ? palette.text + '1f'
    : errorText
      ? palette.danger
      : focused
        ? palette.primary
        : palette.outline;
  const resolvedLabelColor = !enabled
    ? palette.text + '61'
    : errorText
      ? palette.danger
      : focused
        ? palette.primary
        : palette.textSecondary;
  const fromBorder = useSharedValue(rgba(baseColor)),
    toBorder = useSharedValue(rgba(baseColor));
  const labelColor = useSharedValue(rgba(resolvedLabelColor));
  const hint = useSharedValue(value.length === 0 && float ? 1 : 0);
  const previous = useRef({ stroke: targetStroke, color: baseColor });
  const dependencies = useRef(
    `${metricKey}:${palette.primary}:${palette.outline}:${palette.textSecondary}:${palette.surface}`,
  );
  useEffect(() => {
    const key = `${metricKey}:${palette.primary}:${palette.outline}:${palette.textSecondary}:${palette.surface}`;
    const reset = dependencies.current !== key;
    dependencies.current = key;
    runOnUI((target: number, reduce: boolean, immediate: boolean) => {
      'worklet';
      cancelAnimation(raw);
      if (immediate) {
        raw.value = target;
        direction.value = 0;
        return;
      }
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
    })(float ? 1 : 0, reduced, reset);
  }, [
    float,
    reduced,
    metricKey,
    palette.primary,
    palette.outline,
    palette.textSecondary,
    palette.surface,
    raw,
    direction,
  ]);
  useEffect(() => {
    if (
      previous.current.stroke !== targetStroke ||
      previous.current.color !== baseColor
    ) {
      // _BorderContainer begins from the previous resolved border, even when
      // an earlier focus transition was interrupted mid-flight.
      fromStroke.value = previous.current.stroke;
      toStroke.value = targetStroke;
      fromBorder.value = rgba(previous.current.color);
      toBorder.value = rgba(baseColor);
      borderTime.value = 0;
      borderTime.value = withTiming(1, {
        duration: fieldDuration * (reduced ? 0.05 : 1),
        easing: Easing.linear,
        reduceMotion: ReduceMotion.Never,
      });
      previous.current = { stroke: targetStroke, color: baseColor };
    }
    labelColor.value = withTiming(rgba(resolvedLabelColor), {
      duration: fieldDuration * (reduced ? 0.05 : 1),
      easing: inputEasing,
      reduceMotion: ReduceMotion.Never,
    });
  }, [
    targetStroke,
    baseColor,
    resolvedLabelColor,
    focused,
    palette.primary,
    palette.textSecondary,
    reduced,
    fromStroke,
    toStroke,
    fromBorder,
    toBorder,
    borderTime,
    labelColor,
  ]);
  useEffect(() => {
    hint.value = withTiming(value.length === 0 && float ? 1 : 0, {
      duration: 20 * (reduced ? 0.05 : 1),
      easing: inputEasing,
      reduceMotion: ReduceMotion.Never,
    });
  }, [value.length, float, hint, reduced]);
  useEffect(
    () => () => {
      cancelAnimation(raw);
      cancelAnimation(borderTime);
      cancelAnimation(labelColor);
      cancelAnimation(hint);
    },
    [raw, borderTime, labelColor, hint],
  );
  const progress = useDerivedValue(() =>
    direction.value === -1
      ? 1 - cubic(1 - raw.value, 0.4, 0, 0.2, 1)
      : cubic(raw.value, 0.4, 0, 0.2, 1),
  );
  const geometry = useDerivedValue(() =>
    sourceImageFieldLayout({
      width,
      labelWidth: metrics?.width ?? 0,
      labelHeight,
      inputHeight,
      inputBaseline: 18 * fontScale,
      hintHeight: inputHeight,
      hintBaseline: 18 * fontScale,
      progress: progress.value,
      stroke: targetStroke,
      hasSuffix: !!suffixLabel,
    }),
  );
  const gapExtent = useDerivedValue(() => geometry.value.gap[1]);
  const labelWidth = useDerivedValue(() => geometry.value.labelSize[0]);
  const stroke = useDerivedValue(() => {
    const t = cubic(borderTime.value, 0.4, 0, 0.2, 1);
    return fromStroke.value * (1 - t) + toStroke.value * t;
  });
  const borderColor = useDerivedValue<Float32Array>(() => {
    const t = cubic(borderTime.value, 0.4, 0, 0.2, 1);
    return Float32Array.from(
      fromBorder.value.map((n, i) => n * (1 - t) + toBorder.value[i] * t),
    );
  });
  const glyphColor = useDerivedValue<Float32Array>(() =>
    Float32Array.from(labelColor.value),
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
  const customGlyphs = !system && !!getFlutterFont();
  const nativeLabelStyle = useAnimatedStyle(() => ({
    color: customGlyphs
      ? 'transparent'
      : `rgba(${labelColor.value
          .slice(0, 3)
          .map(n => Math.round(n * 255))
          .join(',')},${labelColor.value[3]})`,
  }));
  const hintStyle = useAnimatedStyle(() => ({ opacity: hint.value }));
  const height = Math.max(48, inputHeight + 32);
  const baseText = {
    fontSize: 16 * fontScale,
    letterSpacing: 0.5 * fontScale,
    fontFamily: system ? undefined : 'MI_Sans_Regular',
  };
  // Flutter TextField uses primary for its caret and40% primary for selection,
  // switching only the caret to error. RN iOS exposes one UIKit tint for both;
  // prioritize the visible caret there, retaining separate Android colors.
  const caretColor = errorText ? palette.danger : palette.primary;
  return (
    <View>
      <Pressable
        ref={tapRegionRef}
        accessible={false}
        onPress={() => {
          if (enabled) inputRef.current?.focus();
        }}
        testID={`${fieldId}-field`}
        onLayout={e => setWidth(e.nativeEvent.layout.width)}
        style={{
          height,
          borderRadius: radius,
          backgroundColor: filled ? palette.surface : 'transparent',
        }}
      >
        <TextInput
          ref={inputRef}
          testID={fieldId}
          accessibilityLabel={labelText}
          value={value}
          editable={enabled}
          secureTextEntry={secret}
          readOnly={readOnly || !enabled}
          showSoftInputOnFocus={!readOnly && enabled}
          caretHidden={readOnly || !enabled}
          selectionColor={
            Platform.OS === 'ios' ? caretColor : palette.primary + '66'
          }
          cursorColor={caretColor}
          selectionHandleColor={palette.primary}
          placeholder=""
          keyboardAppearance={keyboardAppearance}
          keyboardType={keyboardType ?? (hintText ? 'url' : 'default')}
          returnKeyType={returnKeyType ?? (hintText ? 'search' : 'done')}
          submitBehavior={submitBehavior}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="off"
          textContentType="none"
          importantForAutofill="no"
          allowFontScaling={false}
          onChangeText={onChange}
          onSubmitEditing={onSubmit}
          onFocus={() => {
            setFocused(true);
            onFocusChange?.(true);
          }}
          onBlur={() => {
            setFocused(false);
            onFocusChange?.(false);
          }}
          style={{
            ...baseText,
            position: 'absolute',
            left: 16,
            right: suffixLabel ? 52 : 16,
            top: (height - inputHeight) / 2,
            height: inputHeight,
            padding: 0,
            lineHeight: inputHeight,
            includeFontPadding: false,
            color: enabled ? palette.text : palette.text + '61',
          }}
        />
        <Motion.View
          pointerEvents="none"
          testID={`${fieldId}-hint`}
          style={[
            {
              position: 'absolute',
              left: 16,
              right: suffixLabel ? 52 : 16,
              top: (height - inputHeight) / 2,
            },
            hintStyle,
          ]}
        >
          <Text
            allowFontScaling={false}
            style={{
              ...baseText,
              lineHeight: inputHeight,
              color: palette.textSecondary,
            }}
          >
            {hintText}
          </Text>
        </Motion.View>
        <ImageFieldBorderPaint
          width={width}
          height={height}
          radius={radius}
          progress={progress}
          gapExtent={gapExtent}
          stroke={stroke}
          color={borderColor}
        />
        <Motion.View
          testID={`${fieldId}-label`}
          pointerEvents="none"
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
          <Motion.Text
            accessible={false}
            importantForAccessibility="no"
            numberOfLines={1}
            allowFontScaling={false}
            style={[
              {
                ...baseText,
                lineHeight: labelHeight,
                includeFontPadding: false,
              },
              nativeLabelStyle,
            ]}
          >
            {labelText}
          </Motion.Text>
          {customGlyphs ? (
            <ImageFieldLabelPaint
              text={labelText}
              width={labelWidth}
              height={labelHeight}
              fontSize={16 * fontScale}
              letterSpacing={0.5 * fontScale}
              color={glyphColor}
            />
          ) : null}
        </Motion.View>
        {!shaped ? (
          <View
            pointerEvents="none"
            accessible={false}
            importantForAccessibility="no-hide-descendants"
            style={{ position: 'absolute', opacity: 0, width: 10000 }}
          >
            <Motion.Text
              allowFontScaling={false}
              style={{
                ...baseText,
                lineHeight: 16 * fontScale,
                includeFontPadding: false,
              }}
              onTextLayout={e => {
                const line = e.nativeEvent.lines[0];
                if (!line) return;
                setNativeMetric(old =>
                  old.key === metricKey &&
                  old.width === line.width &&
                  old.height === line.height
                    ? old
                    : {
                        key: metricKey,
                        width: line.width,
                        height: line.height,
                      },
                );
              }}
            >
              {labelText}
            </Motion.Text>
          </View>
        ) : null}
        {suffixLabel ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={suffixLabel}
            accessibilityState={{ disabled: suffixDisabled }}
            disabled={suffixDisabled}
            onPress={onSuffixPress}
            style={{
              position: 'absolute',
              right: 0,
              top: (height - 48) / 2,
              width: 48,
              height: 48,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppIcon
              name={suffixIcon}
              size={24}
              color={
                suffixDisabled ? palette.text + '61' : palette.textSecondary
              }
            />
          </Pressable>
        ) : null}
      </Pressable>
      {errorText || helperText ? (
        <Text
          variant="bodySmall"
          accessibilityLiveRegion="polite"
          numberOfLines={errorText ? errorMaxLines : 3}
          style={{
            marginTop: helperGap,
            marginHorizontal: helperPadding,
            color: errorText
              ? palette.danger
              : !enabled
                ? palette.text + '61'
                : palette.textSecondary,
          }}
        >
          {errorText || helperText}
        </Text>
      ) : null}
    </View>
  );
}
