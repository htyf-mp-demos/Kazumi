# 原版移动解析脚本参考 / Mobile parser reference

原版 iOS、Android 的完整 `addUserScripts` 方法由实际 Dart VM 执行，UserScript 注册、事件和控制器使用记录端口。6 段输出脚本在目标常量中按字节保留，只在注入时替换桥接调用并附加目标播放器需要的请求头元数据。48 个预声明场景＋2 个子框架场景执行原版实际输出字符串和生产脚本；另 20 例执行完整原版现代回调方法，并由真实 React 宿主比较接收条件与原始地址。

对照使用 LinkeDOM 的实际节点及显式 fetch／Response／XHR／MutationObserver／时钟／消息端口，比较桥接顺序与值、消费者返回或拒绝、观察器状态、轮询和 lazy 属性。**它不运行真实浏览器或原生 WebView。**请求头是目标传输适配，单独保留；没有将其冒充原版 VideoSource 字段。idempotence 保护用于 RN 生命周期重复注入，核心脚本仍按原版每文档执行一次。

iOS 的 blob 脚本在文档开始、video 与 Legacy 扫描在结束时运行；Android 的观察器在开始时安装。原版移动端没有定时轮询、fetch 扩展名抢先上报、额外 iframe WebView 或导航扩展名确认。原版现代回调只按大小写敏感的 `http` 子串接收并保留原始地址；合法性／可播放性不在这个参考中另行推断。

原项目锁定的 `flutter_inappwebview_platform_interface 1.3.0+1` 公开归档 SHA-256 与原锁文件一致，其 UserScript 默认主框架限定为 true。RN14.0.1 的 iOS 原生源码只在主框架注入 JS 消息包装，但注册的 WK 消息处理器会接收框架消息。目标在包装不可用的 iOS 子框架调用同一个既有 WebKit 处理器；没有修改原生文件或依赖。两个受控子框架用例在适配前均丢失视频，适配后匹配原版。**实际 iOS iframe、Android 注入时机、Cookie／验证码和播放仍未原生验收。**

最初 Dart 记录器通过 dynamic 访问 enum 扩展属性失败，修正了记录器的静态类型转换；完整原版方法未改。初始 JS 比较器对不同上下文对象的原型敏感，端口结果现按已声明的 JSON 数据类型归一化；未改变脚本、事件顺序或字段值。两种修正前脚本／声明／日志均保留。原 48 例全部差异、67 失败／5 通过的应用回归，以及子框架 2 失败／48 通过均保留。1.1.181 严格双构建及4078项测试先通过，随后发现子框架缺口，因此最终适配另用1.1.182，旧包／输入和反例不覆盖。

The actual Dart VM executes the complete original mobile script-registration methods and modern callback method with explicit ports. Six emitted JavaScript strings remain byte-identical in production constants. Fifty isolated JS scenarios compare original emitted code against the target bridge/header adapter using real LinkeDOM nodes and controlled network/observer/clock/frame ports;20real React-host outcomes compare Source callback acceptance and raw URLs. These are **not browser/native WebView, cookie, timing or playback acceptance**.

The exact Source-locked interface archive verifies the main-frame default. The pinned RNCWebView native implementation establishes why the iOS child-frame adapter must use its already-registered WebKit handler when the main-frame JS facade is absent. Two predeclared failures pass after adaptation; no native code/dependency is changed. The earlier strict181build and all counterexamples remain preserved;final182has distinct inputs/version. Full original mobile controller lifecycle/logging, random UA, content blockers, native frame behavior and all broader migration gaps remain open.

Reproduce from `htyf` with Node24 and the pinned local Dart SDK:

```sh
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart test-support/source-sniffer181/probe.dart test-support/source-sniffer181/source-plans.json
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart test-support/source-sniffer181/handler-probe.dart test-support/source-sniffer181/handler-cases.json test-support/source-sniffer181/handler-source-results.json
node .htyf/verify-sniffer182-source.cjs
node .htyf/compare-sniffer181.cjs
node .htyf/compare-sniffer181.cjs .htyf-migration/evidence/sniffer182-frames test-support/source-sniffer181/frame-cases.json
npm test -- --runInBand __tests__/sniffer181-scripts.test.ts __tests__/sniffer181-host.test.tsx
```

See [provenance](provenance.json), [original scripts](source-plans.json), [70-case declarations](declared.json), [frame declaration](frame-declared.json), [callback declaration](handler-declared.json), and the [exact locked archive receipt](../../.htyf/sniffer181-reference/receipt.json). The first declaration contains48JS cases;the later independent declarations add2frame and20callback cases.
