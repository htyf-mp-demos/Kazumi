import { useEffect, useSyncExternalStore } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import {
  Easing,
  ReduceMotion,
  cancelAnimation,
  runOnJS,
  runOnUI,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  sourceDialogRoutes,
  type SourceDialogEntry,
} from '@/services/source-dialog-routes';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { SourceDialogRouteContext } from '@/components/SourceDialogRouteContext';
export function SourceDialogRouteSurface({
  entry,
  isCurrent,
}: {
  entry: SourceDialogEntry;
  isCurrent: boolean;
}) {
  const progress = useSharedValue(0),
    reduced = useReducedMotion();
  useEffect(() => {
    if (entry.phase === 'completed') return;
    if (entry.phase === 'reverse' && entry.animationStyle?.nativeExit) return;
    const complete = () =>
      sourceDialogRoutes.complete(entry.id, entry.revision);
    const milliseconds = entry.animationStyle
      ? entry.phase === 'reverse'
        ? entry.animationStyle.reverseMs
        : entry.animationStyle.forwardMs
      : 150;
    const reducedFactor = entry.animationStyle?.zeroWhenReduced ? 0 : 0.05;
    runOnUI((target: number, reduce: boolean) => {
      'worklet';
      cancelAnimation(progress);
      const duration =
        Math.round(milliseconds * 1000 * Math.abs(target - progress.value)) /
        1000;
      progress.value = withTiming(
        target,
        {
          duration: duration * (reduce ? reducedFactor : 1),
          easing: Easing.linear,
          reduceMotion: ReduceMotion.Never,
        },
        done => {
          if (done) runOnJS(complete)();
        },
      );
    })(entry.phase === 'reverse' ? 0 : 1, reduced);
    return () => cancelAnimation(progress);
  }, [
    entry.id,
    entry.phase,
    entry.revision,
    entry.animationStyle,
    progress,
    reduced,
  ]);
  return (
    <SourceDialogRouteContext.Provider
      value={{
        id: entry.id,
        progress,
        isCurrent,
        reversing: entry.phase === 'reverse',
        completeForward: () => {
          if (entry.phase === 'forward')
            sourceDialogRoutes.complete(entry.id, entry.revision);
        },
      }}
    >
      <View
        testID={`source-dialog-route-${entry.id}`}
        accessibilityViewIsModal={isCurrent}
        pointerEvents={
          isCurrent && entry.phase !== 'reverse' && !entry.retiringTo
            ? 'auto'
            : 'none'
        }
        accessibilityElementsHidden={!isCurrent}
        importantForAccessibility={isCurrent ? 'auto' : 'no-hide-descendants'}
        style={[StyleSheet.absoluteFill, { zIndex: 9000 }]}
      >
        {entry.content}
      </View>
    </SourceDialogRouteContext.Provider>
  );
}
/** Mounted beside the root navigator. The store retains each route subtree
 * through reverse completion, including its import/share async state. */
export function SourceDialogRouteHost() {
  const entries = useSyncExternalStore(
    sourceDialogRoutes.subscribe,
    sourceDialogRoutes.getSnapshot,
  );
  const current = sourceDialogRoutes.current?.id;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () =>
      sourceDialogRoutes.back(),
    );
    return () => sub.remove();
  }, [current]);
  return (
    <>
      {entries.map(entry => (
        <SourceDialogRouteSurface
          key={entry.id}
          entry={entry}
          isCurrent={entry.id === current}
        />
      ))}
    </>
  );
}
