# Source range-slider interaction

`source.dart` copies six unchanged methods from the Flutter framework embedded
in the verified Source simulator build: discretization, range discretization,
interaction start, drag update, interaction end and default thumb selection.
`extraction.json` records original/copied SHA-256 values. Flutter's BSD notice
is retained; see [`flutter.txt`](../../docs/licenses/flutter.txt).

```sh
node scripts/generate-range-interaction-reference.mjs
```

The isolated Dart3.13.7 probe generates1296scenarios/9360steps. It covers
separate500ms label and immediate overlay reversal, long holds, repeated
end/cancel, fast retargeting, ambiguous overlapping thumbs, deferred directional
selection without a new timer, stale or synchronous controlled rebuilds,
external values, disposal and reduced-motion controller timing. The TypeScript
model is compared with these actual Source method results.

The adapters are explicit: coordinates already contain a normalized value;
focus becomes a recorded callback; a deterministic clock replaces Timer;
linear0..1 controllers expose nominal continuous time using the installed
AnimationController remaining-fraction duration and5% reduction rules. The
adapters do not run Flutter Timer/Ticker/FocusNode, widget layout, font paint,
gesture recognizers or an actual arena. Disposed snapshots clear the canceled
timer reference; no further Source method is called on disposed state.

`search101-framework-source.json` records read-only kernel extraction of the
actual tap/drag recognizers, constants, controller and slider-paint sources.
Renderer tests separately exercise the100ms pending-press bridge, original
down coordinates, losing/winning callback ownership, long holds, cancellation,
reduced motion and tick density. A fixed100ms deadline approximates the Source
deadline in the scrollable sheet; Source can invoke TapDown earlier if its arena
wins sooner. Native arena/multitouch/scroll/focus/frame acceptance remains open.
Version102adds tooltip path/color/overlap and measured root-overlay code with
its own vector/renderer evidence. Actual JSI/layer/raster acceptance, hover/focus,
semantic regions and shadow work remain open. These interaction references
do not prove1:1rendering.
