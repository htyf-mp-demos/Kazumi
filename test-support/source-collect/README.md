# Flutter Collect reference

Run `node scripts/generate-collect-reference.mjs` from the target root with
`TZ=Asia/Shanghai` (the recorded fixture timezone). The script invokes the
isolated Dart 3.13.7 SDK; it never runs TypeScript to create expected results.

`extraction.json` pins the canonical Source files and unchanged copied query,
type, complete poster metrics, and list/grid/layout expressions. `probe.dart`
supplies explicit DTO, linear text-scale, viewport and platform adapters.
1098 cases cover 576 query/sort combinations, 18 DateTime parses, 360 layouts,
and 144 poster metrics. Source DateTime(0) revealed the Dart VM's equivalent-year
timezone rule; `src/utils/source-collect-date.ts` adapts those SDK expressions.
Its SDK source hashes are recorded in `collect105-source-audit.json`. The Dart
license is retained at `docs/licenses/dart-sdk.txt`.

These are numerical/model references. They execute no Flutter widgets, fonts,
paint, Hive, network, native keyboard, PageView, gestures or accessibility.
They do not establish UI 1:1 acceptance. See the migration gaps and native105
evidence for the remaining work.
