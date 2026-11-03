# HTYF 模板同步 / Template synchronization

2026-11-04 同步现有 React Native 微应用的模板配置和已使用依赖。GitHub API 实时确认官方 `main` 为 [`8c6fc84077470bee05af97d6cf04682a0977c210`](https://github.com/htyf-mp-community/htyf-cli/commit/8c6fc84077470bee05af97d6cf04682a0977c210)，提交时间为北京时间 2026-11-03 23:43:33。模板路径为 `packages/cli/_apps_temp_`，共享原生版本来自同一提交的 `packages/cli/src/shared-output.json`。

The existing React Native mini-app's template configuration and used dependencies were synchronized on 2026-11-04. A live GitHub API check identified the linked commit as official `main`; the template and shared host dependency manifest come from that exact revision.

| 依赖 / Dependency | 更新前 / Before | 更新后 / After |
| --- | --- | --- |
| `@htyf-mp/cli` | 0.7.9 | 0.7.14 |
| `@htyf-mp/js-sdk` | 0.2.25 | 0.2.28 |
| `react-native` | 0.86.3 | 0.88.1 |
| `react` / `react-test-renderer` | 19.2.3 / 19.2.0 | 19.3.1 / 19.3.1 |
| `expo` | 57.0.26 | 58.0.22 |
| `jest` | 29.7.0 | 30.5.1 |
| `@react-native/jest-preset` | 0.86.0 | 0.88.1 |
| `eslint` | 8.57.1 | 9.39.5 |
| `@callstack/repack` | 5.4.0 | 5.4.2 |
| Node.js | >=20 | >=22.13.0 |

Expo 模块、导航、文件访问、后台下载、手势、安全区、Screens、SVG、Worklets、Babel 和 Metro 等现有依赖一并按模板或共享清单同步。Webpack 通过 `require.resolve` 定位共享清单，并将当前平台传给 `Repack.getResolveOptions(platform)`；保留已有 JSONPath 子路径别名和应用常量回退。

Existing Expo, navigation, file/download, gesture, safe-area, Screens, SVG, Worklets, Babel and Metro dependencies were also synchronized. Webpack resolves the shared manifest through Node and selects platform-specific resolution while preserving Kazumi's parser alias and application constants.

## 本项目适配 / Project adaptations

- 官方模板固定 ESLint 10.9.1，但 `@react-native/eslint-config@0.88.1` 声明的 peer 范围是 `^8.0.0 || ^9.0.0`。本项目使用受支持的 9.39.5，通过 `FlatCompat` 加载 RN 规则；原 `.eslintrc.js` 改为 `eslint.config.js`。
- RN 0.88 默认使用重新生成的类型声明；现有组件和第三方控件继续使用其官方提供的 `react-native-legacy-deep-imports` 类型条件，保留严格类型检查。React Navigation 的根状态允许为空，补齐导航 action 的可选 target；移除 9 处自动 JSX 运行时下不再使用的测试 React 导入。
- 模板 Re.Pack 5.4.0 低于 5.4.2 插件要求。实际打包首先复现缺少 Babel 插件导出及 RN/Expo 入口错误，改用 Re.Pack 5.4.2 并启用 `enablePackageExports`；初次失败日志保留在验证记录。
- 沿用 `npm ci --ignore-scripts --legacy-peer-deps`。JS SDK 部分 peer 是宿主提供的能力；不额外安装未使用的 AsyncStorage、图片预览或媒体原生模块。业务持久化继续使用独立 MMKV 实例。
- 保留 Kazumi 页面、入口、资源、测试适配、appid、版本及发布地址。模板演示页和独立 App 的示例 SDKPortal 身份不替换现有微应用入口。
- 此次处理 JavaScript 微应用工具链；现有 `ios/`、`android/` 原生工程不在升级范围。独立原生 App 的 RN 0.88 工程升级及真机验收仍需另行完成。

RN 0.88's official legacy declaration condition preserves existing component/third-party ref types without disabling strict checking. Re.Pack 5.4.2 satisfies the updated plugins, and package exports are enabled for RN/Expo runtime entry points. The upstream ESLint 10 pin exceeds the RN preset's declared peer range, so this project uses supported ESLint 9 with a flat-config adapter. Existing host-provided SDK peers, isolated MMKV storage, business code, mini-app entry and application identity remain intact. This update covers the JavaScript mini-app toolchain; standalone native project upgrades and device acceptance remain separate work.

## 验证 / Verification

- TypeScript 严格检查和 ESLint 通过。
- 全量 Jest：**360 套件 / 5483 测试通过**；导航保护调整后，相关 **12 项回归**另行通过。
- iOS / Android 资源包均在隔离目录构建通过；同一输入 SHA-256 为 `d62a4b07058309d84cf816725470d20616d34c00796a306eb597b07d981167e7`。两个包的分享二维码均已解码，并核对 appid、版本及配置地址。
- `package-lock.json` 与 `yarn.lock` 已同步，并核对全部直接依赖；npm 为安装与验证的主要锁文件。安装后的 CLI 共享清单与固定 GitHub 提交逐字节一致。
- 原 Flutter 项目 658 个受检文件哈希保持不变。

Strict TypeScript and ESLint pass. All **360 suites / 5483 tests** pass, followed by **12 navigation regression checks** after the root-state guard change. Both iOS and Android resource builds pass with identical input hashes, and both share QR payloads match. npm/Yarn direct dependencies and the installed CLI shared manifest were checked. All 658 checked Flutter source files remain unchanged.

验证使用临时版本 `1.1.202`，产物位于 `/private/tmp/kazumi-htyf-template-update-yp7j8xws/build-project/artifacts/{ios,android}/`；当前 `app.json`、原调试产物和发布二维码未替换。本次未发布，未进行宿主真机或独立原生 App 验收。

Build validation uses temporary version `1.1.202` in the isolated artifact directory above. The active app identity/version, previous debug package and release QR remain as before. Publishing, host-device acceptance and standalone native App acceptance were not performed.

完整结果见 [模板状态](../.htyf-migration/template-state.json) 和 [验证证据](../.htyf-migration/evidence/template-update-20261104/)。

See the linked template state and evidence for complete results and the initial failures retained during compatibility repair.
