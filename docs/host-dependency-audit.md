# HTYF 宿主依赖核查

约束：小程序只使用宿主已有依赖，不修改宿主或目标的原生代码。当前依据为项目安装的 `@htyf-mp/cli` 0.7.9 中 `src/shared-output.json` 和 `src/` 内静态 import、export、`require` 与动态 import 的字面量扫描；共享清单不等于对运行中宿主完整依赖集合的证明，扫描也不覆盖间接依赖、动态拼接和运行时注入。

已确认清单包含本轮媒体链路使用的 `@dr.pogodin/react-native-fs` 和 `react-native-video`。项目运行时代码不再直接导入 `base64-js`，项目内实现覆盖二进制读写；其他包仍可能间接引入它。

播放器网络策略现通过 RN 的 `RNCNetInfo` 原生模块读取及订阅网络状态，不再调用宿主 SDK；共享清单包含 `@react-native-community/netinfo` 12.0.1，但运行宿主模块可用性尚未验证。独立 iOS 调试 App 实测模块缺失，按未知状态保留已有策略；尚未验证实际 Wi‑Fi／移动网络切换。此项不代表其他 SDK 引用已移除。

离线 HLS 的 AES-128-CBC 解密已换为项目内实现，`aes-js` 已从直接依赖、测试依赖及锁定清单移除。标准向量、分块与现有加密 HLS 集成测试通过；原生设备性能、真实站点和加密离线文件播放仍需验收。一次本地 iOS 调试 bundle 检查没有发现 `aes-js` 模块，但仍含宿主共享的 React Native／文件系统模块所引用的 `base64-js`，因此这不构成完整传递依赖审计。

以图搜番相册选择已由 SDK 改为直接使用宿主清单中的 `react-native-image-picker` 8.2.1 原生 `ImagePicker` 模块，选项按该版本默认值设置。独立 iOS 调试包未发现该原生模块，宿主与 Android 的实际可用性和系统选择界面仍未验证；项目其他 SDK 调用尚未移除。

下列当前直接使用的包未出现在所检查的共享清单中；需要核实运行中宿主的提供方式，或在保留原有行为的前提下替换，不能仅凭小程序打包或独立模拟器通过认定符合约束：

- 宿主 SDK 与界面：`@htyf-mp/js-sdk`、`@gorhom/bottom-sheet`、`@material/material-color-utilities`。
- 路由与状态：`@react-navigation/native`、`@react-navigation/stack`、`@react-navigation/bottom-tabs`、`zustand`。
- 爬虫与文档解析：`@xmldom/xmldom`、`jsonpath-rfc9535`、`parse5`、`ipaddr.js`、`tr46`、`url-parse`。
- 媒体、文字：`mux.js`、`graphemer`。

清单同时存在传递依赖与构建插件，不应直接删除可能导致功能损坏的包。后续需检查实际运行包和宿主共享注册，逐项迁移并覆盖搜索、规则、播放、下载、持久化和导航；未完成前整体迁移保持未完成状态。本轮没有改动 `ios/` 或 `android/`。
