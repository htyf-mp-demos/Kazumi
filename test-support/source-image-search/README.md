# Image search Source references / 搜图原版参考

The canonical Source is Kazumi commit `8830e82f63dfeccaedac04c5ad46115ef450ff3a`.
`extraction.json` pins the original files and copied excerpts. `source-model.dart`
is the complete unchanged image-search DTO module; `source-helpers.dart` contains
the unchanged title, episode, similarity, time and HTTP-URI helpers. The layout
adapter retains the original expressions with explicitly supplied dimensions.
Source application files are read-only.

原版模型、显示辅助方法和尺寸表达式通过隔离 Dart 3.13.7 实际执行。运行：

```bash
node scripts/generate-image-search-reference.mjs
node node_modules/jest/bin/jest.js --runInBand __tests__/source-image-search-reference.test.ts
```

The 740 scenarios include 480 layout boundaries, 40 HTTP-URI drafts and 220
JSON/model/display/sort cases. They exercise malformed nested/unused metadata,
nullable fields, int64 boundaries, integer versus double JSON tokens, finite
episode lists, time labels, Dart trim and unstable descending similarity sort.
The production Trace adapter uses an optional number-token decoder; ordinary
rule JSON decoding retains its existing default behavior. This does not close
the broader collector's Dart numeric-type gaps.

URI cases assert HTTP-host acceptance only. The probe records normalized URI
text, but exact normalized external-launch bytes remain an open implementation
item. An accepted draft does not imply that the native image loader or HTTP
transport can fetch it.

Separate session, request and renderer suites cover picker cancellation and
25 MiB limits, URL debounce/paste, busy guards, error states, measured scroll
reveal and user override, retained input/scroll props, result actions, and
responsive frame rules. They use native/picker/network/measure/timing mocks.
No original photo is uploaded by these tests.

这些证据不执行 Flutter widget、相册、真实网络、键盘、字形或原生绘制，不能证明
1:1 视觉与交互验收。104另有链接标签/几何/缺口/曲线参考和代码；真实输入/字形/帧、Material 墨水/焦点、
滚动条、URI 规范化、连接与接收分别超时、设备帧/大字/读屏及 Android 仍开放。
The React Native offset-restoration props are tested; actual native remount,
clamping and post-frame ordering still require device comparison.

Installed Material button/input sources were extracted read-only from the
verified Source kernel into `.htyf/vendor-reference/flutter-material103/`.
Their offsets and hashes are recorded in
`.htyf-migration/evidence/flutter-reference/image-search103-framework-source.json`.
Flutter's BSD license is retained in `docs/licenses/flutter.txt`.
