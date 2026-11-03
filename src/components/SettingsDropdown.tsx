import { useContext, useEffect, useRef, useState } from 'react';
import {
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import { SettingsItem } from '@/components/SettingsGroup';
import { FlutterText } from '@/components/FlutterText';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { MaterialMenu } from '@/components/MaterialMenu';
import { PageOverlay } from '@/components/PageOverlay';
import type { MenuAnchor } from '@/components/RuleCard';
import { measureFlutterTextWidth } from '@/services/flutter-font';
import { colors, useThemeColors } from '@/theme/colors';
import { useSettingsPane } from '@/navigation/SettingsPaneContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** The menu is anchored to the value label, as in SettingsDropdownTile. */
export function SettingsDropdown<T extends string | number>({
  title,
  description,
  icon,
  value,
  options,
  onChange,
  disabled,
  edgeStyle,
}: {
  title: string;
  description?: string;
  icon?: AppIconName;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
  edgeStyle?: StyleProp<ViewStyle>;
}) {
  useThemeColors();
  const pane = useSettingsPane(),
    insets = useSafeAreaInsets();
  const label = useRef<View>(null),
    [anchor, setAnchor] = useState<MenuAnchor | null>(null);
  const navigation = useContext(NavigationContext),
    dimensions = useWindowDimensions();
  useEffect(() => setAnchor(null), [dimensions.width, dimensions.height]);
  useEffect(
    () => navigation?.addListener('blur', () => setAnchor(null)),
    [navigation],
  );
  const toggle = () => {
    if (anchor) setAnchor(null);
    else
      label.current?.measureInWindow((x, y, width, height) =>
        setAnchor({ x, y, width, height }),
      );
  };
  const width = Math.max(
    144,
    ...options.map(
      option =>
        (measureFlutterTextWidth(
          option.label,
          14 * dimensions.fontScale,
          500,
        ) ?? option.label.length * 14 * dimensions.fontScale) + 32,
    ),
  );
  const foreground = disabled ? colors.text + '61' : colors.textSecondary;
  return (
    <>
      <SettingsItem
        title={title}
        description={description}
        icon={icon}
        detail
        disabled={disabled}
        edgeStyle={edgeStyle}
        onPress={toggle}
        valueGap={12}
        value={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View ref={label} collapsable={false}>
              <FlutterText
                variant="bodyMedium"
                intrinsic
                style={{ color: foreground }}
              >
                {options.find(option => option.value === value)?.label ?? ''}
              </FlutterText>
            </View>
            <AppIcon name="arrowDropDown" size={24} color={foreground} />
          </View>
        }
      />
      {anchor ? (
        <PageOverlay>
          <MaterialMenu
            screenPadding={0}
            viewportBounds={
              pane
                ? {
                    left: pane.bounds.x,
                    right: pane.bounds.x + pane.bounds.width,
                    top: pane.bounds.y + (pane.embedded ? 0 : insets.top),
                    bottom: pane.bounds.y + pane.bounds.height,
                  }
                : undefined
            }
            anchor={anchor}
            width={width}
            onClose={() => setAnchor(null)}
            items={options.map(option => ({
              label: option.label,
              selected: value === option.value,
              onPress: () => onChange(option.value),
            }))}
          />
        </PageOverlay>
      ) : null}
    </>
  );
}
