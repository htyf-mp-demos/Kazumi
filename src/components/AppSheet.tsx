import { useThemeColors } from '@/theme/colors';
import { AppText as Text } from '@/components/AppText';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import {
  AccessibilityInfo,
  BackHandler,
  findNodeHandle,
  Pressable,
  useWindowDimensions,
} from 'react-native';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Text as NativeText } from 'react-native';
import { ScreenHeader } from '@/components/ScreenHeader';
import { colors } from '@/theme/colors';
/** 对应 Flutter AdaptiveBottomSheet。树内 portal，内容长时滚动到安全区上方，返回键关闭。 */
export function AppSheet({
  visible,
  title,
  children,
  onClose,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
} & PropsWithChildren) {
  useThemeColors();
  const ref = useRef<BottomSheetModal>(null);
  const presented = useRef(false);
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const heading = useRef<NativeText>(null);
  const insets = useSafeAreaInsets();
  const dimensions = useWindowDimensions();
  const [snapIndex, setSnapIndex] = useState(-1);
  const open = snapIndex >= 0;
  const height = Math.max(160, dimensions.height - insets.top - 16);
  useEffect(() => {
    if (visible) {
      presented.current = true;
      ref.current?.present();
    } else if (presented.current) {
      // bottom-sheet 5.2 的未挂载 modal 若先 dismiss，会停留在 DISMISSING，
      // 后续 present 的 portal 内容被忽略。初始隐藏时不要调用 dismiss。
      ref.current?.dismiss();
    }
  }, [visible]);
  useEffect(() => {
    if (!open) {
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      ref.current?.dismiss();
      return true;
    });
    return () => sub.remove();
  }, [open]);
  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        pressBehavior="close"
      />
    ),
    [],
  );
  return (
    <BottomSheetModal
      ref={ref}
      accessible={false}
      snapPoints={['60%', '88%']}
      maxDynamicContentSize={height}
      topInset={insets.top + 8}
      enableDynamicSizing={false}
      enablePanDownToClose
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      enableBlurKeyboardOnGesture
      android_keyboardInputMode="adjustResize"
      backdropComponent={backdrop}
      backgroundStyle={{
        backgroundColor: colors.background,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
      }}
      handleIndicatorStyle={{ backgroundColor: colors.textTertiary, width: 32 }}
      onChange={index => {
        setSnapIndex(index);
        if (index >= 0) {
          const node = findNodeHandle(heading.current);
          if (node) {
            AccessibilityInfo.setAccessibilityFocus(node);
          }
        }
      }}
      onDismiss={() => {
        presented.current = false;
        setSnapIndex(-1);
        if (visibleRef.current) {
          onClose();
        }
      }}
    >
      <ScreenHeader
        title={title}
        includeSafeArea={false}
        layoutRevision={snapIndex}
        titleRef={heading}
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="关闭面板"
            onPress={() => ref.current?.dismiss()}
            style={{
              minWidth: 44,
              minHeight: 44,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: 24, color: colors.textSecondary }}>×</Text>
          </Pressable>
        }
      />
      <BottomSheetScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 16,
          paddingBottom: insets.bottom + 32,
          gap: 16,
        }}
      >
        {children}
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}
