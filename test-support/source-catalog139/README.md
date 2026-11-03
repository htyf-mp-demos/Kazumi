# Catalog action 139

Run from the existing HTYF target root:

```sh
python3 .htyf/make-catalog139-reference.py
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart test-support/source-catalog139/probe.dart test-support/source-catalog139/cases.json test-support/source-catalog139/results.json
npx jest --runInBand __tests__/source-catalog139.test.ts __tests__/source-catalog139-ui.test.tsx __tests__/source-plugin-catalog-view.test.tsx
```

64 cases run unchanged original code: 32 Flutter tonal-button state resolutions,
12 `_CatalogRuleAction` constructor trees, 20 `InkRipple` scenarios producing
185 snapshots. Preserved blocks include the original action class, four tonal
style getters, InkRipple class/clip/radius helpers, Cubic, Interval and
_InterpolationSimulation, extracted from the original Source and its Kernel.

Widget constructors, controller lifecycle/scheduling, color, canvas, geometry
and animation bases are explicit adapters. They do not execute actual Flutter
widgets/layout, the complete AnimationController/Ticker/gesture/focus system,
dart:ui Color, native raster, Material shadow or Android InkSparkle. Disposed
snapshots preserve fields only to audit lifecycle; actual removed ink is no
longer painted. Host epochs are anchored explicitly in comparison tests.

The new renderer tests exercise the actual production action/hook and an
explicit JS renderer/worklet scheduling boundary: Source status/color/gap/
padding/minimums, existing custom20pt primary loader, press-out/confirm/cancel,
hover/focus,100ms keyboard adapter, transparent/opaque route ticking,
replacement/disposal and real catalog duplicate-install/store wiring. They do
not prove native geometry, recognizer timing/arena, keyboard/assistive dispatch,
global focus-highlight mode, SVG/JSI/raster or whole-app1:1 acceptance.

The138 follow-up audit incorrectly inferred a native ActivityIndicator from its
local alias. Read-only inspection proved it already imports
FlutterLoadingIndicator.139 preserves that custom morph renderer; no loader
replacement or new loading-shape parity is claimed.

Android InkSparkle shader, dynamic ink draw ordering across theme changes,
Material elevation/shadow transitions and animated icon/default-text styles
remain implementation/acceptance work. All original UI/crawler/platform scope
stays active.
