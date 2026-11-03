# Original player HUD / seek / volume references

The cases in `cases.json` were declared before the main Source run: 30 HUD, 17 asynchronous seek and 9 track-paint cases. `probe.dart` executes the unchanged complete `PlayerSeekController` and `AsyncSerialQueue`, the unchanged duration formatter, and the original HUD state fields/init/update/getters. HUD `build` methods are omitted. The complete original `_HudSliderTrackShape` executes against a recording Canvas/Rect/RRect adapter; its preferred rect and actual clipped segment templates are recorded.

Explicit adapters replace media player identity/seek, pause/play/completion, logging, Flutter widget state, IconData, slider theme, Canvas and virtual timing. They expose their callbacks/recorded inputs; they do not invoke the actual native engine, render Flutter widgets or compare final pixels. `gesture.dart.txt` is retained source only and is **not executed** by the main probe. The original gesture inset/edge/re-entry mapping is inspected and tested through the target consumer, not claimed as a Dart gesture-arena execution.

The volume path was added after inspecting the original 80ms native debounce and integer-throttled display. `volume-cases.json` declares eight cases; `volume-probe.dart` executes exact original set/finish/update/external/invalidate/device-sync methods with the previous timer reference's Zone virtual timer adapter. Mobile native volume is a recording boundary. The first preparation used a timer-based microtask drain inside that Zone and exited without producing results; it is not accepted as an executed reference. The repair preserves case bytes and uses completed futures to drain microtasks. Preparation metadata was refreshed before the first complete eight-case output. The final record includes this repair limitation.

Run from the target root:

```sh
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart test-support/source-hud155/probe.dart test-support/source-hud155/cases.json .htyf/hud155-replay.json
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart test-support/source-hud155/volume-probe.dart test-support/source-hud155/volume-cases.json .htyf/hud155-volume-replay.json
```

Three additional cases execute the unchanged original `_restartPlayerTimer` against the Source one-second Timer.periodic constructor with a recording callback. Native/PiP/audio/history/brightness/episode/sync callback logic is explicitly replaced; only periodic timer cancellation/restart phase is proved. The target integration must not conflate this timer with the control-layer hide timer.

The 67 original scenarios prove only their stated scalar/async/recorded-paint boundaries. Full Flutter build/AnimatedSwitcher/layout/font/gesture arena/physical volume or brightness, native media acknowledgement, actual frame/raster/shadow/performance and full migration acceptance remain separate requirements.

The review corrected the geometry driver's RTL binding: the earlier driver supplied
LTR thumb coordinates even in its RTL case. `rtl-binding-before.json` declares the
same cases before rerunning them, and the prior probe/results/provenance remain in
`.htyf-migration/evidence/hud155-reference-before-rtl-binding/`. The exact
`Slider.paint` visual-position switch is extracted from the already pinned Flutter
kernel (`slider-visual-binding.dart.txt`); it now runs before the unchanged custom
track painter. Framework extraction provenance is in
`.htyf/vendor-reference/flutter-hud155/slider-provenance.json`. This does not execute
the complete Flutter Slider/widget tree or accept its raster/gesture delivery.

`native-seek/` separately executes twelve real iOS CoreMedia conversion cases.
The installed RCTPlayerOperations converts a Float target with
CMTimeMakeWithSeconds(..., preferredTimescale:1000); the observed positive values
truncate, so Math.round was incorrect for e.g.12.344/30.001/0.009. The adapter
compares the converted target in the same public Float precision returned by
RCTVideoUtils. Command submission fulfillment is never a seek acknowledgement;
command rejection fails the pending request. Bootstrap has a separate successful
completion flag and cannot treat Source seekTo's intentionally caught failure as
initialization success.

This is an explicit public-API adaptation, not proof of exact rational CMTime
identity. Distinct native times can collapse to the same Float, and position reads
are not atomic with pause/seek commands while playback runs. The media pause
completion, snapshot/command race, full native transport and frame/physical
behavior remain unaccepted. No progress tick or wall-clock timeout fabricates
completion. Initial source.startPosition is omitted on both targets; the adapter
owns the nonzero initial seek before exposing ready/controls/onLoad, avoiding an
untracked initial iOS callback being mistaken for a user seek.
