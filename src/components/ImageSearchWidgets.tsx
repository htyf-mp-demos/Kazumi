import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Image,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { FlutterText as Text } from '@/components/FlutterText';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { StateIconBadge } from '@/components/StateIconBadge';
import { FlutterLoadingIndicator } from '@/components/FlutterLoadingIndicator';
import { SourceState } from '@/components/SourceState';
import { SourceStateAction } from '@/components/SourceStateAction';
import { colors, useThemeColors } from '@/theme/colors';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import {
  traceEpisode,
  traceHttpUrl,
  traceSimilarity,
  traceTimeRange,
  traceTitle,
  type TraceResult,
} from '@/utils/source-image-search';

/** Source explicit/default button geometry. Only the primary action morphs its
 * corners; ordinary Material buttons retain their stadium shape. Ink and
 * default-control raster still need native comparison. */
export function ImageSearchButton({
  label,
  icon,
  onPress,
  disabled,
  busy,
  primary,
  outlined,
  text,
  minimumHeight = 48,
}: {
  label: string;
  icon?: AppIconName;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  primary?: boolean;
  outlined?: boolean;
  text?: boolean;
  minimumHeight?: number;
}) {
  useThemeColors();
  const reduced = useReducedMotion(),
    { fontScale } = useWindowDimensions(),
    pressed = useRef(new Animated.Value(0)).current;
  useEffect(() => () => pressed.stopAnimation(), [pressed]);
  const inactive = disabled || busy,
    foreground = inactive
      ? colors.text + '61'
      : outlined
        ? colors.text
        : text
          ? colors.primary
          : colors.onPrimary;
  // Installed Material scaledPadding is constant below1x, then linear1→2→3.
  const paddingScale =
    fontScale <= 1
      ? 1
      : fontScale <= 2
        ? 1 - (fontScale - 1) / 2
        : fontScale <= 3
          ? 0.5 - (fontScale - 2) / 4
          : 0.25;
  const textPaddingScale = fontScale <= 1 ? 0 : Math.min(1, fontScale - 1);
  const textHorizontal =
    fontScale <= 1
      ? 12
      : fontScale <= 2
        ? 12 - 4 * (fontScale - 1)
        : fontScale <= 3
          ? 8 - 4 * (fontScale - 2)
          : 4;
  const iconGap =
    8 - 4 * Math.max(0, Math.min(1, (primary ? 16 / 14 : 1) * fontScale - 1));
  const animate = (toValue: number) => {
    pressed.stopAnimation();
    Animated.timing(pressed, {
      toValue,
      duration: reduced ? 0 : primary ? 300 : 200,
      easing: Easing.bezier(0.4, 0, 0.2, 1),
      useNativeDriver: false,
    }).start();
  };
  return (
    <Animated.View
      style={{
        maxWidth: '100%',
        borderRadius: primary
          ? pressed.interpolate({
              inputRange: [0, 1],
              outputRange: [28, 16],
            })
          : 999,
        overflow: 'hidden',
        backgroundColor:
          inactive && !text && !outlined
            ? colors.text + '1f'
            : text || outlined
              ? 'transparent'
              : colors.primary,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: !!inactive, busy: !!busy }}
        disabled={inactive}
        onPress={onPress}
        onPressIn={() => animate(1)}
        onPressOut={() => animate(0)}
        style={({ pressed: down }) => ({
          minHeight: minimumHeight,
          paddingLeft: primary
            ? 24
            : text
              ? icon
                ? 12 - 8 * textPaddingScale
                : textHorizontal
              : (icon ? 16 : 24) * paddingScale,
          paddingRight: primary
            ? 24
            : text
              ? icon
                ? 16 - 12 * textPaddingScale
                : textHorizontal
              : 24 * paddingScale,
          paddingVertical: primary ? 16 : text ? 8 * (1 - textPaddingScale) : 0,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: iconGap,
          backgroundColor: down ? foreground + '1a' : 'transparent',
        })}
      >
        {busy ? (
          <FlutterLoadingIndicator size={24} color={colors.textSecondary} />
        ) : icon ? (
          <AppIcon name={icon} size={primary ? 24 : 20} color={foreground} />
        ) : null}
        <Text
          variant={primary ? 'titleMedium' : 'labelLarge'}
          style={{
            fontWeight: primary ? '700' : '500',
            color: foreground,
            textAlign: 'center',
            flexShrink: 1,
          }}
        >
          {label}
        </Text>
      </Pressable>
      {outlined ? (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              borderRadius: 999,
              borderWidth: 1,
              borderColor: colors.text + '80',
            },
          ]}
        />
      ) : null}
    </Animated.View>
  );
}

