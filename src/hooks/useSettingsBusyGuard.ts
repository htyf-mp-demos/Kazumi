import { useEffect, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';

/** Source PopScope(canPop: !busy). Ref closes the same-tick duplicate/back
 * window; only the focused route owns the Android hardware Back handler. */
export function useSettingsBusyGuard() {
  const nav = useNavigation(),
    focused = useIsFocused();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false),
    live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  useEffect(() => {
    const off = nav.addListener('beforeRemove', event => {
      if (busyRef.current) event.preventDefault();
    });
    const back = focused
      ? BackHandler.addEventListener('hardwareBackPress', () => busyRef.current)
      : null;
    return () => {
      off();
      back?.remove();
    };
  }, [nav, focused]);
  return {
    busy,
    busyRef,
    live,
    begin() {
      if (busyRef.current) return false;
      busyRef.current = true;
      setBusy(true);
      return true;
    },
    finish() {
      busyRef.current = false;
      if (live.current) setBusy(false);
    },
    goBack() {
      if (!busyRef.current) nav.goBack();
    },
  };
}
