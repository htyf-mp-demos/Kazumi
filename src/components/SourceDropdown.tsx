import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { PageOverlay } from '@/components/PageOverlay';
import { FlutterText as Text } from '@/components/FlutterText';
import { AppIcon } from '@/components/AppIcon';
import { colors, useThemeColors } from '@/theme/colors';
import { sourceDropdownLimits } from '@/utils/source-dropdown';
import { useReducedMotion } from '@/hooks/useReducedMotion';
type Choice = { value: string; label: string };
type Anchor = { x: number; y: number; width: number; height: number };

/** Source filled DropdownButtonFormField. Route placement/initial scroll uses
 * the actual framework limits, without a native popup or a native Modal. */
export function SourceDropdown({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Choice[];
  onChange: (value: string) => void;
}) {
  useThemeColors();
  const trigger = useRef<View>(null),
    [anchor, setAnchor] = useState<Anchor | null>(null);
  const chosen = options.find(option => option.value === value)?.label ?? value;
  return (
    <>
      <Pressable
        ref={trigger}
        collapsable={false}
        accessibilityRole="combobox"
        accessibilityLabel={label}
        accessibilityValue={{ text: chosen }}
        accessibilityState={{ expanded: anchor !== null }}
        onPress={() => {
          Keyboard.dismiss();
          trigger.current?.measureInWindow((x, y, width, height) =>
            setAnchor({ x, y, width, height }),
          );
        }}
        style={({ pressed }) => ({
          minHeight: 56,
          paddingHorizontal: 12,
          paddingTop: 8,
          paddingBottom: 8,
          backgroundColor: pressed ? colors.surfaceElevated : colors.surface,
          borderRadius: 16,
        })}
      >
        <Text variant="bodySmall" style={{ color: colors.textSecondary }}>
          {label}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text
            variant="bodyLarge"
            numberOfLines={1}
            style={{ flex: 1, color: colors.text }}
          >
            {chosen}
          </Text>
          <AppIcon name="arrowDropDownPlain" size={24} />
        </View>
      </Pressable>
      {anchor ? (
        <DropdownRoute
          anchor={anchor}
          options={options}
          value={value}
          label={label}
          onPick={onChange}
          onDismiss={() => {
            setAnchor(null);
            trigger.current?.focus();
          }}
        />
      ) : null}
    </>
  );
}
function DropdownRoute({
  anchor,
  options,
  value,
  label,
  onPick,
  onDismiss,
}: {
  anchor: Anchor;
  options: Choice[];
  value: string;
  label: string;
  onPick: (value: string) => void;
  onDismiss: () => void;
}) {
  const dimensions = useWindowDimensions(),
    reduced = useReducedMotion(),
    root = useRef<View>(null),
    list = useRef<ScrollView>(null);
  const [bounds, setBounds] = useState({
      x: 0,
      y: 0,
      width: dimensions.width,
      height: dimensions.height,
    }),
    progress = useRef(new Animated.Value(0)).current;
  const closing = useRef(false),
    finish = useRef(onDismiss);
  finish.current = onDismiss;
  const selected = Math.max(
    0,
    options.findIndex(option => option.value === value),
  );
  const limits = sourceDropdownLimits(
    anchor.y - bounds.y,
    anchor.height,
    bounds.height,
    options.length,
    selected,
  );
  const initialized = useRef(false),
    initialOffset = useRef(limits.scrollOffset);
  if (!initialized.current) initialOffset.current = limits.scrollOffset;
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    Animated.timing(progress, {
      toValue: 0,
      duration: reduced ? 0 : 300,
      easing: Easing.linear,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) finish.current();
    });
  };
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const motion = Animated.timing(progress, {
      toValue: 1,
      duration: reduced ? 0 : 300,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    motion.start();
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      closeRef.current();
      return true;
    });
    return () => {
      motion.stop();
      back.remove();
    };
  }, [progress, reduced]);
  return (
    <PageOverlay>
      <View
        ref={root}
        accessibilityViewIsModal
        accessibilityLabel={`${label}选项`}
        style={[StyleSheet.absoluteFill, { zIndex: 13000, elevation: 13000 }]}
        onLayout={() =>
          root.current?.measureInWindow((x, y, width, height) =>
            setBounds({ x, y, width, height }),
          )
        }
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityRole="button"
          accessibilityLabel="关闭菜单"
          onPress={close}
        />
        <Animated.View
          style={{
            position: 'absolute',
            left: Math.max(
              0,
              Math.min(bounds.width - anchor.width, anchor.x - bounds.x),
            ),
            top: limits.top,
            width: Math.min(anchor.width, bounds.width),
            height: limits.height,
            backgroundColor: colors.background,
            borderRadius: 2,
            elevation: 8,
            shadowColor: '#000000',
            shadowRadius: 8,
            shadowOpacity: 0.2,
            shadowOffset: { width: 0, height: 4 },
            opacity: progress.interpolate({
              inputRange: [0, 0.25, 1],
              outputRange: [0, 1, 1],
            }),
            overflow: 'hidden',
          }}
        >
          <ScrollView
            ref={list}
            onLayout={() => {
              if (initialized.current) return;
              initialized.current = true;
              list.current?.scrollTo({
                y: initialOffset.current,
                animated: false,
              });
            }}
            contentOffset={{ x: 0, y: initialOffset.current }}
            contentContainerStyle={{ paddingVertical: 8 }}
            keyboardShouldPersistTaps="handled"
          >
            {options.map(option => (
              <Pressable
                key={option.value}
                accessibilityRole="menuitem"
                accessibilityLabel={option.label}
                accessibilityState={{ selected: option.value === value }}
                onPress={() => {
                  if (!closing.current) {
                    onPick(option.value);
                    close();
                  }
                }}
                style={({ pressed }) => ({
                  height: 48,
                  overflow: 'hidden',
                  paddingHorizontal: 16,
                  justifyContent: 'center',
                  backgroundColor: pressed ? colors.text + '14' : 'transparent',
                })}
              >
                <Text
                  variant="bodyLarge"
                  numberOfLines={1}
                  style={{ color: colors.text }}
                >
                  {option.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </Animated.View>
      </View>
    </PageOverlay>
  );
}
