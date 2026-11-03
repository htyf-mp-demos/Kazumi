import {
  forwardRef,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Pressable,
  TextInput,
  View,
  type TextInputProps,
  type ViewProps,
} from 'react-native';
import { FlutterText as Text } from '@/components/FlutterText';
import { FlutterLabel } from '@/components/FlutterLabel';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { NetworkImage } from '@/components/NetworkImage';
import { FlutterLoadingIndicator } from '@/components/FlutterLoadingIndicator';
import type { BangumiItem } from '@/types/bangumi';
import { colors, useThemeColors } from '@/theme/colors';
import { materialText } from '@/theme/material-text';
import { measureFlutterTextHeight } from '@/services/flutter-font';
import { useSettingsStore } from '@/stores/settings-store';
import { useKeyboardAppearance } from '@/hooks/useKeyboardAppearance';
import { SourceIconButton } from '@/components/SourceIconButton';

export function SearchIconButton({
  label,
  icon,
  onPress,
  badge = false,
  disabled = false,
}: {
  label: string;
  icon: AppIconName;
  onPress: () => void;
  badge?: boolean;
  disabled?: boolean;
}) {
  const palette = useThemeColors();
  return (
    <SourceIconButton
      label={label}
      icon={icon}
      disabled={disabled}
      onPress={onPress}
      adornment={
        badge ? (
          <View
            style={{
              position: 'absolute',
              top: -3,
              right: -3,
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: palette.primary,
            }}
          />
        ) : null
      }
    />
  );
}
/** Source SearchBar:64pt minimum, stadium fill and its nested8pt input padding. */
export const SearchField = forwardRef<
  TextInput,
  TextInputProps & {
    searched: boolean;
    revision?: number;
    onClear: () => void;
    onSearch: (value: string) => void;
    onImageSearch: () => void;
  }
