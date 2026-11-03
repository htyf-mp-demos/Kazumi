import { useState } from 'react';
import {
  Pressable,
  Text as NativeText,
  View,
  useWindowDimensions,
} from 'react-native';
import { FlutterText } from '@/components/FlutterText';
import { FlutterLabel } from '@/components/FlutterLabel';
import { MaterialButton } from '@/components/MaterialUi';
import type { BangumiItem } from '@/types/bangumi';
import { colors, useThemeColors } from '@/theme/colors';

/** Source InfoTabView.infoBody; preserve expansion while switching the other tabs. */
export function InfoOverview({
  item,
  visible,
  onTag,
  expansion,
  onExpansion,
}: {
  item: BangumiItem;
  visible: boolean;
  onTag: (tag: string) => void;
  expansion?: { intro: boolean; tags: boolean };
  onExpansion?: (next: { intro: boolean; tags: boolean }) => void;
}) {
  useThemeColors();
  const [local, setLocal] = useState({ intro: false, tags: false }),
    [long, setLong] = useState(false);
  const { intro: expanded, tags: allTags } = expansion ?? local;
  const change = onExpansion ?? setLocal;
  const setExpanded = (next: boolean) => change({ intro: next, tags: allTags });
  const setAllTags = (next: boolean) => change({ intro: expanded, tags: next });
  return (
    <View style={{ display: visible ? 'flex' : 'none' }}>
      <FlutterText
        style={{ fontSize: 18, lineHeight: (18 * 20) / 14, color: colors.text }}
      >
        简介
      </FlutterText>
      <View style={{ marginTop: 8, alignItems: 'stretch' }}>
        <View
          style={{ position: 'absolute', width: '100%', opacity: 0 }}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <NativeText
            allowFontScaling={false}
            style={{ fontSize: 14 }}
            onTextLayout={event => setLong(event.nativeEvent.lines.length > 7)}
          >
            {item.summary}
          </NativeText>
        </View>
        <View
          style={{
            height: long && !expanded ? 120 : undefined,
            overflow: 'hidden',
          }}
        >
          <FlutterText
            selectable
            variant="bodyMedium"
            style={{ color: colors.text }}
          >
            {item.summary}
          </FlutterText>
        </View>
        {long ? (
          <View style={{ alignItems: 'flex-end' }}>
            <MaterialButton
              label={expanded ? '加载更少' : '加载更多'}
              kind="text"
              onPress={() => setExpanded(!expanded)}
            />
          </View>
        ) : null}
      </View>
      <FlutterText
        style={{
          marginTop: 16,
          fontSize: 18,
          lineHeight: (18 * 20) / 14,
          color: colors.text,
        }}
      >
        标签
      </FlutterText>
      <View
        style={{
          marginTop: 8,
          flexDirection: 'row',
          flexWrap: 'wrap',
          columnGap: 8,
          rowGap: 0,
        }}
      >
        {(allTags || item.tags.length < 13
          ? item.tags
          : item.tags.slice(0, 13)
        ).map((tag, index) =>
          !allTags && index === 12 ? (
            <TagChip
              key="more"
              name="更多 +"
              onPress={() => setAllTags(true)}
              more
            />
          ) : (
            <TagChip
              key={`${tag.name}:${index}`}
              name={`${tag.name} `}
              count={tag.count}
              onPress={() => onTag(tag.name)}
            />
          ),
        )}
      </View>
    </View>
  );
}
function TagChip({
  name,
  count,
  more,
  onPress,
}: {
  name: string;
  count?: number;
  more?: boolean;
  onPress: () => void;
}) {
  const { fontScale } = useWindowDimensions();
  const inset = 16 - Math.max(0, Math.min(1, fontScale - 1)) * 4;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={more ? name : `${name.trim()} ${count ?? 0}`}
      onPress={onPress}
      style={{ minHeight: 48, justifyContent: 'center', maxWidth: '100%' }}
    >
      {({ pressed }) => (
        <View
          style={{
            paddingVertical: 8,
            paddingHorizontal: inset,
            borderRadius: 8,
            minHeight: 32,
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: pressed ? colors.text + '14' : 'transparent',
          }}
        >
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: 0,
              bottom: 0,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          />
          <FlutterLabel
            variant="labelLarge"
            style={{ color: more ? colors.primary : colors.text }}
          >
            {name}
          </FlutterLabel>
          {!more ? (
            <FlutterLabel
              variant="labelLarge"
              style={{ color: colors.primary }}
            >
              {count ?? 0}
            </FlutterLabel>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}
