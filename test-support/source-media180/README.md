# 视频地址与解析生命周期参考 / Media URI and lifecycle reference

`extended` 的 193 例在执行前声明：148 例完整原版 `decodeVideoSource`、25 例 `Uri.encodeFull`、20 例完整原版 `addJavaScriptHandlers`。Apple／Android 的该方法字节相同。WebView 注册、事件和卸载使用显式记录端口；完整回调的日志和状态保留在原版输出中，生产代码对照只比较选中的地址及异常类别／文本。

`lifecycle` 另有 5 例。原版 `WebViewVideoSourceService`、接口、格式文件是完整字节复制，实际 Dart VM 执行；原生控制器是记录端口。React 宿主测试比较取消／成功／偏移结果，取消异常使用目标平台已有的错误类适配，没有声称异常字符串、异步卸载顺序、时钟或原生 WebView 等价。

生产 URI 模块来自完整原版函数和 Dart SDK 3.13.7，以 `--csp -O1` 编译。打包时只为该模块创建的 726 个函数设置私有函数原型；3 处编译器函数原型写入、Object 的 isolate 表及分派缓存均留在模块内，后者用私有 WeakMap 保存并按原型链读取。宿主编译器钩子被遮蔽。没有全局原型补丁、动态代码生成或新增依赖。

173 例 URI 操作在独立 JS 上下文中检查 476 个禁止扩展的宿主构造器／原型／方法及全局描述符，无新增／改写。Hermes 工具只完成字节码编译；该安装不支持 `-exec`，没有将其算作 Hermes 或模拟器运行验收。最初直接冻结原型会阻止合法的继承属性覆盖，已改为禁止扩展＋逐次描述符比较；NaN 描述符比较改用 `Object.is`，相关旧脚本、失败日志和实际 SDK 全局写入反例均保留在 `.htyf/media180-isolated/`。早期 `-O2` 产物的异常类型名不同，未接入生产。

Reproduce from `htyf` with the pinned local Dart SDK and Node 24:

```sh
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart test-support/source-media180/extended/probe.dart test-support/source-media180/extended/cases.json test-support/source-media180/extended/source-results.json
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart --packages=test-support/source-media180/lifecycle/packages.json test-support/source-media180/lifecycle/probe.dart test-support/source-media180/lifecycle/source-results.json
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart compile js --csp -O1 .htyf/media180-isolated/main.dart -o .htyf/media180-isolated/compiled.js
node .htyf/package-media180.cjs
node .htyf/install-media180.cjs --check
node .htyf/audit-media180-runtime.cjs
node .htyf/compare-media180-production.cjs
```

The 193 predeclared cases execute the complete original pure decoder, Dart encoder, and identical Apple/Android callback-registration method with explicit recording ports. Five additional cases execute the complete unchanged Source service/interface/format with a native-controller port. Production comparison covers selected URI/legacy values and URI exception text/type; real React tests cover cancellation/success/offset. Full native controller, event ordering, clocks, cookies, modern scripts, bridge/navigation and playback remain outside this proof.

The generated URI module uses Dart SDK 3.13.7 `--csp -O1`. Function prototypes, isolate metadata and dispatch caches are module-private; ambient compiler hooks are shadowed. A separate context checks 476 nonextensible host objects and global descriptors after each of 173 URI operations. Hermes bytecode compilation is **not runtime execution**. Prior unsafe prototypes and false-positive audit/test failures remain as counterevidence. [Provenance](provenance.json) hashes the original files, 508 SDK inputs, declarations, fixtures, generator and packaged module. [Dart license](DART-SDK-LICENSE) is also retained inside the production module/bundles.