/** Two Source filled source buttons, including their independent outside/inside corners. */
export function ImageSourceSelector({
  useUrl,
  enabled,
  onChange,
}: {
  useUrl: boolean;
  enabled: boolean;
  onChange: (value: boolean) => void;
}) {
  useThemeColors();
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {[false, true].map(value => (
        <SourceChoice
          key={String(value)}
          value={value}
          selected={value === useUrl}
          enabled={enabled}
          onPress={() => onChange(value)}
        />
      ))}
    </View>
  );
}
function SourceChoice({
  value,
  selected,
  enabled,
  onPress,
}: {
  value: boolean;
  selected: boolean;
  enabled: boolean;
  onPress: () => void;
}) {
  const reduced = useReducedMotion(),
    leftMotion = useRef(
      new Animated.Value(selected || !value ? 24 : 8),
    ).current,
    rightMotion = useRef(
      new Animated.Value(selected || value ? 24 : 8),
    ).current,
    selection = useRef(new Animated.Value(selected ? 1 : 0)).current;
  const [pressed, setPressed] = useState(false);
  const left = selected || !value ? 24 : 8,
    right = selected || value ? 24 : 8;
  useEffect(() => {
    const timing = (motion: Animated.Value, toValue: number) =>
      Animated.timing(motion, {
        toValue,
        duration: reduced ? 0 : 200,
        easing: Easing.bezier(0.4, 0, 0.2, 1),
        useNativeDriver: false,
      });
    Animated.parallel([
      timing(leftMotion, pressed ? 12 : left),
      timing(rightMotion, pressed ? 12 : right),
      timing(selection, selected ? 1 : 0),
    ]).start();
    return () => {
      leftMotion.stopAnimation();
      rightMotion.stopAnimation();
      selection.stopAnimation();
    };
  }, [
    pressed,
    left,
    right,
    selected,
    leftMotion,
    rightMotion,
    selection,
    reduced,
  ]);
  const foreground = !enabled
    ? colors.text + '61'
    : selected
      ? colors.onSecondaryContainer
      : colors.textSecondary;
  return (
    <Animated.View
      style={{
        flex: 1,
        overflow: 'hidden',
        borderTopLeftRadius: leftMotion,
        borderBottomLeftRadius: leftMotion,
        borderTopRightRadius: rightMotion,
        borderBottomRightRadius: rightMotion,
        backgroundColor: !enabled
          ? colors.text + '1f'
          : selection.interpolate({
              inputRange: [0, 1],
              outputRange: [colors.surfaceHighest, colors.secondaryContainer],
            }),
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={value ? '图片链接' : '本地图片'}
        accessibilityState={{ selected, disabled: !enabled }}
        disabled={!enabled}
        onPress={onPress}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={{
          minHeight: 48,
          padding: 12,
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 8,
          rowGap: 4,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: pressed ? foreground + '1a' : 'transparent',
        }}
      >
        <AppIcon
          name={
            selected ? 'check' : value ? 'linkRounded' : 'photoLibraryOutline'
          }
          size={20}
          color={foreground}
        />
        <Text variant="labelLarge" style={{ color: foreground }}>
          {value ? '图片链接' : '本地图片'}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

export { ImageUrlField } from '@/components/SourceImageUrlField';

/** Direct Image.network/file equivalent. Remote trace URLs deliberately bypass
 * Bangumi image mirrors/caches; selecting a file does not upload it. */
export function TraceFrame({
  uri,
  height,
  width,
  preview = false,
  local = false,
  label,
}: {
  uri?: string | null;
  height?: number;
  width?: number;
  preview?: boolean;
  local?: boolean;
  label: string;
}) {
  useThemeColors();
  const [state, setState] = useState<'loading' | 'ready' | 'error'>(
    local ? 'ready' : 'loading',
  );
  useEffect(() => setState(local ? 'ready' : 'loading'), [uri, local]);
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{
        width: width ?? '100%',
        height,
        aspectRatio: height === undefined ? 16 / 9 : undefined,
        backgroundColor: colors.surface,
        overflow: 'hidden',
        borderRadius: preview ? 24 : 0,
      }}
    >
      {uri && state !== 'error' ? (
        <Image
          key={uri}
          source={{ uri }}
          resizeMode="contain"
          accessibilityElementsHidden
          importantForAccessibility="no"
          style={[
            StyleSheet.absoluteFill,
            { opacity: state === 'ready' ? 1 : 0 },
          ]}
          onLoad={() => setState('ready')}
          onError={() => setState('error')}
        />
      ) : null}
      {!uri || state !== 'ready' ? (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              alignItems: 'center',
              justifyContent: 'center',
              padding: preview ? 16 : 0,
            },
          ]}
        >
          {preview ? (
            state === 'error' ? (
              <Text
                variant="bodyMedium"
                style={{ textAlign: 'center', color: colors.text }}
              >
                暂时无法预览{'\n'}仍可尝试识别，或更换图片
              </Text>
            ) : !local ? (
              <FlutterLoadingIndicator accessibilityLabel="正在加载截图" />
            ) : null
          ) : (
            <AppIcon
              name="movieOutline"
              size={40}
              color={colors.textSecondary}
            />
          )}
        </View>
      ) : null}
    </View>
  );
}
export function ImageSearchEmblem({ size }: { size: number }) {
  useThemeColors();
  return (
    <StateIconBadge
      icon="imageSearch"
      size={size}
      iconSize={size * 0.44}
      background={colors.primarySoft}
      foreground={colors.onPrimaryContainer}
    />
  );
}
export function ScreenshotTip() {
  useThemeColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
      <AppIcon name="aspectRatio" size={24} color={colors.primary} />
      <View style={{ flex: 1 }}>
        <Text variant="titleSmall" style={{ color: colors.text }}>
          保留完整画面，识别更准确
        </Text>
        <Text
          variant="bodyMedium"
          style={{ marginTop: 4, color: colors.textSecondary }}
        >
          保持原始比例，尽量避开黑边、水印和拼图。
        </Text>
      </View>
    </View>
  );
}

