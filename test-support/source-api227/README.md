# API template UTF-16 reference

Inputs and results were produced by the unchanged Flutter `ApiRuleStrategy`
using the Dart 3.13.7 harness described in `../source-api132/README.md`.
They cover malformed UTF-16, punctuation, search source templates and chapter
page templates. They do not validate a real provider or native UI.

```sh
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart \
  --packages=.htyf/api132-reference/.dart_tool/package_config.json \
  .htyf/api132-reference/probe.dart \
  test-support/source-api227/api227-cases.json /tmp/api227-results.json
```
