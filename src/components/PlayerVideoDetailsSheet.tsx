import Motion, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { cubic } from '@/theme/source-motion';
import {
  sourceRgba,
  type SourceRgba,
} from '@/utils/source-implicit-decoration';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  Text as NativeText,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { materialShapes } from '@/content/material-shapes';
import jssdk from '@htyf-mp/js-sdk';
import { AppIcon } from './AppIcon';
import { FlutterText } from './FlutterText';
import { SourceRouteBottomSheet } from './SourceRouteBottomSheet';
import { SourceSheetPager } from './SourceSheetPager';
import { sourceSheetSize } from './SourcePickerSheet';
import { useSourceDialogRoute } from './SourceDialogRouteContext';
import { SourceSnackBarSurface } from './MaterialUi';
import { SourcePlayerDetailsTile } from './SourcePlayerDetailsTile';
import { SourcePlayerDebug } from '@/services/source-player-debug';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import {
  parseSourcePlayerLog,
  SourcePlayerLogFollow,
} from '@/utils/source-player-details';
import { useThemeColors } from '@/theme/colors';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { log } from '@/services/logger';

export function showPlayerVideoDetails(debug: SourcePlayerDebug) {
  return sourceDialogRoutes.show(
    handle => (
      <PlayerVideoDetailsSheet debug={debug} onClose={() => handle.dismiss()} />
    ),
    undefined,
    undefined,
    {
      forwardMs: 250,
      reverseMs: 200,
      zeroWhenReduced: true,
      nativeExit: false,
    },
  );
}
/** Source controller is retained while the sheet is open. Unknown native MPV
 * streams stay empty; this UI does not manufacture track/codec/bitrate values. */
