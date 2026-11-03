# Source range value-indicator vectors

`source.dart` retains the complete, unchanged rectangular value-indicator
painter class from the verified installed Flutter framework. `centers.dart`
wraps an unchanged contiguous discrete-thumb paint excerpt. Original/copy
SHA-256 values and extraction references are in `extraction.json`. Flutter's
BSD notice is retained; see [`flutter.txt`](../../docs/licenses/flutter.txt).

```sh
node scripts/generate-range-indicator-reference.mjs
```

The isolated Dart3.13.7 probe runs1500scenarios covering viewport edges,
oversized/fractional text metrics, text scaling, intermediate/zero phases,
parent origins, optional stroke-before-fill and discrete control widths down
to36points. It records actual Source preferred sizes, shifts, compound-path
commands, transforms, text positions and thumb centers.

The adapters supply measured-label dimensions, geometry and a vector-recording
Canvas. No actual Flutter font, UI engine, compositing, antialiasing or raster
is executed. Numeric comparisons round to1e-8logical points. Source's rectangle
width is scaled before the canvas is scaled; this apparent double scale is
preserved. Painted discrete thumb centers use a2point inset, while touch values
still use the unpadded track.

Renderer tests mock frame callbacks, native measurement, SDK rectangles,
Skia paths/paint and fonts. They cover parent-origin subtraction, scroll
following, missing measurements, stroke/fill order, top-lobe outline, fractional
system-font metrics and local capsule avoidance at3x density. They establish
no native layer order, JSI execution, font/raster or physical frame acceptance.

The target uses its existing Skia module with Float32 color channels. The local
RN color normalizer parses CSS RGB via `parseInt`, so it would truncate mixed
channels. Color math follows the official implementations of
[withOpacity](https://api.flutter.dev/flutter/dart-ui/Color/withOpacity.html),
[alphaBlend](https://api.flutter.dev/flutter/dart-ui/Color/alphaBlend.html) and
[Paint.color](https://api.flutter.dev/flutter/dart-ui/Paint/color.html), checked
2026-10-28. These current API sources are separate from the pinned kernel
painter reference; actual installed-engine color/raster comparison remains open.

Capsule avoidance is an explicit HTYF adaptation: only the intersecting lobe and
text move, using live logical rectangles; unrelated controls do not move. Both
native gesture/hover/focus/semantics and wide/large-text/Android acceptance remain
open. This fixture does not establish full Search or whole-app1:1parity.
