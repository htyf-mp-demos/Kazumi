# Flutter 2.4.4 loading indicator geometry

`frames.json` records samples from Kazumi `5c47e9a1` and its locked `material_new_shapes` 1.0.0 package. The archive SHA-256 is `e4bc375205e187e8fb232573387112dd8c0dd45b03af8aa2b3c79eb4b9e3e0dc`, matching the source lock.

The reference runs the package's original `Morph.asCubics`, `Morph.toPath`, `RoundedPolygon.calculateBounds` and `calculateMaxBounds` under Dart 3.13.7. A capture-only path adapter records float32 move/cubic points for the documented control-point bounds. The spring samples come from Flutter's Dart `SpringSimulation` with the source parameters. Each sample records the point count, the first and last 14 fitted coordinates, spring progress, and accumulated rotation. The adapter captures geometry for comparison before rasterization. [Flutter Path bounds reference](https://api.flutter.dev/flutter/dart-ui/Path/getBounds.html)

The runtime data in `src/content/loading-morphs.json` contains the two Dart cubic endpoints for each of the seven morphs and the common shape fit factor. Jest checks the runtime interpolation and placement against the intermediate samples, including overshoot and shape boundaries. For native acceptance, compare Flutter and HTYF at the same elapsed time and viewport.
