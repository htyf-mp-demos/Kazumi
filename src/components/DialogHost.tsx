import { useThemeColors } from '@/theme/colors';
import { AppText as Text } from '@/components/AppText';
import { useEffect } from 'react';
import {
  BackHandler,
  Pressable,
  StyleSheet,
  View,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { colors } from '@/theme/colors';
type Button = {
  text?: string;
  onPress?: () => void;
  style?: 'cancel' | 'destructive' | 'default';
};
type Dialog = {
  title: string;
  message?: string;
  buttons: Button[];
};
const useDialog = create<{
  queue: Dialog[];
}>(() => ({ queue: [] }));
/** Alert 兼容接口，但对话框只存在于小程序 React 树内；串行展示避免覆盖确认。 */
export const dialogs = {
  alert(
    title: string,
    message?: string,
    buttons: Button[] = [{ text: '确定' }],
  ) {
    useDialog.setState(s => ({
      queue: [...s.queue, { title, message, buttons }],
    }));
  },
  confirm(title: string, message: string): Promise<boolean> {
    return new Promise(resolve =>
      dialogs.alert(title, message, [
        { text: '取消', style: 'cancel', onPress: () => resolve(false) },
        { text: '确定', style: 'destructive', onPress: () => resolve(true) },
      ]),
    );
  },
};
/** 全局树内对话框。返回键等同取消，遮罩不误触底层页面。 */
export function DialogHost() {
  useThemeColors();
  const dialog = useDialog(s => s.queue[0]);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const dismiss = (button?: Button) => {
    useDialog.setState(s => ({ queue: s.queue.slice(1) }));
    button?.onPress?.();
  };
  useEffect(() => {
    if (!dialog) {
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      dismiss(dialog.buttons.find(b => b.style === 'cancel'));
      return true;
    });
    return () => sub.remove();
  }, [dialog]);
  if (!dialog) {
    return null;
  }
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: colors.scrim,
          zIndex: 10000,
          elevation: 10000,
          justifyContent: 'center',
          padding: 24,
          paddingTop: insets.top + 24,
          paddingBottom: insets.bottom + 24,
        },
      ]}
      accessibilityViewIsModal
    >
      <View
        style={{
          backgroundColor: colors.surface,
          borderRadius: 20,
          padding: 24,
          gap: 16,
          width: '100%',
          maxWidth: 520,
          alignSelf: 'center',
          maxHeight: Math.max(160, height - insets.top - insets.bottom - 48),
        }}
      >
        <Text
          accessibilityRole="header"
          style={{ color: colors.text, fontSize: 20, fontWeight: '700' }}
        >
          {dialog.title}
        </Text>
        {dialog.message ? (
          <ScrollView
            style={{ flexShrink: 1 }}
            contentContainerStyle={{ paddingVertical: 2 }}
          >
            <Text
              selectable
              style={{
                color: colors.textSecondary,
                fontSize: 15,
                lineHeight: 23,
              }}
            >
              {dialog.message}
            </Text>
          </ScrollView>
        ) : null}
        <View style={{ gap: 8 }}>
          {dialog.buttons.map((button, i) => (
            <Pressable
              key={i}
              accessibilityRole="button"
              onPress={() => dismiss(button)}
              style={{
                minHeight: 44,
                padding: 12,
                borderRadius: 12,
                backgroundColor: colors.surfaceMuted,
              }}
            >
              <Text
                style={{
                  color:
                    button.style === 'destructive'
                      ? colors.danger
                      : colors.primary,
                  fontWeight: '600',
                  textAlign: 'center',
                }}
              >
                {button.text ?? '确定'}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}
