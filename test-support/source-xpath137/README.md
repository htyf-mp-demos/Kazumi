683 组实际 Dart 参考：667 组运行未改动的 XPath 请求准备、集数 URL 和 SDK Uri；16 组运行未改动默认执行器、PluginSiteClient、NetworkErrorMapper、NetworkException 及源锁定 Dio。后者使用明确的 Cookie／UA／工厂／连接状态／HTTP adapter 边界，验证 URL、表单、头和失败正文。HTTP 错误夹具确实由 Dio 产生 badResponse，再进入原 mapper。

生产回归比较 16 组请求／错误和 12 组关键词；另外测试单次请求及两阶段取消。不能把 667 组 VM 输出当成全部已移植。直接编译 Dart 的候选仅位于 `.htyf`：643/667 相同，24 组极大端口存在 VM／JS 整数差异，且运行时会写 Uint8Array 原型；候选未接入生产。Hermes 编译只验证语法，不证明原生运行。

683 actual Dart cases: 667 unchanged Source XPath/episode/SDK Uri VM operations and 16 unchanged default executor/client/error mapper/exception cases with Source-locked Dio. Cookie/UA/factory/connectivity/adapter boundaries are explicit. Production compares sixteen wire and twelve keyword cases, plus cancellation/fingerprint tests. The compiled candidate is unintegrated: 24 extreme-port VM/JS divergences and an intrinsic prototype mutation remain. All native transport, timeout, browser and whole-app UI acceptance remains open.

Re-run from target root (the isolated package and copied sources/boundaries are recorded in `provenance.json`):

```sh
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart --packages=.htyf/xpath137-reference/.dart_tool/package_config.json .htyf/xpath137-reference/probe.dart test-support/source-xpath137/cases.json test-support/source-xpath137/results.json
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart --packages=.htyf/xpath137-reference/.dart_tool/package_config.json .htyf/xpath137-reference/wire-probe.dart test-support/source-xpath137/wire-cases.json test-support/source-xpath137/wire-results.json
node .htyf/finalize-http137-reference.mjs
./node_modules/.bin/jest --runInBand __tests__/source-http137.test.ts
```

Never run dependency resolution in the Flutter source. Private probe copies and public package archive hashes match Source; no native project or source file changes are required.
