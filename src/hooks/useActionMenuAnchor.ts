import { useCallback, useContext, useLayoutEffect, useRef, useState } from 'react';
import { AppState, useWindowDimensions, type View } from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import type { MenuAnchor } from '@/components/RuleCard';

/** Native measurements can arrive after navigation, rotation or a newer tap. */
export function useActionMenuAnchor(layoutKey?: string) {
  const ref = useRef<View>(null);
  const revision = useRef(0);
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null);
  const { width, height, fontScale } = useWindowDimensions();
  const navigation = useContext(NavigationContext);
  const close = useCallback(() => {
    revision.current++;
    setAnchor(null);
  }, []);
  useLayoutEffect(() => {
    const counter = revision;
    close();
    const off = navigation?.addListener('blur', close);
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') close();
    });
    return () => {
      counter.current++;
      subscription.remove();
      off?.();
    };
  }, [width, height, fontScale, navigation, close, layoutKey]);
  const toggle = () => {
    if (anchor) return close();
    const request = ++revision.current;
    ref.current?.measureInWindow((x, y, w, h) => {
      if (
        request !== revision.current ||
        !(w > 0 && h > 0) ||
        !Number.isFinite(x) ||
        !Number.isFinite(y)
      )
        return;
      setAnchor({ x, y, width: w, height: h });
    });
  };
  return { ref, anchor, toggle, close };
}
