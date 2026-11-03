# 验证码参考 / Captcha reference

28 组实际 Dart 结果：20 组移动控制器脚本和 8 组服务收尾／取消场景。
直接运行未修改的原始 CaptchaVerificationService、移动端控制器、
AsyncSingleFlight，以及原始抽象控制器。平台工厂明确选择移动实现；
WebView、原生 Cookie、日志、存储及页面状态均为记录在 provenance.json
中的适配边界。未执行浏览器、Flutter 组件树、真实 Cookie 或站点。

28 actual Dart cases comprise 20 original mobile-controller scripts and eight
service finalization/cancellation scenarios. Unchanged original service/mobile
controller/AsyncSingleFlight and abstract controller execute directly. The
factory explicitly selects mobile; WebView/native-cookie/log/storage/page-state
boundaries are recorded. No browser, Flutter widget tree, real cookies or live
provider is executed.

```bash
python3 .htyf/generate-captcha134-cases.py
python3 .htyf/prepare-captcha134-reference.py
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart \
  --packages=.htyf/captcha134-reference/.dart_tool/package_config.json \
  .htyf/captcha134-reference/probe.dart \
  test-support/source-captcha/cases.json test-support/source-captcha/results.json
node .htyf/finalize-captcha134-reference.mjs
node_modules/.bin/jest --runInBand __tests__/source-captcha-reference.test.ts
```

运行时模板从实际 Dart 输出生成。原生 bridge／执行时间、Cookie 与 profile、
编解码、焦点／键盘／文字／布局／过渡帧等仍需原生验收；N10 记录完整
HttpOnly Cookie 与隔离 profile 的宿主接口缺口。UI、流程和服务不能据此
宣称整体 1:1 完成。

Runtime templates derive from actual Dart output. Native bridge/evaluation
timing, cookies/profiles, codecs, focus/keyboard/text/layout/frames remain
unaccepted. N10 records the missing complete HttpOnly-cookie/profile host
interface. These references do not establish whole UI/workflow/service parity.
