# API 请求与响应参考 / API request and response reference

直接执行未改动的原始 ApiRuleStrategy、配置/模型/剧集 URL、默认请求执行器、
PluginSiteClient 和锁定的 Dio 5.11.0。`provenance.json` 记录源文件、依赖、
提取位置、适配边界及结果哈希。请求适配器记录 Dio 变换后的 URI、头和 UTF8 正文；
数值响应、JSONPath、取消及错误文本均使用实际 Dart 3.13.7。96 个场景包含
60 个请求、34 个响应/路径和 2 个取消场景。

Actual unchanged Source API strategy/config/models/episode URL/default executor/
PluginSiteClient run with pinned Dio 5.11.0 and Dart 3.13.7. Provenance records
originals, extraction offsets, dependencies, explicit boundaries and result hashes.
The adapter captures transformed URI/headers/UTF8 payload; numeric responses,
JSONPath, cancellation and diagnostic text come from actual Dart. The 96 cases
comprise 60 requests, 34 response/path cases and 2 cancellation cases.

`cases-source.json` 是 cases.json 的完整文本副本，供 Jest 经生产解码器读取，
避免 Node JSON 导入先丢失 int64 和 int/double。它必须逐字相等。
`cases-source.json` carries the complete input as a JSON string so the production
Dart-value decoder sees original int64/int-vs-double lexemes in Jest. Its decoded
contents must equal cases.json byte for byte.

```bash
python3 .htyf/prepare-api132-reference.py
python3 .htyf/generate-api132-cases.py
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart \
  --packages=.htyf/api132-reference/.dart_tool/package_config.json \
  .htyf/api132-reference/probe.dart \
  test-support/source-api132/cases.json test-support/source-api132/results.json
node .htyf/finalize-api132-reference.mjs
node_modules/.bin/jest --runInBand __tests__/source-api132-reference.test.ts
node .htyf/probe-api132-http.mjs
```

最后一项仅绑定临时环回服务，比较原 Dart/Dio IO 和目标 Node fetch 各 10 次真实
HTTP 请求，验证正文、查询、所选请求头及数字响应。它不是手机网络栈、真实站点、
账号、TLS、代理、重定向、失败/超时或完整爬虫验收。

The final command uses an ephemeral loopback server to compare 10 real Source
Dart/Dio IO requests and 10 target Node-fetch requests, selected effective headers,
query/payload and numeric response handling. It does not validate mobile networking,
live providers/accounts, TLS/proxy/redirect/error/timeout behavior or the complete
crawler. Factory, random defaults, cookie storage and error mapping have explicit
adapters; all full-app UI/feature requirements remain open.
