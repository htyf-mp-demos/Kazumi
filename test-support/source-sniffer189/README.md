# WebView UA 与请求归属 / Controller UA and timeout ownership

本轮针对两项真实差异：原版 iOS／Android `init()` 首次构建控制器时从9项池选择UA，后续 `loadUrl()` 沿用；原版解析服务超时先检查请求仍为当前请求。目标此前每集把规则播放器UA传给WebView，旧的已出队超时回调还会结束新选集。真实React宿主24项检查先有22失败／2通过；只修UA后剩3项旧超时失败，再加入请求归属检查后通过。

独立审查发现关联覆盖：现代脚本总会回传 `navigator.userAgent`，媒体请求头合并会覆盖显式规则UA。新增4项“生产脚本实际消息→React嗅探宿主→RuleEngine”检查先全部失败，之后保留显式规则UA优先级并按大小写比较头名，4项通过。其他请求元数据继续传递。最初24项测试只发无headers消息，未覆盖这个关联问题；失败与修正后的日志均保留。

This iteration reproduces Source controller UA lifetime and current-request timeout ownership. Twenty-four real-host checks first show22failures/2passes;the UA-only change leaves3stale-timeout failures. An independent reviewer then finds modern bridge metadata overwriting explicit playback UA. Four additional script-message→host→engine cases first fail and then pass with case-insensitive explicit-rule precedence. Earlier headerless tests did not cover that interaction; all results are retained.

## 原版参考 / Source references

- `controller-probe.dart` 保留原版两个移动控制器完整 `init`／`loadUrl` 方法和完整 `getRandomUA`，实际Dart VM运行18例。RNG按0–8顺序取值，原生WebView、事件、初始化辅助方法为显式记录端口；不证明真实WebView设置已生效。
- `service-timeout-probe.dart` 使用 `service-port/packages.json`，加载字节一致的完整原版 `WebViewVideoSourceService`、VideoSource及格式类型。仅WebView控制器／事件是端口；原生控制器不支持夹具的 `Factory.current`／`emit`，这些属于测试端口。3例原版执行验证旧请求结束／取消／替换后，新请求能越过旧超时并接收自己的视频地址／秒偏移。
- `playback-header-probe.dart` 执行完整原版 `Plugin.buildHttpHeaders()`，含显式UA和空UA两例。空UA时原版为媒体请求另取随机UA；目标此前的默认媒体UA／其他头合并适配仍有差异，本轮只修显式规则UA优先级，**不声称全部媒体请求头已1:1**。
- [provenance.json](provenance.json) 记录原版文件、完整方法、输出和端口哈希；[service-port/provenance.json](service-port/provenance.json) 明确哪些是原版、哪些是原生边界端口。生成脚本在 `../../.htyf/generate-sniffer189-reference.py`；原始Flutter保持只读。

The actual Dart VM executes complete original methods and the complete original service with explicit native/RNG/event ports:18controller choices,3replacement/deadline cases and2playback-header cases. Saved provenance distinguishes unchanged Source from ports. The Source default media-UA behavior differs from existing target captured-header handling and remains open; this change only ensures explicit rule-UA precedence. These references do not establish browser/native/Hermes/network execution or full controller/service parity.

## 复跑 / Reproduce

从 `htyf`，使用已有本地SDK和Node24；不安装依赖 / From the target with the existing SDK and Node24, without dependency installation:

```sh
python3 .htyf/generate-sniffer189-reference.py
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart test-support/source-sniffer189/controller-probe.dart /private/tmp/sniffer189-controller.json
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart --packages=test-support/source-sniffer189/service-port/packages.json test-support/source-sniffer189/service-timeout-probe.dart /private/tmp/sniffer189-timeout.json
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart test-support/source-sniffer189/playback-header-probe.dart /private/tmp/sniffer189-playback.json
npm test -- --runInBand __tests__/sniffer189-controller.test.tsx __tests__/sniffer189-media-headers.test.tsx
npm run verify
```

原生实际UA／Cookie一致性、所有现代／Legacy来源、Android能力分支、控制器复用／脚本切换、content blockers、代理／日志、完整UI和播放验收仍开放。CUA连接本轮恢复，但专用名称窗口实际显示其他项目，未继续操作该应用或据此宣称189验收。

Native UA/cookie behavior, all modern/legacy providers, Android capability branches, controller/script reuse, content blockers, proxies/logging, full UI/interactions and playback acceptance remain open. CUA reconnects, but the named test window currently contains another project; no further app interaction or189native acceptance is claimed.
