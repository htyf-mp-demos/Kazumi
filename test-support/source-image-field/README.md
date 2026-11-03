# Source outlined image URL field / 搜图链接输入框

Canonical application: Kazumi `8830e82f63dfeccaedac04c5ad46115ef450ff3a`,
`lib/pages/search/image_search_page.dart`, with the installed Flutter Material
implementation extracted read-only from the verified Source kernel. Offsets,
byte lengths and hashes are in
`.htyf-migration/evidence/flutter-reference/image-field104-framework-source.json`.
Flutter's license is retained in `docs/licenses/flutter.txt`.

`source-decorator.dart` copies the complete unchanged layout, subtext,
three-stop baseline, performLayout and label paint methods. `source-border.dart`
copies the complete outline gap/paint methods. `extraction.json` pins them.
Explicit adapters supply constraints, render boxes, font metrics and vector
recorders; no widget or Flutter engine is started.

```bash
python3 .htyf/extract-image-field104.py
node scripts/generate-image-field-reference.mjs
node node_modules/jest/bin/jest.js --runInBand __tests__/source-image-field-reference.test.ts
```

There are **2,109 actual Dart scenarios**:489decoration layouts/transforms and
1,620outline vectors. They cover multiple explicit font metrics, retained hint
size, narrow label constraints, intermediate floating progress, stroke widths,
partial-corner gaps and circular radius scaling. Structured numeric comparison
rounds to1e-9logical units; this is serialization/numeric tolerance only and
does not declare any pixel or device tolerance.

生产使用的子集为原版搜图输入：Material3、左到右、起始对齐标签、无前缀/内部
帮助/计数、48点后缀按钮和纵向滚动的不受限高度。标签仍为16点/行高1的同一段落，
通过几何缩放缩小至75%，并保留字距和真实边框缺口；不会切换成bodySmall。
实际字体度量来自原字体的SkParagraph或系统字体测量，不由参考适配器猜测。

Equal-circular RRect adapter primitives follow the current official
[inflate](https://api.flutter.dev/flutter/dart-ui/RRect/inflate.html) and
[scaleRadii](https://api.flutter.dev/flutter/dart-ui/RRect/scaleRadii.html)
implementations. These are documented primitives, not execution of the
installed engine. Their provenance is recorded in
`image-field104-primitive-references.json`.

Renderer/native-boundary tests check167msforward/remaining reverse timing,
latched curves on interruption versus a flipped curve after an endpoint,
20mshint fades,5%reduced-motion timing, stable input identity, source-shaped
padding, busy/readOnly/paste behavior, outside-pointer guards, Skia path-builder
arc submission and floating-color glyph/outline props. Skia's pinned recorder
lays out a paragraph using its live width on each draw; the paragraph object
stays reusable. Babel evidence confirms the easing helper is compiled as a
worklet. These tests mock native frame clocks, refs, picker, renderer and JSI.

No actual native text/caret/selection, keyboard, tap arbitration, pointer
coordinate conversion, glyph/color matrix/path rendering or UI-thread JSI
execution is accepted. Hover/state ink, native readOnly/focus behavior, extreme
font/wrapping and installed-engine comparisons remain open. Exact text
selection/clipboard context menus and Android also need device acceptance.
The parent ScrollView/input nodes and repeated return flows retain their
separate103regressions; this reference does not prove whole-app1:1parity.
