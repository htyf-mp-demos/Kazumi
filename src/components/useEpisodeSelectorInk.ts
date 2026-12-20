import { useEffect, useRef } from 'react';
import type { GestureResponderEvent, LayoutChangeEvent } from 'react-native';
import { useSourceInkRipple } from './SourceInkRipple';

export function useEpisodeSelectorInk(color: string) {
  const ink = useSourceInkRipple();
  const pendingCancel = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearPendingCancel = () => {
    if (pendingCancel.current !== null) clearTimeout(pendingCancel.current);
    pendingCancel.current = null;
  };
  useEffect(() => clearPendingCancel, []);
  const size = useRef<[number, number]>([0, 0]);
  const cancel = () => {
    clearPendingCancel();
    ink.cancel();
  };
  return {
    layer: ink.layer,
    confirm() {
      clearPendingCancel();
      ink.confirm();
    },
    handlers: {
      onLayout({ nativeEvent: { layout } }: LayoutChangeEvent) {
        size.current = [layout.width, layout.height];
        ink.resize(size.current);
      },
      onPressIn({ nativeEvent }: GestureResponderEvent) {
        clearPendingCancel();
        ink.begin([nativeEvent.locationX, nativeEvent.locationY], size.current, color);
      },
      onPressOut() {
        // Pressability dispatches onPressOut before a successful onPress.
        clearPendingCancel();
        pendingCancel.current = setTimeout(cancel, 0);
      },
      onTouchCancel: cancel,
    },
  };
}
