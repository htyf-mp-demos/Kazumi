import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef } from 'react';
import type { SharedValue } from 'react-native-reanimated';
export const SourceDialogRouteContext = createContext<{
  id: number;
  progress: SharedValue<number>;
  isCurrent: boolean;
  reversing: boolean;
  /** A child drag can interrupt and subsequently finish the forward clock. */
  completeForward?: () => void;
} | null>(null);
export const useSourceDialogRoute = () => useContext(SourceDialogRouteContext);

/** Each current interval owns its handlers. A covered route retires pending input
 * even if the same sheet later becomes current again. */
export function useSourceDialogOwnership() {
  const route = useSourceDialogRoute();
  const id = route?.id;
  const active = (route?.isCurrent ?? true) && !route?.reversing;
  const owner = useMemo(() => ({ active, id }), [active, id]);
  const current = useRef<typeof owner | null>(null);
  useLayoutEffect(() => {
    current.current = owner;
    return () => { current.current = null; };
  }, [owner]);
  return useCallback(() => owner.active && current.current === owner, [owner]);
}

export function useSourceDialogAction<Args extends unknown[]>(
  action: (...args: Args) => void,
) {
  const ownsAction = useSourceDialogOwnership();
  const current = useRef<typeof action | null>(null);
  useLayoutEffect(() => {
    current.current = action;
    return () => { current.current = null; };
  }, [action]);
  return useCallback((...args: Args) => {
    if (ownsAction()) current.current?.(...args);
  }, [ownsAction]);
}
