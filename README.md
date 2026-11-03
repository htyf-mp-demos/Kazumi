# Kazumi · HTYF

按现有 Kazumi Flutter 工作树迁移的红糖云服 React Native 小程序。保留原有 appid，最近完成双平台构建版本 **1.1.193**（194 改动未打包）。完整性、替代方案和验收证据见 [迁移状态](MIGRATION_STATUS.md)。

A React Native mini-app for 红糖云服, migrated against the current Kazumi Flutter working tree. The original app ID is retained; the latest completed dual-platform build is **1.1.193** (194 changes not packaged). See the [migration report](MIGRATION_STATUS.md) for coverage, adaptations, and evidence.

## 预览、分享与使用 / Preview, Share and Use

[打开预览/分享页（当前验证包未发布）][htyf-share] · [Open preview/share page (validation package not deployed)][htyf-share] · [复制完整分享地址 / Copy full share URL](docs/assets/share-url.txt)

![Kazumi 1.1.193 分享二维码 / Share QR](docs/assets/htyf-share-qr.png)

**可用性：**分享入口需要红糖云服App，没有H5运行预览。2026-11-02核对公开配置仍为**1.1.189**，未发布本地**1.1.193**；扫描公开二维码不能验证搜索修复。二维码身份／版本／地址已解码核对，真机扫码／添加／打开待验收。详见[远端包身份](.htyf-migration/evidence/remote-release192.json)。

**Availability:** This share entry requires the App and has no runnable H5 preview. Fresh remote configuration remains**1.1.189**;local**1.1.193**was not deployed. The public QR cannot validate the local search repair. QR payload matches;physical scan/add/open remains pending. See[remote identity](.htyf-migration/evidence/remote-release192.json).

