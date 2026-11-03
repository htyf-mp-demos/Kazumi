import { useEffect, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { FlutterText as Text } from '@/components/FlutterText';
import { FlutterLabel } from '@/components/FlutterLabel';
import { AppIcon } from '@/components/AppIcon';
import { MaterialMenu } from '@/components/MaterialMenu';
import { PageOverlay } from '@/components/PageOverlay';
import { SourceNetworkImage } from '@/components/SourceNetworkImage';
import type { MenuAnchor } from '@/components/RuleCard';
import type { CollectedBangumi, CollectTypeValue } from '@/types/bangumi';
import {
  sourceCollectCover,
  sourceCollectDate,
  sourceCollectPosterMetrics,
  sourceCollectTitle,
  collectStatusLabels,
} from '@/utils/source-collect';
import { useThemeColors } from '@/theme/colors';
type EntryProps = {
  entry: CollectedBangumi;
  showRating: boolean;
  onOpen: () => void;
  onChangeType?: (type: CollectTypeValue) => void;
};
/** Source _CollectEntryMenu: current state disabled, all five statuses in enum
 * order, separate destructive uncollect action; menu taps never open details. */
export function CollectEntryMenu({
  entry,
  onChangeType,
  showStatusLabel = false,
}: Pick<EntryProps, 'entry' | 'onChangeType'> & { showStatusLabel?: boolean }) {
  const palette = useThemeColors(),
    dimensions = useWindowDimensions(),
    ref = useRef<View>(null);
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null),
    enabled = !!onChangeType;
  useEffect(
    () => setAnchor(null),
    [enabled, dimensions.width, dimensions.height],
  );
  const title = sourceCollectTitle(entry),
    label = collectStatusLabels[entry.type] ?? '未收藏';
  const toggle = () => {
    if (!enabled) return;
    if (anchor) setAnchor(null);
    else
      ref.current?.measureInWindow((x, y, width, height) =>
        setAnchor({ x, y, width, height }),
      );
  };
  return (
    <>
      <Pressable
        ref={ref}
        collapsable={false}
        accessibilityRole="button"
        accessibilityLabel={
          showStatusLabel
            ? `调整《${title}》的观看状态`
            : `管理《${title}》 · ${label}`
        }
        accessibilityState={{ disabled: !enabled, expanded: !!anchor }}
        disabled={!enabled}
        onPress={toggle}
        style={{
          minHeight: 48,
          justifyContent: 'center',
          alignItems: 'center',
          alignSelf: 'flex-start',
        }}
      >
        {({ pressed }) =>
          showStatusLabel ? (
            <View
              style={{
                minHeight: 40,
                paddingLeft: 16,
                paddingRight: 12,
                borderRadius: 999,
                backgroundColor: enabled
                  ? palette.secondaryContainer
                  : palette.text + '1f',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: 999,
                  backgroundColor:
                    enabled && pressed
                      ? palette.onSecondaryContainer + '1a'
                      : 'transparent',
                }}
              />
              <FlutterLabel
                variant="labelLarge"
                style={{
                  color: enabled
                    ? palette.onSecondaryContainer
                    : palette.text + '61',
                }}
              >
                {label}
              </FlutterLabel>
              <AppIcon
                name="expandMore"
                size={18}
                color={
                  enabled ? palette.onSecondaryContainer : palette.text + '61'
                }
              />
            </View>
          ) : (
            <View
              style={{
                width: 48,
                height: 48,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 24,
                backgroundColor:
                  enabled && pressed
                    ? palette.textSecondary + '1a'
                    : 'transparent',
              }}
            >
              <AppIcon
                name="more"
                size={20}
                color={enabled ? palette.textSecondary : palette.text + '61'}
              />
            </View>
          )
        }
      </Pressable>
      {anchor ? (
        <PageOverlay>
          <MaterialMenu
            anchor={anchor}
            width={192}
            cornerRadius={showStatusLabel ? 16 : 20}
            animated
            onClose={() => setAnchor(null)}
            items={[
              ...([1, 2, 3, 4, 5] as const).map(type => ({
                label: collectStatusLabels[type],
                selected: type === entry.type,
                disabled: !enabled || type === entry.type,
                onPress: () => onChangeType?.(type),
              })),
              { label: 'divider', divider: true },
              {
                label: '取消收藏',
                danger: true,
                disabled: !enabled,
                onPress: () => onChangeType?.(0),
              },
            ]}
          />
        </PageOverlay>
      ) : null}
    </>
  );
}
export function CollectListTile({
  entry,
  showRating,
  onOpen,
  onChangeType,
}: EntryProps) {
  const palette = useThemeColors(),
    item = entry.bangumi,
    title = sourceCollectTitle(entry),
    date = sourceCollectDate(item.airDate);
  const metadata = [
    ...(date ? [`${date.year} 年`] : []),
    ...(showRating && item.ratingScore > 0
      ? [`${item.ratingScore.toFixed(1)} 分`]
      : []),
  ];
  return (
    <View
      testID={`collect-list-${item.id}`}
      style={{
        flex: 1,
        backgroundColor: palette.surface,
        borderRadius: 24,
        overflow: 'hidden',
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[title, ...metadata].join('，')}
        onPress={onOpen}
        style={({ pressed }) => ({
          position: 'absolute',
          inset: 0,
          backgroundColor: pressed ? palette.text + '1a' : 'transparent',
        })}
      />
      <View
        pointerEvents="box-none"
        style={{
          paddingLeft: 12,
          paddingTop: 12,
          paddingRight: 16,
          paddingBottom: 8,
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: 16,
        }}
      >
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <SourceNetworkImage
            uri={sourceCollectCover(item)}
            width={80}
            height={120}
            borderRadius={16}
          />
        </View>
        <View pointerEvents="box-none" style={{ flex: 1 }}>
          <View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ minHeight: 76, paddingTop: 4, paddingBottom: 8 }}
          >
            <Text
              variant="titleMedium"
              numberOfLines={2}
              style={{
                fontWeight: '700',
                lineHeight: 21.6,
                color: palette.text,
              }}
            >
              {title}
            </Text>
            {metadata.length ? (
              <Text
                variant="bodySmall"
                style={{ marginTop: 8, color: palette.textSecondary }}
              >
                {metadata.join('  ·  ')}
              </Text>
            ) : null}
          </View>
          <CollectEntryMenu
            entry={entry}
            onChangeType={onChangeType}
            showStatusLabel
          />
        </View>
      </View>
    </View>
  );
}
export function CollectPosterCard({
  entry,
  showRating,
  showStatus,
  width,
  onOpen,
  onChangeType,
}: EntryProps & { showStatus: boolean; width: number }) {
  const palette = useThemeColors(),
    { fontScale } = useWindowDimensions(),
    m = sourceCollectPosterMetrics(width, fontScale, showRating, showStatus),
    item = entry.bangumi,
    title = sourceCollectTitle(entry),
    date = sourceCollectDate(item.airDate),
    status = collectStatusLabels[entry.type] ?? '未收藏',
    hasRating = showRating && item.ratingScore > 0;
  const titleBlock = (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ height: m.titleHeight }}
    >
      <Text
        variant="bodyMedium"
        numberOfLines={2}
        style={{
          fontSize: m.compact ? 13 : 14,
          lineHeight: (m.compact ? 13 : 14) * 1.35,
          fontWeight: '600',
          color: palette.text,
        }}
      >
        {title}
      </Text>
    </View>
  );
  const detail = (value: string, statusLine = false) => (
    <View style={{ height: statusLine ? m.statusHeight : m.detailsHeight }}>
      <Text
        variant="bodySmall"
        numberOfLines={1}
        style={{
          fontSize: statusLine ? 11 : 12,
          lineHeight: (statusLine ? 11 : 12) * 1.4,
          color: palette.textSecondary,
        }}
      >
        {value}
      </Text>
    </View>
  );
  const details = (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {m.compact ? (
        <>
          {showRating
            ? detail(hasRating ? item.ratingScore.toFixed(1) : '')
            : null}
          {showStatus ? (
            <View style={{ marginTop: showRating ? 2 : 0 }}>
              {detail(status, true)}
            </View>
          ) : null}
        </>
      ) : (
        detail(
          [
            ...(hasRating ? [`${item.ratingScore.toFixed(1)} 分`] : []),
            ...(showStatus ? [status] : []),
          ].join(' · '),
        )
      )}
    </View>
  );
  const menu = <CollectEntryMenu entry={entry} onChangeType={onChangeType} />;
  return (
    <View
      testID={`collect-poster-${item.id}`}
      style={{
        width,
        height: m.height,
        borderRadius: m.compact ? 16 : 20,
        overflow: 'hidden',
        backgroundColor: palette.surface,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[
          title,
          status,
          ...(date ? [`${date.year} 年`] : []),
          ...(hasRating ? [`${item.ratingScore.toFixed(1)} 分`] : []),
        ].join('，')}
        onPress={onOpen}
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 1,
        }}
      >
        {({ pressed }) => (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              top: width / 0.65,
              backgroundColor: pressed ? palette.text + '1a' : 'transparent',
            }}
          />
        )}
      </Pressable>
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <SourceNetworkImage
          uri={sourceCollectCover(item)}
          width={width}
          height={width / 0.65}
        />
      </View>
      <View pointerEvents="box-none" style={{ flex: 1, zIndex: 2 }}>
        {m.compact ? (
          <View
            pointerEvents="box-none"
            style={{ paddingTop: 8, paddingBottom: 4 }}
          >
            <View pointerEvents="none" style={{ paddingHorizontal: 8 }}>
              {titleBlock}
            </View>
            <View
              pointerEvents="box-none"
              style={{
                height: m.actionsHeight,
                flexDirection: m.stacked ? 'column' : 'row',
                paddingLeft: m.stacked ? 0 : 8,
                alignItems: m.stacked ? 'stretch' : 'center',
              }}
            >
              <View
                pointerEvents="none"
                style={m.stacked ? { paddingHorizontal: 8 } : { flex: 1 }}
              >
                {details}
              </View>
              <View
                pointerEvents="box-none"
                style={m.stacked ? { alignSelf: 'flex-end' } : undefined}
              >
                {menu}
              </View>
            </View>
          </View>
        ) : (
          <View
            pointerEvents="box-none"
            style={{
              paddingLeft: 12,
              paddingTop: 8,
              paddingBottom: 8,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <View pointerEvents="none" style={{ flex: 1 }}>
              {titleBlock}
              {showStatus || showRating ? (
                <View style={{ marginTop: 4 }}>{details}</View>
              ) : null}
            </View>
            {menu}
          </View>
        )}
      </View>
    </View>
  );
}
