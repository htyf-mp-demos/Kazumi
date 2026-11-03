import { useThemeColors } from '@/theme/colors';
import { AppText as Text } from '@/components/AppText';
import { Pressable, ScrollView, StyleSheet } from 'react-native';
import { colors, radii, spacing } from '@/theme/colors';
type SegmentedTabsProps = {
  labels: readonly string[];
  selectedIndex: number;
  onChange: (index: number) => void;
  accessibilityLabel: string;
};
export function SegmentedTabs({
  labels,
  selectedIndex,
  onChange,
  accessibilityLabel,
}: SegmentedTabsProps) {
  useThemeColors();
  const styles = useStyles();
  return (
    <ScrollView
      horizontal
      style={styles.scroll}
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      contentContainerStyle={styles.content}
    >
      {labels.map((label, index) => {
        const selected = selectedIndex === index;
        return (
          <Pressable
            key={label}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={`${label}${selected ? '，已选择' : ''}`}
            onPress={() => onChange(index)}
            style={({ pressed }) => [
              styles.tab,
              selected && styles.tabSelected,
              pressed && styles.tabPressed,
            ]}
          >
            <Text style={[styles.label, selected && styles.labelSelected]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
const useStyles = () =>
  StyleSheet.create({
    scroll: {
      flexGrow: 0,
      flexShrink: 0,
    },
    content: {
      paddingHorizontal: spacing.md,
      paddingTop: spacing.xxs,
      paddingBottom: spacing.md,
      gap: spacing.xs,
    },
    tab: {
      minHeight: 44,
      minWidth: 64,
      paddingHorizontal: spacing.sm,
      borderRadius: radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    tabSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    tabPressed: {
      opacity: 0.72,
    },
    label: {
      color: colors.textSecondary,
      fontSize: 14,
      fontWeight: '600',
    },
    labelSelected: {
      color: colors.onPrimary,
      fontWeight: '700',
    },
  });
