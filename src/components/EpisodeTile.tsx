import { useEffect, useState } from 'react';
import { Pressable, View, StyleSheet } from 'react-native';
import Motion, {
  useAnimatedRef,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import type { DownloadTask } from '@/services/download-manager';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useSettingsStore } from '@/stores/settings-store';
import { useThemeColors } from '@/theme/colors';
import { useSourceTooltip } from './SourceTooltip';
import { EpisodeOption } from './EpisodeOption';
import { FlutterText } from './FlutterText';
import { AppIcon } from './AppIcon';
import { useEpisodeSelectorInk } from './useEpisodeSelectorInk';

type Size = { width: number; height: number };
type Props = {
  grid?: Size;
  name: string;
  ordinal: number;
  index: number;
  last: boolean;
  selected: boolean;
  offline: boolean;
  download?: DownloadTask;
  disableAnimations?: boolean;
  onPress: () => void;
  onLayout: (layout: { y: number; height: number }) => void;
};

function StatusIcon({
  status,
  grid,
  selected,
}: {
  status: DownloadTask['state'];
  grid: boolean;
  selected: boolean;
}) {
  const colors = useThemeColors();
  const icon =
    status === 'complete'
      ? 'downloadDone'
      : status === 'failed'
        ? 'errorOutline'
        : status === 'paused'
          ? 'pauseOutline'
          : 'schedule';
  const color = selected
    ? grid
      ? colors.onPrimary
      : colors.onSecondaryContainer
    : status === 'complete'
      ? colors.primary
      : status === 'failed'
        ? colors.danger
        : colors.textSecondary;
  return <AppIcon name={icon} color={color} size={grid ? 12 : 18} />;
}

export function EpisodeTile(props: Props) {
  const colors = useThemeColors();
  const {
    name,
    selected,
    ordinal,
    index,
    last,
    grid,
    offline,
    download,
    onPress,
    onLayout,
    disableAnimations,
  } = props;
  const status = offline ? undefined : download?.state;
  const progress = Math.max(0, Math.min(1, download?.progress ?? 0));
  const percent = Math.round(progress * 100);
  const subtitle = status
    ? {
        complete: '已缓存',
        downloading: `缓存 ${percent}%`,
        failed: '缓存失败',
        paused: '缓存已暂停',
        queued: '等待缓存',
        resolving: '正在解析',
      }[status]
    : undefined;
  const label = subtitle ? `${name}，${subtitle}` : name;
  if (grid)
    return (
      <GridTile
        grid={grid}
        name={name}
        label={label}
        selected={selected}
        onLayout={onLayout}
        onPress={onPress}
        disableAnimations={disableAnimations}
        status={status}
        progress={progress}
        tooltipText={subtitle ? `${name} · ${subtitle}` : name}
      />
    );
  return (
    <EpisodeOption
      badge={String(ordinal).padStart(2, '0')}
      index={index}
      last={last}
      name={name}
      label={label}
      selected={selected}
      subtitle={subtitle}
      subtitleColor={status === 'failed' ? colors.danger : undefined}
      showSelectedCheck={false}
      onLayout={onLayout}
      onPress={onPress}
      disableAnimations={disableAnimations}
      trailing={
        status === 'downloading' ? (
          <View
            style={{
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: 12,
              backgroundColor: colors.primarySoft,
            }}
          >
            <FlutterText showWhileMeasuring
              variant="labelSmall"
              style={{
                color: colors.onPrimaryContainer,
                fontWeight: '700',
                fontVariant: ['tabular-nums'],
              }}
            >{`${percent}%`}</FlutterText>
          </View>
        ) : status ? (
          <StatusIcon grid={false} selected={selected} status={status} />
        ) : null
      }
    />
  );
}