export function PlayerVideoDetailsSheet({
  debug,
  onClose,
}: {
  debug: SourcePlayerDebug;
  onClose: () => void;
}) {
  const palette = useThemeColors(),
    window = useWindowDimensions(),
    route = useSourceDialogRoute();
  const value = useSyncExternalStore(debug.subscribe, debug.getSnapshot);
  const [notice, setNotice] = useState(0),
    [hiding, setHiding] = useState(false);
  const revision = useRef(0),
    mounted = useRef(true);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useLayoutEffect(
    () =>
      route?.id === undefined
        ? undefined
        : sourceDialogRoutes.setClose(route.id, onClose),
    [route?.id, onClose],
  );
  const copy = (text: string) => {
    // Original clipboard call is not awaited; its local ScaffoldMessenger shows
    // the toast immediately and is disposed together with this sheet.
    void jssdk
      .setClipboardString(text)
      .catch(error => log(String(error), 'error'));
    setHiding(false);
    setNotice(++revision.current);
  };
  const width = sourceSheetSize(window.width, window.height, 0.86, 0.95).width;
  return (
    <SourceRouteBottomSheet
      expanded
      heightFactor={0.86}
      compactLandscapeHeightFactor={0.95}
      onClose={onClose}
    >
      <View
        style={{
          paddingHorizontal: 24,
          paddingBottom: 16,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <FlutterText
          accessibilityRole="header"
          variant="titleLarge"
          style={{ flex: 1, color: palette.text, fontWeight: '700' }}
        >
          播放信息
        </FlutterText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="关闭"
          onPress={onClose}
          style={{
            width: 48,
            height: 48,
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <AppIcon name="close" size={24} color={palette.textSecondary} />
        </Pressable>
      </View>
      <SourceSheetPager
        labels={['概览', '日志']}
        width={width}
        active={route?.isCurrent ?? true}
      >
        {index =>
          index === 0 ? (
            <ScrollView
              contentContainerStyle={{
                paddingHorizontal: 24,
                paddingBottom: 24,
              }}
            >
              <ContentSection title="画面与声音">
                <View
                  style={{
                    backgroundColor: palette.surface,
                    borderRadius: 24,
                    padding: 16,
                  }}
                >
                  <FlutterText
                    variant="headlineSmall"
                    style={{ color: palette.text }}
                  >
                    {value.width > 0 && value.height > 0
                      ? `${value.width} × ${value.height}`
                      : '等待画面'}
                  </FlutterText>
                  <View
                    style={{ flexDirection: 'row', gap: 16, marginTop: 16 }}
                  >
                    {[
                      ['视频码率', value.videoBitrate],
                      ['音频码率', value.audioBitrate],
                    ].map(([label, metric]) => (
                      <View key={label} style={{ flex: 1 }}>
                        <FlutterText
                          variant="labelMedium"
                          style={{ color: palette.textSecondary }}
                        >
                          {label}
                        </FlutterText>
                        <FlutterText
                          variant="titleMedium"
                          style={{ marginTop: 4, color: palette.text }}
                        >
                          {metric || '—'}
                        </FlutterText>
                      </View>
                    ))}
                  </View>
                </View>
              </ContentSection>
              <ContentSection title="媒体" spaced>
                <SplitPair
                  first={
                    <SourcePlayerDetailsTile
                      label="媒体地址"
                      value={value.url}
                      compact
                      copy={copy}
                    />
                  }
                  second={
                    <SourcePlayerDetailsTile
                      label="播放列表"
                      value={value.playlist}
                      compact
                      copy={copy}
                    />
                  }
                />
              </ContentSection>
              <ContentSection title="技术信息" spaced>
                <SplitPair
                  first={
                    <DetailsExpansion title="视频参数">
                      <SourcePlayerDetailsTile
                        label="编码参数"
                        value={value.videoParams}
                        copy={copy}
                      />
                      <SourcePlayerDetailsTile
                        label="轨道"
                        value={value.videoTracks}
                        copy={copy}
                      />
                    </DetailsExpansion>
                  }
                  second={
                    <DetailsExpansion title="音频参数">
                      <SourcePlayerDetailsTile
                        label="编码参数"
                        value={value.audioParams}
                        copy={copy}
                      />
                      <SourcePlayerDetailsTile
                        label="轨道"
                        value={value.audioTracks}
                        copy={copy}
                      />
                    </DetailsExpansion>
                  }
                />
              </ContentSection>
            </ScrollView>
          ) : (
            <PlayerDetailsLog logs={value.logs} copy={copy} />
          )
        }
      </SourceSheetPager>
      {notice > 0 ? (
        <SourceSnackBarSurface
          key={notice}
          message="已复制到剪贴板"
          hiding={hiding}
          onTimeout={() => {
            if (mounted.current && notice === revision.current) setHiding(true);
          }}
          onDismiss={() => {
            if (mounted.current && notice === revision.current) setNotice(0);
          }}
        />
      ) : null}
    </SourceRouteBottomSheet>
  );
}
function ContentSection({
  title,
  spaced,
  children,
}: {
  title: string;
  spaced?: boolean;
  children: ReactNode;
}) {
  const palette = useThemeColors();
  return (
    <View style={{ marginTop: spaced ? 24 : 0 }}>
      <FlutterText
        accessibilityRole="header"
        variant="titleSmall"
        style={{
          color: palette.primary,
          fontWeight: '600',
          marginHorizontal: 16,
          marginBottom: 8,
        }}
      >
        {title}
      </FlutterText>
      {children}
    </View>
  );
}
function SplitPair({ first, second }: { first: ReactNode; second: ReactNode }) {
  const palette = useThemeColors();
  return (
    <View style={{ gap: 4 }}>
      {[first, second].map((child, i) => (
        <View
          key={i}
          style={{
            backgroundColor: palette.surface,
            overflow: 'hidden',
            borderTopLeftRadius: i === 0 ? 24 : 4,
            borderTopRightRadius: i === 0 ? 24 : 4,
            borderBottomLeftRadius: i === 1 ? 24 : 4,
            borderBottomRightRadius: i === 1 ? 24 : 4,
          }}
        >
          {child}
        </View>
      ))}
    </View>
  );
}
function DetailsExpansion({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const palette = useThemeColors(),
    reduced = useReducedMotion(),
    [open, setOpen] = useState(false),
    [height, setHeight] = useState(0);
  const progress = useSharedValue(0);
  const from = sourceRgba(palette.textSecondary),
    to = sourceRgba(palette.primary);
  const eased = useDerivedValue(() => cubic(progress.value, 0.42, 0, 1, 1));
  const iconColor = useDerivedValue<SourceRgba>(() => [
    from[0] * (1 - eased.value) + to[0] * eased.value,
    from[1] * (1 - eased.value) + to[1] * eased.value,
    from[2] * (1 - eased.value) + to[2] * eased.value,
    from[3] * (1 - eased.value) + to[3] * eased.value,
  ]);
  useEffect(() => {
    const target = open ? 1 : 0;
    progress.value = withTiming(target, {
      duration: 200 * Math.abs(target - progress.value) * (reduced ? 0.05 : 1),
      easing: Easing.linear,
    });
    return () => cancelAnimation(progress);
  }, [open, progress, reduced]);
  const rotation = useAnimatedStyle(() => ({
    transform: [{ rotate: `${180 * eased.value}deg` }],
  }));
  const body = useAnimatedStyle(() => ({ height: height * eased.value }));
  return (
    <View>
      <SourcePlayerDetailsTile
        label={title}
        expanded={open}
        onPress={() => setOpen(!open)}
        trailing={
          <Motion.View style={rotation}>
            <AppIcon
              name="expandMorePlain"
              size={24}
              animatedColor={iconColor}
            />
          </Motion.View>
        }
      />
      <Motion.View
        accessibilityElementsHidden={!open}
        importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
        pointerEvents={open ? 'auto' : 'none'}
        style={[{ overflow: 'hidden' }, body]}
      >
        <View
          onLayout={event => setHeight(event.nativeEvent.layout.height)}
          style={{ position: 'absolute', width: '100%' }}
        >
          {children}
        </View>
      </Motion.View>
    </View>
  );
}
export function PlayerDetailsLog({
  logs,
  copy,
}: {
  logs: readonly string[];
  copy: (text: string) => void;
}) {
  const palette = useThemeColors(),
    scroll = useRef<FlatList<string>>(null),
    follow = useRef(new SourcePlayerLogFollow()).current;
  const bounds = useRef({
      content: 0,
      viewport: 0,
      offset: 0,
      client: false,
      contentReady: false,
    }),
    alive = useRef(true),
    count = useRef(logs.length),
    frame = useRef<number | null>(null);
  count.current = logs.length;
  const schedule = () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    const expected = count.current;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      const b = bounds.current;
      const target = follow.afterFrame(
        expected,
        alive.current,
        b.client && b.contentReady && count.current > 0,
        Math.max(0, b.content - b.viewport),
        b.offset,
      );
      if (target !== null)
        scroll.current?.scrollToOffset({ offset: target, animated: false });
    });
  };
  useLayoutEffect(() => {
    schedule();
  });
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, []);
  return (
    <View style={{ flex: 1, paddingHorizontal: 24, paddingBottom: 24 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <FlutterText
          variant="labelMedium"
          style={{ color: palette.text }}
        >{`${logs.length} 条记录`}</FlutterText>
        <View style={{ flex: 1 }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="复制全部"
          accessibilityState={{ disabled: logs.length === 0 }}
          disabled={logs.length === 0}
          onPress={() => copy(logs.join('\n'))}
          style={{
            minHeight: 48,
            paddingLeft: 12,
            paddingRight: 16,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <AppIcon
            name="copyRounded"
            size={18}
            color={logs.length ? palette.primary : palette.text + '61'}
          />
          <FlutterText
            variant="labelLarge"
            style={{
              color: logs.length ? palette.primary : palette.text + '61',
            }}
          >
            复制全部
          </FlutterText>
        </Pressable>
      </View>
      <View
        style={{
          marginTop: 8,
          flex: 1,
          overflow: 'hidden',
          borderRadius: 24,
          backgroundColor: palette.surface,
        }}
      >
        {logs.length === 0 ? (
          <ScrollView
            contentContainerStyle={{
              flexGrow: 1,
              justifyContent: 'center',
              alignItems: 'center',
              padding: 16,
            }}
          >
            <View style={{ maxWidth: 440, alignItems: 'center' }}>
              <View
                style={{
                  width: 56,
                  height: 56,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Svg
                  width={56}
                  height={56}
                  viewBox="0 0 1 1"
                  style={{ position: 'absolute' }}
                >
                  <Path
                    d={materialShapes.cookie}
                    fill={palette.secondaryContainer}
                  />
                </Svg>
                <AppIcon
                  name="receipt"
                  size={28}
                  color={palette.onSecondaryContainer}
                />
              </View>
              <FlutterText
                accessibilityRole="header"
                accessibilityLiveRegion="polite"
                variant="titleMedium"
                style={{
                  marginTop: 16,
                  color: palette.text,
                  fontWeight: '700',
                  textAlign: 'center',
                }}
              >
                还没有运行日志
              </FlutterText>
            </View>
          </ScrollView>
        ) : (
          <FlatList
            ref={scroll}
            data={logs}
            keyExtractor={(_raw, index) => String(index)}
            renderItem={({ item }) => <DetailsLogRow raw={item} copy={copy} />}
            contentContainerStyle={{ paddingVertical: 12 }}
            scrollEventThrottle={16}
            onLayout={event => {
              bounds.current.viewport = event.nativeEvent.layout.height;
              bounds.current.client = true;
              schedule();
            }}
            onContentSizeChange={(_width, h) => {
              bounds.current.content = h;
              bounds.current.contentReady = true;
              schedule();
            }}
            onScroll={event => {
              bounds.current.offset = event.nativeEvent.contentOffset.y;
            }}
          />
        )}
      </View>
    </View>
  );
}
function DetailsLogRow({
  raw,
  copy,
}: {
  raw: string;
  copy: (text: string) => void;
}) {
  const palette = useThemeColors(),
    entry = parseSourcePlayerLog(raw);
  const levelColor =
    entry.level === 'error' || entry.level === 'fatal'
      ? palette.danger
      : entry.level === 'warn'
        ? palette.tertiary
        : entry.level === 'info' || entry.level === 'status'
          ? palette.primary
          : palette.outline;
  // The original explicit monospace/fallback style overrides the application
  // MiSans setting. Native system shaping/fallback still needs device acceptance.
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={raw}
      onPress={() => copy(entry.raw)}
      style={{ paddingHorizontal: 16, paddingVertical: 5 }}
    >
      <NativeText
        style={{
          fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
          fontSize: 12,
          lineHeight: 16.8,
          letterSpacing: 0.4,
          color: palette.textSecondary,
        }}
      >
        {entry.level ? (
          <NativeText style={{ color: levelColor, fontWeight: '700' }}>
            {entry.level + ' '}
          </NativeText>
        ) : null}
        {entry.prefix ? (
          <NativeText
            style={{ fontWeight: '600', color: palette.textSecondary }}
          >
            {entry.prefix + '  '}
          </NativeText>
        ) : null}
        <NativeText
          style={{
            color: entry.isProblem ? palette.text : palette.textSecondary,
          }}
        >
          {entry.message}
        </NativeText>
      </NativeText>
    </Pressable>
  );
}
