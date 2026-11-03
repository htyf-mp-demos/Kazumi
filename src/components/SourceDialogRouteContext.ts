import { createContext, useContext } from 'react';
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
