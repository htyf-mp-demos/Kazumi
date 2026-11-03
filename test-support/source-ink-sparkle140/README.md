# InkSparkle 140

Reproduce from the HTYF target root:

```sh
python3 .htyf/make-sparkle140-reference.py
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart test-support/source-ink-sparkle140/probe.dart test-support/source-ink-sparkle140/cases.json test-support/source-ink-sparkle140/results.json
python3 .htyf/make-ink-sparkle140-shader.py
node .htyf/prepare-sparkle140-render.mjs
xcrun swift -module-cache-path .htyf/tools/swift140-module-cache .htyf/render-sparkle140-metal.swift .htyf/vendor-reference/flutter-ink-sparkle140/ink-sparkle-source.metal .htyf/sparkle140-render-cases.json .htyf/sparkle140-metal
node .htyf/render-sparkle140-skia.cjs
npx jest --runInBand __tests__/source-ink-sparkle140.test.ts __tests__/source-ink-sparkle140-ui.test.tsx __tests__/source-ink-sparkle140-shader.test.ts
```

Twenty cases /190 snapshots execute unchanged Source InkSparkle,
TweenSequence/TweenSequenceItem/_Interval, Cubic, _InterpolationSimulation and
clip/radius helpers. Cases cover617ms lifetime, inherited no-op confirm/cancel,
captured color/center/radius, live resolution/noise size, fixed seed, reduced
animation, delayed shader readiness and disposal. Sparkle alpha weights total90;
base alpha weights total100. Controller/ticker scheduling, tween/Vector2/color,
geometry/canvas and FragmentProgram/Shader are explicit adapters. These are not
actual Flutter layout, full controller/gesture/focus, engine Color or native
render executions.

The original4960-byte compiled shader contains3982 bytes of original Metal
source at offset80. Its arithmetic is mechanically converted to SkSL by
specializing the original mod template and adapting entrypoint/uniform syntax.
Existing CanvasKit0.41.0 compiles13uniforms/28float slots. The Swift helper is an
offscreen verification tool, never an HTYF native source or bundled module.
Original fragment math executes on a local Metal GPU with explicit fullscreen
triangle/float32 target/non-fast-math adapters; target math executes on an actual
CanvasKit software float32 surface. Both use identical Source-derived float32
uniforms and logical coordinates at1x/2x/3x. No screen/window/app UI is read.

**Pixel equivalence is not established.** Of27 predeclared comparisons,18 meet
the absolute2/255channel tolerance and9do not. All outputs are finite;25,216pixels
exceed tolerance across the failing cases. Both passing and failing PNGs/raw
buffers/statistics are preserved. Specializing the original mod helper produces
the same output as the initial builtin-mod translation, so it does not explain
the differences. Vertex-coordinate/backend arithmetic and actual Android/RN
shader execution remain investigation/acceptance work. The tolerance was not
relaxed and the failing cases were not removed. This benchmark is not a native
Android/iOS/Flutter/RN UI acceptance result.

32new regressions include20Source-method cases,6scoped timing/factory cases,
five actual Android action/hook renderer cases with an explicit native Skia/JSI
boundary, and one real CanvasKit compile/finite-premultiplied-render test. Shared
factory compilation, delayed program, failure-with-no-substitute, cancel,
resize/theme, platform split, route ticker and disposal are checked. Every
original UI/crawler/service/platform requirement stays active.
