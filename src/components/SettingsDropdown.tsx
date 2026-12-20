import { useActionMenuAnchor } from '@/hooks/useActionMenuAnchor';
import {
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SettingsItem } from '@/components/SettingsGroup';
import { FlutterText } from '@/components/FlutterText';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { MaterialMenu } from '@/components/MaterialMenu';
import { PageOverlay } from '@/components/PageOverlay';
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
  fallbackLabel = '',
  edgeStyle,
}: {
  title: string;
  description?: string;
  icon?: AppIconName;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
  fallbackLabel?: string;
  edgeStyle?: StyleProp<ViewStyle>;
}) {
  useThemeColors();
  const pane = useSettingsPane(),
    insets = useSafeAreaInsets();
  const dimensions = useWindowDimensions();
  const enabled = !disabled && options.length > 0;
  // Callers recreate option arrays on each render. Invalidate pending native
  // measurements only when the actual contents or geometry change.
  const layoutKey = JSON.stringify([
    enabled,
    value,
    fallbackLabel,
    options.map(option => [option.value, option.label]),
    dimensions.fontScale,
    insets.top,
    insets.right,
    insets.bottom,
    insets.left,
    pane?.bounds,
    pane?.embedded,
  ]);
  const { ref: label, anchor, toggle, close } = useActionMenuAnchor(layoutKey);
  const width = Math.max(
    144,
    ...options.map(
      option =>
        Math.ceil(
          measureFlutterTextWidth(
            option.label,
            14 * dimensions.fontScale,
            500,
            0.1 * dimensions.fontScale,
          ) ?? option.label.length * 14 * dimensions.fontScale,
        ) + 33,
    ),
  );
  const foreground = !enabled ? colors.text + '61' : colors.textSecondary;
  return (
    <>
      <SettingsItem
        title={title}
        description={description}
        icon={icon}
        detail
        disabled={!enabled}
        edgeStyle={edgeStyle}
        onPress={enabled ? toggle : undefined}
        valueGap={12}
        value={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View ref={label} collapsable={false}>
              <FlutterText
                variant="bodyMedium"
                intrinsic
                style={{ color: foreground }}
              >
                {options.find(option => option.value === value)?.label ??
                  fallbackLabel}
              </FlutterText>
            </View>
            <AppIcon name="arrowDropDown" size={24} color={foreground} />
          </View>
        }
      />
      {enabled && anchor ? (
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
            onClose={close}
            items={options.map(option => ({
              label: option.label,
              requestFocusOnHover: false,
              selected: value === option.value,
              onPress: () => onChange(option.value),
            }))}
          />
        </PageOverlay>
      ) : null}
    </>
  );
}
