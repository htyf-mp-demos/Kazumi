这 34 组参考执行未改动的 Flutter `PluginCookieManager`，使用源锁文件中的 `cookie_jar 4.0.9` 及相同传递依赖、Dart 3.13.7 的真实 `Cookie` 验证。只有日志适配器被替换；没有 CookieJar、URI、Cookie 或存储模拟。每组在新 Dart isolate 执行；会话重启项在另一个全新 isolate 读取实际新建的单例。

覆盖同域／子域／父域／近似域、协议／端口／路径、规则隔离、重复名字／覆盖次序、按规则保存最后一次 UA、无 Cookie／无效 URL 先存 UA、Unicode trim、名字和值校验、引号及类似 Set-Cookie 属性的普通键值。XPath/API 请求头回归另行测试，原生网络和 N10 不在这组 Dart 参考范围内。

34 scenarios execute the unchanged Source `PluginCookieManager` with pinned `cookie_jar 4.0.9`, Source-locked transitive dependencies and actual Dart 3.13.7 Cookie validation. Only logging is replaced. CookieJar/URI/Cookie/storage are real. Each scenario runs in a fresh Dart isolate; restart checks the actual new singleton in another fresh isolate. Request-header regressions use explicit HTTP/fetch boundaries. Exotic Dart/WHATWG URI spellings and actual RN URL behavior remain open, along with N10 native cookie/profile acquisition and whole-app visual acceptance.

Reproduce from the HTYF target root:

```sh
python3 .htyf/prepare-cookie135-reference.py
cd .htyf/cookie135-reference
PUB_CACHE="$PWD/../tools/pub-cache" ../tools/dart-3.13.7/dart-sdk/bin/dart pub get --offline
cd ../..
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart --packages=.htyf/cookie135-reference/.dart_tool/package_config.json .htyf/cookie135-reference/probe.dart test-support/source-cookie135/cases.json test-support/source-cookie135/results.json
node .htyf/finalize-cookie135-reference.mjs
./node_modules/.bin/jest --runInBand __tests__/source-cookie135.test.ts
```

If the isolated cache is absent, run the same `dart pub get` without `--offline` to fetch the recorded public versions; never run it in the Flutter source. See `provenance.json`, `pubspec.lock.txt`, and [cookie_jar license](../../docs/licenses/cookie_jar.txt).
