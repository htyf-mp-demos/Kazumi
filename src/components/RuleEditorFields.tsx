import { SourceConnectedButtons } from './SourceConnectedButtons';
import { useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { FlutterText } from '@/components/FlutterText';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { MaterialSwitch } from '@/components/MaterialSwitch';
import { colors, useThemeColors } from '@/theme/colors';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { easeInOutCubicEmphasized } from '@/theme/source-motion';
import { useSettingsStore } from '@/stores/settings-store';

export function FormField({
  label,
  value,
  onChangeText,
  placeholder,
  helper,
  maxLines = 1,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  helper?: string;
  maxLines?: number;
}) {
  useThemeColors();
  const { fontScale } = useWindowDimensions();
  const system = useSettingsStore(s => s.settings.useSystemFont);
  const [focused, setFocused] = useState(false);
  const [contentHeight, setContentHeight] = useState<number>();
  const multiple = maxLines > 1,
    lineHeight = (multiple ? 20.02 : 24) * fontScale;
  const height = multiple
    ? Math.min(
        lineHeight * maxLines + 36,
        Math.max(
          lineHeight + 36,
          contentHeight ??
            Math.min(maxLines, value.split('\n').length) * lineHeight + 36,
        ),
      )
    : lineHeight + 36;
  return (
    <View>
      <FlutterText
        variant="labelLarge"
        style={{ color: colors.text, marginBottom: 8 }}
      >
        {label}
      </FlutterText>
      <View
        style={{
          borderRadius: 16,
          backgroundColor: colors.surfaceHighest,
          overflow: 'hidden',
        }}
      >
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textSecondary}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          multiline={multiple}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onContentSizeChange={
            multiple
              ? event => setContentHeight(event.nativeEvent.contentSize.height)
              : undefined
          }
          textAlignVertical={multiple ? 'top' : 'center'}
          style={{
            height,
            paddingHorizontal: 20,
            paddingVertical: 18,
            fontSize: multiple ? 14 : 16,
            lineHeight: multiple ? 20.02 : 24,
            fontFamily: multiple
              ? Platform.OS === 'ios'
                ? 'Courier'
                : 'monospace'
              : system
                ? undefined
                : 'MI_Sans_Regular',
            includeFontPadding: false,
            color: colors.text,
          }}
        />
        {focused ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              inset: 0,
              borderWidth: 2,
              borderColor: colors.primary,
              borderRadius: 16,
            }}
          />
        ) : null}
      </View>
      {helper ? (
        <FlutterText
          variant="bodySmall"
          style={{ marginTop: 6, color: colors.textSecondary }}
        >
          {helper}
        </FlutterText>
      ) : null}
    </View>
  );
}
export type EditorOption<T extends string | number> = {
  value: T;
  label: string;
};
export function EditorChoiceGroup<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: EditorOption<T>[];
  onChange: (value: T) => void;
}) {
  const palette = useThemeColors();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(Infinity);
  const wrap = width < options.length * 76 * fontScale;
  return (
    <View onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      {wrap ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
          {options.map(option => (
            <SourceConnectedButtons
              key={option.value}
              segments={[option]}
              selected={value}
              color={palette.surfaceHighest}
              onSelected={onChange}
              expanded={false}
            />
          ))}
        </View>
      ) : (
        <SourceConnectedButtons
          segments={options}
          selected={value}
          color={palette.surfaceHighest}
          onSelected={onChange}
        />
      )}
    </View>
  );
}
export function ChipPicker<T extends string | number>({
  label,
  description,
  ...props
}: {
  label: string;
  description?: string;
  value: T;
  options: EditorOption<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <View>
      <FlutterText
        variant="labelLarge"
        style={{ color: colors.text, marginBottom: 8 }}
      >
        {label}
      </FlutterText>
      <EditorChoiceGroup {...props} />
      {description ? (
        <FlutterText
          variant="bodySmall"
          style={{ color: colors.textSecondary, marginTop: 8 }}
        >
          {description}
        </FlutterText>
      ) : null}
    </View>
  );
}
export function FormSection({
  title,
  description,
  icon,
  children,
}: {
  title: string;
  description?: string;
  icon: AppIconName;
  children: ReactNode;
}) {
  useThemeColors();
  return (
    <View
      style={{
        padding: 20,
        borderRadius: 28,
        backgroundColor: colors.surface,
        overflow: 'hidden',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <AppIcon name={icon} size={24} color={colors.primary} />
        <FlutterText
          variant="titleLarge"
          style={{ fontWeight: '600', color: colors.text, flex: 1 }}
        >
          {title}
        </FlutterText>
      </View>
      {description ? (
        <FlutterText
          variant="bodyMedium"
          style={{ marginTop: 6, color: colors.textSecondary }}
        >
          {description}
        </FlutterText>
      ) : null}
      <View style={{ marginTop: 24 }}>{children}</View>
    </View>
  );
}
export function SwitchField({
  label,
  value,
  onValueChange,
  description,
}: {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  description: string;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={`${label}，${description}`}
      accessibilityState={{ checked: value }}
      onPress={() => onValueChange(!value)}
      style={{
        minHeight: 72,
        paddingVertical: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
      }}
    >
      <View style={{ flex: 1 }}>
        <FlutterText variant="bodyLarge" style={{ color: colors.text }}>
          {label}
        </FlutterText>
        <FlutterText
          variant="bodyMedium"
          style={{ color: colors.textSecondary }}
        >
          {description}
        </FlutterText>
      </View>
      <MaterialSwitch
        value={value}
        onChange={onValueChange}
        accessible={false}
      />
    </Pressable>
  );
}
export function EditorSubheader({ label }: { label: string }) {
  return (
    <FlutterText
      variant="titleMedium"
      style={{
        paddingTop: 24,
        paddingBottom: 12,
        fontWeight: '600',
        color: colors.primary,
      }}
    >
      {label}
    </FlutterText>
  );
}
/** Flutter AnimatedSize: retain the new subtree, animate only its top-aligned height. */
export function EditorAnimatedSection({
  activeKey,
  children,
}: {
  activeKey: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotion(),
    size = useRef(new Animated.Value(0)).current;
  const [measured, setMeasured] = useState(false);
  const last = useRef<number | undefined>(undefined);
  return (
    <Animated.View
      style={{ overflow: 'hidden', height: measured ? size : undefined }}
    >
      <View
        key={activeKey}
        style={
          measured
            ? { position: 'absolute', left: 0, right: 0, top: 0 }
            : undefined
        }
        onLayout={event => {
          const next = event.nativeEvent.layout.height;
          if (last.current === next) return;
          const initial = last.current == null;
          last.current = next;
          if (initial || reduced) size.setValue(next);
          else
            Animated.timing(size, {
              toValue: next,
              duration: 250,
              easing: easeInOutCubicEmphasized,
              useNativeDriver: false,
            }).start();
          setMeasured(true);
        }}
      >
        {children}
      </View>
    </Animated.View>
  );
}
