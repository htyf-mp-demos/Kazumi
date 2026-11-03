# Catalog button foreground141 reference

From the existing HTYF target root:

```sh
python3 .htyf/make-button141-reference.py
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart test-support/source-button141/probe.dart test-support/source-button141/cases.json test-support/source-button141/results.json
node_modules/.bin/jest --runInBand __tests__/source-button141.test.ts __tests__/source-button141-ui.test.tsx __tests__/source-catalog139-ui.test.tsx
node .htyf/verify-text-paint141.cjs
```

22 cases execute six unchanged Flutter framework blocks extracted from the
original compiled app's Kernel source: implicit update/tween/curve methods,
Cubic, interpolation simulation and the actual ButtonStyleButton background
hold block. Fourteen cases compare the separate linear text/icon and curved
200ms elevation controllers; eight compare opaque-to-translucent background
hold, intervening builds and completion rebuild. Reduced-motion controller
behavior scales a new simulation to5%, not zero. Tokens and lifecycle, full
TextStyle/ThemeData projection, sRGB Color/tween and scheduling are explicit
adapters (see boundaries.json). This is not full Flutter engine/widget execution.

The production model matches every case. Actual React hooks/components test
independent retargets, ticker visibility, disposal, background cache versus
incidental child publications, native fallback text, original SVG outlines,
shared float paragraph color and installed/button replacement. Native frame,
font-provider transfer, JSI, real raster, focus, gesture and physical shadows
remain unaccepted; frame/Skia mocks explicitly identify that boundary.

The rejected opaque-white paragraph/SrcIn filter retained different Skia
color-dependent glyph antialiasing: only96/240cases met the predeclared2/255
channel tolerance. Its script, plan and result remain under .htyf-migration/evidence (scripts under .htyf).
Production now constructs colored paragraphs on the UI thread before raster,
retaining the resolved font/style/layout. Actual production-helper execution
through an explicit CanvasKit factory adapter matches direct colored paragraph
pixels in240/240cases at that same tolerance, with zero maximum difference.
This confirms this scoped construction/paint method, not Flutter-vs-RN native
font rendering or frame performance. UI-thread paragraph allocation/performance
requires phone acceptance. The other140shader's nine counterexamples remain.

Pinned-package follow-up: native JsiSkTextStyle/JsiSkColor converts the supplied
Float32Array to8bit SkColor. The CanvasKit factory adapter does not emulate that
native conversion. Native float preservation is therefore explicitly unproven;
see button-foreground141-native-color-audit.json. Foreground paint/shader paths
require comparison of color-dependent glyph AA before any adoption. No native
code was changed, and this is not an accepted parity exception.
