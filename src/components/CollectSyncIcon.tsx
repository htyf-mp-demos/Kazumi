import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Motion, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { FlutterLoadingIndicator } from '@/components/FlutterLoadingIndicator';
import { StateIconBadge } from '@/components/StateIconBadge';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useThemeColors } from '@/theme/colors';
type State = { running: boolean; finished: boolean; failed: boolean };
type Entry = State & {
  id: number;
  key: string;
  initial: boolean;
  outgoing: boolean;
  duration: number;
};
const keyFor = (state: State) =>
  state.running ? 'syncing' : `${state.finished}:${state.failed}`;
/** Source CollectSyncDialog AnimatedSwitcher: equal64point children crossfade
 * for200ms (zero with disabled animations). Interrupted outgoing children keep
 * their own progress and remain mounted until their reverse completes. Each
 * entry captures its creation duration, as the Source AnimationController does. */
export function CollectSyncIcon({ running, finished, failed }: State) {
  const state = useMemo(
    () => ({ running, finished, failed }),
    [running, finished, failed],
  );
  const reduced = useReducedMotion();
  const next = useRef(0),
    key = keyFor(state);
  const [entries, setEntries] = useState<Entry[]>(() => [
    {
      ...state,
      id: ++next.current,
      key,
      initial: true,
      outgoing: false,
      duration: reduced ? 0 : 200,
    },
  ]);
  useLayoutEffect(() => {
    setEntries(old => {
      const current = old.find(e => !e.outgoing);
      if (current?.key === key) return old;
      return [
        ...old.map(e => ({ ...e, outgoing: true })),
        {
          ...state,
          id: ++next.current,
          key,
          initial: false,
          outgoing: false,
          duration: reduced ? 0 : 200,
        },
      ];
    });
  }, [key, state, reduced]);
  return (
    <View testID="collect-sync-icon-switcher" style={{ width: 64, height: 64 }}>
      {entries.map(e => (
        <SyncIconEntry
          key={e.id}
          entry={e.outgoing ? e : { ...e, ...state }}
          onExited={() =>
            setEntries(old => old.filter(item => item.id !== e.id))
          }
        />
      ))}
    </View>
  );
}
function SyncIconEntry({
  entry: e,
  onExited,
}: {
  entry: Entry;
  onExited: () => void;
}) {
  const palette = useThemeColors(),
    progress = useSharedValue(e.initial ? 1 : 0);
  const done = useRef(onExited);
  done.current = onExited;
  const finish = () => done.current();
  useLayoutEffect(() => {
    const target = e.outgoing ? 0 : 1;
    progress.value = withTiming(
      target,
      {
        duration: e.duration * Math.abs(target - progress.value),
        easing: Easing.linear,
        reduceMotion: ReduceMotion.Never,
      },
      completed => {
        if (completed && !target) runOnJS(finish)();
      },
    );
    return () => cancelAnimation(progress);
  }, [e.outgoing, e.duration, progress]);
  const fade = useAnimatedStyle(() => ({ opacity: progress.value }));
  return (
    <Motion.View
      testID={`collect-sync-icon-${e.id}`}
      style={[StyleSheet.absoluteFill, fade]}
    >
      {e.running ? (
        <FlutterLoadingIndicator
          size={64}
          color={palette.primary}
          accessibilityLabel="正在同步收藏"
        />
      ) : (
        <StateIconBadge
          icon={
            e.failed
              ? 'syncProblemRounded'
              : e.finished
                ? 'doneAllRounded'
                : 'sync'
          }
          size={64}
          iconSize={32}
          background={e.failed ? palette.errorContainer : palette.primarySoft}
          foreground={
            e.failed ? palette.onErrorContainer : palette.onPrimaryContainer
          }
        />
      )}
    </Motion.View>
  );
}
