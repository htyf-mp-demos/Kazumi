import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { HistoryDismissible } from '@/components/HistoryDismissible';
import { FlutterText } from '@/components/FlutterText';
import { FlutterLoadingIndicator } from '@/components/FlutterLoadingIndicator';
import { SourceNetworkImage } from '@/components/SourceNetworkImage';
import { MaterialMenu } from '@/components/MaterialMenu';
import { PageOverlay } from '@/components/PageOverlay';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import type { MenuAnchor } from '@/components/RuleCard';
import {
  getDisplayName,
  type CollectTypeValue,
  type WatchHistoryItem,
} from '@/types/bangumi';
import { historyKind, historyPosition, historyTime } from '@/utils/history';
import { colors, useThemeColors } from '@/theme/colors';
const historyCollectLabels = ['未收藏', '在看', '想看', '搁置', '看过', '抛弃'];
/** Source HistoryRecordTile keeps tile semantics independent from the action buttons. */
export function HistoryRecordTile({
  entry,
  width,
  first,
  last,
  editing,
  busy,
  collectType,
  collectBusy,
  onPlay,
  onDetails,
  onDelete,
  onCollect,
}: {
  entry: WatchHistoryItem;
  width: number;
  first: boolean;
  last: boolean;
  editing: boolean;
  busy: boolean;
  collectType: CollectTypeValue;
  collectBusy: boolean;
  onPlay: () => void;
  onDetails: () => void;
  onDelete: () => Promise<void>;
  onCollect: (type: CollectTypeValue) => void;
}) {
  useThemeColors();
  const { fontScale } = useWindowDimensions(),
    navigation = useNavigation(),
    more = useRef<View>(null),
    [anchor, setAnchor] = useState<MenuAnchor | null>(null),
    wide = width - 32 >= 600,
    largeText = 14 * fontScale > 21,
    imageWidth = wide ? 72 : 60,
    title = getDisplayName(entry.bangumi),
    episode = entry.episodeName || `第 ${entry.episodeIndex + 1} 话`,
    position = historyPosition(entry),
    kind = historyKind(entry) === 'offline' ? '缓存' : '在线',
    time = historyTime(entry.lastWatchTime),
    shape = {
      borderTopLeftRadius: first ? 24 : 4,
      borderTopRightRadius: first ? 24 : 4,
      borderBottomLeftRadius: last ? 24 : 4,
      borderBottomRightRadius: last ? 24 : 4,
    };
  useEffect(() => setAnchor(null), [width, editing]);
  useEffect(
    () => navigation.addListener('blur', () => setAnchor(null)),
    [navigation],
  );
  const actions = busy ? (
    <View
      style={{
        width: 48,
        height: 48,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <FlutterLoadingIndicator size={24} />
    </View>
  ) : editing ? (
    <HistoryIcon
      name="delete"
      label="删除记录"
      background={colors.errorContainer}
      foreground={colors.onErrorContainer}
      onPress={() => void onDelete()}
    />
  ) : (
    <View style={{ flexDirection: wide || largeText ? 'row' : 'column' }}>
      <HistoryIcon
        name="play"
        label="继续播放"
        background={colors.primarySoft}
        foreground={colors.onPrimaryContainer}
        onPress={onPlay}
      />
      <HistoryIcon
        name="more"
        label="更多操作"
        viewRef={more}
        onPress={() =>
          anchor
            ? setAnchor(null)
            : more.current?.measureInWindow((x, y, width, height) =>
                setAnchor({ x, y, width, height }),
              )
        }
      />
    </View>
  );
  return (
    <>
      <HistoryDismissible
        width={width}
        enabled={!editing && !busy}
        shape={shape}
        onDelete={onDelete}
      >
        <View
          style={[
            shape,
            { backgroundColor: colors.surface, overflow: 'hidden' },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: editing || busy }}
            accessibilityLabel={[
              title,
              episode,
              position,
              kind,
              entry.pluginName,
              time,
            ]
              .filter(Boolean)
              .join('，')}
            disabled={editing || busy}
            onPress={onPlay}
            style={({ pressed }) => [
              StyleSheet.absoluteFill,
              { backgroundColor: pressed ? colors.text + '14' : 'transparent' },
            ]}
          />
          <View pointerEvents="box-none" style={{ padding: 16 }}>
            <View
              pointerEvents="box-none"
              style={{ flexDirection: 'row', alignItems: 'center' }}
            >
              <View
                pointerEvents="none"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                {entry.bangumi.images.large ? (
                  <SourceNetworkImage
                    uri={entry.bangumi.images.large}
                    width={imageWidth}
                    height={imageWidth * 1.4}
                  />
                ) : (
                  <View
                    style={{
                      width: imageWidth,
                      height: imageWidth * 1.4,
                      borderRadius: 12,
                      backgroundColor: colors.surfaceHighest,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AppIcon name="movieOutline" size={24} />
                  </View>
                )}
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
                  style={{ fontWeight: '700' }}
                >
                  {title}
                </FlutterText>
                <FlutterText
                  variant="bodyMedium"
                  numberOfLines={1}
                  style={{ marginTop: 6, color: colors.textSecondary }}
                >
                  {episode}
                </FlutterText>
                {position ? (
                  <FlutterText
                    variant="labelMedium"
                    style={{
                      marginTop: 4,
                      fontWeight: '600',
                      color: colors.primary,
                    }}
                  >
                    {position}
                  </FlutterText>
                ) : null}
                <FlutterText
                  variant="bodySmall"
                  numberOfLines={2}
                  style={{ marginTop: 8, color: colors.textSecondary }}
                >
                  {[kind, entry.pluginName, time].filter(Boolean).join(' · ')}
                </FlutterText>
              </View>
              {!largeText ? (
                <View style={{ marginLeft: 8 }}>{actions}</View>
              ) : null}
            </View>
            {largeText ? (
              <View style={{ alignItems: 'flex-end', marginTop: 12 }}>
                {actions}
              </View>
            ) : null}
          </View>
        </View>
      </HistoryDismissible>
      {anchor ? (
        <PageOverlay>
          <MaterialMenu
            anchor={anchor}
            width={144}
            screenPadding={0}
            onClose={() => setAnchor(null)}
            items={[
              { label: '番剧详情', onPress: onDetails },
              {
                label: historyCollectLabels[collectType],
                children: historyCollectLabels.map((label, value) => ({
                  label,
                  selected: collectType === value,
                  disabled: collectBusy,
                  onPress: () => onCollect(value as CollectTypeValue),
                })),
              },
              { divider: true, label: '' },
              {
                label: '删除记录',
                danger: true,
                onPress: () => void onDelete(),
              },
            ]}
          />
        </PageOverlay>
      ) : null}
    </>
  );
}
export function HistoryIcon({
  name,
  label,
  onPress,
  background,
  foreground = colors.textSecondary,
  disabled = false,
  viewRef,
}: {
  name: AppIconName;
  label: string;
  onPress: () => void;
  background?: string;
  foreground?: string;
  disabled?: boolean;
  viewRef?: React.Ref<View>;
}) {
  return (
    <View ref={viewRef} collapsable={false}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={{
          width: 48,
          height: 48,
          borderRadius: 24,
          backgroundColor: background ?? 'transparent',
          overflow: 'hidden',
        }}
      >
        {({ pressed }) => (
          <View
            style={{
              flex: 1,
              borderRadius: 24,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed ? foreground + '1a' : 'transparent',
            }}
          >
            <AppIcon
              name={name}
              size={24}
              color={disabled ? colors.text + '61' : foreground}
            />
          </View>
        )}
      </Pressable>
    </View>
  );
}