>(function SearchField(
  {
    searched,
    revision,
    onClear,
    onSearch,
    onImageSearch,
    style,
    value,
    onChangeText,
    ...props
  },
  ref,
) {
  useThemeColors();
  const system = useSettingsStore(s => s.settings.useSystemFont);
  const keyboardAppearance = useKeyboardAppearance();
  const [draft, setDraft] = useState(value ?? ''),
    current = useRef(value ?? '');
  useLayoutEffect(() => {
    current.current = value ?? '';
    setDraft(current.current);
    if (ref && typeof ref !== 'function')
      ref.current?.setNativeProps?.({
        selection: {
          start: current.current.length,
          end: current.current.length,
        },
      });
  }, [value, revision, ref]);
  return (
    <Pressable
      accessible={false}
      accessibilityRole="none"
      onPress={() => {
        if (ref && typeof ref !== 'function') ref.current?.focus();
      }}
      style={{
        minHeight: 64,
        borderRadius: 100,
        backgroundColor: colors.surfaceElevated,
        paddingHorizontal: 8,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <SearchIconButton
        label="搜索"
        icon="search"
        onPress={() => onSearch(current.current)}
      />
      <TextInput
        {...props}
        ref={ref}
        placeholder="搜索番剧名称"
        accessibilityLabel="搜索番剧名称"
        placeholderTextColor={colors.textSecondary}
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect
        keyboardAppearance={keyboardAppearance}
        value={draft}
        onChangeText={text => {
          current.current = text;
          setDraft(text);
          onChangeText?.(text);
        }}
        onSubmitEditing={() => onSearch(current.current)}
        underlineColorAndroid="transparent"
        style={[
          materialText.bodyLarge,
          {
            flex: 1,
            minWidth: 0,
            padding: 0,
            marginHorizontal: 8,
            color: colors.text,
            fontFamily: system ? undefined : 'MI_Sans_Regular',
            includeFontPadding: false,
          },
          style,
        ]}
      />
      {draft || searched ? (
        <SearchIconButton label="清空搜索" icon="close" onPress={onClear} />
      ) : null}
      <SearchIconButton
        label="以图搜番"
        icon="imageSearch"
        onPress={onImageSearch}
      />
    </Pressable>
  );
});
export function SearchTextButton({
  label,
  icon,
  onPress,
  disabled = false,
  onLayout,
  children,
  foreground,
  maxFontSizeMultiplier,
}: {
  label: string;
  icon?: AppIconName;
  onPress: () => void;
  disabled?: boolean;
  onLayout?: ViewProps['onLayout'];
  children?: ReactNode;
  foreground?: string;
  maxFontSizeMultiplier?: number;
}) {
  useThemeColors();
  const ink = foreground ?? colors.primary,
    resolved = disabled ? (foreground ?? colors.text) + '61' : ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onLayout={onLayout}
      style={({ pressed }) => ({
        minWidth: 48,
        minHeight: 40,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 20,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: pressed ? ink + '1a' : 'transparent',
      })}
    >
      {icon ? <AppIcon name={icon} size={18} color={resolved} /> : null}
      <FlutterLabel
        variant="labelLarge"
        maxFontSizeMultiplier={maxFontSizeMultiplier}
        style={{ color: resolved }}
      >
        {label}
      </FlutterLabel>
      {children}
    </Pressable>
  );
}
/** Search-specific card slots use the actual font's two-line/metadata height. */
export function searchCardMetrics(fontScale: number, system: boolean) {
  const titleHeight =
    (!system &&
      measureFlutterTextHeight(
        '番剧\n番剧',
        14 * fontScale,
        600,
        1.4,
        0.1 * fontScale,
      )) ||
    Math.ceil(39.2 * fontScale);
  const metadataHeight = Math.max(
    14,
    (!system &&
      measureFlutterTextHeight(
        '0.0 0000',
        12 * fontScale,
        500,
        1.33,
        0.5 * fontScale,
      )) ||
      Math.ceil(15.96 * fontScale),
  );
  return { titleHeight, metadataHeight };
}
export function SearchResultCard({
  item,
  width,
  titleHeight,
  metadataHeight,
  showRating,
  onPress,
}: {
  item: BangumiItem;
  width: number;
  titleHeight: number;
  metadataHeight: number;
  showRating: boolean;
  onPress: () => void;
}) {
  useThemeColors();
  const title = item.nameCn !== '' ? item.nameCn : item.name,
    year = item.airDate.length >= 4 ? item.airDate.slice(0, 4) : '';
  const score = Number(item.ratingScore.toFixed(1));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}${showRating && score > 0 ? `，评分${score.toFixed(1)}` : ''}${year ? `，${year}` : ''}`}
      onPress={onPress}
      style={{
        width,
        height: width / 0.7 + titleHeight + metadataHeight + 20,
        borderRadius: 16,
        overflow: 'hidden',
      }}
    >
      {({ pressed }) => (
        <>
          <NetworkImage
            uri={item.images.large ?? item.images.common ?? ''}
            resizeMode="cover"
            style={{ width, height: width / 0.7, borderRadius: 16 }}
          />
          <Text
            numberOfLines={2}
            variant="titleSmall"
            style={{
              height: titleHeight,
              marginTop: 10,
              lineHeight: 19.6,
              fontWeight: '600',
              color: colors.text,
            }}
          >
            {title}
          </Text>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              minHeight: metadataHeight,
              marginTop: 4,
            }}
          >
            {showRating && score > 0 ? (
              <>
                <AppIcon name="star" size={14} color={colors.primary} />
                <Text
                  variant="labelMedium"
                  style={{ marginLeft: 3, marginRight: 10, color: colors.text }}
                >
                  {score.toFixed(1)}
                </Text>
              </>
            ) : null}
            <Text
              variant="labelMedium"
              numberOfLines={1}
              style={{ flex: 1, color: colors.textSecondary }}
            >
              {year}
            </Text>
          </View>
          {pressed ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                inset: 0,
                backgroundColor: colors.text + '1a',
              }}
            />
          ) : null}
        </>
      )}
    </Pressable>
  );
}
export function SearchLoadingState() {
  return (
    <View
      style={{
        paddingVertical: 48,
        paddingHorizontal: 16,
        alignItems: 'center',
      }}
    >
      <FlutterLoadingIndicator size={40} />
      <Text
        variant="titleMedium"
        accessibilityLiveRegion="polite"
        style={{ marginTop: 20, color: colors.text, textAlign: 'center' }}
      >
        正在搜索番剧
      </Text>
    </View>
  );
}
