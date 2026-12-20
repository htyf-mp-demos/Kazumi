import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Motion from 'react-native-reanimated';
import { useSourceSplitRow } from '@/hooks/useSourceSplitRow';
import {
  SOURCE_SPLIT_ROW_GAP,
  SOURCE_SPLIT_ROW_OUTER,
} from '@/utils/source-split-row';
import { useThemeColors } from '@/theme/colors';
import { AppIcon } from './AppIcon';
import { FlutterText } from './FlutterText';
import { useEpisodeSelectorInk } from './useEpisodeSelectorInk';

export function EpisodeOption({
  nativePaint,
  name,
  index,
  badge,
  subtitle,
  subtitleColor,
  trailing,
  showSelectedCheck = true,
  onLayout,
  disableAnimations,
  label,
  testID,
  last,
  selected,
  onPress,
}: {
  nativePaint?: boolean;
  name: string;
  index: number;
  badge: string;
  subtitle?: string;
  subtitleColor?: string;
  trailing?: React.ReactNode;
  showSelectedCheck?: boolean;
  onLayout?: (layout: { y: number; height: number }) => void;
  disableAnimations?: boolean;
  label: string;
  testID?: string;
  last: boolean;
  selected: boolean;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  const ink = useEpisodeSelectorInk(colors.text);
  const [pressed, setPressed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const { surface } = useSourceSplitRow({
    topRadius: index === 0 ? SOURCE_SPLIT_ROW_OUTER : 4,
    bottomRadius: last ? SOURCE_SPLIT_ROW_OUTER : 4,
    selected,
    pressed,
    hovered,
    focused,
    disableAnimations,
  });
  return (
    <Motion.View
      onLayout={
        onLayout ? event => onLayout(event.nativeEvent.layout) : undefined
      }
      style={[
        { overflow: 'hidden', marginTop: index ? SOURCE_SPLIT_ROW_GAP : 0 },
        surface,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={label}
        testID={testID}
        onPress={() => {
          ink.confirm();
          onPress();
        }}
        onLayout={ink.handlers.onLayout}
        onPressIn={e => {
          setPressed(true);
          ink.handlers.onPressIn(e);
        }}
        onPressOut={() => {
          setPressed(false);
          ink.handlers.onPressOut();
        }}
        onTouchCancel={() => {
          setPressed(false);
          ink.handlers.onTouchCancel();
        }}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{
          minHeight: 56,
          paddingHorizontal: 14,
          paddingVertical: 10,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        {ink.layer}
        <View
          style={{
            minWidth: 34,
            minHeight: 34,
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: selected ? 20 : 10,
            backgroundColor: selected ? colors.primary : colors.surfaceElevated,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <FlutterText nativePaint={nativePaint}
            variant="labelMedium"
            style={{
              fontWeight: '700',
              fontVariant: ['tabular-nums'],
              color: selected ? colors.onPrimary : colors.primary,
            }}
          >
            {badge}
          </FlutterText>
        </View>
        <View style={{ flex: 1, marginStart: 12, gap: 2 }}>
          <FlutterText nativePaint={nativePaint}
            variant="bodyLarge"
            numberOfLines={2}
            style={{
              color: selected ? colors.onSecondaryContainer : colors.text,
              fontWeight: selected ? '700' : '500',
            }}
          >
            {name}
          </FlutterText>
          {subtitle ? (
            <FlutterText nativePaint={nativePaint}
              testID="episode-picker-row-subtitle"
              variant="bodySmall"
              numberOfLines={1}
              style={{
                color: selected
                  ? colors.onSecondaryContainer
                  : (subtitleColor ?? colors.textSecondary),
                fontVariant: ['tabular-nums'],
              }}
            >
              {subtitle}
            </FlutterText>
          ) : null}
        </View>
        {trailing || (showSelectedCheck && selected) ? (
          <View style={{ marginStart: 8 }}>
            {trailing ?? (
              <AppIcon
                name="check"
                size={20}
                color={colors.onSecondaryContainer}
              />
            )}
          </View>
        ) : null}
      </Pressable>
    </Motion.View>
  );
}
