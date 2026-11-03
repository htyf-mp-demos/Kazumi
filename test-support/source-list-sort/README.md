# Dart List.sort reference

`node scripts/generate-list-sort-reference.mjs` runs the actual Dart3.13.7
`List.sort` on 55 deterministic scenarios, recording five consecutive sorts per
scenario (275 observed orders). Lengths straddle the insertion/dual-pivot
threshold, with equal keys, cycles, monotonic inputs and deterministic random
keys. `probe.dart` calls the SDK implementation rather than a test translation.

The standalone SDK distribution receipt is
`../source-api-contract/sdk-distribution.json`. `KAZUMI_REFERENCE_DART` may select
another path to the same SDK version. An isolated empty package map avoids
resolving the parent Flutter project. No source files, pubspecs or native
projects are modified. `provenance.json` records the SDK and sort source hash.

`src/utils/source-list-sort.ts` ports that SDK's algorithm under its BSD license
(`docs/licenses/dart-sdk.txt`). Timeline sorts full stored day lists before
filtering, preserving the observable equal-key permutations across sort changes.
This is data-order parity evidence; native scrolling, timing and card rendering
still require separate acceptance.

实际 Dart 排序结果用作独立参考，保留重复排序、同分重排和阈值场景；这些数据
测试不代表整个时间表或全应用已实现 1:1。
