# Flutter indicator reference

`source.dart` wraps the unchanged `tabs.dart` elastic methods extracted from the
installed Source application's Kernel Source table. `extraction.json` records
the full source and excerpt hashes and points to the artifact extraction evidence.
The Flutter BSD license is retained in `docs/licenses/flutter.txt`.

Regenerate with `node scripts/generate-tab-motion-reference.mjs`. It executes
Dart3.13.7 with an empty package map and no Flutter/pub dependency resolution.
`KAZUMI_REFERENCE_DART` may select the same SDK version. The SDK distribution
receipt is `../source-api-contract/sdk-distribution.json`.

The 856 observations cover both directions, all weekday pairs, fractional and
completed transitions, drag positions, interrupted controller values and edge
overscroll. These are numeric edge comparisons, using minimal fixed-width Rect
and controller adapters; they do not execute the Flutter engine or validate
native frame timing, label colors, page warping, touch handling or ink effects.

源码方法保持原样，由独立 Dart 进程产生参考结果。JS 对照通过只证明指示器
边界公式一致，不能代替模拟器的动画与手势验收。

## Page warp and label progression (1.1.97)

`node scripts/generate-tab-pager-reference.mjs` executes the unchanged installed
Flutter `_warpToCurrentIndex`, adjacent/nonadjacent warp, `_indexChangeProgress`
and drag-progress methods in `pager-source.dart` and `label-source.dart`.
`extraction97.json` records excerpt hashes; regeneration rejects changed excerpts.

The 252 page traces cover every weekday pair, zero/300ms durations, fractional
starting positions and an already-reached destination. PageController futures
complete immediately in the adapter, so these traces prove child order,
jump/animate targets and restoration, rather than concurrent future scheduling.

The label scenarios produce 8,988 weights and corresponding opaque sRGB colors
for light/dark green and a third palette. Progress weights execute the actual
Source methods; color channels use an adapter based on Flutter's documented
[Color.lerp](https://api.flutter.dev/flutter/dart-ui/Color/lerp.html) and
[toARGB32](https://api.flutter.dev/flutter/dart-ui/Color/toARGB32.html).
The adapter does not execute engine Color or establish native glyph raster parity.

Renderer tests separately check physical one-page movement, cancellation tokens,
color progression/theme changes, stationary releases without a momentum event,
and stable component identities/content freezing while pages are swapped. Native
touch interruption, performance and exact frames still await simulator acceptance.

`cubic-source.dart` also retains the installed Flutter Cubic evaluator and
transform methods. Another 1,003 values test its actual ease control points,
binary-search stopping rule and endpoint clamps. Both logical controller and
physical page animations use this evaluator. These values still do not establish
equality of the native frame clocks or gesture physics.

## Scrollable strip (1.1.98)

`node scripts/generate-tab-strip-reference.mjs` executes unchanged installed
Flutter TabBar initial/center/drag-follow/animate methods from `strip-source.dart`.
The 770 traces cover fixed tab geometries, both logical directions, first/last
limits, fractional drag offsets and non-scrollable/zero-width cases. An explicit
recording ScrollController adapter separates algorithm traces from native input.
Excerpt hashes are retained in `extraction98.json`; regeneration rejects changes.

Renderer tests check immediate initial positioning, clamped 300ms Source easing,
page-drag following, independent strip dragging, retained normal-range pixels,
mode changes and the Source distinction between strip duration and reduced page
motion. Overscroll/active-resize/ballistic physics and native frame/touch acceptance
remain open. See `timeline98-nested-source-audit.json` for the separately audited,
still-unimplemented shared outer-header/attached-inner coordinator.

Existing Source93/target95 screenshots independently exposed a 2px weekday glyph
shift under the declared white-mask protocol. Source labelLarge defaults and the
TabBar indicator-weight bottom padding explain the implemented count-style and
alignment fixes. This is predecessor evidence, not a new candidate98 screenshot
or a zero-difference glyph/raster pass.
