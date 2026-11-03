# Text color142 reference

Reproduce inside the existing HTYF target:

```sh
python3 .htyf/make-text142-reference.py
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart test-support/source-text-color142/probe.dart test-support/source-text-color142/cases.json test-support/source-text-color142/results.json
python3 .htyf/make-text142-native.py
xcrun clang++ -std=c++17 -DNDEBUG -DSK_RELEASE -ffp-contract=off -I node_modules/@shopify/react-native-skia/cpp/skia .htyf/text142-color-bridge.cpp -o .htyf/tools/text142-color-bridge
node .htyf/verify-text142-native.cjs
node .htyf/verify-text142-paint.cjs
node_modules/.bin/jest --runInBand __tests__/source-text-color142.test.ts __tests__/source-text-color142-paint.test.ts __tests__/source-button141-ui.test.tsx
```

Official Flutter3.47.8 dart:ui TextStyle encodes `color.value`, whose toARGB32
rounds/clamps each channel to8bits. The matching version is recorded by the
original app build metadata; downloaded official Material bytes exactly match
the original Kernel source. The UI source files are downloaded from that exact
official tag, not extracted from the original Kernel. Four unchanged source
method blocks execute in Dart with explicit RGBA construction and unused-style
class adapters. All optional style arguments except color are null; this does
not test a full native TextStyle or unrelated flags/layout.

1045 cases cover256byte vectors,765half-byte boundaries/adjacent doubles,
7explicit/clamp vectors and17distinct Source controller transition colors.
Production rounds only at the paragraph paint entry; controller floats remain
unchanged. The pinned RNSkia typed-array color conversion block and actual
SkColorSetARGB header execute in a headless C++ tool. The prior direct Float32
path fails780of1043in-range vectors; these counterexamples are retained. The
corrected path matches all1045 Source ARGB values with exact-byte tolerance0.
Raw out-of-range native casts are skipped in the old path to avoid undefined
conversions; corrected Source clamping remains tested. RGBA/JSI extraction and
factory boundaries are explicit adapters, not actual native app execution.

240 real CanvasKit cases compose production paragraph construction, actual C++
color conversion and direct Source-encoded ARGB reference colors. Labels,
font scales1/1.5/2/3 and dpr1/2/3 retain the source font/layout. The declared
criteria are exact encoded bytes plus2/255raster channel tolerance. All240pass
with zero maximum pixel difference. Jest also executes real CanvasKit with an
explicit bridge adapter backed by the C++ evidence. The earlier141float-method
240case success and rejected96/240white-mask result remain historical scoped
proofs; neither established original/native text-color fidelity.

Native phone glyphs/JSI/font transfer/frame performance, full ThemeData/theme
ink ordering/physical shadows/gesture/focus, all original UI/crawler/URI/staged
network clocks/N1–N10 and the140shader's nine counterexamples remain open.
The142window menu could select Kazumi, but subsequent reads switched devices;
no successful app-content input or runtime-version/native acceptance resulted.
