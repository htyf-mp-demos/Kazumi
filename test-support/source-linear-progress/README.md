# Installed Flutter determinate linear progress

Run `node scripts/generate-linear-progress-reference.mjs` from the target root.
The generator verifies the installed framework hash, copies its complete
`_LinearProgressIndicatorPainter.paint` method, and invokes isolated Dart3.13.7.
Expected output never executes TypeScript.

54 LTR cases cover six widths, negative/zero/over-range values, the first1% gap
ramp, near completion, track omission and track→stop→active paint order. Defaults
are the Source2024theme:4pt height/gap,2pt corners/stop radius. `probe.dart` supplies
explicit Color/Canvas/Rect/Size/BorderRadius/Curve adapters. Its placeholder
curves are not executed: indeterminate painting, RTL, engine RRect scaling,
raster, device fonts/frames and native style execution are outside this fixture.

The unchanged method/copy hashes and kernel offsets are recorded in
`provenance.json` and `account106-framework-source.json`. Flutter's BSD license
is retained in `docs/licenses/flutter.txt`. See the migration gaps for further
UI/default-control and native acceptance work.
