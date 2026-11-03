import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Source MediaQuery.accessibleNavigation的移动端读屏边界；订阅随组件释放。 */
export function useAccessibleNavigation() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isScreenReaderEnabled().then(value => {
      if (live) setEnabled(value);
    });
    const sub = AccessibilityInfo.addEventListener(
      'screenReaderChanged',
      setEnabled,
    );
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return enabled;
}
