import { SOURCE_INK_SPARKLE_SKSL } from '@/components/ink-sparkle-shader';
it('compiles the production shader on actual CanvasKit and renders finite premultiplied pixels', async () => {
  const C = await require('canvaskit-wasm')({
      locateFile: (p: string) =>
        require('node:path').resolve('node_modules/canvaskit-wasm/bin', p),
    }),
    errors: string[] = [];
  const effect = C.RuntimeEffect.Make(SOURCE_INK_SPARKLE_SKSL, (e: string) =>
    errors.push(e),
  );
  expect(errors).toEqual([]);
  expect(effect).toBeTruthy();
  expect(effect.getUniformCount()).toBe(13);
  expect(effect.getUniformFloatCount()).toBe(28);
  const refs = require('../test-support/source-ink-sparkle140/results.json');
  const c = refs.find((r: any) => r.id === 'sparkle-0-full'),
    uniforms = c.snapshots.find((s: any) => s.value === 0.4).uniforms;
  const mem = C.Malloc(Float32Array, 108 * 48 * 4),
    surface = C.MakeRasterDirectSurface(
      {
        width: 108,
        height: 48,
        colorType: C.ColorType.RGBA_F32,
        alphaType: C.AlphaType.Premul,
        colorSpace: C.ColorSpace.SRGB,
      },
      mem,
      108 * 16,
    ),
    shader = effect.makeShader(new Float32Array(uniforms)),
    paint = new C.Paint();
  paint.setShader(shader);
  paint.setBlendMode(C.BlendMode.Src);
  surface.getCanvas().drawRect(C.LTRBRect(0, 0, 108, 48), paint);
  surface.flush();
  const data: Float32Array = mem.toTypedArray();
  expect([...data].every(Number.isFinite)).toBe(true);
  expect(data.some((v, i) => i % 4 === 3 && v > 0)).toBe(true);
  for (let i = 0; i < data.length; i += 4) {
    expect(Math.max(data[i], data[i + 1], data[i + 2])).toBeLessThanOrEqual(
      data[i + 3] + 1e-5,
    );
  }
  paint.delete();
  shader.delete();
  surface.delete();
  C.Free(mem);
  effect.delete();
});
