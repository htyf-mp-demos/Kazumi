import { useEffect, useRef, useState, type Ref } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useNavigation } from '@react-navigation/native';
import { FlutterText } from '@/components/FlutterText';
import { SourceNetworkImage } from '@/components/SourceNetworkImage';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { MaterialMenu } from '@/components/MaterialMenu';
import { PageOverlay } from '@/components/PageOverlay';
import { FlutterLoadingIndicator } from '@/components/FlutterLoadingIndicator';
import type { MenuAnchor } from '@/components/RuleCard';
import type { DownloadTask } from '@/services/download-manager';
import {
  downloadEpisodeStatus,
  formatDownloadSpeed,
  type DownloadRecord,
} from '@/utils/downloads';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { colors, useThemeColors } from '@/theme/colors';

export function DownloadIcon({
  name,
  label,
  onPress,
  primary = false,
  viewRef,
}: {
  name: AppIconName;
  label: string;
  onPress: () => void;
  primary?: boolean;
  viewRef?: Ref<View>;
}) {
  return (
    <Pressable
      ref={viewRef}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: pressed ? colors.text + '14' : 'transparent',
      })}
    >
      <AppIcon
        name={name}
        size={20}
        color={primary ? colors.primary : colors.textSecondary}
      />
    </Pressable>
  );
}
function ProgressBar({ value }: { value: number }) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: value * 100 }}
      style={{
        height: 4,
        borderRadius: 2,
        overflow: 'hidden',
        backgroundColor: colors.secondaryContainer,
      }}
    >
      <View
        style={{
          height: 4,
          width: `${Math.max(0, Math.min(value, 1)) * 100}%`,
          backgroundColor: colors.primary,
          borderRadius: 2,
        }}
      />
      <View
        style={{
          position: 'absolute',
          right: 0,
          width: 4,
          height: 4,
          borderRadius: 2,
          backgroundColor: colors.primary,
        }}
      />
    </View>
  );
}
function StatusBadge({ task }: { task: DownloadTask }) {
  const complete = task.state === 'complete',
    failed = task.state === 'failed';
  return (
    <View
      style={{
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: complete
          ? colors.secondaryContainer
          : failed
            ? colors.errorContainer
            : task.state === 'downloading' || task.state === 'resolving'
              ? 'transparent'
              : colors.surfaceHighest,
      }}
    >
      {task.state === 'resolving' ? (
        <FlutterLoadingIndicator size={22} />
      ) : task.state === 'downloading' ? (
        <Svg width={22} height={22} viewBox="0 0 22 22" accessible={false}>
          <Circle
            cx={11}
            cy={11}
            r={9.75}
            fill="none"
            stroke={colors.primary}
            strokeWidth={2.5}
            strokeDasharray={`${2 * Math.PI * 9.75 * task.progress} ${2 * Math.PI * 9.75}`}
            rotation={-90}
            origin="11,11"
          />
        </Svg>
      ) : (
        <AppIcon
          name={
            complete
              ? 'check'
              : failed
                ? 'errorOutline'
                : task.state === 'paused'
                  ? 'pause'
                  : 'schedule'
          }
          size={18}
          color={
            complete
              ? colors.onSecondaryContainer
              : failed
                ? colors.onErrorContainer
                : colors.textSecondary
          }
        />
      )}
    </View>
  );
}
/** Canonical download_widgets.dart: 56×75 cover, 16pt card and 250ms expansion. */
export function DownloadRecordCard({
  record,
  expanded,
  onToggle,
  onResumeAll,
  onDeleteAll,
  onPlay,
  onPause,
  onResume,
  onPriority,
  onDelete,
}: {
  record: DownloadRecord;
  expanded: boolean;
  onToggle: () => void;
  onResumeAll: () => void;
  onDeleteAll: () => void;
  onPlay: (task: DownloadTask) => void;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onPriority: (id: string) => void;
  onDelete: (task: DownloadTask) => void;
}) {
  useThemeColors();
  const reduced = useReducedMotion(),
    nav = useNavigation(),
    factor = useRef(new Animated.Value(expanded ? 1 : 0)).current,
    more = useRef<View>(null),
    [anchor, setAnchor] = useState<MenuAnchor | null>(null),
    [contentHeight, setContentHeight] = useState(0);
  useEffect(() => {
    factor.stopAnimation();
    if (reduced) factor.setValue(expanded ? 1 : 0);
    else
      Animated.timing(factor, {
        toValue: expanded ? 1 : 0,
        duration: 250,
        easing: Easing.bezier(0.645, 0.045, 0.355, 1),
        useNativeDriver: false,
      }).start();
    return () => factor.stopAnimation();
  }, [expanded, factor, reduced]);
  useEffect(() => nav.addListener('blur', () => setAnchor(null)), [nav]);
  const completed = record.episodes.filter(
      task => task.state === 'complete',
    ).length,
    active = record.episodes.filter(
      task =>
        task.state === 'queued' ||
        task.state === 'downloading' ||
        task.state === 'resolving',
    ).length,
    speed = record.episodes.reduce(
      (sum, task) =>
        sum + (task.state === 'downloading' ? (task.speed ?? 0) : 0),
      0,
    ),
    progress =
      record.episodes.reduce(
        (sum, task) => sum + (task.state === 'complete' ? 1 : task.progress),
        0,
      ) / record.episodes.length,
    meta = `${completed}/${record.episodes.length} 已完成${active ? ` · ${active} 项进行中${speed > 0 ? ` · ${formatDownloadSpeed(speed)}` : ''}` : ''}`,
    cover =
      record.episodes[0].bangumi.images.large ||
      record.episodes[0].bangumi.images.common ||
      '';
  return (
    <View
      style={{
        width: '100%',
        maxWidth: 1000,
        alignSelf: 'center',
        borderRadius: 16,
        overflow: 'hidden',
        backgroundColor: colors.surface,
        marginBottom: 12,
      }}
    >
      <View
        style={{
          paddingLeft: 16,
          paddingTop: 16,
          paddingRight: 8,
          paddingBottom: 16,
          flexDirection: 'row',
          alignItems: 'flex-start',
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${record.title}，${record.pluginName}，${meta}`}
          accessibilityState={{ expanded }}
          onPress={onToggle}
          style={StyleSheet.absoluteFill}
        />
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ flex: 1, flexDirection: 'row' }}
        >
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <SourceNetworkImage uri={cover} width={56} height={75} />
          </View>
          <View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ flex: 1, marginLeft: 16 }}
          >
            <FlutterText
              variant="titleMedium"
              numberOfLines={2}
              style={{ fontWeight: '700', color: colors.text }}
            >
              {record.title}
            </FlutterText>
            <View
              style={{
                marginTop: 6,
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                columnGap: 6,
                rowGap: 4,
              }}
            >
              <View
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 8,
                  backgroundColor: colors.secondaryContainer,
                  maxWidth: '100%',
                }}
              >
                <FlutterText
                  intrinsic
                  variant="labelSmall"
                  style={{
                    fontWeight: '600',
                    color: colors.onSecondaryContainer,
                  }}
                >
                  {record.pluginName}
                </FlutterText>
              </View>
              <FlutterText
                intrinsic
                variant="bodySmall"
                style={{ color: colors.textSecondary }}
              >
                {meta}
              </FlutterText>
            </View>
          </View>
        </View>
        <View ref={more}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="更多操作"
            onPress={() =>
              anchor
                ? setAnchor(null)
                : more.current?.measureInWindow((x, y, width, height) =>
                    setAnchor({ x, y, width, height }),
                  )
            }
            style={({ pressed }) => ({
              width: 48,
              height: 48,
              borderRadius: 24,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed ? colors.text + '14' : 'transparent',
            })}
          >
            <AppIcon name="moreVert" size={24} color={colors.textSecondary} />
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={expanded ? '收起剧集' : '展开剧集'}
          accessibilityState={{ expanded }}
          onPress={onToggle}
          style={{ padding: 8 }}
        >
          <Animated.View
            style={{
              transform: [
                {
                  rotate: factor.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0deg', '180deg'],
                  }),
                },
              ],
            }}
          >
            <AppIcon
              name="downloadExpand"
              size={24}
              color={colors.textSecondary}
            />
          </Animated.View>
        </Pressable>
      </View>
      {completed < record.episodes.length ? (
        <View style={{ marginHorizontal: 16, marginBottom: expanded ? 4 : 16 }}>
          <ProgressBar value={progress} />
        </View>
      ) : null}
      <Animated.View
        accessibilityElementsHidden={!expanded}
        importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'}
        pointerEvents={expanded ? 'auto' : 'none'}
        style={{
          height: factor.interpolate({
            inputRange: [0, 1],
            outputRange: [0, contentHeight],
          }),
          overflow: 'hidden',
        }}
      >
        <View
          onLayout={event => setContentHeight(event.nativeEvent.layout.height)}
          style={{ paddingHorizontal: 12, paddingBottom: 8 }}
        >
          {record.episodes.map(task => (
            <View
              key={task.id}
              style={{ padding: 8, flexDirection: 'row', alignItems: 'center' }}
            >
              <Pressable
                accessibilityRole={
                  task.state === 'complete' ? 'button' : undefined
                }
                accessibilityLabel={`${task.episodeName || `第${task.episodeIndex + 1}集`}，${downloadEpisodeStatus(task)}`}
                disabled={task.state !== 'complete'}
                onPress={() => onPlay(task)}
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
              >
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  <StatusBadge task={task} />
                </View>
                <View
                  pointerEvents="none"
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={{ flex: 1, marginLeft: 12 }}
                >
                  <FlutterText
                    variant="bodyMedium"
                    numberOfLines={1}
                    style={{ color: colors.text }}
                  >
                    {task.episodeName || `第${task.episodeIndex + 1}集`}
                  </FlutterText>
                  <FlutterText
                    variant="bodySmall"
                    numberOfLines={1}
                    style={{
                      marginTop: 2,
                      color:
                        task.state === 'failed'
                          ? colors.danger
                          : colors.textSecondary,
                    }}
                  >
                    {downloadEpisodeStatus(task)}
                  </FlutterText>
                  {task.state === 'downloading' ||
                  (task.state === 'paused' && task.progress > 0) ? (
                    <View style={{ marginTop: 6 }}>
                      <ProgressBar value={task.progress} />
                    </View>
                  ) : null}
                </View>
              </Pressable>
              <View style={{ width: 8 }} />
              {task.state === 'complete' ? (
                <DownloadIcon
                  name="playCircleOutline"
                  label="播放"
                  primary
                  onPress={() => onPlay(task)}
                />
              ) : task.state === 'downloading' ? (
                <DownloadIcon
                  name="pause"
                  label="暂停"
                  onPress={() => onPause(task.id)}
                />
              ) : task.state === 'paused' ? (
                <DownloadIcon
                  name="play"
                  label="继续"
                  onPress={() => onResume(task.id)}
                />
              ) : task.state === 'failed' ? (
                <DownloadIcon
                  name="refresh"
                  label="重试"
                  onPress={() => onResume(task.id)}
                />
              ) : task.state === 'queued' ? (
                <DownloadIcon
                  name="priorityHigh"
                  label="优先下载"
                  primary
                  onPress={() => onPriority(task.id)}
                />
              ) : null}
              <DownloadIcon
                name="deletePlain"
                label="删除"
                onPress={() => onDelete(task)}
              />
            </View>
          ))}
        </View>
      </Animated.View>
      {anchor ? (
        <PageOverlay>
          <MaterialMenu
            anchor={anchor}
            width={144}
            screenPadding={0}
            onClose={() => setAnchor(null)}
            items={[
              { label: '全部开始', onPress: onResumeAll },
              { label: '全部删除', danger: true, onPress: onDeleteAll },
            ]}
          />
        </PageOverlay>
      ) : null}
    </View>
  );
}
