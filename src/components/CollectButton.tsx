import { useContext, useEffect, useRef, useState } from 'react';
import { NavigationContext } from '@react-navigation/native';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { FlutterLabel } from '@/components/FlutterLabel';
import { PageOverlay } from '@/components/PageOverlay';
import { MaterialMenu } from '@/components/MaterialMenu';
import type { MenuAnchor } from '@/components/RuleCard';
import type { CollectTypeValue } from '@/types/bangumi';
import { colors, useThemeColors } from '@/theme/colors';

export const collectLabels = [
  '未追',
  '在看',
  '想看',
  '搁置',
  '看过',
  '抛弃',
] as const;
export const collectIcons: readonly AppIconName[] = [
  'favoriteBorder',
  'favorite',
  'star',
  'pendingActions',
  'donePlain',
  'heartBroken',
];
/** Source CollectButton.extend / compact button and its six-state anchored menu. */
export function CollectButton({
  type,
  onChange,
  extended,
  color,
}: {
  type: CollectTypeValue;
  onChange: (value: CollectTypeValue) => void;
  extended?: boolean;
  color?: string;
}) {
  useThemeColors();
  const ref = useRef<View>(null),
    [anchor, setAnchor] = useState<MenuAnchor | null>(null);
  const dimensions = useWindowDimensions(),
    navigation = useContext(NavigationContext);
  useEffect(() => setAnchor(null), [dimensions.width, dimensions.height]);
  useEffect(
    () => navigation?.addListener('blur', () => setAnchor(null)),
    [navigation],
  );
  const foreground =
    color ?? (extended ? colors.onPrimary : colors.textSecondary);
  return (
    <>
      <Pressable
        ref={ref}
        collapsable={false}
        accessibilityLabel={collectLabels[type]}
        accessibilityRole="button"
        onPress={() =>
          anchor
            ? setAnchor(null)
            : ref.current?.measureInWindow((x, y, width, height) =>
                setAnchor({ x, y, width, height }),
              )
        }
        style={({ pressed }) => ({
          width: extended ? 120 : 48,
          height: extended ? 40 : 48,
          paddingLeft: extended ? 16 : 0,
          paddingRight: extended ? 24 : 0,
          maxWidth: '100%',
          borderRadius: 24,
          flexDirection: 'row',
          gap: 8,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: extended
            ? colors.primary
            : pressed
              ? foreground + '14'
              : 'transparent',
        })}
      >
        <AppIcon
          name={collectIcons[type]}
          size={extended ? 18 : 24}
          color={foreground}
        />
        {extended ? (
          <FlutterLabel variant="labelLarge" style={{ color: foreground }}>
            {collectLabels[type]}
          </FlutterLabel>
        ) : null}
      </Pressable>
      {anchor ? (
        <PageOverlay>
          <MaterialMenu
            anchor={anchor}
            width={144}
            screenPadding={0}
            onClose={() => setAnchor(null)}
            items={collectLabels.map((label, index) => ({
              label,
              selected: index === type,
              onPress: () => {
                if (index !== type) onChange(index as CollectTypeValue);
              },
            }))}
          />
        </PageOverlay>
      ) : null}
    </>
  );
}
