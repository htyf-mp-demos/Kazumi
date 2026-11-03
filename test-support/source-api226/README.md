# API chapter error reference

These three inputs were run through the unchanged Flutter `ApiRuleStrategy`
using the Dart 3.13.7 reference harness described in `../source-api132/README.md`.
The results cover a malformed UTF-8 query in nested and delimited chapter
templates, and Dart's U+0085 whitespace in a delimited chapter name. They
exercise parser behavior only; they do not validate a real provider or native UI.

```sh
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart \
  --packages=.htyf/api132-reference/.dart_tool/package_config.json \
  .htyf/api132-reference/probe.dart \
  test-support/source-api226/api226-cases.json /tmp/api226-results.json
```
