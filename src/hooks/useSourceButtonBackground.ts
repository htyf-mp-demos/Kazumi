import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
} from 'react';
import {
  runOnJS,
  runOnUI,
  useFrameCallback,
  useSharedValue,
} from 'react-native-reanimated';
import { useReducedMotion } from './useReducedMotion';
import {
  sourceButtonBackgroundBuild,
  type SourceButtonBackground,
} from '@/utils/source-button-background';
import {
  sourceInkClock,
  animateSourceInkClock,
  tickSourceInkClock,
} from '@/utils/source-ink-ripple';
/** Source stateful build cache and200ms background hold. Only committed React
 * renders advance history; hidden routes mute the completion ticker. */
export function useSourceButtonBackground(
  elevation: number,
  background: string,
  enabled: boolean,
  buildInputs: readonly unknown[],
) {
  const previous = useRef<{
      state: SourceButtonBackground;
      inputs: readonly unknown[];
      generation: number;
    }>({
      state: { elevation: null, background: null },
      inputs: [],
      generation: -1,
    }),
    [generation, rebuild] = useReducer((n: number) => n + 1, 0),
    mounted = useRef(true);
  const reduced = useReducedMotion(),
    clock = useSharedValue(sourceInkClock()),
    live = useSharedValue(true),
    visible = useSharedValue(enabled);
  // Ink-child and accessibility/ticker publication can rerender this React
  // owner without a Source ButtonStyleButton build. Only mapped widget/state/
  // theme inputs and controller completion advance its stored build targets.
  const shouldBuild =
    previous.current.generation !== generation ||
    previous.current.inputs.length !== buildInputs.length ||
    buildInputs.some((v, i) => !Object.is(v, previous.current.inputs[i]));
  const result = shouldBuild
    ? sourceButtonBackgroundBuild(previous.current.state, elevation, background)
    : {
        state: previous.current.state,
        color: previous.current.state.background ?? background,
        defer: false,
      };
  const complete = useCallback(() => {
    if (mounted.current) rebuild();
  }, []);
  useLayoutEffect(() => {
    previous.current = { state: result.state, inputs: buildInputs, generation };
    visible.value = enabled;
    if (result.defer)
      runOnUI((reduce: boolean) => {
        'worklet';
        clock.value = animateSourceInkClock(
          sourceInkClock(),
          1,
          200,
          true,
          reduce,
        );
      })(reduced);
  });
  useEffect(() => {
    mounted.current = true;
    live.value = true;
    return () => {
      mounted.current = false;
      live.value = false;
    };
  }, [live]);
  useFrameCallback(frame => {
    'worklet';
    if (!live.value || !clock.value.running) return;
    const next = tickSourceInkClock(
      clock.value,
      frame.timestamp,
      visible.value,
    );
    const finished = clock.value.running && !next.running;
    clock.value = next;
    if (finished) runOnJS(complete)();
  });
  return result.color;
}