function GridTile({
  name,
  label,
  tooltipText,
  grid,
  selected,
  onPress,
  onLayout,
  disableAnimations,
  status,
  progress,
}: Pick<
  Props,
  'name' | 'selected' | 'onPress' | 'onLayout' | 'disableAnimations'
> & {
  label: string;
  tooltipText: string;
  grid: Size;
  status?: DownloadTask['state'];
  progress: number;
}) {
  const colors = useThemeColors();
  const preference = useSettingsStore(
    state => state.settings.playerDisableAnimations,
  );
  const reduced = useReducedMotion() || (disableAnimations ?? preference);
  const anchor = useAnimatedRef<View>();
  const tooltip = useSourceTooltip(tooltipText, anchor, true);
  const [pressed, setPressed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const target = pressed ? 8 : selected ? grid.height / 2 : hovered ? 12 : 16;
  const radius = useSharedValue(target);
  useEffect(() => {
    radius.value = reduced ? target : withTiming(target, { duration: 200 });
  }, [radius, reduced, target]);
  const shape = useAnimatedStyle(() => ({ borderRadius: radius.value }));
  const fg = selected ? colors.onPrimary : colors.text;
  const ink = useEpisodeSelectorInk(fg);
  const cancel = () => {
    setPressed(false);
    tooltip.cancel();
    ink.handlers.onTouchCancel();
  };
  return (
    <Motion.View
      onLayout={e => onLayout(e.nativeEvent.layout)}
      style={[
        grid,
        {
          overflow: 'hidden',
          backgroundColor: selected ? colors.primary : colors.surface,
        },
        shape,
      ]}
    >
      <Pressable
        ref={anchor}
        collapsable={false}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected }}
        onLayout={ink.handlers.onLayout}
        onTouchStart={e => tooltip.pointerDown(e.nativeEvent.identifier)}
        onTouchEnd={e => tooltip.release(e.nativeEvent.identifier)}
        onTouchCancel={cancel}
        onPointerDown={event =>
          tooltip.pointerDown(
            event.nativeEvent.pointerId,
            event.nativeEvent.pointerType,
          )
        }
        onPointerUp={event => tooltip.release(event.nativeEvent.pointerId)}
        onPointerCancel={cancel}
        unstable_pressDelay={tooltip.mouseMode ? 0 : 100}
        delayLongPress={tooltip.mouseMode ? 500 : 400}
        onLongPress={
          tooltip.mouseMode
            ? undefined
            : () => {
                if (tooltip.longPress()) {
                  setPressed(false);
                  ink.handlers.onTouchCancel();
                }
              }
        }
        onPressIn={e => {
          setPressed(true);
          ink.handlers.onPressIn(e);
        }}
        onPressOut={() => {
          setPressed(false);
          ink.handlers.onPressOut();
        }}
        onPress={() => {
          if (tooltip.allowPress()) {
            ink.confirm();
            onPress();
          }
        }}
        onHoverIn={() => {
          setHovered(true);
          tooltip.enter();
        }}
        onHoverOut={() => {
          setHovered(false);
          tooltip.exit();
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          cancel();
        }}
        style={{
          flex: 1,
          justifyContent: 'center',
          paddingHorizontal: 10,
          paddingVertical: 4,
        }}
      >
        {tooltip.anchorProbe}
        {ink.layer}
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: fg,
              opacity: pressed || focused ? 0.12 : hovered ? 0.08 : 0,
            },
          ]}
        />
        <FlutterText showWhileMeasuring
          variant="labelLarge"
          numberOfLines={2}
          style={{
            color: fg,
            textAlign: 'center',
            lineHeight: 16.8,
            fontWeight: selected ? '700' : '500',
            fontVariant: ['tabular-nums'],
          }}
        >
          {name}
        </FlutterText>
        {status === 'downloading' ? (
          <View
            style={{
              position: 'absolute',
              bottom: 5,
              left: selected ? 16 : 12,
              right: selected ? 16 : 12,
              height: 3,
              borderRadius: 2,
              overflow: 'hidden',
              backgroundColor: fg + '29',
            }}
          >
            <View
              style={{
                backgroundColor: selected ? colors.onPrimary : colors.primary,
                height: 3,
                width: `${100 * Math.max(0.05, progress)}%`,
              }}
            />
          </View>
        ) : status ? (
          <View
            style={{ position: 'absolute', top: 6, right: selected ? 11 : 7 }}
          >
            <StatusIcon grid selected={selected} status={status} />
          </View>
        ) : null}
      </Pressable>
    </Motion.View>
  );
}
