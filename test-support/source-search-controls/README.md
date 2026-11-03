# Source search controls

The Dart parts copy unchanged methods from the Flutter framework embedded in
the verified Source simulator build. `extraction.json` identifies each source
file and copied-method hash. Framework extraction offsets and SHA-256 values
are recorded in `.htyf-migration/evidence/flutter-reference/search100-framework-source.json`.
The copied code retains the Flutter BSD-3-Clause notice; see
[`docs/licenses/flutter.txt`](../../docs/licenses/flutter.txt).

```sh
node scripts/generate-search-controls-reference.mjs
```

Generation uses the isolated Dart 3.13.7 SDK, an empty package map and a private
cache inside the target. It refuses changed copied-method hashes. The resulting
984 scenarios cover 168 dropdown placement/initial-offset cases, 810 LTR range
thumb-selection/discrete-rounding cases and six calendar selection sequences.
The React Native helpers are checked against those actual Dart results in
`__tests__/source-search-controls-reference.test.ts`.

`probe.dart` supplies explicit adapters: 48-point dropdown rows, Material list
padding of 8 points, 20-point thumbs, simple geometry, synchronous state updates
and no hardware feedback. These adapters establish the tested numerical/state
scope. They do not execute Flutter widgets, layout, gesture recognition,
animation controllers, focus, semantics or haptics. The six calendar cases
verify start/end selection only; they do not prove rendered calendar parity.

Separate renderer tests cover screen submission, retained input identity,
history/privacy, draft apply/cancel/reset, date entry and navigation callbacks.
Native keyboard, gestures, geometry, frame timing, accessibility, large text
and Android acceptance remain open. The separate101interaction probe now covers slider state/timer ordering and
its callback bridge; actual native arena/frame acceptance remains open. Tooltip
paint, dropdown route growth/row fades, date route/size motion and chip/expansion
paint remain implementation work, not device blockers. See
[`source-range-interaction`](../source-range-interaction/README.md).