1. 访问 [红糖云服官网](https://mp.dagouzhi.com)，通过官网下载入口安装或打开 App。
2. 新版部署后，在 App 的“已添加 → 扫一扫”入口扫描此二维码；系统请求时允许相机权限，等待 Kazumi 添加并加载。扫码流程仍待真机验收；独立模拟器已验证“已添加 → 添加应用源 → 同步”加载本地包。
3. 完成首次引导，依次尝试“推荐 → 番组详情 → 开始观看 → 选择来源/线路 → 播放”。再试“搜索”的条件/图片搜索，以及“我的”的追番、历史、下载、设置和同步。
4. 将分享链接或二维码图片发送给其他用户，他们安装 App 后可重复上述步骤。未验证同设备从相册识码或链接直接拉起能力。

1. Visit the [official 红糖云服 website](https://mp.dagouzhi.com) and use its download entry to install/open the App.
2. After deploying this release, use 已添加 → 扫一扫 in the App, scan this QR, allow camera access if requested, and wait for Kazumi to load. Physical-device QR scanning remains pending; 已添加 → 添加应用源 → 同步 has loaded local packages in the independent simulator.
3. Complete onboarding, then try Recommendations → Subject details → Start watching → Source/road selection → Playback. Also try Search filters/image search, then My → Collections, History, Downloads, Settings, and Sync.
4. Share the link or QR image with another person so they can follow the same steps. Same-device image scanning and link launching have not been verified.

| 配置 / Configuration | 当前值 / Value |
|---|---|
| 名称 / Name | Kazumi |
| 类型 / Type | app |
| appid | `htyfappfdee60c7512d0b292a63f252e8e64f16` |
| 已构建版本 / Built version | `1.1.193` |
| 宿主协议 / Host protocol | `engines: 2.0.0`（CLI 生成 / CLI generated） |
| 配置 / Configuration | [app.json](https://raw.githubusercontent.com/htyf-mp-community/demo/main/v2/plugin_kazumi/latest/app.json) |
| 资源 / Resources | [dist.dgz](https://raw.githubusercontent.com/htyf-mp-community/demo/main/v2/plugin_kazumi/latest/dist.dgz) |

**发布步骤：**打包不等于发布。需要将选定平台的 `artifacts/ios/app.json` + `artifacts/ios/dist.dgz`，或 `artifacts/android/app.json` + `artifacts/android/dist.dgz` 上传到上述配置/资源地址。两平台的 bundle 不同，目前仅配置了一个资源 URL；需由发布方确定平台分发方案并分别验收，不能将两个不同压缩包同时覆盖到同一路径。此任务没有上传或修改远端。

**Deployment:** Building does not publish. Upload the selected platform's `app.json` and `dist.dgz` from `artifacts/ios/` or `artifacts/android/` to the configured URLs. The bundles differ by platform, while the current configuration provides one resource URL; the publisher must establish platform distribution and validate each platform. Two different archives cannot coexist at the same path. This task did not modify the remote release.

**本地真机调试 / Local device debugging**（需要兼容宿主、同一局域网、网络权限与开放端口；服务仅临时有效 / requires a compatible host, same LAN, network permission and reachable ports; URLs are temporary）：

```bash
cd /Users/dgz/code/github/Kazumi/htyf
node node_modules/@htyf-mp/cli/src/index.mjs debug --non-interactive --project "$PWD" --platform ios
# Android: replace ios with android
```

使用 CLI 输出的临时调试二维码；这不同于 README 的发布二维码。尚未进行设备连接验收。

Use the temporary debug QR printed by the CLI, distinct from the release QR embedded above. Device connection remains unverified.

**已验证的独立 iOS 模拟器调试 / Verified independent iOS simulator debugging:**

```bash
KAZUMI_DEBUG_PORT=8788 node scripts/serve-simulator.mjs
```

在“已添加 → 添加应用源”填写临时地址 `http://127.0.0.1:8788/source.json`。服务提供1.1.193，归档哈希已核对；193原生加载/播放/UI尚未验收。历史187版本、2+2结果和39集目录以及186实际播放证据单独保留。临时环回服务只在本机有效。

Use temporary source `http://127.0.0.1:8788/source.json`, serving 193 with verified archive identity. Native 193 load/media/UI acceptance remains pending. Prior187version/provider/chapter and186playback evidence is historical. Loopback is temporary and Mac-local.

## JavaScript 播放页解析与独立 iOS 调试：1.1.194

原版搜索／选集规则为 XPath 或 API，播放页通过 WebView 执行 JavaScript 并嗅探视频；`useWebview` 是保留的旧字段。目标此前对值为 false 的规则直接返回播放页地址，现改为与原版一样调用解析器。实际规则引擎、WebView 宿主和原版脚本端口的回归先失败，修复后通过。播放媒体 UA 也按原版在解析成功后选择规则 UA 或随机 UA；保留其他捕获头作为现有适配。完整检查 **303 套件／4736 测试**通过。

已有来源商店／导入流程处理 Kazumi JSON 规则；**独立 `.js` 规则的接口尚未明确，不能宣称支持**。本机旧样本为 XPath/API 规则，不代表任意 JS 规则。真实 WebView、站点脚本、Cookie 和独立规则格式仍需验证。

按用户要求，已在临时隔离副本中构建独立 React Native iOS 模拟器 App：`/private/tmp/kazumi-standalone-ios-a0k8hlw9/DerivedData/Build/Products/Debug-iphonesimulator/apps.app`，Metro 为本机 8098。该副本启用 Expo 自动链接、使用 iOS 16.4 并使用单独应用标识；原目标 `ios/` 未改。首版因 Hermes 调试符号缺失而闪退；替换匹配框架及补齐 Expo 启动后，最新版已在专用模拟器启动。首页搜索返回5部，规则管理显示18条，来源搜索31个结果，giriGiriLove加载39集且第一集显示解析成功。播放器显示26:00总时长，但仅观察到00:00，**实际画面、进度和全屏切换尚未确认**。宿主 SDK 在独立 App 中的能力也尚未验收。1.1.193 是修复 JS 路由之前最后一次 HTYF 双平台构建，194 未通过 HTYF 打包或发布。

The Source crawler has XPath/API modes and uses WebView JavaScript for playback-page sniffing. The legacy `useWebview: false` flag no longer skips that parser; regression covers the real engine, host and adapted Source scripts. Online media UA selection follows the Source rule/default choice; other captured headers remain an adaptation. **303 suites / 4736 tests** pass. Standalone `.js` rule formats remain unspecified and unsupported. A separate local RN iOS simulator app was built successfully in a temporary workspace with Expo autolinking, iOS 16.4, a separate bundle ID and Metro port 8098. After fixing Hermes and Expo startup, the independent simulator app opened, returned five search results, listed 18 rules and resolved one giriGiriLove episode from a 39-episode list. Duration displayed 26:00 but only 00:00 was observed; moving frames, progress, fullscreen and host-only APIs remain unverified. No 194 HTYF package was built or published.

证据 / Evidence: [解析与独立构建记录](.htyf-migration/evidence/js-source194-verification.json)。

## 全屏播放器生命周期：1.1.192 / Fullscreen player lifecycle

切换全屏或横竖屏时保持播放器外层 Provider 的类型和位置，避免 React 卸载并重建原生视频组件；同时保持全屏和普通模式原有安全区值。受控组件回归验证同一个视频实例、暂停状态和播放进度回调，页面回归验证解析中的全屏切换沿用原请求，解析调用保持一次。修复前两项回归分别复现了视频实例卸载和播放器重新挂载；这些测试不等同于实际设备播放验收。

TypeScript、ESLint 和 **303 套件／4730 测试**通过，iOS／Android 包以同一冻结输入构建。本机服务包及分享码已核对；公开配置为 **1.1.189**，远端归档读取超时，本次未发布。界面连接当前落在其他项目，未对其发送输入，**1.1.192 原生全屏切换及播放仍待验收**。完整 UI／交互与所有此前平台、爬虫和原生能力缺口继续开放。首次全量检查因测试文件未使用导入失败，修正后一次 Jest 运行出现段错误；单独重跑通过，记录均保留。

Build **1.1.192** retains the video subtree across fullscreen and orientation changes, preserving its player instance and existing inset semantics. Controlled React tests cover pause state, progress callbacks and a single in-flight resolver; actual native playback remains unverified. TypeScript, ESLint and **303 suites / 4730 tests** pass, with identical-input iOS and Android builds. The loopback package and QR were checked; public configuration remains **1.1.189**, the remote archive request timed out, and this build was not deployed. Earlier UI, crawler and native capability gaps remain open. The initial lint failure and a subsequent Jest segmentation fault are retained alongside the successful isolated rerun.

证据 / Evidence: [本轮验证](.htyf-migration/evidence/fullscreen192-verification.json)、[本机包](.htyf-migration/evidence/local-package192.json)、[原生范围](.htyf-migration/evidence/native-ui192.json)。

## 提示层变换定位：1.1.191 / Tooltip transform coordinates

可见Tooltip使用四个提示层角点及按钮中心/轴端点，逐UI帧换算到所属层的局部坐标，替换包围矩形原点相减。定位点为零尺寸、不占布局、不接收输入或可访问性聚焦；失效/平面退化时隐藏，首个有效UI测量前不闪在旧位置。原长按、释放1500ms、淡入淡出、滚动跟随与身份播报回归保持。

实际组件原有 **23失败／8通过** 的31项对照已记录。理想投影端口30项匹配原版，另1项非共面深度差异保留。审查进一步确认RN原生测量丢弃透视w：补充完整原版C++算术与实际组件边界检查。iOS算术模型18仿射例在原1e-6阈值内匹配，旧AABB算法其中12例偏离；7个child-perspective例仍不匹配。Android Float32误差最大4.2813e-5，原严格阈值保留为2/18匹配，没有改阈值冒充通过。**C++模型/理想端口不是设备或绘制验收。**

完整 **302套件／4726测试**、TypeScript、ESLint和同冻结输入双端构建通过；52项新检查中2项明确验证未解决差异仍存在，不能算作原版匹配。31项原版Dart参考、62项两平台C++算术输出已独立重跑；提取/控件端口/参数/测试类型错误及原始失败均保留，未算作产品反例。第三方完整方法/库来源与许可按原kernel和锁定归档核验，没有安装依赖。

**迁移仍未完成。**透视/完整4D需宿主提供正确绘制矩阵或投影点桥接，`TODO(htyf-native)`保留；不修改目标原生工程。变换键盘、真实测量/JSI/栅格/字体/手势/焦点/反馈及每帧8次测量成本仍未验收，所有此前UI/功能/爬虫/平台缺口继续开放。只读模拟器观测仍落在其他项目，没有发送输入或保存无关截图。191本机包/分享码已校验，公开配置为1.1.189，本轮远端资源GET超时；本任务未发布191。

Build **1.1.191** uses zero-size noninteractive overlay/anchor points to recover the owning overlay's local coordinates for affine transforms. Missing/degenerate measurements hide the visual;first valid UI measurements replace the old initial AABB fallback. Existing timing,scroll,keyboard and ownership regression expectations remain.

The31ideal-port checks initially show **23failures/8passes**. Thirty selected ideal outcomes match;one depth counterexample remains different. Independent review establishes that pinned RN measurement drops homogeneousw. Exact compiled C++ methods with explicit tree/type ports support18iOS affine matches and fix12old-AABB discrepancies. Seven child-perspective mismatches remain. Android Float32 reaches4.2813e-5error;the original1e-6gate remains2/18matches. **No ideal/C++port establishes actual device/paint acceptance.**

**302suites/4726tests**,TypeScript/ESLint and identical-input dual builds pass. Of52newchecks,two deliberately retain knownlimitations and do not count as Source parity.31Dart references and62C++outputs are rechecked;setup/type/harness errors and product failures are preserved distinctly. Source methods/kernel/archive/license are traced without dependency installation. **Full UI/interactions/features/crawler migration remains incomplete.** Perspective/full4Drequires a native paint-matrix/projected-point bridge;transformed keyboard,actualmeasure/JSI/raster/fonts/gestures/focus/feedback/performance and every prior gap remain open. No191native input/acceptance is claimed;the observed simulator shows another project. Loopback/QR match191;public config is1.1.189and the fresh remote archiveGETtimed out. This task did not publish.

证据 / Evidence: [本轮记录](.htyf-migration/evidence/tooltip191-data.json)、[原版/端口/复跑](test-support/source-tooltip191/README.md)、[原生算术与差异](.htyf-migration/evidence/tooltip191-native-comparison.json)、[审查处置](.htyf-migration/evidence/tooltip191-independent-review.json)、[原生范围](.htyf-migration/evidence/native-ui191.json)。

## 解析 UA 与快速选集隔离：1.1.190 / Resolver UA and request ownership

按原版移动端控制器初始化逻辑，在首次解析时随机选择并沿用WebView UA；规则指定的UA仅用于媒体播放器。旧请求已出队的超时回调现在检查请求归属，不会误伤新选集或重试。现代脚本回传的浏览器UA也不能覆盖显式规则媒体UA，头名按大小写无关比较，其他传输元数据保留；播放偏移注释修正为秒。

真实React宿主24项回归先有 **22失败／2通过**，UA修复后剩3项旧超时失败；审查另发现请求头覆盖，新增4项生产脚本消息→宿主→引擎回归先全部失败。修正后完整 **301套件／4674测试**、TypeScript和ESLint通过。23项实际Dart参考保留完整原版init/loadUrl、媒体头方法及解析服务，原生／RNG／事件边界使用显式端口。审查的Important与夹具复现文档Minor均处理，失败日志保留。

189中间包已冻结保留。只读远端检查发现同为189的实际bundle内容不同，故最终配置使用190；两端190为同一冻结输入构建。二维码解码、当前包与本机8788归档哈希已核验。**本任务未发布；远端实际版本与归档以本轮记录为准。**CUA连接恢复，但专用名称窗口实际为其他项目，未继续操作或声称190已原生验收。

**完整迁移仍未完成。**默认媒体UA／其他头适配与原版仍有差异；控制器复用/脚本切换、content blockers、代理/Cookie/CAPTCHA、Tooltip一般变换、shader/网络差异、完整UI交互和N1–N10等缺口继续开放。原Flutter658文件、依赖与原生工程未改。

Build **1.1.190** selects a random navigation UA once per controller, keeps explicit rule UA for media playback, and scopes queued timeout callbacks to their originating request. Case-insensitive captured-header merging preserves explicit rule UA and unrelated transport metadata. Offset documentation now uses seconds.

Twenty-four real-host checks initially show **22failures/2passes**;the UA-only change leaves3timeout failures. Independent review finds a further modern-message header overwrite;4production-script→host→engine cases first fail and then pass. **301suites/4674tests**,TypeScript and ESLint pass. Twenty-three actualDart references execute complete Source methods/service with explicit native/RNG/event ports. Review findings are addressed; all failing evidence remains. These are selected semantic checks, not native/browser/network/UI parity.

The189intermediate is preserved. Fresh remote189contains a different bundle, so final190avoids same-version collision. Identical-input190dual builds, QR decoding and loopback archive identity pass. This task did not publish. The named simulator window contains another project after CUA reconnects;no190native acceptance is claimed. **Full UI/interactions/features/crawler migration remains incomplete**,including default media-UA/header differences and every previously recorded gap. Source658/dependency/native files are unchanged.

证据 / Evidence: [本轮记录](.htyf-migration/evidence/sniffer190-data.json)、[原版参考与复跑](test-support/source-sniffer189/README.md)、[审查](.htyf-migration/evidence/sniffer189-independent-review.json)、[远端同版本差异](.htyf-migration/evidence/remote189-contents-comparison.json)、[原生范围](.htyf-migration/evidence/native-ui190.json)。

## 请求、章节与Cookie地址语义：1.1.187 / Crawler URI semantics

请求地址、POST查询、章节归一化、播放页查询合并、校验和Cookie域名改用完整原版 `normalizeEpisodeUrl`、锁定Dio URI getter与Dart URI运行时。保留点路径、相对地址、查询重复键/顺序、空白、Unicode、显式/默认端口和异常；不再依赖此处的WHATWG URL setter。Dart2JS整数入口接入已有原版VM int64解析器，避免端口精度损失和溢出误接收；整数只在私有运行时传递。

生产入口原有 **284失败／160通过** 的444项回归现通过；完整检查为 **299套件／4646测试**。1186项预声明Dart参考重跑一致，独立审查补充15368项畸形/随机地址经生产导出入口复跑无差异。476个不可扩展宿主对象和全局描述符逐次保持不变。生成器新增一个函数包装器先被隔离保护拒绝，完整检查后重定向到私有原型；最初测试Node类型导入问题、数字键比较器问题、旧45端口差异及所有失败原型仍保留。**这些是选定语义证据，不证明所有原生URI、网络或UI等价。**

同冻结输入的iOS／Android **1.1.187** 构建、许可与分享码验证通过。独立模拟器原始AX确认187，两个公共来源各2条结果，giri39集目录；进入播放器时显示“视频资源解析中”，随后界面工具 `native pipe closed`，新版视频画面/时间/退出未验收，186实际播放证据保留为历史。中断后8788已确认ECONNREFUSED，恢复仅绑定127.0.0.1的服务并核对187归档哈希；公开配置仍 **1.1.163**，未发布。

**完整UI／交互1:1、所有来源／原生播放／平台功能迁移仍未完成。**原Flutter658文件、依赖及原生工程未改；Tooltip一般变换、shader/网络/真实来源差异、Cookie/CAPTCHA与N1–N10等原有缺口继续保留。

Build **1.1.187** uses complete Source/Dio and Dart URI semantics at crawler request/POST/query/episode/validation/cookie boundaries, with a private native-VM int64 parser port. The444production regressions originally had **284failures/160passes**; **299 suites/4646 tests** now pass. **1186** retained actualDart references and **15368** independent-review operations match;476protected host objects/global descriptors remain unchanged. Old counterexamples, comparator/harness errors and compiler-guard rejection remain preserved. This supports selected URI semantics, not fullnative/network/UI equivalence.

Identical-input dual builds/notices/QR pass. Raw simulator AX confirms187,2+2public results and39episodes. The187player was resolving before the native UI pipe closed; no187video frame/time/exit acceptance is claimed. The stopped8788loopback service was restored only afterECONNREFUSED and its187archive identity rechecked. Public release remains **1.1.163**, not deployed. **Full UI/interactions/features/crawler/native/platform migration remains incomplete**; source658/dependencies/native files are unchanged.

证据 / Evidence: [本轮记录](.htyf-migration/evidence/uri187-data.json)、[原版与适配](test-support/source-uri187/README.md)、[来源校验](test-support/source-uri187/provenance.json)、[原生范围](.htyf-migration/evidence/native-ui187.json)、[独立用例复跑](.htyf-migration/evidence/uri187-review-replay.json)。

## 公共片源检索与播放修复：1.1.186 / Public provider search and playback

修复真实模拟器的 `TypeError: Function is not a constructor`：HTYF沙箱将全局 `Headers` 包成不可构造的箭头函数，XHR收到200或403正文后仍在创建响应头时失败。185诊断包确认只有Headers不可构造，完整宿主包装代码和脱敏调用栈保留。最初回归夹具误混用了accessor/value描述符，纠正后两项用例均复现真正构造错误；该夹具错误未作为产品反例。

186在模块内复用已安装RN依赖whatwg-fetch3.6.20的完整Headers代码，保留校验、大小写、重复头合并、增删改查和迭代；不安装fetch polyfill、不修改全局或原生文件、不安装/升级依赖。完整MIT许可随源码及两端bundle保留。成功响应与403验证码头回归均由红转绿；临时185日志移除，中间包/输入保留。

**独立模拟器实际1.1.186通过：**giriGiriLove／moonci各2条结果，总4条；进入giri第一季取得39集；第1集出现实际变化的视频画面，媒体时间为 **00:44／26:00**。随后用宿主关闭按钮返回“已添加”，结束调试流量。这里只证明选定来源/剧集的实际链路；自动隐藏HUD的暂停/返回尝试未证明成功，不能据此关闭全部交互验收。四条旧本地测试规则因服务未运行而失败，未伪造成功。

TypeScript、ESLint及 **296套件／4082测试**通过，双平台同冻结输入构建与分享码校验通过，原Flutter658文件及原生工程未改。公开地址仍 **1.1.163**，未发布186。独立URI原型补比108例后有 **45项差异**，包含int64溢出端口；原型未进入生产，旧点路径回归仍红。**完整UI／交互1:1、所有来源／播放／平台功能迁移仍未完成。**

Build **1.1.186** fixes real XHR completions failing on the sandbox's nonconstructible global Headers arrow. It uses the complete existing RN whatwg-fetch3.6.20 Headers implementation privately, retaining normalization/merge/iteration behavior and MIT notices, without global/native/dependency changes. Both200/403regressions first fail and then pass; the initial descriptor fixture error is retained separately. Native185 diagnostics and artifacts remain intermediate evidence.

The owned **186** simulator returns **2+2 public results**, loads **39episodes** from giri, and plays the selected first episode with changing frames and **00:44/26:00** media time. The host close control returns to the added-app list. This is selected-route acceptance; auto-hiding HUD pause/back attempts, all providers/episodes/Android/native clocks/cookies/CAPTCHA and complete UI/interactions remain unaccepted. **296 suites/4082 tests** and identical-input dual builds pass. Source658/native files remain unchanged; public release is still **1.1.163**, not deployed. A separate URI prototype's108extra boundary cases reveal **45differences** and remain outside production.

证据 / Evidence: [本轮记录](.htyf-migration/evidence/provider186-data.json)、[根因](.htyf-migration/evidence/provider186-root-cause.json)、[完整Headers来源](.htyf-migration/evidence/provider186-headers-provenance.json)、[实际片源与播放](.htyf-migration/evidence/native-ui186.json)、[未完成URI原型](test-support/source-uri184/PENDING.md)。

## 首页番剧搜索复核：1.1.184 / Homepage search repair

首页搜索修复已在独立模拟器的 **1.1.184** 实测：新提交“葬送的芙莉莲”返回 **5 条**，换词“海贼王”返回 **20 条**，显式加载下一页后为 **40 条**。点开“航海王”进入详情、返回保留关键词与40条分页结果也通过。菜单版本、完整 AX 与搜索截图已保存；输入使用原生可访问性 setValue 后点放大镜，完整中文 IME／键盘 Return 尚未验收。

沿用167／177修复：缺少发行版签名凭据时，仅将受保护的公开搜索请求发往同一官方公开 API；避免给 React Native 只读 URL.hostname 赋值而仍留在镜像。实际旧版请求 **401／0条**，当前默认镜像设置与直连均 **200／20条**；没有要求用户登录，也没有传递账号 Token。UI 继续保留 Flutter 搜索结构与交互。

TypeScript、ESLint及 **295 套件／4080 测试**通过；iOS／Android 用同一冻结输入构建，分享码已刷新。183片源诊断包保留为中间证据，临时日志已从184移除；独立 URI 原型及1个仍失败的提供方地址归一化用例明确保留为待办，未进入生产或计入已通过回归。实际182片源构造错误仍需另外修复。

公开配置仍为 **1.1.163**，本轮未发布；本机 `http://127.0.0.1:8788/source.json` 已核验提供184包。**完整UI／交互1:1、片源／播放及迁移仍未完成。**

The owned simulator runs **1.1.184**: a new Frieren query returns **5**, a replacement One Piece query **20**, and explicit pagination **40**. Opening One Piece details and returning preserves the query and40results. Version AX, raw result trees and screenshots are retained. AX setValue plus the search button was used; native keyboard/IME/Return remains pending. The existing167/177 fix routes only protected public search to the official public API and avoids the RN read-only hostname setter. Fresh actual archived-before/current requests return **401/0 vs200/20**. **295 suites/4080 tests**, TypeScript/ESLint and identical-input dual builds pass. Temporary183 provider diagnostics are removed; the independent provider URI draft and its red normalization case remain explicitly pending. No deployment occurred; public release remains **1.1.163**. Complete UI/interactions/features/provider/playback parity remains open.

证据 / Evidence: [搜索验证](.htyf-migration/evidence/home184-data.json)、[原生记录](.htyf-migration/evidence/native-ui184.json)、[实网前后对照](.htyf-migration/evidence/search-home-repro184.json)、[未完成URI原型](test-support/source-uri184/PENDING.md)。

## 现代解析脚本与iframe桥接：1.1.182 / Mobile parser and frame bridge

移动端解析改为复用实际 Dart 输出的6段原版脚本：iOS在文档结束时扫描video／iframe，Android在文档开始时安装观察器；blob／XHR按原版读取HLS正文后确认。移除fetch仅凭扩展名抢先上报、额外轮询、额外iframe WebView及导航扩展名确认，现代回调按原版条件保留原始地址。加载／结束脚本通过WebView文档注入属性接入，主框架范围、禁用缓存与媒体手势设置按原版移动端对齐；原版iOS主框架lazy属性清理也保留。

**50个脚本场景＋20个现代回调对照通过**，其中两个iOS子框架用例在适配前均丢失地址。检查锁定版本原生源码后，补齐子框架到已注册WK消息处理器的传递路径；未修改原生文件或依赖。源脚本字符串按字节保留，只有桥接、请求头携带与重复注入保护是目标适配。它们使用真实LinkeDOM节点及显式网络／观察器／时钟／框架端口，**不证明真实WebView、Cookie、调度或播放等价**。TypeScript、ESLint及 **295套件／4080测试**通过，同输入iOS／Android构建完成。

最初48场景全部有差异，包含失败／非HLS请求被提前当作视频源。记录器dynamic访问Dart enum扩展属性及跨JS上下文对象比较问题已修正，旧声明／脚本／日志保留。1.1.181曾通过双构建与4078测试，随后发现子框架缺口，原包／输入和2失败／48通过的反例保留；最终修复使用独立版本1.1.182，避免同版本不同代码。

独立模拟器已实际更新并打开首页，菜单显示 **1.1.182**。版本字段按真实工具输出摘录，完整原始更新提示AX已保存；随后版本AX／截图采集因窗口切到其他项目被拒绝，没有声称保存完整版本截图。**原生iframe／真实片源提取／播放及Dart URI分支仍未验收**；完整控制器复用／日志、原版随机UA、内容拦截、代理、Cookie／CAPTCHA及网络阶段时钟继续开放。**复杂缩放／旋转／透视仍需坐标适配代码**，所有既有shader／网络／moonci反例和平台缺口保留。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。**原Flutter658文件、依赖与原生工程未改。公开配置仍为**1.1.163**，未发布182；本机 `http://127.0.0.1:8788/source.json` 提供与最终182 iOS归档哈希一致的包。公开二维码不能验证未发布的本地代码。

Build **1.1.182** reuses six byte-identical original Dart-emitted mobile scripts, with platform document phases, Source body-confirmation/observer behavior and raw modern callback values. It removes premature extension-only fetch/navigation acceptance and extra polling/iframe WebViews. **50script scenarios plus20actualDart callbacks** match the selected traces/outcomes;two child-frame failures pass through the existing WK message handler adapter. Header transport and repeated-hook guards remain explicit adaptations. **295 suites/4080 tests**, TypeScript/ESLint and frozen dual builds pass. Controlled LinkeDOM/network/observer/clock/frame ports are **not native WebView/playback equivalence**.

The owned simulator updated and displayed182/home;selected version AX fields are transcribed and the raw update prompt is saved. Later guarded version screenshots were rejected after window drift. **Native iframe/provider/media/URI execution and full UI/interaction/features/crawler parity remain incomplete.** Source controller reuse/logging/random UA/content blockers/proxy/cookies/CAPTCHA,phase clocks,general tooltip transform code,andall prior shader/network/live-provider/platform gaps stay open. The intermediate181build and counterexamples are preserved. No deployment occurred;public release remains**1.1.163**.

证据 / Evidence: [本轮记录](.htyf-migration/evidence/sniffer182-data.json)、[48场景](.htyf-migration/evidence/sniffer182-comparison.json)、[子框架](.htyf-migration/evidence/sniffer182-frames-comparison.json)、[原版与适配边界](test-support/source-sniffer181/README.md)、[来源校验](test-support/source-sniffer181/provenance.json)、[原生范围](.htyf-migration/evidence/native-ui182.json)。以下为历史检查点。

## 视频地址与解析生命周期：1.1.180 / Media URI and lifecycle

旧版 iframe 视频解析改为执行完整原版函数及 Dart URI 逻辑：保留最后匹配参数、重复键、相对地址、Unicode／转义和异常语义。Legacy 回调按原版大小写敏感过滤及“解码后地址改变”条件接收，不再额外接收未改变的直链。页面／资源加载错误继续等待解析；组件退出会取消待处理请求，旧句柄在退出后立即拒绝，播放偏移单位修正为秒。

193 例预声明的实际原版 Dart 地址／回调参考与生产代码选定结果全部一致；另 5 例完整原版服务由显式原生控制器端口执行，真实 React 宿主覆盖取消、替换、退出与成功偏移。取消使用目标现有错误类适配，没有声称异常字符串、异步卸载顺序或真实 WebView 等价。TypeScript、ESLint及 **293套件／4006测试**通过；相同输入 iOS／Android 构建完成。

编译 URI 运行时的函数原型、Object isolate 表与分派缓存已隔离到模块内，173 例逐次检查的 476 个宿主对象及全局描述符不变；不使用动态代码生成或新增依赖。Dart BSD 许可已保留在源码与两端运行包。Hermes 只完成字节码编译，该工具不支持执行，未算作原生运行验收。早期不安全缓存方案、8 例中的 5 个真实差异，以及测试参数／计时器／清理 lint 修正前记录均保留。

独立模拟器实际 177 新提交“葬送的芙莉莲”后显示 **5 条**匹配结果，完整 AX／截图及版本记录已保存；这补充了搜索证据。重启加载 180 前连接又切到其他项目，归属检查拒绝输入。**180 原生 URI、真实 WebView 提取与播放尚未验收**；现代脚本／导航、缓存／UA／Cookie／CAPTCHA、网络阶段时钟和平台功能仍有代码与验收缺口。**复杂缩放／旋转／透视仍需坐标适配代码**，既有 shader／网络反例、moonci 实网差异和完整 UI 缺口继续开放。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。**原 Flutter 658 文件及原生工程不变。公开配置仍为**1.1.163**，未发布 180；本机 `http://127.0.0.1:8788/source.json` 提供与 180 iOS 归档哈希一致的调试包，公开二维码不能验证未发布代码。

Build **1.1.180** uses the complete original media decoder and Dart URI semantics, including last matching/duplicate query parameters, relative wrappers, Unicode/escaping and URI errors. Legacy guards/changed-value acceptance match Source; load errors keep waiting, unmount cancels pending work and disposed handles reject. **193 actual Dart URI/callback cases**, plus **5 complete Source service cases** with explicit controller ports, support the selected outcomes; cancellation uses the existing target error adapter. **293 suites/4006 tests**, TypeScript/ESLint and frozen dual builds pass. Runtime function prototypes/isolate/dispatch caches are private;173operations preserve476checked host objects and global descriptors. Dart notices ship in both bundles. Hermes compilation is not execution.

A fresh owned **177** search for “葬送的芙莉莲” displays **5 matching titles**, with full AX/screenshots and version evidence. The180restart was rejected before input after window drift. **Native180URI/WebView/media acceptance and full UI/interaction/features/crawler parity remain incomplete.** Modern scripts/navigation/cache/UA/cookie/CAPTCHA, network clocks, platform features and general tooltip transform code remain open; prior shader/network/live-provider counterexamples are retained. No deployment occurred;public release remains**1.1.163**.

证据 / Evidence: [本轮记录](.htyf-migration/evidence/media180-data.json)、[193例生产对照](.htyf-migration/evidence/media180-extended-comparison.json)、[原版与运行时范围](test-support/source-media180/README.md)、[来源校验](test-support/source-media180/provenance.json)、[原生边界](.htyf-migration/evidence/native-ui180.json)。以下为历史检查点。

## 真实片源复核179（构建仍为1.1.178） / Provider routing audit

此前xfdmnext差异已定位到诊断环境：Dart默认使用现有环境代理，Node Fetch默认直连。相同代理策略下，原版／目标均搜索3条并取得1113集；sorani均19条／5集，选定数据与诊断一致。双方直连时xfdmnext均失败，但错误文本仍不同。NodeHTTPS、显式gzip诊断未解决直连失败；未据此修改生产传输或植入本机代理。

另外16条也按相同网络策略补测，合计18条：原版15条搜索／14条章节成功，目标16／14。仍保留moonci实网差异：原版搜索403，目标搜索成功后章节403。以6份实际成功及200／403响应，经完整未改原版默认执行器／Dio、目标Fetch和实际RN-XHR-JS经NodeHTTP桥回放，两分支结果／日志全部一致，共18次真实环回HTTP；选定请求URL／方法／接收正文与显式请求头一致。这不证明两端真实网络、验证码或视频提取等价。

新增6项回归，TypeScript、ESLint及**291套件／3805测试**通过。生产源码／依赖／配置／原生工程无变化，复用输入仍完全一致的178双平台产物；没有虚增构建版本。初始比较把日志记录字段键的排列误判为差异，脚本／输出已保留，现按字段／值／类型比较并保持数组顺序；真实moonci与直连错误文本差异未删除。原版658文件、旧173反例及所有既有网络／shader证据保留。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。**实际设备的片源／cookie／CAPTCHA／视频提取、网络阶段时钟、媒体／平台，以及178复杂绘制矩阵等代码与原生缺口继续开放。界面仍切到其他项目，本轮未操作其他应用内容；最近实际确认177为历史证据。公开包新核对仍为**1.1.163**，本任务未发布。

Audit179 keeps build1.1.178 unchanged. Paired routing exposes an environment-proxy/direct confound: both engines return3search results/1113episodes forxfdmnext and19/5forsorani. Across18public rules,Source has15search/14chapter successes,target16/14;moonci's403/200live response difference remains. Six matched-response cases agree in complete originalDio andtargetFetch/RN-XHR-JS over18loopback requests;selected supplied wire fields match. **291 suites/3805 tests** pass with6new regressions. Existing178artifacts are reused with identical production inputs. **Full native/UI/features/crawler parity remains incomplete.** No deployment occurred;public release remains**1.1.163**.

证据 / Evidence: [本轮记录](.htyf-migration/evidence/provider179-data.json)、[同网络策略全18条](.htyf-migration/evidence/provider179/all-comparison.json)、[两条规则对照](.htyf-migration/evidence/provider179/paired-comparison.json)、[原版与回放范围](test-support/source-provider179/README.md)、[来源校验](test-support/source-provider179/provenance.json)。以下为历史检查点。

## 长按提示位置跟踪：1.1.178 / Tooltip target tracking

提示层改为在UI帧上同步测量按钮和所属页面，并用原版positionDependentBox定位。滚动或页面平移后更新坐标，目标不可测／零尺寸时隐藏，恢复后继续定位；当前页面尺寸与键盘遮挡参与计算，不重复播报。首次UI测量前保留初始布局测量，之后以UI测量为准。没有在共享历史测试端口上全局改行为。

4项实际组件回归在旧代码上失败（原13项仍通过），修复后17项全部通过。另重新执行78例原版Dart状态／位置参考，与旧Source输出字节一致，目标全部匹配；这些端口不执行完整Flutter控件或真实JSI。TypeScript、ESLint、**290套件／3799测试**及同输入双端构建通过。

**复杂缩放／旋转／透视仍需坐标适配代码**：当前原生接口提供绘制包围矩形，不能据此重建逆绘制矩阵或透视中心。178原生长按／滚动／帧与绘制未验收；界面只读检查仍落在其他项目，未发送输入。最近实际确认运行177，首页“海贼王”放大镜搜索20条为历史证据，不能算作178提示验收。完整手势竞争、全局焦点、反馈、字体与所有原有UI／功能／爬虫／平台缺口继续开放。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。**公开包仍为**1.1.163**，本任务未发布178。658个原Flutter文件及原生工程不变；177搜索修复、176真实失败和既有网络／shader反例保留。

The tooltip now reads target/route measurements on UI frames, follows scrolling/translation, hides invalid measurements and recovers without re-announcing. Four real-component regressions fail before and pass after;78fresh originalDart state/position cases match through explicit ports. **290 suites/3799 tests**,TypeScript/ESLint and frozen dual builds pass. **General scale/rotation/perspective coordinate adaptation still needs code.** Native178frames/gestures/paint remain unaccepted;the last owned runtime/search confirmation is177. **Full UI/interaction/features/crawler parity remains incomplete.** Public release**1.1.163**was not updated.

证据 / Evidence: [本轮记录](.htyf-migration/evidence/tooltip178-data.json)、[原版与测量边界](.htyf-migration/evidence/tooltip178-source-contract.json)、[原版78例对照](.htyf-migration/evidence/tooltip178-comparison.json)、[原生范围](.htyf-migration/evidence/native-ui178.json)。以下为历史检查点。

## 首页番剧搜索复核：1.1.177 / Homepage anime search

本轮在独立模拟器实际176重新复现“海贼王”0条，日志为HTTP401。根因是原生URL的hostname只有getter，旧地址改写未生效，请求仍发往需要签名的镜像。177直接构造官方目标地址，避免修改URL属性；实际React Native URL实现的2项回归修复前失败、修复后通过。默认／直连的生产代码在线请求均HTTP200、20条；首页会话/API、卡片与详情导航的受控回归也通过，相关4套件／26项。普通镜像、自定义地址与用户偏好保留，不伪造签名或转发账号令牌。

本地1.1.177通过TypeScript、ESLint、**290套件／3795测试**及相同输入的iOS／Android构建。独立模拟器已同步177，菜单版本有原始AX／截图；原生输入填入“海贼王”后点击放大镜，实际显示20部，包含“海贼王女”“航海王”等匹配结果。结果字段按实际工具输出摘录记录；随后截图采集因系统菜单／跨项目切换被校验拒绝，未冒称保存完整结果截图。早先合并粘贴／Return实际提交了空查询，未算作关键词验收。完整IME、非空关键词Return、详情／历史重查、分页与Android仍待验收。

公开配置新确认仍为**1.1.163**，尚未发布此修复包。`http://127.0.0.1:8788/source.json`已提供177，仅同机临时服务有效；公开二维码不能加载尚未发布的本地代码。176的实际0条／401反例、修复前RN回归失败、整包检查与两端构建均保留。新增原生问题说明了单凭Node测试不足以验收搜索。

177保留了正在进行的长按提示迁移：100毫秒按下、500毫秒长按、松开后的延迟／清理、独立路由提示层等受控测试通过。**提示随滚动移动的锚点跟踪仍需实现**；全局焦点模式、完整手势竞争、原生绘制／反馈／语义也未完成。本轮因用户优先要求搜索，未将这些代码与原生缺口冒称完成。首次整包检查的测试键盘订阅类型错误及提示层清理闭包错误、修正前代码和日志均保留。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。**既有真实片源差异、网络阶段时钟、媒体／下载／平台、字体／阴影／shader反例继续保留。原Flutter658文件与原生工程不变。

Native176 reproduced HTTP401 and no search results: its getter-only URL.hostname left the mirror address unchanged.177 constructs the official URL directly. Two regressions using the actual React Native URL fail before and pass after; **290 suites/3795 tests**, TypeScript/ESLint and frozen dual builds pass. The owned simulator confirms177 and a magnifier search for “海贼王” returns20matching titles. Selected result AX fields are transcribed from the tool output; later guarded screenshots were rejected after window drift. Full IME,verified nonempty Return,detail/history requery,pagination andAndroid remain pending. Public release**1.1.163**was not updated. Partial Tooltip code still needs scrolling-anchor tracking and native gesture/focus/paint/feedback equivalence. **Full UI/interaction/features/crawler parity remains incomplete.**

证据 / Evidence: [搜索对照](.htyf-migration/evidence/search-home-repro177.json)、[本轮记录](.htyf-migration/evidence/search-home177-data.json)、[原生范围](.htyf-migration/evidence/native-ui177.json)、[构建](.htyf-migration/evidence/frozen-build-1.1.177.json)、[远端身份](.htyf-migration/evidence/remote-release177.json)。以下检查点为历史记录。

## 搜索图标按钮检查点：1.1.175 / Search icon buttons

搜索、筛选、日期选择与图片搜索中的标准图标按钮已改用原版Material3结构：48×48点击区内放置40×40Material，外围留白点击按原版重定向到中心，实际图标内部点击保留局部坐标。按下／悬停／焦点有独立状态层与涟漪，取消不搜索；焦点激活保留100毫秒按下状态，前景沿用独立动画。174输入与按钮的独立语义分组保留，角标跟随当前主题。

原版编译应用内嵌框架中的完整_IconButtonDefaultsM3与_RenderInputPadding类未经改写，在明确Color／主题／Render端口下执行：96组状态、1152个点击点结果与目标一致。旧实际组件4项失败已保留，修复后通过；另97项回归覆盖原版结果。**286套件／3697测试**、TypeScript／ESLint及同输入iOS／Android构建通过。既有页面会话测试只隔离新增图标原生绘制依赖，原断言保留，不能作为原生墨水验收。测试前像重建的局限已如实记录，未冒称预先归档。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。**175实际加载、输入／提交／结果与原生按钮几何／触摸／墨水尚未验收；长按提示、反馈映射和全局焦点模式仍需实现或对齐，并非仅缺测试。真实provider／captcha／cookie、网络阶段时钟、媒体／下载／平台、字体／阴影／shader差异继续开放。首页官方公开接口修复保留，最近在线实测为173，两种偏好各20条；本轮未把历史在线证据算作175原生结果。独立设备Booted，最近实际确认运行173。远端仍**1.1.163**，未发布本地包。

Standard search/filter/date/image-search icon buttons now use a40pt Material inside a48pt mobile tap target, centered padding redirects, separate state/ink owners and correct confirm/cancel/focus-activation behavior.96unchanged SourceDartclass cases and1152hit points match with explicit color/theme/render ports;4actualcomponent regressions and97reference/guard checks pass.**286suites/3697tests** and frozen dual builds pass.**Full UI/interaction/features/crawler migration remains incomplete.** Native175load/input/gestures/pixels are pending;tooltip/feedback/globalfocus and fullThemeData alignment still need work. All previous network/provider/media/platform/shader counterexamples remain. No deployment occurred.

证据 / Evidence: `.htyf-migration/evidence/icon175-data.json`, `icon175-source-contract.json`, `icon175-code-review.json`, `icon175-comparison.json`, `native-ui175.json`, `frozen-build-1.1.175.json`, `final-check175.json`, `test-support/source-icon175/provenance.json`.

## 首页搜索与片源检查点：1.1.174 / Homepage search and providers

首页番剧搜索修复已保留，实际生产入口新复测“海贼王”：默认／直连偏好均HTTP200、20条结果。原默认镜像搜索返回401，当前采用官方公开接口，不伪造签名。独立模拟器新确认本地1.1.173运行、首页打开搜索页；其搜索栏把输入与图标操作合并成一个无障碍节点。1.1.174已让输入框与按钮独立暴露，布局和回调不变；界面连接随后切到其他项目，切回报控件ID失效，故174输入／提交／结果导航仍待原生复测。

本轮还以18条真实公开片源规则搜索并取首条结果章节：目标15条搜索／14条章节成功，修正记录器后的原版16／15；sorani错误与xfdmnext传输结果仍不同，单独重试xfdmnext仍失败。31份目标HTTP响应＋2份原版成功响应，经实际原版默认执行器／Dio与目标Fetch、实际RN-XHR-JS经NodeHTTP桥回放，33例每分支结果和日志一致，99次真实环回HTTP，选定请求字段一致。实际原版VM另16个表达式用例发现并修复7处字符串转义差异。初始Source记录器自身Map类型错误及修正前反例均保留，不作为原版应用失败。

TypeScript、ESLint、**284套件／3596测试**及同输入iOS／Android构建通过。**完整UI／交互1:1、功能与爬虫迁移仍未完成。**真实captcha／cookie配置、原生网络／时钟、媒体／下载／平台、字体／阴影／shader差异等继续开放；回放不证明真实传输或完整UI等价。658个Flutter文件与原生工程不变。远端仍**1.1.163**，本地验证包未发布。

Homepage search remains fixed: fresh production requests for “海贼王” return HTTP200 and20rows with either preference through the official public API. The independent simulator freshly confirmed runtime1.1.173 and Home→Search navigation.174 exposes the editable field and its action buttons separately without changing layout/callbacks; native174typing/submission/results remain pending after window routing failed. **284suites/3596tests** and frozen dual builds pass.

18real public provider rules were executed by each engine: target15search/14chapter successes, corrected Source16/15. Two live transport/error discrepancies and the explicit failed retry remain open.33captured-response cases match outcomes/logs in the original engine/Dio and both target branches over99actual loopback HTTPrequests;16originalVM expressioncases now match after7escape fixes. Recorder faults and all prior counterexamples remain available. **Full UI/interaction/features/crawler migration is incomplete.** No deployment occurred.

证据 / Evidence: `.htyf-migration/evidence/provider174-data.json`, `provider174-source-contract.json`, `provider174-code-review.json`, `search173-online.json`, `provider173/live-comparison.json`, `native-ui174.json`, `frozen-build-1.1.174.json`, `final-check174.json`, `test-support/source-provider173/provenance.json`.

## XPath 语义检查点：1.1.172 / XPath semantics checkpoint

本地**1.1.172**按原版xpath_selector3.0.2移植选择器／复合条件求值流程，修复搜索、章节及验证码解析中的根节点、属性／函数结果、分组顺序、条件筛选和诊断差异。原版允许的部分路径与空词法组按原版执行，上一轮2例XPath差异已消除。补充Source时期HTML的普通template元素、HTML片段序列化和显式Document上下文；64位整数／部分表达式算术按实际Dart结果处理。未添加依赖、原生代码或全局原型修改。BSD／MIT许可已核对随两端运行包保留。

TypeScript、ESLint及**282套件／3545测试**通过；iOS／Android同输入构建完成。独立预声明的221例实际原版DartVM查询／搜索／章节／验证码结果与目标一致，并在独立复制的原版环境再次执行、输出字节一致。完整原版引擎另67例经真实Dio／默认执行器与目标Fetch及实际RN-XHR-JS经NodeHTTP桥回放，每分支结果／日志全部一致，本次144真实环回HTTP，选定显式请求字段一致。旧171解析器在原始156例选定字段中有94例差异，保留了完整旧代码和对照；原API无attrs输出，旧版查询对照明确不比较该字段。221查询例＋67引擎例合计288个原版用例。Source658文件和原生工程不变。

原始3540测试双构建通过后，额外Document5例发现4个差异，修复后再次验证；许可检查随后发现许可尚未入包，现已补入并以最终输入重新构建。两份早期构建／快照／反例及被淘汰的Dart2JS全局运行时方案均保留。首页搜索修复代码未变，最近在线验证为171，两种线路各HTTP200／20条；未把旧在线结果称作172新原生验证。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。**有限用例不能证明所有畸形表达式／类型错误／算术边界／HTML变体；真实provider／captcha／cookie配置、原生网络／阶段时钟、慢响应头／24秒预算／textfallback、UI帧／键盘／字体／阴影、媒体／下载／平台和shader9组差异仍开放。同输入摘要`9bf947c31612fa96320a6e578de7988ef280935cf55be9340775c3c6b5c4a7c3`。独立设备Shutdown，最后历史确认153，本轮没有172原生界面输入／运行证据。远端**1.1.163**，任务未发布本地包。

Local**1.1.172**ports the Source selector/compound-expression semantics and its era's HTML template/fragment/document-context behavior into pure TypeScript.**282suites/3545tests**and frozen dual-platform builds pass.221actual unmodified DartVM query/strategy cases match and reproduce byte-for-byte in an independently copied reference. Another67complete-engine/default-executor/Dio cases match both target Fetch and actualRN-XHR-JS-with-NodeHTTP branches on outcomes/logs across144realHTTPrequests;selected supplied wire fields match. The previous two XPath discrepancies are resolved;94legacy comparison differences,intermediate green builds,new counterexamples and the rejected Dart2JS prototype are retained. Both bundles carry the originalBSD/MITnotices. Homepage search code and previous171live20row proof remain unchanged;no fresh172native acceptance is claimed.

**Full UI/interaction/features/crawler parity remains incomplete.** Finite parser fixtures,explicit engine native-cookie/config ports and the Node bridge do not establish exhaustive grammar/HTML/native/provider/profile/timing or widget parity. All retained platform/media/download/UI/shader gates remain open. This task did not publish the package.

证据 / Evidence: `.htyf-migration/evidence/xpath172-data.json`, `xpath172-source-contract.json`, `xpath172-code-review.json`, `xpath172-comparison.json`, extra/expression/numeric/properties/document comparisons, `xpath172-engine-real-comparison.json`, `xpath172-wire-comparison.json`, `native-ui172.json`, `frozen-build-1.1.172.json`, `final-check172.json`, `test-support/source-xpath172/provenance.json`.

## 爬虫引擎检查点：1.1.171 / Crawler engine checkpoint

本地**1.1.171**修复规则测试把失败当作空结果的问题：搜索／章节请求与解析失败抛出原版语义的异常；无结果、验证码与取消保留各自分支，失败后可重试，章节失败保留已成功的搜索结果。API准备／请求／解析日志分开；XPath补充URL与字段校验，NEXT LINE空白按原版处理。首页搜索修复继续保留，本轮通过实际生产入口在线复测“海贼王”，两种线路偏好均HTTP200、20条结果。

TypeScript、ESLint及**281套件／3323测试**通过；iOS／Android同输入构建完成。首次实际执行完整未改原版Plugin／RuleEngine／默认执行器／API与XPath／Dio链路：55例＋额外独立预声明12例，共67例；目标Fetch与实际RN-XHR-JS经NodeHTTP桥各67例、每分支65例结果和日志一致，产生146真实环回HTTP。选择的实际请求URL／方法／body／显式请求头一致；未比较随机默认UA／语言与传输自动头。修复前32组结果差异及所有原始失败／旧代码均保留。真实React hook＋引擎覆盖错误提示、重试、章节失败保留搜索结果与空白关键词；未运行原版Flutter测试页Widget。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。**尚有2例XPath差异：原版库把`[`视为空路径并返回当前节点，JS库报错；后续需完整核对解析器，不能用单例特判替代。原生cookie／日志／工厂／平台配置为显式测试端口，NodeHTTP桥不代表原生网络。慢响应头／24秒预算／textfallback、真实provider／captcha／媒体／下载／平台与shader9组差异仍开放。658个Flutter文件和原生工程不变。同输入摘要`d3a48ea4acc74153d2cd347da3e0e5ab1d6c31e00298d5659282840e6b8be31a`。独立设备Shutdown；本轮新全局菜单键盘路线也未选中Kazumi，菜单已取消，未验收171原生运行。远端**1.1.163**，任务未发布本地包。

Local**1.1.171**restores strict search/chapter trace failures,typed no-result/captcha/cancel behavior,and Source-style request-phase diagnostics. Rule-test retry and successful-search retention on chapter failure now receive actual engine errors. Homepage search remains fixed;the current production entry returned HTTP200/20rows for“海贼王”under both routing preferences.**281suites/3323tests**and frozen dual-platform builds pass. Complete unchanged original engine/default executor/API/XPath/Dio ran67cases:65outcome+log matches per target Fetch/RN-XHR-JS-with-NodeHTTP branch across146realHTTPcalls;selected supplied wire fields also match. Two genuine XPath zero-segment-selector differences remain recorded. Explicit native-cookie/platform ports,React state tests and the Node bridge do not establish native widgets,networking or full feature/UI parity. No publication.

证据 / Evidence: `.htyf-migration/evidence/engine171-data.json`, `engine171-source-contract.json`, `engine171-code-review.json`, `engine171-real-comparison.json`, `engine171-extra-real-comparison.json`, `engine171-wire-comparison.json`, `search171-online.json`, `native-ui171.json`, `frozen-build-1.1.171.json`, `final-check171.json`, `test-support/source-engine171/provenance.json`.

## 仓库规则下载检查点：1.1.170 / Catalog rule download checkpoint

仓库安装已切换到原版getPlugin流程：先拼接名称，再经Dio URI处理和所选镜像。修复`dir/child`误变`dir%2Fchild`和错误响应缺少规则名称上下文的问题；仓库请求独立选择镜像，不经过通用URL加载分支。共享URI边界也修复了WHATWG删除路径tab／LF／CR而改变资源的问题；原版会编码保留。原始失败、额外8例的独立预声明和旧代码均保留。

本地**1.1.170**通过TypeScript、ESLint、**278套件／3251测试**及同输入双端构建。执行82例完整未改原版getPlugin／Plugin.fromJson／toJson／兼容性流程：69捕获式URL／模型例＋13真实DartIO；目标69捕获式＋两分支各13，产生39真实环回HTTP，比较字段一致。另8例实际原版URI捕获结果在修复后全部一致。实际存储／动作回归覆盖高API、数值API词法无效、名称不匹配、类型错误及写入失败回滚／原存储字节保留。已有启动／缓存测试只改到正确的下载接口mock位置，原断言保留。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。**原版模型完整执行不代表爬虫执行：未使用的规则引擎接口被显式阻断；工厂／设置／端点改写／UA／Flutter构建名等为测试适配端口，RN XHR以NodeHTTP替代原生端。Source ECH标记记录但目标未实现，旧慢响应头／24秒预算／textfallback、原生网络、全部UI／媒体／下载／平台及shader9组差异继续开放。658个Flutter文件和原生工程不变。同输入摘要`f23f6c1a151d4d743a4a2c6ca933a7cf2ca849a87106e0111872f5fb7a1066a4`。独立设备Shutdown，最后历史运行153；没有170原生运行证据。远端**1.1.163**，任务未发布170。

The canonical shop installer now follows Source getPlugin name concatenation,Dio URI normalization and selected mirror routing. It preserves nested filenames,escapes/dot/query/fragment semantics and contextual format errors,without generic GitHub HEAD racing. The shared URI adapter now quotes tab/LF/CR before WHATWG parsing,matching Dart resource paths. Original failures remain archived. Local**1.1.170**passed**278suites/3251tests**and frozen dual-platform builds.82actual original getPlugin/model cases(69capture-only+13DartIO),69target captures and13per actual Fetch/RN-XHR-JS-with-NodeHTTP branch generated39realHTTPcalls with matching compared fields. Eight separately declared extra URI cases also match after the fix. Store/action tests cover compatibility rejection,mismatched/invalid payloads and persistence rollback.

**Full UI/interaction/features/crawler parity remains incomplete.** The complete model executes;unused engine methods explicitly throw,so no crawler behavior is fabricated. Factory/settings/endpoint/buildname ports and the Node bridge are not native proof. ECH and all retained timing/provider/native/UI/media/download/platform/shader gates remain open. This task did not publish the package.

证据 / Evidence: `.htyf-migration/evidence/rule170-data.json`, `rule170-source-contract.json`, `rule170-code-review.json`, `rule170-real-comparison.json`, `rule170-server-receipt.json`, `native-ui170.json`, `frozen-build-1.1.170.json`, `final-check170.json`, `test-support/source-rule170/provenance.json`.

## 规则仓库检查点：1.1.169 / Rule repository checkpoint

已把规则列表与单条规则加载接入字节／接收idle／取消／HTTP错误处理，按原版保留仓库客户端的单次UA默认策略。原始JSON先保留int／double词法，跳过无效条目并记录原版警告；非空全无效列表失败。大整数时间戳保留精度参与原版排序。实际商店页面→存储→控制器→网络入口已覆盖加载、失败保留旧数据、重试、安装及重复点击防护，167首页搜索修复保留。

本地**1.1.169**通过**276套件／3154测试**、TypeScript、ESLint与同输入双端构建。50例实际原版Dart分为31解析、8捕获式镜像拦截器、11真实DartIO；目标39项解析／URL结果一致，两条网络链路各11例产生33次真实环回HTTP，逐链路10项公开契约一致。**慢响应头仍为12秒超时对13秒成功的反例，ghProxy的ECH尚未实现；URL一致不能代表网络等价。**原版工厂／设置／UA／端点改写／日志／连通性为明确适配端口；完整getPlugin模型、原生网络与界面未执行验收。首次空状态码差异的旧结果与代码已归档，修复实际cancel／receive错误的nullable statusCode后重新执行，未删除反例。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。**同输入摘要`43acdc95a8a1a5e2d6bc1896496db757621067ff306cde33d259083e4b2e51cc`；658个Flutter文件与原生工程不变。界面只读连接仍落到其他项目，没有发送输入；独立设备为Shutdown，最后历史运行确认153。远端版本**1.1.163**，本任务未发布169；本轮repo168是参考／工作流编号，实际构建版本按当前配置为169。

Rule loading now uses the byte/receive-idle/cancel/status boundary and the audited Source repository UA policy. Raw numeric lexemes,invalid-record skipping/warnings and int64 sorting are preserved. Actual shop/store/controller/action tests cover load,stale-data retention,retry and installation,while keeping the167homepage search fix. Local**1.1.169**passed**276suites/3154tests**and frozen dual-platform builds.50actualDart cases comprise31parser,8capture-only mirror and11DartIO cases;each target wire branch matches10of11contracts across33realHTTPcalls. Slow headers and unavailable ECH remain explicit contradictions/gaps. Controlled factory/settings/endpoint/logger ports and the Node bridge do not establish native or full-widget acceptance. Full originalUI/interaction/features/crawler migration remains incomplete;no publication is claimed.

证据 / Evidence: `.htyf-migration/evidence/repo168-data.json`, `repo168-source-contract.json`, `repo168-code-review.json`, `repo168-real-comparison.json`, `repo168-server-receipt.json`, `native-ui168.json`, `frozen-build-1.1.169.json`, `final-check168.json`, `test-support/source-repo168/provenance.json`.

## 首页搜索修复检查点：1.1.167 / Homepage search fix

用户报告的首页番剧搜索已复现：默认镜像对“海贼王”返回401 `invalid request signature`，相同筛选和请求体在官方API返回200／20条。原版BangumiClient会使用CI注入的应用凭据为搜索及三类评论请求签名；当前迁移版没有这组凭据。因此这些受保护的公开请求改走原有官方API，无需登录或修改设置；普通镜像和自定义地址、UI、请求体、筛选、分页与历史交互保留。**这是签名镜像的替代路径，不代表原版镜像签名／ECH等价。**在线复测默认镜像偏好和直连偏好均返回20条，实际页面链的回放验证回车、20张卡片、历史和打开详情。

本地**1.1.167**通过TypeScript、ESLint、**272套件／3101测试**，新增20项；固定同输入`f3be3435ed2cca202aebec96b7a184bce719e01a5625832869363fdbf8596877`完成iOS／Android构建。9例执行完整未改原版BangumiClient的受保护路径分支；工厂／设置／签名函数和捕获传输是明确测试端口，未执行原版密码算法或手机网络。未完成的规则仓库草稿已移出src，原入口恢复166原字节，49个未执行声明例不计入测试证据。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。**167尚未在宿主运行验收，设备只读状态为Shutdown，最后历史运行确认153；全部原生、网络时钟／验证码／下载／媒体／shader差距继续保留。远端标记**1.1.163**，与本地167包不同，任务未上传／发布／提交／推送。请勿用发布二维码当作167运行证据。

The homepage failure was reproduced: the selected mirror rejected the public search with401,while the same body returned20official rows. Source signs protected public search/comment endpoints using CI-injected application credentials. Since those credentials are unavailable here,only those requests use the existing official public APIs. No login or preference change is required. UI,filters,paging,history,ordinary mirrors and custom endpoints are preserved. **This is an explicit alternative to signed mirror transport,not signing/ECH parity.** Both preference modes returned20rows in fresh online probes. The actual page/session/API replay covers Return,20cards,history and opening details.

Local**1.1.167** passed**272suites/3101tests**,TypeScript,ESLint and frozen dual-platform builds. Nine actual unchanged Source client guard cases use controlled factory/settings/crypto/capture ports;they do not execute the cryptographic algorithm or mobile networking. Full original UI/interaction/features/crawler parity and native acceptance remain incomplete. Remote label**1.1.163**differs from the local artifacts;this task did not publish them. Historical checkpoints below remain evidence of their own version only.

证据 / Evidence: `.htyf-migration/evidence/search167-data.json`, `search167-source-contract.json`, `search167-code-review.json`, `search167-online-after.json`, `native-ui167.json`, `frozen-build-1.1.167.json`, `final-check167.json`, `test-support/source-search167/provenance.json`.

## 站点接收时钟检查点：1.1.166 / Site receive-clock checkpoint

本地 **1.1.166** 通过 TypeScript、ESLint、**270 套件／3081 项测试**，比165新增43项。站点API／XPath共享请求优先接现有公开RN XHR，以arraybuffer保留原始字节并监听头／进度；没有XHR时使用实际Fetch流分支，无隐式重试。收到真实响应头后启动12秒接收时钟，新字节到达重置；取消／完成清理时钟和监听，迟到结果不能发布原始API内容。结束状态4／status0不被冒充为已收到头。

原始字节通过已有Source兼容UTF8替换解码器处理，保留BOM、坏字节与跨块多字节语义；64KiB内部窗口只限制临时数字数组，不限制响应内容。HTTP错误保留原始解码体、状态与头；取消的公开类型／文案／toString和原因保持，原始元数据明确标为fetch／xhr适配。原生XHR关闭宿主环境CookieJar，仍传显式规则Cookie；真实Source同Dio两次请求证明Set-Cookie未自动变成后续Cookie。缓存／重定向／完整Cookie profile仍待原生验收。

21组实际Dart参考执行完整原版PluginSiteClient、NetworkErrorMapper／Exception与真实Dio5.11：20组真实DartIO请求案例，1组明确的受控open Future；Factory／UA／语言／连接状态为声明的适配，不声称完整Flutter factory运行。目标实际Fetch分支20组、原样RN XHR JS类配显式Node HTTP桥20组，共63次真实环回HTTP调用；两目标各19／20公开结果契约一致。持续27秒响应、首段空等、后续数据间隔3项在本边界与Source恢复一致；字节／charset／gzip／错误体／表单／取消／Cookie亦已比较。执行源码哈希前后不变。**Node桥不是iOS／Android网络，也不是JSI或手机验收。**

**完整UI／交互1:1、功能与爬虫迁移仍未完成。慢响应头仍是反例：Source约12秒receiveTimeout，两目标约13秒成功。** 无公开TCP-open事件，保守24秒前响应预算不能等价Source分开的12秒建连、12秒等头及无send超时；其错误使用明确的phase-unavailable适配类型，不伪造Source分类。无可观察流的text-only降级也不能证明逐段时钟或charset等价。143原4个真实反例／结果保留原字节，新对照未覆盖或抹除历史失败。

原生头／字节／进度合并、后台时钟、底层连接／读取／缓存／TLS／证书／代理／重定向／压缩／Cookie／错误类别／取消与真实站点／验证码仍待验收或平台接入。全部既有UI／交互／功能／爬虫／下载范围、Syncplay N1、外播预准备／NowPlaying／PiP生命周期、主播放器／硬件／MPV、字体／墨水／IME／阴影／真实帧，及shader9组差异与2/255标准继续开放。

双端来自固定同输入`ecf49ce4fb92fac5ad7972ff79e94bfdea275aeb43218e1bd8e5e3b66dae1bfa`；467个目标哈希中14个改变，3个已有文件原字节已归档。658个Flutter文件与原生工程不变。本轮没有CUA／应用内容输入或166宿主加载证据；独立设备只读查询为Shutdown，历史最后确认153。165菜单选择失败为历史记录。二维码已刷新并解码核对，远端标记1.1.163且包字节不同；未上传、提交或推送。

Local **1.1.166** passed TypeScript,ESLint and **270 suites / 3081 tests**,adding43 over165. Shared API/XPath site requests prefer public RN XHR arraybuffer/header/progress. Actual Fetch streaming is the fallback when XHR is absent,with no implicit retry. Only a real header event starts the12s receive-idle clock;new delivered bytes reset it. Cleanup and ownership consume late work. Terminal failure state4/status0 cannot fabricate response phase. Raw-byte paths preserve Source UTF8 replacement/BOM/split sequences through bounded temporary decoder windows,retain error bodies/status/headers and public cancellation,and avoid ambient host CookieJar while keeping explicit rule cookies.

All21 actualDart cases execute complete original site-client/error methods with realDio5.11:20DartIO cases plus1controlled-open Future. Factory/UA/language/connectivity are explicit adapters. Production Fetch branch20 and unchanged installed RN XHR JS20 with a Node HTTP bridge generated63real loopback calls. Each target matches19of20public contracts. Continuous27s transfer,first-body gap and later-body gap now match at these boundaries,along with byte/charset/gzip/status/form/cancel/cookie observations. Executed input hashes remain unchanged. **The Node bridge does not establish mobile/native/JSI behavior.**

**Full UI/interaction1:1,features and crawler migration remain incomplete. Slow headers still contradict Source:approximately12s receiveTimeout versus13s success.** Without TCP-open events,the conservative24s pre-header guard is not Source's separate12s connection/header phases or unlimited-send policy. It exposes an explicit phase-unavailable adapter error. Buffered text-only fallback cannot prove chunk/charset equivalence. Original143four counterexamples remain unchanged;new evidence does not erase them. Native coalescing/background clocks/connect/read/cache/TLS/proxy/redirect/decompression/cookies/errors/abort and real provider/captcha/profile checks remain open,as do all prior UI/features/crawler/download/platform requirements and nine shader failures at2/255.

Both builds use the digest above;467tracked targets,14changes and3archived existing files. All658Flutter files/native projects remain unchanged. No166CUA input or host load is claimed. Read-only device state isShutdown;153 remains the last historical runtime proof. The165menu failure is historical. QR identity is refreshed;remote label1.1.163 has different bytes. No upload,commit or push. Review is inline;full original widgets/native frames/independent-agent review are not claimed.

证据 / Evidence: `.htyf-migration/evidence/idle166-data.json`, `idle166-source-contract.json`, `idle166-code-review.json`, `idle166-native-capabilities.json`, `idle166-real-comparison.json`, `idle166-server-receipt.json`, `native-ui166.json`, `frozen-build-1.1.166.json`, `final-check166.json`, `test-support/source-idle166/provenance.json`.

## 系统外播检查点：1.1.165 / System external playback checkpoint

本地 **1.1.165** 通过 TypeScript、ESLint、**265 套件／3038 项测试**，比164新增78项；55组完整原Dart外播launcher／channel包装参考已重放并对照。实际外播入口改为原版直接调用路径，移除错误的VLC选择／DLNA混合外播面板。读取当前视频URL和规则原始Referer；不会用baseUrl或解析器请求头替代Referer，离线条目使用空Referer。保留Android非空Referer时“暂不支持该规则”的原分支，以及原版平台选择、取消／失败和提示文字。

Android接入宿主已注册、迁移允许的`@react-native-documents/viewer` **4.0.1**，以`ACTION_VIEW`与`video/mp4`交给系统选择／默认处理器。该固定实现把非file/content参数按Base64 UTF8 URI解码；适配器通过公开的opaque参数携带这一表示，不伪造Intent URL、原生方法、文档长期访问权限。[官方viewer说明](https://react-native-documents.github.io/docs/sponsor-only/viewer)介绍了ACTION_VIEW与提交后的Promise语义；**把网络URI编码至这一参数的能力来自固定版本源码推断，并非通用文档契约或已运行的OS验收。** 已核对宿主生成PackageList、共享版本和原生源码；锁文件只新增此模块与根依赖信息，所有旧锁定条目保持不变，安装脚本禁用。

iOS使用独立、在本小程序树内挂载的RNVideo／AVKit系统播放器，仅携带捕获的Referer，保持contain、从头、1倍速／原始音量，收到实际DidPresent后播放；主播放器的暂停／恢复／倍速／历史和进度不被此入口改写。实际WillPresent才确认尝试，命令返回不冒充界面已出现；关闭／旧请求事件受归属保护。独立实例在App根部承载，保留跨原播放页／集数变化的生命周期，并接入已有通知控制管理器；最后宿主卸载时尝试实际dismiss并清理等待者。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。** 原Swift会在资源准备前呈现AVPlayerItem，RNVideo此时命令会被忽略，当前只能等onLoad；加载／错误出现时机存在明确差距。RNVideo强制fullScreen、关闭AVKit自动NowPlaying而使用自身管理器，且viewDidDisappear通报无法可靠区分Done、PiP、覆盖或后台，当前DidDismiss会结束该实例。这些系统行为与根卸载物理完成仍是N7，不能计作等价完成。Android真实URI投递／选择器／默认应用／取消／无接收器／权限flag／返回与流媒体亦待验收。

双端来自同一冻结输入`be5c7eb0ab99d8e9f85451b9b29a70afcc105f707223551fe86818bbc93b0147`；456个目标哈希中15个改变，5个已有文件原字节已归档。658个Flutter文件与原生工程、宿主源码不变。独立设备仍为Shutdown；本轮CUA只操作Simulator全局设备菜单，尝试选择Kazumi因动态AX节点失效失败并取消，其他项目内容控件未点击，最终应用界面未变化。165未宿主运行验收，历史最后确认153。分享二维码已更新并核对，远端标记1.1.163且包字节不同，本轮未上传／提交／推送。

Local **1.1.165** passed TypeScript,ESLint and **265 suites / 3038 tests**,adding78 over164. All55 complete original launcher/channel-wrapper cases replay and match. The real external menu calls Source platform branches directly and removes the combined VLC/DLNA external settings flow. It snapshots URL/raw rule Referer,keeps offline Referer empty,and preserves unsupported-rule feedback rather than replacing Referer with baseURL/resolver headers.

Android uses already registered/allowlisted viewer**4.0.1** to issue ACTION_VIEW plus video/mp4. Its implementation-specific UTF8 Base64 URI boundary is version-pinned;it creates no persistent document access. The author docs above cover the viewer contract,while encoded network-URI support is an inference from inspected source. Generated host registration/shared/native source match;only the viewer and root dependency metadata were added to the lockfile,with old entries unchanged and install scripts disabled. Actual OS chooser/receiver/URI grants and media are unaccepted.

iOS uses an independent in-tree registered AVKit media instance with captured Referer,contain/from-start/1x defaults,and playback after actual DidPresent. It does not rewrite the main item's playback/history. WillPresent acknowledges the attempt;stale events and last-host disposal are guarded. Native notification controls are wired through the installed manager. **Original pre-ready presentation,error/loading timing,fullScreen presentation style,automatic AVKit NowPlaying versus module manager,PiP/Done/cover/background distinction and physical root teardown remain concrete N7 gaps.** No claim of system UI or runtime equivalence is made.

**Full UI/interaction1:1,features and crawler migration remain incomplete.** All prior Syncplay TCP/STARTTLS/protocol/chat/file/media/reconnect N1,hardware/PiP/AudioService/MPV/timer/EOF/brightness,fonts/ink/capture/gallery and all remaining UI/features/crawler/download/platform gates stay open,including four network counterexamples,nine shader failures and the2/255 criterion. Both builds use the frozen digest above;456 target hashes,15 changes and5 archived existing files. All658 Flutter files/native projects and host sources are unchanged. Device state isShutdown. CUA observed the other project's window and attempted only global Simulator device menus;Kazumi selection failed on unstable AX nodes and was cancelled. No app-content control was clicked and the final other-app UI was unchanged.165 has no host runtime acceptance;153 remains the historical last confirmation. Remote label1.1.163 differs in archive bytes;no upload,commit or push. Review is inline;native pixels/full widgets/independent-agent review are not claimed.

证据 / Evidence: `.htyf-migration/evidence/external165-data.json`, `external165-source-contract.json`, `external165-code-review.json`, `external165-native-capabilities.json`, `native-ui165.json`, `frozen-build-1.1.165.json`, `final-check165.json`, `test-support/source-external165/provenance.json`.

人工验收门禁 / Native acceptance gates: 在独立Android中对HTTP/HLS、Unicode、本地与非法URL确认实际`ACTION_VIEW` URI＋MIME、选择／默认／取消／无处理器与返回；在独立iOS通过校验Referer的媒体服务确认实际头、0起播／1倍速、主播放器独立、标准AVKit Done／PiP／后台／锁屏操作与根卸载。对照原版慢加载／失败时的立即呈现，当前差异必须继续保留，不能只验成功片段。

## 一起看面板检查点：1.1.164 / Syncplay sheet checkpoint

本地 **1.1.164** 通过 TypeScript、ESLint、**259 套件／2960 项测试**，比163新增106项；82组完整原Dart端点解析、输入验证、房间号／昵称生成和复制方法参考已重放并对照。播放器“一起看”入口改接原版首页、创建房间、加入房间和同步服务器面板：保留0.8／紧凑横屏0.95、自适应页头／页脚、表单校验和焦点适配、官方服务器顺序／自定义原地址、保存后关闭再连接、房间号整体缩放、复制图标反馈和每次点击各自的2秒回调。加入页不消耗创建房间随机数；旧回调与页面销毁受归属保护。

连接边界支持真实的尝试／取消／失败状态，取消后的延迟成功会关闭旧连接；播放器编辑器读取当前会话并通过其连接发送。**生产环境尚无TCP／STARTTLS接口，会明确失败；测试传输适配器没有被当作真实入房。** 全部握手／协议／服务端昵称与事件／聊天流／媒体文件与播放位置、暂停、定位、切集同步和重连仍为N1缺口。查过[官方协议](https://syncplay.pl/about/protocol/)及[相近客户端的Web传输说明](https://github.com/yuroyami/syncplay-mobile/blob/master/docs/DEVELOPING.md)：可研究真实宿主传输或兼容网关，当前没有接入／部署网关，见`syncui164-alternatives.json`。后一句为实现路径判断，不是已完成能力。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。** 原生键盘／IME／焦点／选择、字体／RTL／大字、布局／缩放、剪贴板、按钮墨水与真实路由动画／帧尚未验收。原版外部播放为iOS携Referer的独立AVKit或Android MIME系统选择器；当前迁移版通用外播面板仍待替换。MPV遥测、硬件快捷键、PiP／AudioService、原生时钟／EOF／亮度、截图／相册及所有其余UI／功能／爬虫／下载／平台验收继续开放；网络4个时序反例、shader9组差异与2/255阈值保留。

双端来自同一冻结输入`4f0f93a7d675c375e2d0d6435d967a785c66ec33c89dfb6248a790474869df1d`；446个目标文件哈希中17个改变，7个已有文件原字节已归档。658个Flutter文件与原生工程不变。独立模拟器本轮只读查询为Shutdown，未执行164宿主加载或界面操作；历史最后确认运行153。二维码更新并核对本轮身份，远端仍标记1.1.163且包字节不同；本轮未上传、提交或推送。

Local **1.1.164** passed TypeScript,ESLint and **259 suites / 2960 tests**,adding106 over163. All82 complete original endpoint,validator,generator and copy-method cases replay and match scoped comparisons. The actual player entry uses Source home/create/join/server sheets with .8/.95 adaptive geometry,forms,ordered/raw endpoints,persist-dismiss-attempt order,whole-paragraph scaling and independent2s copy feedback. Late callbacks and disposed route owners are guarded;join does not consume room-generation draws.

The session boundary exposes genuine attempt/cancel/failure and rejects stale transport fulfillment. Composer ports read the current owner. **Production has no TCP/STARTTLS transport and fails explicitly;test adapters do not establish a joined room.** Full protocol/server-user/events/chat/file/media synchronization/reconnect remain N1. Primary-source transport alternatives are linked above;no gateway was deployed or assumed. Native IME/focus/selection/fonts/RTL/large text/layout/clipboard/ink/real transitions and frames remain unaccepted. Original AVKit/Referer/MIME external launch is still pending,alongside all prior UI/features/crawler/download/platform gates,four network counterexamples,nine shader failures and the2/255 criterion.

Both platforms use the frozen digest above. There are446 tracked target hashes,17 changes and7 archived existing files. All658 Flutter files/native projects remain unchanged. Read-only device state isShutdown;164 was not loaded or operated,with153 the last historical runtime confirmation. QR identity is refreshed;remote label1.1.163 has different bytes. No upload,commit or push. Review is inline;full original widgets,native pixels and independent-agent review are not claimed.

证据 / Evidence: `.htyf-migration/evidence/syncui164-data.json`, `syncui164-source-contract.json`, `syncui164-code-review.json`, `syncui164-native-capabilities.json`, `syncui164-alternatives.json`, `native-ui164.json`, `frozen-build-1.1.164.json`, `final-check164.json`, `test-support/source-syncui164/provenance.json`.

## 播放器周期任务检查点：1.1.163 / Ordered player timer checkpoint

本地 **1.1.163** 通过同输入 iOS／Android 冻结构建、TypeScript、ESLint、**254 套件／2854 项测试**，比162新增39项；26组完整原Dart每秒回调已重放并对照。真实播放器使用一条每秒更新链：同步观察进度／缓冲、发射弹幕、启动手机亮度读取、按播放／加载／身份条件保存历史，再处理尾部重播或自动下一集。原生进度回调继续提供原始位置，移除原5秒写历史；弹幕层不再另外创建周期发射器，能在React提交新props前读取本次同步位置。定位开始同步暂停整条定时器，当前定位完成后从完整1秒重启；已经发出的亮度Future和弹幕延迟回调独立受原生命周期条件保护。

自动下一集使用当前PlayerItem初始化时缓存的设置，按原版提示下一集标题并先取消定时器。尾部续播等待seek及原生resume命令成功后清除起播标记；失败保留重播资格。VideoRef外观对象重新渲染时可变化，改用真实播放slot归属保护异步工作；修复前冻结包被实时输入差异门禁阻止安装，保留在superseded证据中。双平台最终输入：`e1cde2cc6cb20a28966c3317ff25b3f32b79b8921f8643561ac0559cb065d943`。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。** 26组Dart参考中的PiP／音频／Syncplay为明确的端口替身，并非真实平台接入；Android PiP动作／原AudioService队列与远程操作、Syncplay传输仍为N7／N1缺口。既有精确EOF适配、原生时间精度／播放命令物理完成、亮度异常与JSI／定时器／帧仍待验收。硬件快捷键缺少完整早期down／repeat／up与焦点接口；[RN0.86 TextInput文档](https://reactnative.dev/docs/0.86/textinput#onkeypress)说明Android onKeyPress只处理软键盘，[Keyboard接口](https://reactnative.dev/docs/0.86/keyboard)是显示／隐藏／布局通知，未把这些接口冒充完整物理快捷键。

原播放信息MPV遥测、墨水／字体／RTL／大字、PiP／截图／相册、所有其余UI／功能／爬虫／下载／平台验收继续开放；网络4个时序反例、shader9组差异与2/255阈值保留。163未原生运行验收，独立设备Shutdown，历史最后确认153；沿用162只读发现其他项目窗口的证据，本轮未发送界面输入。658个Flutter文件与原生工程不变；未提交、推送或上传本轮包；远端配置已为163，但压缩包哈希与两平台最终包都不同，发布者未确认。开始本轮时仅发现app.json版本已变为163，已保留原字节并记录。

Local **1.1.163** passed frozen iOS/Android builds from identical inputs,TypeScript,ESLint and **254 suites / 2854 tests**,adding39 over162. All26 complete original one-second callback cases replay and match scoped comparisons. One actual player clock now synchronizes observed progress/buffer,emits danmaku,starts mobile brightness reads,persists eligible history and handles completion. Native progress still supplies raw position;the old5s persistence path and second canvas emitter were removed. The canvas reads the freshly synchronized position before React commits props. Direct/interactive seeks pause the entire timer and restart a full1s deadline after current completion;already-issued brightness and staggered danmaku work keep independent lifetime guards.

Auto-next uses item-captured settings and original title feedback,cancelling its timer first. Near-end replay clears its offset only after seek and native resume command fulfillment;rejection preserves replay eligibility. Slot ownership replaces an invalid public-facade identity check. The superseded frozen package failed the live-input installation gate and is retained. Both final builds use the digest above.

**Full UI/interaction1:1,features and crawler migration remain incomplete.** Reference PiP/audio/Syncplay adapters do not establish actual platform services. Android PiP actions,AudioService queue/remote controls and real Syncplay remain N7/N1. Exact Native EOF/playing/time,brightness failures,JSI,timer cadence and frames remain unaccepted. Hardware early down/repeat/up/focus lacks a verified host transport;the official RN0.86 documents linked above describe software-input/keyboard-layout events,not this full contract. Existing MPV telemetry,ink/fonts/RTL/large text,PiP/capture/gallery and every other UI/features/crawler/download/platform gate remain open,with four network timing counterexamples,nine shader failures and the2/255 criterion retained.

163 has no Native runtime acceptance. The owned device is Shutdown;153 is the last historical confirmation. The162 read-only observation returned another project's window,and no UI input was sent in163. All658 Flutter files/native projects are unchanged;no commit,push or publication. The remote label is163,but its archive differs from either final platform artifact;the publication actor is unknown. The only preexisting prior-hash delta was app.json already at163;its bytes were preserved.

证据 / Evidence: `.htyf-migration/evidence/poll163-data.json`, `poll163-source-contract.json`, `poll163-code-review.json`, `poll163-native-capabilities.json`, `native-ui163.json`, `frozen-build-1.1.163.json`, `final-check163.json`, `test-support/source-poll163/provenance.json`. Review is inline;real original widgets/native pixels and independent-agent review are not claimed.

## 播放信息与解析日志检查点：1.1.162 / Player details and resolver log checkpoint

本地 **1.1.162** 通过同输入 iOS／Android 冻结构建、TypeScript、ESLint、**249 套件／2815 项测试**，比161新增49项；37组实际原Dart日志解析／完整post-frame跟随方法已重放并对照。按原版接入独立“播放信息”的“概览／日志”页签、0.86／紧凑横屏0.95底部面板、分组媒体字段／空态与复制、独立技术参数展开、日志级别／前缀／原文复制和面板内即时提示。保留日志原顺序、不套用全局300条截断；日志采用虚拟列表，首次布局后跳到底部，仅变化条数且距底严格小于120时跟随。参数展开使用200ms线性控制器映射easeIn，反向保留进度，M3标题沿用onSurface。

解析调试按钮切换加载期间的黑色日志覆盖层，保留实际解析请求最后100条；换集前清空并隐藏，旧WebView／旧播放器回调不写入新任务。加载图形、文案、刷新／调试图标和侧栏按钮按原版接入。双平台输入摘要：`c388c43fc12117ab5a49db7f8dd24bb496b075c0a587a17075cf2fa56d454aa8`。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。** N7的原MPV日志级别／流、VideoParams／AudioParams／Playlist／Track原格式与音视频码率流尚无宿主对应回调；只接入实际尺寸／原始错误，未知字段保留“尚未获取／—”，不以网络带宽或任意JSON冒充。仍须补齐原生日志字体／回退、复制按钮与完整墨水、滚动／下拉手势及双端像素和动画验收。原版键盘／完整有序周期工作、真实Syncplay N1、平台媒体／下载／爬虫等全部余项继续处理；网络4个时序反例、shader9组差异及2/255阈值均保留。

162尚未原生运行验收；独立设备为Shutdown，历史最后确认153。新CUA只读连接到Legado窗口，没有发送输入。658个Flutter文件和原生工程不变；无提交、推送或发布，远端仍为158。

Local **1.1.162** passed frozen iOS/Android builds from identical inputs, TypeScript, ESLint and **249 suites / 2815 tests**, adding49 over161. All37 actual original Dart parser/post-frame-follow cases replay and match scoped comparisons. The dedicated Source overview/log sheet uses .86/.95 constraints, original metrics/media fields/empty states/copy and independent technical disclosures. Raw logs preserve order and are virtualized without the global300-entry cap. Follow begins after real scroll metrics and uses the original strict120 boundary. Copy shows immediate local feedback without waiting for the native clipboard promise. Expansion maps a linear200ms controller through easeIn and retains reverse progress.

The loading debug button now switches the black resolver console with its last100 actual request logs. Each episode clears/hides it, and obsolete WebView/video callbacks cannot write into the new attempt. Original loading wording/shape,debug/refresh glyphs and side-panel action are integrated. Both build inputs use the digest above.

**Full UI/interaction1:1,features and crawler migration remain incomplete.** N7 MPV log-level/log-stream,VideoParams/AudioParams/Playlist/Track formats and decoded audio/video bitrate streams lack corresponding SDK callbacks. Only actual dimensions/raw errors are fed; unknown fields retain Source empty states. Network bandwidth and arbitrary track JSON are not substituted. Native monospace/fallback,copy controls/ink,scroll/drag arbitration,pixel/motion and both-device acceptance remain open. Original keyboard/full ordered periodic work,real Syncplay N1 and all remaining UI/features/crawler/download/platform requirements continue. Four network timing counterexamples and nine shader failures retain the2/255 criterion.

162 has no native runtime acceptance. The owned device is Shutdown;153 is the last historical confirmation. Fresh read-only CUA returned a Legado window and no input was sent. All658 Flutter files/native projects are unchanged; no commit,push or publication. The remote remains158.

证据 / Evidence: `.htyf-migration/evidence/details162-data.json`, `details162-source-contract.json`, `details162-code-review.json`, `details162-native-capabilities.json`, `native-ui162.json`, `frozen-build-1.1.162.json`, `final-check162.json`, `test-support/source-details162/provenance.json`. Review is inline; original full widgets/native pixels and independent-agent review are not claimed.

## 宽屏弹幕输入与画布检查点：1.1.161 / Wide composer and canvas checkpoint

本地 **1.1.161** 通过严格同输入 iOS／Android 冻结构建、TypeScript、ESLint、**244 套件／2766 项测试**，比160新增106项；94组实际原Dart提交／焦点／轨道接纳／图像绘制方法已重放并对照。按原版接入宽屏33pt弹幕输入、发送按钮／IME提交、“发送到”目标面板及其原文案／图标。保留未trim的正文、UTF-16长度和原验证顺序；支持编辑暂停归属、目标面板等待、定时关闭撤销恢复权、后台／覆盖路由与失效回调。移除旧的通用“本地发送”表单。

视频弹幕直接交给当前画布，保留自身弹幕4pt附加宽度、2pt内移、绿色描边／0宽发丝线、满轨优先第一轨及DPR向上取整；不写回周期数据、不伪造远程发送。暂停时的新内容等恢复或原版明确重绘才显示，底部安全区轨道按原版保留。缓冲与初始化加载分开，保留输入面板和草稿；小屏／关闭／锁定移除原生输入后，旧回调不能再改草稿或暂停播放器。双平台输入摘要：`357765d939f149bb2ba3af549ed93f5f7bc0c44e0ff10f20c2998a8cc749b3e0`。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。** 原生输入／选择工具栏／触摸区域／物理键盘焦点、完整按下墨水、字体／RTL／大字和绘制帧仍未验收。一起看真实会话／TCP+STARTTLS聊天仍为N1；保留原无房间提示与类型化接入边界，不提供假连接。系统字体的精确段落／渐变描边仍待补齐；原版信息／日志、键盘与完整周期工作及全部其余UI、爬虫、下载、平台流程继续处理。既有网络4个时序反例、shader9组差异与2/255阈值均保留。

161尚未原生运行验收，独立设备清单为Shutdown，历史最后确认运行153。此前CUA只读观察连接其他项目窗口，161未对其发送输入。658个Flutter文件和原生工程不变；无提交、推送或发布，远端仍为158。

Local **1.1.161** passed strict frozen iOS/Android builds from identical inputs, TypeScript, ESLint and **244 suites / 2766 tests**, adding106 over160. All94 actual original Dart submit/focus/admission/image-painter cases replay and pass scoped target comparisons. The original33pt wide composer, send/IME submission and destination sheet use Source wording/icons. Untrimmed content, UTF-16 length, validation order, edit-pause ownership, destination wait, timer expiry, background/route/disposal guards follow Source. The duplicate generic local-send form was removed.

Video comments enter the current canvas directly with Source self-send4pt width,2pt inset,green stroke/zero-width hairline,first-track priority and DPR ceiling. They are not appended to periodic data or sent through a fabricated remote API. Paused admission waits for resume/explicit Source repaint; bottom safe tracks follow the dependency. Buffering no longer destroys the composer/draft, and removed native fields reject late callbacks. Both build inputs use the digest above.

**Full UI/interaction1:1,features and crawler migration remain incomplete.** Native input/toolbar/tap region/physical keyboard focus,pressed ink,fonts/RTL/large text and actual frame/raster checks remain open. Real Syncplay sessions/TCP+STARTTLS/chat remain N1; typed callbacks and original empty-room behavior do not establish a connection. Exact system-font paragraph/gradient stroke, original info/log/keyboard/full polling and every other UI/crawler/download/platform requirement remain open. Four network timing counterexamples and the original nine shader failures retain the2/255 criterion.

161 has no native runtime acceptance. The owned device is Shutdown;153 is the last historical confirmation. Prior read-only CUA resolved to another project window and161 sent no inputs. All658 Flutter files/native projects are unchanged. No commit/push/publication; the remote remains158.

证据 / Evidence: `.htyf-migration/evidence/composer161-data.json`, `composer161-source-contract.json`, `composer161-code-review.json`, `native-ui161.json`, `frozen-build-1.1.161.json`, `final-check161.json`, `test-support/source-composer161/provenance.json`. Review is inline; native widget/raster and independent-agent review are not claimed.

## 播放器控件与布局检查点：1.1.160 / Player controls and layout checkpoint

本地 **1.1.160** 通过严格 iOS／Android 同输入冻结构建、TypeScript、ESLint 和 **238 套件／2660 项测试**，比159新增226项。按原 Flutter 补入手机截图／锁定按钮、锁定后的输入规则、长按“跳过秒数”对话框与每次初始化的秒数设置（包括0与int64边界）。手机截图保留420ms反馈、PNG导出／相册保存顺序、失败文案和过期回调规则；成功保存不暂停、不隐藏面板、不打开预览。

播放页按原版 fullscreen／PiP／横屏条件铺满窗口，竖屏保留16:9与下方页签；选集改为默认关闭的120ms侧栏，保留宽度、圆角、遮罩、关闭／重开、模式切换重置和当前集定位。补入平板侧边时间标签、手机上方时间、当前倍速、比例图标、Android画中画入口及全屏按钮的原条件。顶部／底部／右侧滑动使用自身实测尺寸、300ms原始线性进度与原Cubic曲线；播放／暂停改用原框架的完整25pt动画路径。禁用动画设置按原页面生命周期捕获。

201组实际原Dart参考场景已重放，数值对照通过；参考中的组件、Canvas、媒体、保存、时钟、IME和系统插值边界明确记录，不等于完整Flutter布局／原生像素验收。5个新图标直接提取原字体且保留此前214个路径。双平台输入摘要：`2a68938bc36c522f94d2a729dcfa87b0eaef4260e86d2d67b3f47486f095c486`。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。** 原版宽屏弹幕编辑与即时自身发送、视频信息／日志、键盘与完整周期工作、控件按下墨水／焦点／字体细节、原生PNG／相册／PiP与多指取消，以及其他全部UI、爬虫、下载、平台流程继续验收和补齐。N1–N10、4个网络时序反例与既有shader像素差异未关闭，阈值没有放宽。独立Kazumi设备清单为Shutdown；CUA只读连接到了其他项目窗口后停止，没有发出输入。160未运行验收，历史最后确认版本仍为153。658个Flutter源文件、`ios/`、`android/`未改；160未上传、提交或推送，远端仍为158。

Local **1.1.160** passed strict frozen iOS/Android builds from identical inputs, TypeScript, ESLint and **238 suites / 2660 tests**, adding226 regressions over159. Original mobile capture/lock actions, locked input rules, the held “跳过秒数” dialog and per-init skip defaults include zero and int64 behavior. Mobile capture keeps420ms feedback, PNG/gallery ordering, original failure copy and obsolete-owner guards; a successful save is silent and does not pause, hide controls or open a preview.

The page now uses original fullscreen/PiP/landscape fill conditions and portrait16:9 with tabs. Episodes open in the closed-by-default120ms side overlay with original sizing/corners/scrim, close/reopen/mode-reset and reveal-current behavior. Tablet side time labels, phone time placement, current rate/aspect icon, Android PiP entry and fullscreen availability follow Source conditions. Control slides use measured own extents,300ms linear controller progress and exact Cubic paint; the25pt play/pause icon uses complete original framework frame paths. Page animation preference is captured at its original lifecycle boundary.

All201 actual Dart reference cases replay identically and pass target numeric comparisons. Recording widget/Canvas/media/gallery/ticker/IME/ui interpolation adapters are explicit; these do not establish full Flutter layout or native raster parity. Five glyphs were extracted from the actual Source font, preserving214 previous outlines. Both builds use the input digest above.

**Full UI/interaction1:1, features and crawler migration remain incomplete.** Original wide danmaku composition/immediate self-send, video-info/log, keyboard/full polling, pressed ink/focus/font details, native PNG/gallery/PiP/multi-pointer cancellation and every other original UI/crawler/download/platform item remain open. N1–N10, four network timing counterexamples and existing shader pixel failures retain their criteria. The owned device is Shutdown; read-only CUA resolved to another project window and no inputs were sent.160 has no native runtime acceptance; historical153 is the last confirmed version. All658 Flutter files and native projects are unchanged. No upload/commit/push occurred; the remote remains158.

证据 / Evidence: `.htyf-migration/evidence/panel160-data.json`, `panel160-source-contract.json`, `panel160-code-review.json`, `native-ui160.json`, `frozen-build-1.1.160.json`, `final-check160.json`, `test-support/source-panel160/provenance.json`. Review is an inline source/delta review; no independent reviewer agent or native acceptance is claimed.

## 先前HUD检查点：1.1.159 / Previous HUD checkpoint

本地 **1.1.159** 已通过严格 iOS／Android 冻结构建、TypeScript、ESLint 和 **230 套件／2434 项测试**，新增114项回归。补入 Flutter 原版快进／亮度音量／长按倍速三类HUD，保留隐藏时显示值、格式、图标、颜色、裁剪／阴影与动画常量。拖动和进度条共用暂停、预览、移出取消／移回、串行提交、恢复及失效回调生命周期；直接跳转期间旧进度不再覆盖预览和历史。精确音量按80ms同步，切集清理旧计时器；初始化缓存手势／长按／自动播放默认值。

初始续播定位纳入受控队列，完成后才显示就绪控件；原生命令拒绝不能冒充初始化成功。真实React Native响应器和Pressability验证了水平轴、跨集旧长按／点击清理、长按移出与读屏点击入口。67组实际原Dart场景覆盖HUD状态／seek／几何／音量／重启方法；另执行12组本机CoreMedia转换并重放。独立复审修复11项Important与3项Minor，当前审查范围没有遗留阻断。保留了首次类型错误、旧测试缺少完成事件、原生截断和手势生命周期等失败记录；不把后补回放伪称先写测试。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。** 公共Float精度无法证明精确CMTime一致，播放中的位置查询和命令也不是原子操作；真实暂停／播放完成、Android回调及媒体竞态尚未验收。完整播放器右侧控件、宽屏编辑、视频详情／日志、键盘及完整周期工作、一起看／投屏／外部播放／GPU、其余全部UI／功能／爬虫／下载／平台流程继续处理。4个网络时序反例、shader原始9组／25,216像素及重放9组／25,086像素差异保留，2/255阈值未放宽。

当前独立「Kazumi UI 验证」设备清单显示Shutdown；本轮CUA连接到了其他模拟器，Window菜单操作被路由成其他宿主菜单，随后停止输入。未启动设备或改动其他设备数据／进程；新包实际运行、HUD／手势／媒体交互仍未原生验收。历史最后确认的Kazumi版本为153。 658个Flutter源文件和原生工程未改。三个二维码对应159，本地服务包与iOS产物字节一致；远端目前为1.1.158，159没有上传，本轮未提交／推送／发布。155是本轮HUD工作流及证据文件名，实际交付候选版本以159构建回执为准。

Local **1.1.159** passed strict frozen iOS/Android builds, TypeScript, ESLint and **230 suites / 2434 tests**, including114 new regressions. The three original seek, brightness/volume and held-speed HUDs now retain Source display state, formatting, icons, theme roles, clipping/shadows and animation constants. Surface and progress inputs share pause/preview/cancel/serial commit/resume ownership. Old progress/history ticks are gated during direct seeks;80ms volume sync and init defaults have explicit lifecycle boundaries.

Owned resume initialization gates readiness and cannot treat rejected commands as success. Actual RN responder/Pressability handlers cover axis capture, replaced-pointer cleanup, held movement and accessibility clicks.67 actual Dart scenarios and12 actual CoreMedia conversion cases have explicit adapters and replay evidence. Independent review closed11 Important and3 Minor findings. Retained failures distinguish type/test-event adaptation and actual native conversion/lifecycle bugs; post-review RED replay is labeled honestly.

**Full UI/interaction1:1, feature and crawler migration remain incomplete.** Public Float precision cannot prove rational CMTime equality; playback position reads and commands are not atomic. Native pause/play completion, Android callbacks, gestures, frames/raster/physical behavior and media races remain unaccepted. Full right controls/wide editor/info/logs/keyboard/polling, Syncplay/cast/external/GPU, all remaining original pages/features/crawler/download/platform scope and existing network/shader counterexamples remain active under unchanged criteria.

The owned Kazumi device currently reports Shutdown. The bounded CUA connection reached another simulator and misrouted a Window-menu action to its host menu, then input stopped. No new runtime/HUD/gesture/media acceptance is claimed; historical153 remains the last confirmed Kazumi runtime. All658 Source files and native projects remain unchanged. Three QRs match159; served local bytes match iOS. Remote is1.1.158;159 was not uploaded. No commit, push or publication was performed in this repair turn. HUD155 is a workstream/evidence name;159 is the actual built candidate.

证据 / Evidence: `.htyf-migration/evidence/hud159-data.json`, `hud159-source-contract.json`, `hud155-code-review.json`, `native-ui155.json`, `hud155-version159.json`, `frozen-build-1.1.159.json`, `final-check159.json`, `test-support/source-hud155/provenance.json`.

## 功能与 Flutter 对齐 / Features and Flutter Alignment

时间表已按Flutter补齐季度/星期数量、卡片、筛选、历史分批显示、排序、换页/字色/缓动及星期栏。1.1.99接入宽屏共享标题/附着列表滚动、原版惯性/回弹、尺寸变化、加载居中及语义拖动；数值模型与提取的Dart方法逐项对照，相关组件回归通过。独立窗口已确认运行128，但时间表新增行为仍待逐项验收；时间表96–99新增行为尚未逐项原生验收。实际手势/帧、页生命周期/偏移恢复、墨水/焦点、大字/读屏/Android和其余页面仍开放；旧字形/空态轮廓差异仍未关闭，整体1:1未成立。

Timeline follows Flutter's quarter/week counts, cards, filters, staged history, sorting, page/color/ease and tab-strip behavior. Version 1.1.99 connects shared wide-header/attached-list scrolling, Source ballistic/bounce physics, dimension changes, loading centering and semantic drag routing. Numeric models are checked against extracted Dart methods, with renderer regressions. Independent runtime128 is confirmed; timeline changes remain unaccepted; timeline additions in96–99still await item-by-item native acceptance. Actual gestures/frames, page lifecycle/offset restoration, ink/focus, large text/accessibility/Android and other screens remain open. Existing glyph/empty contour differences are unresolved; whole-app1:1parity is unproven.

- **界面：**Material 3 绿色种子配色、MiSans、深浅色/OLED、Flutter 分组设置行、详情五标签、60%/88% 底部面板、平板设置双栏、局部胶囊避让。横屏、大字体、读屏与动画仍需真机逐屏比对。
- **内容：**推荐、历史季度时间表、条件/历史/图片搜索、详情/角色/制作人员/关联、评分分布、评论格式与剧透、追番批量管理、续播与观看统计。
- **服务：**API 9 的独立 XPath/API 搜索与章节、规则商店与导入导出/更新/三阶段测试、验证码与隔离 Cookie、Bangumi Token 同步、HTYF WebDAV 备份、弹幕匹配/本地导入/屏蔽、文件及 VOD HLS 下载、独立图片缓存统计/清理。
- **播放器：**请求头、选集/换线/续播、倍速/手势、树内全屏、音轨/字幕、Android 画质选择、定时暂停、原生帧导出/相册保存入口、手动 DLNA、外部播放器与 PiP 调用。原生接口和第三方网络流程仍需设备验证。
- **限制：**[缺口文档](docs/htyf-migration-gaps.md)列出 Syncplay、自动投屏发现、mpv 超分/解码选项、硬件快捷键、ECH/代理、杀进程后的 HLS 队列、旧数据互通等未等价项。

- **UI:** Material 3 green seed colors, MiSans, light/dark/OLED themes, Flutter-style grouped settings, five detail tabs, 60%/88% sheets, tablet settings split view, and local capsule avoidance. Rotation, large text, accessibility, and animation still require screen-by-screen device comparison.
- **Content:** Recommendations, seasonal timelines, filtered/history/image search, subject/character/staff/relations, rating distribution, formatted comments/spoilers, collection batch actions, resume history, and watch statistics.
- **Services:** API 9 independent XPath/API search and chapters; rule shop/import/export/update/three-stage diagnostics; captcha and isolated cookies; Bangumi Token sync; HTYF WebDAV backup; danmaku matching/local import/filtering; file and VOD HLS downloads, and scoped image-cache statistics/clearing.
- **Player:** Media headers, episode/road switching, resume, rates/gestures, in-tree fullscreen, audio/subtitles, Android quality selection, sleep timer, native frame export/album-save entry, manual DLNA, external player and PiP calls. Native and third-party network flows still need device validation.
- **Limitations:** The [gap document](docs/htyf-migration-gaps.md) records non-equivalent features: Syncplay, automatic casting discovery, mpv shaders/decoder options, hardware shortcuts, ECH/proxy, HLS queue continuation after process death, and legacy data compatibility.

## 开发与验证 / Development and Verification

2026-11-04 已按官方 GitHub 模板 `8c6fc84` 同步 React Native 0.88.1、Expo 58、CLI 0.7.14 和 JS SDK 0.2.28；具体版本、兼容适配和验证记录见 [模板更新说明](docs/template-update-20261104.md)。

The development template was synchronized with official GitHub revision `8c6fc84` on 2026-11-04, including React Native 0.88.1, Expo 58, CLI 0.7.14 and JS SDK 0.2.28. See the [template update notes](docs/template-update-20261104.md) for versions, compatibility adaptations and verification.

```bash
npm ci --ignore-scripts --legacy-peer-deps
npm run verify
npm run build:ios
npm run build:android
node scripts/refresh-share.mjs ios
```

Node.js 22.13.0+；工具与宿主依赖版本以锁文件及 CLI 0.7.14 共享清单为准。最后一步使用纯 JavaScript 的 pngjs/jsQR 解码并核对构建二维码，再复制到 `docs/assets/htyf-share-qr.png`，同时更新 README 分享地址。每次配置或版本变化后重新构建、刷新并核对。单测使用原生模块替身，不能代替真机验证。

Requires Node.js 22.13.0+. Tool/host versions are pinned by the lockfile and CLI 0.7.14 shared dependency manifest. The last command uses the pure JavaScript pngjs/jsQR tools to decode and verify the built QR before copying it to `docs/assets/htyf-share-qr.png` and updating the README link. Rebuild, refresh, and recheck after configuration/version changes. Native mocks in unit tests do not replace device tests.

严格打包脚本检查进程状态、编译日志和包内 bundle，防止 CLI 在编译失败后仍返回成功。证据位于 `.htyf-migration/evidence/`；构建包及输入/产物 SHA-256 位于 `artifacts/{ios,android}/verification.json`。

The strict build wrapper checks exit status, compiler diagnostics, and executable bundle contents, guarding against false CLI success. Evidence is in `.htyf-migration/evidence/`; platform artifacts and input/archive SHA-256 values are in `artifacts/{ios,android}/verification.json`.

## 数据与结构 / Data and Structure

全部键值数据归独立 MMKV 实例 `kazumi.htyfappfdee60c7512d0b292a63f252e8e64f16.v1`；文件下载与原生后台任务也使用专属目录/owner。没有 AsyncStorage 运行依赖。不会自动读取旧 RN AsyncStorage 或 Flutter Hive；收藏可通过已启用的 Bangumi 账号重新同步，规则支持 JSON 导入。WebDAV 使用独立 `kazumi-htyf-v1` 协议，不能宣称与 Flutter Hive/历史事件协议互通。

All key-value data uses the dedicated MMKV instance `kazumi.htyfappfdee60c7512d0b292a63f252e8e64f16.v1`; downloads/native tasks have dedicated paths/owners. There is no runtime AsyncStorage dependency. Old RN AsyncStorage and Flutter Hive data are not imported automatically. Collections can be synchronized through a configured Bangumi account, and rules support JSON import. WebDAV uses the isolated `kazumi-htyf-v1` protocol and is not interoperable with Flutter Hive/history event backups.

`src/navigation` 为 React Navigation 路由；`src/screens` 为页面；`src/components` 为主题化组件与树内覆盖层；`src/collector` 为规则引擎/WebView；`src/services` 为下载/弹幕/同步；`src/stores` 为持久状态。Flutter 原始目录及目标 `ios/`、`android/` 未改动。

`src/navigation` contains React Navigation routes; `src/screens` pages; `src/components` themed components and in-tree overlays; `src/collector` the rule engine/WebViews; `src/services` downloads/danmaku/sync; `src/stores` persisted state. The Flutter source tree and the target `ios/` and `android/` sources were left unchanged.

## 来源 / Attribution

源项目 / Source: [Predidit/Kazumi](https://github.com/Predidit/Kazumi). 原版字体、图标、免责声明与既有开源许可继续适用 / Original font, images, disclaimer, and existing open-source licenses remain applicable. 这是现有 HTYF 目标的增量补全，不是新建独立原生宿主 / This incrementally completes the existing HTYF target; it does not create a new native host.

[htyf-share]: https://mp.dagouzhi.com/share?data=%7B%22type%22%3A%22app%22%2C%22entry%22%3A%22.%2Fsrc%2Findex.tsx%22%2C%22version%22%3A%221.1.192%22%2C%22name%22%3A%22Kazumi%22%2C%22appid%22%3A%22htyfappfdee60c7512d0b292a63f252e8e64f16%22%2C%22rotate%22%3A%22auto%22%2C%22appUrlConfig%22%3A%22https%3A%2F%2Fraw.githubusercontent.com%2Fhtyf-mp-community%2Fdemo%2Fmain%2Fv2%2Fplugin_kazumi%2Flatest%2Fapp.json%22%2C%22zipUrl%22%3A%22https%3A%2F%2Fraw.githubusercontent.com%2Fhtyf-mp-community%2Fdemo%2Fmain%2Fv2%2Fplugin_kazumi%2Flatest%2Fdist.dgz%22%2C%22projectname%22%3A%22%E5%B0%8F%E7%A8%8B%E5%BA%8F%22%2C%22engines%22%3A%222.0.0%22%7D