/** Source sorted results: dedicated loading/empty/error, one best match and
 * Source grouped alternative rows. Native ink/transition/raster remain open. */
export function ImageSearchResults({
  results,
  searching,
  error,
  onRetry,
  onSelect,
  onPreview,
}: {
  results: TraceResult[];
  searching: boolean;
  error: string;
  onRetry?: () => void;
  onSelect: (title: string) => void;
  onPreview: (url: string) => void;
}) {
  useThemeColors();
  if (searching)
    return (
      <View
        accessibilityLiveRegion="polite"
        style={{
          paddingHorizontal: 8,
          paddingVertical: 32,
          alignItems: 'center',
        }}
      >
        <FlutterLoadingIndicator
          size={72}
          accessibilityLabel="正在匹配动画画面"
        />
        <Text
          variant="headlineSmall"
          style={{
            marginTop: 24,
            fontWeight: '700',
            textAlign: 'center',
            color: colors.text,
          }}
        >
          正在寻找这一幕
        </Text>
        <Text
          variant="bodyLarge"
          style={{
            marginTop: 12,
            textAlign: 'center',
            color: colors.textSecondary,
          }}
        >
          正在比对动画画面，匹配番名、集数与时间。{'\n'}请稍等片刻。
        </Text>
      </View>
    );
  if (!results.length)
    return error === '未找到匹配结果' ? (
      <SourceState icon="imageSearch" title="没有找到匹配画面" />
    ) : (
      <SourceState
        error
        icon="wifiOffRounded"
        title="这次识别未完成"
        message={error}
        actions={
          onRetry ? (
            <SourceStateAction
              label="重新识别"
              icon="refresh"
              onPress={onRetry}
            />
          ) : undefined
        }
      />
    );
  return (
    <View>
      <Text
        variant="headlineSmall"
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
        style={{ fontWeight: '700', color: colors.text }}
      >
        找到 {results.length} 个相似片段
      </Text>
      <Text
        variant="bodyMedium"
        style={{ marginTop: 6, color: colors.textSecondary }}
      >
        按画面相似度排序，先对照截图再确认。
      </Text>
      {error ? (
        <Text
          variant="bodyMedium"
          style={{ marginTop: 12, color: colors.danger }}
        >
          {error}
        </Text>
      ) : null}
      <View style={{ marginTop: 20 }}>
        <BestMatch
          result={results[0]}
          onSelect={onSelect}
          onPreview={onPreview}
        />
      </View>
      {results.length > 1 ? (
        <View style={{ marginTop: 28 }}>
          <Text
            variant="titleMedium"
            style={{ fontWeight: '700', color: colors.text }}
          >
            其他相似片段
          </Text>
          <View style={{ marginTop: 12 }}>
            {results.slice(1).map((result, index) => (
              <View key={index} style={{ marginBottom: 4 }}>
                <OtherMatch
                  result={result}
                  first={index === 0}
                  last={index === results.length - 2}
                  onSelect={onSelect}
                />
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}
function BestMatch({
  result,
  onSelect,
  onPreview,
}: {
  result: TraceResult;
  onSelect: (title: string) => void;
  onPreview: (url: string) => void;
}) {
  const [width, setWidth] = useState(0),
    window = useWindowDimensions();
  const video = traceHttpUrl(result.video ?? ''),
    low =
      result.similarity === null ||
      !Number.isFinite(result.similarity) ||
      result.similarity < 0.87;
  const details = (
    <View style={{ padding: 20, flex: width >= 600 ? 1 : undefined }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Metadata icon="movieOutline">{traceEpisode(result.episode)}</Metadata>
        <Metadata icon="schedule">{traceTimeRange(result)}</Metadata>
      </View>
      {low ? (
        <Text
          variant="bodyMedium"
          style={{ color: colors.text, marginTop: 12 }}
        >
          相似度偏低，建议对照画面，或换一张截图。
        </Text>
      ) : null}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 8,
          marginTop: 16,
        }}
      >
        <ImageSearchButton
          label="搜索这部番"
          icon="search"
          onPress={() => onSelect(traceTitle(result))}
        />
        {video ? (
          <ImageSearchButton
            label="预览片段"
            icon="play"
            outlined
            onPress={() => onPreview(video)}
          />
        ) : null}
      </View>
    </View>
  );
  const frame = (
    <View style={{ borderRadius: 16, overflow: 'hidden' }}>
      <TraceFrame
        uri={result.image}
        label={`${traceTitle(result)}的匹配画面`}
        height={window.height < 500 ? 112 : 200}
      />
    </View>
  );
  return (
    <View
      testID="image-best-match"
      onLayout={e => setWidth(e.nativeEvent.layout.width)}
      style={{
        borderRadius: 24,
        overflow: 'hidden',
        backgroundColor: colors.background,
      }}
    >
      <View style={{ padding: 20 }}>
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 12,
            rowGap: 4,
            alignItems: 'center',
          }}
        >
          <Text variant="labelLarge" style={{ color: colors.text }}>
            相似度最高
          </Text>
          <Text
            variant="titleMedium"
            style={{ color: colors.text, fontWeight: '700' }}
          >
            {traceSimilarity(result)} 相似
          </Text>
        </View>
        <Text
          variant="headlineSmall"
          style={{ color: colors.text, fontWeight: '700', marginTop: 8 }}
        >
          {traceTitle(result)}
        </Text>
      </View>
      {width >= 600 ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          <View style={{ flex: 1, paddingLeft: 12, paddingBottom: 12 }}>
            {frame}
          </View>
          {details}
        </View>
      ) : (
        <>
          <View style={{ paddingHorizontal: 12 }}>{frame}</View>
          {details}
        </>
      )}
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { borderRadius: 24, borderWidth: 1, borderColor: colors.border },
        ]}
      />
    </View>
  );
}
function OtherMatch({
  result,
  first,
  last,
  onSelect,
}: {
  result: TraceResult;
  first: boolean;
  last: boolean;
  onSelect: (title: string) => void;
}) {
  const [width, setWidth] = useState(0),
    { fontScale } = useWindowDimensions(),
    showImage = width >= 300 && fontScale < 1.5;
  return (
    <View
      style={{
        borderTopLeftRadius: first ? 20 : 8,
        borderTopRightRadius: first ? 20 : 8,
        borderBottomLeftRadius: last ? 20 : 8,
        borderBottomRightRadius: last ? 20 : 8,
        overflow: 'hidden',
        backgroundColor: colors.background,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`搜索 ${traceTitle(result)}`}
        onPress={() => onSelect(traceTitle(result))}
        style={({ pressed }) => ({
          padding: 16,
          backgroundColor: pressed ? colors.text + '1a' : 'transparent',
        })}
      >
        <View
          onLayout={e => setWidth(e.nativeEvent.layout.width)}
          testID="image-other-match-row"
          style={{ flexDirection: 'row', alignItems: 'center' }}
        >
          {showImage ? (
            <View
              style={{
                width: width >= 400 ? 112 : 80,
                marginRight: 16,
                borderRadius: 12,
                overflow: 'hidden',
              }}
            >
              <TraceFrame
                uri={result.image}
                label={`${traceTitle(result)}的匹配画面`}
              />
            </View>
          ) : null}
          <View style={{ flex: 1 }}>
            <Text
              variant="titleMedium"
              numberOfLines={3}
              style={{ fontWeight: '600', color: colors.text }}
            >
              {traceTitle(result)}
            </Text>
            <Text
              variant="bodyMedium"
              style={{ marginTop: 6, color: colors.textSecondary }}
            >
              {traceEpisode(result.episode)} · {traceSimilarity(result)} 相似
            </Text>
            <Text
              variant="bodySmall"
              style={{ marginTop: 4, color: colors.textSecondary }}
            >
              {traceTimeRange(result)}
            </Text>
          </View>
          <View style={{ marginLeft: 8 }}>
            <AppIcon
              name="arrowOutwardRounded"
              size={20}
              color={colors.textSecondary}
            />
          </View>
        </View>
      </Pressable>
    </View>
  );
}
function Metadata({
  icon,
  children,
}: {
  icon: AppIconName;
  children: ReactNode;
}) {
  return (
    <View
      style={{
        paddingHorizontal: 10,
        paddingVertical: 6,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <AppIcon name={icon} size={16} color={colors.text} />
      <Text variant="labelLarge" style={{ color: colors.text, flexShrink: 1 }}>
        {'  '}
        {children}
      </Text>
    </View>
  );
}
