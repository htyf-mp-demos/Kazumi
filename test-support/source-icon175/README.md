# Source standard IconButton reference

`probe.dart` executes the unchanged `_IconButtonDefaultsM3` class and complete
`_RenderInputPadding` class extracted from the original compiled Flutter app's
embedded framework sources. 96 declared cases cover three palettes and all
disabled/selected/pressed/hovered/focused combinations, with 12 hit positions per
case (1152 point results). The state getter and center redirection are Source
code, rather than a second implementation used as an expected result.

ThemeData, 8bit Color, state properties and basic child/render/matrix behavior
are explicit ports. Geometry uses the source40pt minimum and mobile48pt padded
tap area with standard density; it does not run a full Flutter widget or native
layout/hit-testing pipeline. Native pointer/focus mode/tooltip/feedback, dynamic
ThemeData/Color interpolation, native glyph/ink/shadow pixels and Android remain
acceptance work. Existing shader counterexamples are unchanged.

The actual search icon component's React regression failed on the prior174
implementation and passes with the new Material/ink owner. It covers separate
48/40 geometry, padding-center versus inner positions, cancellation, pointer
confirmation, focus activation and hover/focus lifecycles. Ink/motion/highlight
hooks are explicit controlled ports in that test. Older search session/date/
filter tests preserve their assertions and use an icon-paint boundary; they do
not establish native ink acceptance. The shared ink/motion algorithms retain
their existing independent reference tests.

Reproduce from the target (Node24.18.0 and the pinned local Dart):

```sh
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart test-support/source-icon175/probe.dart test-support/source-icon175/cases.json test-support/source-icon175/source-results.json
node node_modules/jest/bin/jest.js --runInBand __tests__/source-icon175.test.ts __tests__/search175-icon.test.tsx
```

Two initial Jest setup failures (worklet ESM setup and a hoisted mock palette)
are retained separately. They are not application counterexamples. The later
four genuine pre-fix failures and the current passing output are both retained.
The test preimage reconstruction is documented honestly in the175before audit:
three old test files were outside the prior scoped hash map, and their added
three-line mock was reversed after editing; the fourth independently matches
the known174hash. These are not falsely labelled pre-edit captures.
