# Flutter NestedScrollView reference fixtures

The canonical reference is the installed Flutter application's Kernel Source
table (SHA256 `7461c2702d114f5b46a3fc3b237981957fef3ddc33f473320dcd0e4d73d08470`).
The extracted framework file hashes/offsets are recorded in
`.htyf-migration/evidence/flutter-reference/timeline98-framework-source.json`,
`timeline99-framework-source.json`, and `timeline99-semantics-source.json`.
Flutter excerpts retain their copyright and BSD license; see
`docs/licenses/flutter.txt`. Do not format or edit the guarded source bodies.

Run with the already isolated Dart 3.13.7 SDK, without Flutter dependencies or
mutating the original application:

```sh
node scripts/generate-nested-scroll-reference.mjs
node scripts/generate-scroll-simulation-reference.mjs
node scripts/generate-scroll-resize-reference.mjs
node scripts/generate-nested-activity-reference.mjs
node scripts/generate-nested-activity-reference.mjs --resize
```

Each generator checks extracted-body hashes before invoking Dart, and records
the SDK/fixture hashes in its provenance file. `KAZUMI_REFERENCE_DART` can point
to another installation of the same SDK version. Empty package maps, an
isolated cache and suppressed analytics keep execution inside the target.

| Fixtures | Actual Source code exercised | Scope |
| --- | --- | --- |
| `cases` / `results` | Coordinator drag/pointer distribution, position updates, bouncing/clamping boundaries, combined metrics and offset mapping | 216 scenarios / 2,160 sequential inputs; zero to two attached positions; floating/nonfloating outer header |
| `simulation-*` | Complete simulation implementations and normal-platform ballistic factories | 210 scenarios, multiple pixel ratios, friction/spring transition boundaries, under/in/over-range |
| `resize-*` | `RangeMaintainingScrollPhysics.adjustPositionForNewDimensions` | 3,240 finite-extent adjustments, moving/idle, old/new pixels, shrink/grow and overscroll; normal parent returns new pixels |
| `activity-*` | Coordinator factories, position settling, nested activity tick/range correction and dimension callbacks | 270 scenarios / 3,240 ticks |
| `activity-resize-*` | Same activities plus actual range-maintaining method and selective dimension callbacks | 270 scenarios / 810 dimension events / 3,240 ticks |

Probe adapters supply metrics, delegate ownership, and a deterministic controller
clock. The activity ticker methods use a mixin so subclass `applyMoveTo`
dispatch remains virtual. The dimension probe installs changed metrics, then
invokes outer and inner dimension callbacks in a declared order. This verifies
the numeric model and callback behavior, **not Flutter engine layout/ticker
scheduling**. Normal spring/friction settings match this app; custom springs,
fast deceleration and other apps' physics are outside this fixture's scope.

The UI bridge renderer test uses mocked shared values, gesture callbacks,
native refs and frames. It checks header/body routing, visible-day mapping,
native/controlled mode, semantic drag routing and loading inset. It cannot
establish native gesture arbitration, velocity estimation, pointer devices,
PageView lifecycle, text rasterization, accessibility focus or performance.
Those acceptance items remain open in the migration status.

Accessibility routing is source-audited in `gesture_detector.dart` and
`proxy_box.dart`: a semantic scroll sends a drag update of 80% of the
scrollable's height, bracketed by drag down/start/end with zero release
velocity. It does not use pointer-scroll distribution or a driven animation.
