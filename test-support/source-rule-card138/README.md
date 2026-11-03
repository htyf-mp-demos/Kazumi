# RuleCard 138 reference

Reproduce from the HTYF target root:

```sh
python3 .htyf/make-rule-card138-reference.py
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart test-support/source-rule-card138/probe.dart test-support/source-rule-card138/cases.json test-support/source-rule-card138/results.json
npx jest --runInBand __tests__/source-rule-card138.test.ts __tests__/source-rule-card138-ui.test.tsx
```

Twenty cases execute unchanged Flutter framework methods extracted from the
original app's Kernel source: `didUpdateWidget`, `_constructTweens`,
`_createCurve`, `Cubic`, `ThreePointCubic`, `_InterpolationSimulation`.
`framework-blocks.json` preserves those exact byte sequences. The outer
decoration uses the emphasized curve; the identity badge uses the linear
AnimatedContainer default. Samples include interruption, reversal, equal
targets, theme changes, zero duration, duration-only changes and strict
completion after the duration. Source arithmetic uses elapsed seconds divided
by duration seconds, including the shared curve midpoint.

The widget/controller lifecycle, elapsed scheduling, tween color/radius
projection, decoration equality, Curve/Simulation bases are explicit adapters.
These are **not** actual BoxDecoration, dart:ui Color, native clock, Flutter
widget/layout or renderer executions. Channel interpolation and native RGBA
rounding remain a scoped sRGB adapter. Color documentation:
https://api.flutter.dev/flutter/dart-ui/Color/lerp.html

React renderer tests use an explicit manual-frame/native boundary. They check
the production hook's separate controllers, local/root ticker gating,
accessibility changes, installed badge, queued-frame disposal and immediate
inner clip/icon with retained handlers. They do not establish native JSI,
Material ink/focus, geometry, paint or whole-app 1:1 acceptance.
