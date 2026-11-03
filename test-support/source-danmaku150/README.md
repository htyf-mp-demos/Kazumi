# 弹幕数据与控制器参考 / Danmaku data and controller reference

120组原始Dart对照直接执行9个未修改的源文件中的API、模型、颜色／去重、
控制器add/manual和生成的MobX动作。另执行原始EpisodeRef／集号方法及缓存
FileIO方法。MobX2.6.0来自官方Pub归档，与Source锁文件SHA256完全一致。
46组预期错误保留；还比较字段／顺序、原始序列化、URL／查询与int64标识。
搜索DTO、Source控制器的fetch／automatic apply未直接执行；其集成来自代码
追踪与目标组件回归。不要把“文件加载”当作所有方法已执行。

120 original Dart cases execute API/model/color/dedup/controller add/manual and
generated MobX actions in nine unchanged Source files, plus extracted original
EpisodeRef/media and cache FileIO methods. Pinned MobX2.6.0 is the official Pub
archive matching the Source lock SHA256.46expected failures remain. Field/order,
raw serialization,URL/query andint64 identities are compared. Search DTO and
controller fetch/automatic apply are not directly executed here.

Transport raw responses,logger,settings,download repository,canvas and Color
type shell are explicit adapters. The Color constructor chain is copied from
the original Flutter framework and onlysRGB is used. This is not real Dio,
credentials,HTTP/MIME/timeout,Flutter UI/canvas/timer/native renderer acceptance.
Target error outcomes match;full VM dynamic diagnostic text is not claimed.
Previous normalized target cache arrays are explicitly recognized for migration
compatibility;Source itself rejects those arrays. Native scheduler and every
original full-migration requirement remain open.

```sh
python3 .htyf/prepare-danmaku150-reference.py
python3 .htyf/generate-danmaku150-cases.py
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart \
  --packages=.htyf/danmaku150-reference/.dart_tool/package_config.json \
  .htyf/danmaku150-reference/probe.dart \
  test-support/source-danmaku150/cases.json test-support/source-danmaku150/results.json
python3 .htyf/finalize-danmaku150-reference.py
node node_modules/jest/bin/jest.js --runInBand \
  __tests__/source-danmaku150-reference.test.ts \
  __tests__/source-danmaku150-controller.test.tsx
```
