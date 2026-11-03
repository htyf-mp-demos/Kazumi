21 组参考运行未改动的 Flutter `PluginSearchService`、`PluginValidityTracker`、`AsyncSessionOwner/AsyncSession` 和搜索 DTO。覆盖替换／独立查询、共享取消、原始关键词、空成功／四种错误、过期结果和错误、收割后当前查询合并／失败、删除规则和精确名称有效性。每步记录分组、请求取消状态、有效性、收割结果和日志。

边界明确：插件请求／HTML 解析、控制器的 MobX 容器、异常／取消令牌和日志有可控适配器。快照分组是按 SourceSheet 去重逻辑构造的测试投影，不是原 Flutter Widget 渲染。实际 Dio／原生取消、HTML 引擎、页面和字体／动画／无障碍仍需各自验收。

21 cases execute unchanged original search service, validity tracker, async session owner/session and DTO. Plugin/network/parser, observable controller containers, typed exceptions/cancel token and logging are explicit boundaries. The snapshot projection follows SourceSheet grouping; this is not Flutter widget/native/transport acceptance. See `provenance.json` and `boundaries.json` for exact bytes.

From the HTYF target root:

```sh
python3 .htyf/prepare-source-search136-reference.py
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart --packages=.htyf/source-search136-reference/.dart_tool/package_config.json .htyf/source-search136-reference/probe.dart test-support/source-search136/cases.json test-support/source-search136/results.json
node .htyf/finalize-source-search136-reference.mjs
./node_modules/.bin/jest --runInBand __tests__/source-plugin-search136-reference.test.ts
```

No dependency installation, source-tree modification or native UI input is required. The old manual verification route/mailbox audit and the real manager/RuleCard tag integration are separate checks; renderer checks do not establish native geometry or interaction fidelity.
