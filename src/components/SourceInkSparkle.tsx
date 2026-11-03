import { useSyncExternalStore } from 'react';
import { StyleSheet } from 'react-native';
import {
  Canvas,
  Fill,
  Shader,
  Skia,
  type SkRuntimeEffect,
} from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { SOURCE_INK_SPARKLE_SKSL } from './ink-sparkle-shader';
import {
  sourceInkSparkleUniforms,
  type SourceInkSparkle,
} from '@/utils/source-ink-sparkle';
import type { SourceInkRipple } from '@/utils/source-ink-ripple';
import { log } from '@/services/logger';
import { createSourceSparkleProgram } from '@/services/source-ink-sparkle-program';
type Ink = SourceInkSparkle | SourceInkRipple;
const cache = createSourceSparkleProgram<SkRuntimeEffect>(
  () => Skia.RuntimeEffect.Make(SOURCE_INK_SPARKLE_SKSL),
  error =>
    log(`InkSparkle RuntimeEffect 编译失败：${String(error)}`, 'warning'),
);
/** Start the shared asynchronous compile at the first Android ink constructor. */
export const initializeSourceInkSparkle = cache.initialize;
/** Android InkSparkle render; the enclosing Source Material clips this canvas.
 * Uniforms retain constructor color and center while resolution follows layout.
 * No iOS ripple fallback is used for a missing Android shader program. */
export function SourceInkSparklePaint({
  id,
  ink,
}: {
  id: number;
  ink: SharedValue<Ink[]>;
}) {
  const program = useSyncExternalStore(
    cache.subscribe,
    cache.getSnapshot,
    () => null,
  );
  const uniforms = useDerivedValue(() => {
    const s = ink.value.find(v => v.id === id);
    const u =
      s && 'mode' in s
        ? sourceInkSparkleUniforms(s)
        : [
            0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1,
            0, 1, 0, 1, 0,
          ];
    return {
      u_color: u.slice(0, 4),
      u_composite_1: u.slice(4, 8),
      u_center: u.slice(8, 10),
      u_max_radius: u[10],
      u_resolution_scale: u.slice(11, 13),
      u_noise_scale: u.slice(13, 15),
      u_noise_phase: u[15],
      u_circle1: u.slice(16, 18),
      u_circle2: u.slice(18, 20),
      u_circle3: u.slice(20, 22),
      u_rotation1: u.slice(22, 24),
      u_rotation2: u.slice(24, 26),
      u_rotation3: u.slice(26, 28),
    };
  });
  if (!program) return null;
  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      <Fill>
        <Shader source={program} uniforms={uniforms} />
      </Fill>
    </Canvas>
  );
}
