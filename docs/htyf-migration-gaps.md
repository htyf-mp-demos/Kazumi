# 平台差异与未通过验收项 / Platform Gaps and Pending Acceptance

## 嗅探媒体请求头

XHR／Fetch 显式头按名称合并，忽略网页禁止设置的字段；初始与最终媒体地址不同源或无法确认时不重放 Authorization。双平台脚本与组件受控测试及完整 **328 套件／5149 项测试**通过，iOS Metro bundle 已编译；中间跨源后又跳回原源的重定向链不可由首尾地址判定。浏览器自动 Cookie、HttpOnly、复杂值转换、Fetch guard 和真实原生播放仍待验证。

## 下载失效地址恢复

带剧集页面的任务收到 HTTP 401／403／404／410 后，用户重试会重新解析媒体地址；503 等其他失败和没有页面地址的直接下载仍重试原地址。受控测试涵盖旧任务记录、范围分片、后台原生错误码和弹幕请求次数；完整 **327 套件／5135 项测试**和 iOS Metro 编译通过。真实站点、会话再次失效、跨域资源鉴权和原生下载行为仍待验收。

## 下载解析鉴权

应用侧将嗅探得到的临时请求头保存在内存并限定同源，用于对应清单及资源；任务记录、分片标识和后台任务自定义元数据不写临时头明文。暂停可在当前进程继续；重启丢失会话后重新解析。完整 **327 套件／5124 项测试**及 iOS Metro 编译通过。跨源 CDN 若需要相同鉴权头、原生自动重定向、后台下载器内部数据、HttpOnly Cookie 与真实设备下载仍未验收；旧分片的标识不匹配时会重新下载。

## 验证会话与播放页

播放页初始加载可接收规则与域名匹配的已验证 Cookie 和 UA；URL 与请求归属一起更新，避免替换时将旧会话附给新地址。受控组件与嗅探测试及完整 **327 套件／5119 项测试**通过，iOS Metro bundle 已编译；真实 WebView 的重定向、后续请求、全局 Cookie 隔离及 HttpOnly Cookie 尚未验收。下载请求头的后续改进及限制见上节；独立 `.js` 规则尚未完成。

## XPath POST 验证

验证码页现在使用 XPath POST 搜索对应的 URL 和表单，而非默认 GET；成功后仍通过确认流程重新检索。三种验证方式及受控搜索重试通过，完整 **326 套件／5115 项测试**和 iOS Metro 编译通过。Android WebView 的 POST 不传自定义请求头；真实站点、模拟器请求、重定向及 HttpOnly Cookie 均未验收，不能认定所有 POST 规则已可验证。

## 验证后 XPath 线路请求

首次请求仍按 Flutter 不携带验证 Cookie；反爬开启、明确返回验证页且已有匹配会话时才重试一次。有效线路、普通错误、跨规则／域名会话、取消和失败有受控测试；完整 **326 套件／5110 项测试**及其后新增的独立 XHR 传输模拟通过。本地 iOS bundle 已编译，但真实模拟器、站点重定向和原生 Cookie 行为尚未验收；当前仍无法从 `document.cookie` 取得 HttpOnly Cookie，独立 `.js` 片源仍未完成。

## 动态播放源标签

网页动态添加或修改视频内 `source` 标签时，目标嗅探器会重检其父视频，补上 Flutter 监听中的遗漏；继续排除音频和 Blob 地址，保留原平台首次命中行为。受控脚本测试及完整 **325 套件／5101 项测试**通过，iOS Metro bundle 编译成功；模拟器真实 WebView 播放该场景尚未验收。独立 `.js` 片源导入和执行仍未完成。

## 规则数据并发一致性

规则下载／更新与重排重叠时，重排在保存前合并最新规则内容，避免旧快照删除新规则或覆盖新版本；导入失败后也不会被后续排序重新写入。完整 **324 套件／5093 项测试**及本地 iOS bundle 编译通过。这是对 Flutter 当前旧快照写入的有意修正；真实设备存储故障和并发操作仍待验收。

## 规则导入不使用宿主 SDK

规则剪贴板导入／分享与规则、弹幕文件选择改为直接使用已有剪贴板及文档选择模块，取消、读取失败、页面销毁及缺少模块有受控回归。完整 **324 套件／5089 项测试**及 iOS 本地 bundle 编译通过。原生剪贴板写入不提供完成回执；独立调试 App 未包含文档选择模块，真实文件选择和运行宿主的可用性仍待验收。其他 SDK 调用和独立 `.js` 规则仍未完成。

## 规则源获取和镜像

外部 GitHub 规则镜像测速改为首个成功结果，失败不触发重复测速；取消及时结束，5 秒无成功结果则回退原地址。受控规则获取回归和完整 **324 套件／5082 项测试**通过。独立 iOS App 的 AGE 样本搜索和 7 条线路成功；公开 giriGiriLove API 响应经解析器成功，dalvdm API 当前返回 HTTP 403。HEAD 成功不保证 GET 成功，真实镜像和其他站点仍需验证；独立 JavaScript 规则及项目其余宿主 SDK 引用仍未完成。

## 退出全屏方向与宿主 SDK 移除

退出全屏改为直接请求已有 `Orientation` 原生模块恢复竖屏，窗口方向确认后解除锁定；未确认时至页面退出前保留请求。该链路不再使用宿主 SDK，也没有改动原生代码。全屏标题补齐当前集数和单行省略，播放会话保持稳定。受控组件回归及完整 **323 套件／5076 项测试**通过。独立 iOS 调试 App 的既有方向桥没有竖屏接口，因此不能在该 App 中验证此修复；宿主运行也未验收。其他页面与服务仍使用 SDK，继续列为未完成工作。

## HLS 加密离线播放与宿主依赖

AES-128-CBC 不再依赖 `aes-js`，标准向量、分块和现有加密 TS／fMP4 回归通过；完整 TypeScript、ESLint、**323 套件／5070 项测试**及 iOS 调试 bundle 编译通过。独立模拟器重载后的首页搜索可用，但真实加密离线播放、长视频性能及宿主行为仍未验收。其余依赖与传递依赖仍需核查，详见[宿主依赖核查](host-dependency-audit.md)。

## 宿主依赖与离线 WebVTT 字幕

用户要求仅使用宿主已有依赖且不修改原生工程。直接 `base64-js` 引用已替换为项目内实现，但当前 CLI 的共享清单未列出部分现有运行时包；实际宿主提供情况和间接依赖仍需核实或替换，详见 [宿主依赖核查](host-dependency-audit.md)。独立模拟器可搜索、加载一条片源并显示视频，进入全屏前后播放进度持续；退出全屏和宿主内行为未验收。

普通分段 WebVTT 可与 fMP4 音视频及多音轨一起封装；合成样本通过 FFmpeg 和 macOS AVFoundation 验证。字幕样式／定位／标记、强制字幕、时间线切换及 TS 视频与外置字幕组合尚不支持，iOS 离线播放与字幕选择尚未验收。完整 TypeScript、ESLint 和 **322 套件／5060 项测试**通过。

## iOS 离线 fMP4 多音轨选择

多条外置单轨 fMP4 音频可与视频合并，并保留名称、语言、默认和自动选择标记；受控播放器组件切换不更换播放会话。本地合成样本的两条音频经 FFmpeg 解码，macOS AVFoundation 可识别名称、默认轨并逐项选择；完整 **320 套件／5043 项测试**、TypeScript、ESLint 和 iOS Metro 编译通过。各轨仍须同电影时间基准、首次解码时间相差不超过 1 毫秒；时间线或初始化切换、内嵌／外置混合、外置字幕与 TS 独立音轨尚未支持。macOS 框架证据不能代替 iOS 原生播放和 UI 验收。

## iOS 独立音轨 fMP4 离线播放

单个外置音轨与视频均为单轨 fMP4 时可合并为本地 MP4，保留采样及共同时间基准；本地 H.264／AAC 分离样本通过 FFmpeg 解码，起始时间与源一致。受控下载规划器／封装测试、完整 **320 套件／5036 项测试**、TypeScript、ESLint 与 iOS Metro 编译通过。要求电影时间基准相同、首次解码时间相差不超过 1 毫秒，不支持中途时间线或初始化信息切换、多条音轨选择、外置字幕或 TS 独立音轨；原生播放仍未验收。

## iOS 合并音视频 HLS 主清单离线播放

已缓存主清单可选择最高码率线路并将同一流中的音视频封装为本地 MP4；主清单与子清单入口共用转换，外置音视频／字幕、越界路径和循环不会被当成可播放的合并流。真实媒体文件的受控测试、完整 **320 套件／5034 项测试**、TypeScript、ESLint 与 iOS Metro 编译通过。多轨封装和真实原生播放仍未验收。

## HLS 分片范围与续传校验

下载范围分片时验证 Content-Range、原生报告及文件长度；续传不复用旧版未验证或长度异常的范围文件，并兼容 iOS 目标已存在时的文件替换。受控下载回归、完整 **320 套件／5031 项测试**、TypeScript、ESLint 及 iOS Metro 编译通过。依赖服务器按 HTTP 规范提供正确 Content-Range；已经完成的历史任务不会自动重扫，真实原生下载和播放尚未验收。

## 网页响应播放候选筛选

Fetch／XHR 正文嗅探不会将非 GET 或非成功 HTTP 响应作为直接播放地址；方法信息随克隆传递，解析继续等待后续候选。受控文本、二进制、Blob、流和复用 XHR 回归及完整 **320 套件／5026 项测试**、TypeScript、ESLint、iOS Metro 编译通过。这是对 Flutter 原脚本的有意差异；需要 POST 或经 POST 重定向才能获取的片源未获得完整支持，真实网页与原生播放仍待验收。

## UTF-8 解码流 HLS 嗅探

直接将响应流送入 UTF-8 `TextDecoderStream` 的网页可在读取分块文本时识别 HLS，保留返回流对象和错误；对非 UTF-8 与自定义转换不声称原始地址可播放。完整 **319 套件／5018 项测试**、TypeScript、ESLint 和 iOS Metro 编译通过。自定义／多级管道、真实站点与原生播放仍待解决或验收。

## 异步迭代 HLS 嗅探

在可覆盖流与迭代器方法的环境中，网页使用 `for await` 或 `values()` 读取 HLS 分块可被嗅探，不预读数据并保留取消和错误；受控回归、完整 **319 套件／5013 项测试**、TypeScript、ESLint 和 iOS Metro 编译通过。原生流实现、真实网页与播放尚未验收；`pipeThrough` 路径仍未覆盖。

## 无后缀 HLS 格式传递

网页脚本确认 HLS 后，格式提示经嗅探宿主、规则引擎和播放会话传入 RN Video 的 `source.type`，下一个非 HLS 媒体不会继承该提示；未确认的地址仍由播放器自动识别。受控集成及 **319 套件／5010 项测试**、TypeScript、ESLint 通过，iOS Metro bundle 包含修改。站点错误声明 HLS 内容类型可能误判；尚无真实网页、Android 原生或 iOS 原生播放验收。在线播放广告过滤和独立 JavaScript 规则尚未完成。

## Fetch 请求方法归属

HLS 内容类型嗅探使用发起请求时的方法，即使页面随后修改 `RequestInit` 也不会误认 POST 或漏掉 GET。受控回归及完整 **319 套件／5009 项测试**、TypeScript、ESLint 通过，iOS Metro bundle 包含修改；真实 WebView 尚未验收。独立 JavaScript 规则的格式和运行时缺口见 [兼容性分析](javascript-source-analysis.md)。

## 网页嗅探到全屏播放器贯通

受控网页响应通过实际注入脚本、规则引擎、React 播放页面和 RN Video 源码，进入全屏／旋转时不重复调用解析或请求，原生视图替身接收稳定媒体 source。完整 **319 套件／5007 项测试**、TypeScript 和 ESLint 通过。网页网络、WebView 和原生播放器为测试边界，真实设备上的连续播放仍未验收。

## Fetch HLS 响应类型嗅探

网页成功 GET 返回 HLS 媒体类型时可直接识别最终地址，无需读取／克隆响应体；排除已知广告地址，仅接受 HTTP 200。该扩展依赖站点正确的 Content-Type，错误标注可能误判；不覆盖不透明响应、POST 或部分响应。受控两平台脚本／React 宿主及完整 **318 套件／5006 项测试**、TypeScript、ESLint 通过，iOS Metro bundle 包含修改；原生 WebView 和真实站点播放仍待验收。

## 全屏 RN Video 参数边界

受控测试直接运行 `react-native-video` 6.19.3 的 Metro 源码入口，原生视图用测试替身；全屏／旋转及暂停期间 source 与轨道参数稳定。完整 **317 套件／4992 项测试**、TypeScript 和 ESLint 通过。这不证明原生播放器或真实媒体的连续性。专用模拟器已启动并安装独立包，当前应用进程为红糖云服，独立 App 未确认运行；界面连接仍报 `cgWindowNotFound`。

## 播放历史故障与切集

播放历史持久化错误不会将解析成功的视频标记失败，或阻断进度回调与全屏切集；失败期间历史和进度可能未保存。受控播放器页面与完整 **316 套件／4991 项测试**、TypeScript、ESLint 通过，iOS Metro bundle 包含修改。真实存储故障与原生全屏播放仍未验收。

## 播放器弹幕缓存故障恢复

辅助缓存读失败不再阻断离线播放的在线匹配，缓存写失败不再清除已匹配的弹幕。受控 React 组件故障回归与完整 **316 套件／4989 项测试**、TypeScript 和 ESLint 通过，iOS Metro bundle 包含修改。真实存储故障与原生播放尚未验收。

## 播放页 XHR 相对地址基准

在缺少最终响应地址时，文本／二进制／Blob 清单按 XHR 请求发起时的页面基地址解析；重定向响应地址继续优先。受控两平台脚本、React 宿主及完整 **316 套件／4987 项测试**、TypeScript、ESLint 通过，iOS Metro bundle 包含修改；真实 WebView、网站和原生播放尚未验收。

## 播放页复用 XHR 地址

复用 XMLHttpRequest 的文本清单监听器使用当前请求地址，不再因旧监听器在缺少 `responseURL` 时先返回旧地址；这是相对 Flutter 原脚本的有意修正。受控两平台脚本、React 宿主及完整 **316 套件／4975 项测试**、TypeScript、ESLint 通过，iOS Metro bundle 包含修改。真实 WebView 与站点播放仍未验收。

## HLS 初始化片段密钥

清单广告过滤与嵌套展开保留初始化段声明时的密钥与 IV，媒体段按自己的密钥处理；相同初始化地址更换密钥也会重新声明。受控加密 fMP4 文件封装与完整 **316 套件／4973 项测试**、TypeScript 和 ESLint 通过，iOS Metro bundle 包含修改。真实下载和原生播放尚未验收。

## 播放页临时地址

现代嗅探不把 `blob:`／`data:` 地址当作原生媒体地址，继续等待网络源或超时。这是修正 Flutter 对包含 `http` 的临时地址提前返回的有意差异；受控页面脚本、两平台 React 宿主和完整 **316 套件／4970 项测试**、TypeScript、ESLint 通过，iOS Metro bundle 已包含修改。没有网络地址的自建 Blob、真实 WebView／站点和原生播放仍未验收或支持。

## 片源搜索日志失败恢复

日志缓存写入失败不会阻断片源搜索；即使错误报告失败，也会发布验证码、无结果或错误状态。规则引擎、搜索会话、片源页面受控回归及完整 **316 套件／4966 项测试**、TypeScript 和 ESLint 通过，iOS Metro bundle 已包含修改。真实存储故障、验证码站点与原生 Cookie 尚未验收。

## 播放轨道属性稳定性

全屏和布局重绘保留未变化的音轨、字幕和画质属性对象；实际选择变化仍更新对应轨道。受控播放器页面及完整 **316 套件／4959 项测试**、TypeScript、ESLint 通过，iOS Metro bundle 已包含修改。原生轨道行为与真实全屏播放连续性仍未验收。

## 播放项参数原子更新

会话身份、URI、请求头和续播位置一起更新，准备请求头失败时不会先发布新 URI。受控切集、失败重试及全屏测试、完整 **316 套件／4957 项测试**、TypeScript 和 ESLint 通过，iOS Metro bundle 已包含修改。原生播放器是否重载、真实全屏连续性与设备界面仍待验收。

## 全屏控制栏占用与计时

全屏切换释放既有输入／拖动保持占用并重启控制栏隐藏计时；保留输入、当前拖动及播放器实例，后续交互可重新保持。受控控件、React 播放器树及完整 **316 套件／4956 项测试**、TypeScript、ESLint 通过，iOS Metro bundle 已包含修改。真实触摸、焦点、动画与播放连续性尚未设备验收。

## 全屏切换弹幕画布

进出全屏时清除可见弹幕，同时保留已排队弹幕与播放器实例；受控播放器／弹幕层及完整 **316 套件／4952 项测试**、TypeScript 和 ESLint 通过，iOS Metro bundle 已包含修改。原生旋转、帧表现和播放连续性尚未验收，模拟器窗口连接仍报 `cgWindowNotFound`。

## 首页搜索接收进度

可使用 XHR 的公开 JSON 请求依据接收进度重置 12 秒空闲计时，停滞后切换镜像；不支持的请求选项保留 fetch 回退。完整 **316 套件／4949 项测试**通过，随后新增首页 XHR 集成并通过 11 项定向测试、TypeScript 和 ESLint。公开 XHR 无法区分 TCP 建连与响应头阶段，头部前使用 24 秒保守上限；fetch 不可观察正文时仍使用 12 秒总等待上限。真实原生弱网尚未验收。

## 首页搜索和公开资料正文超时

公开 JSON 请求对响应头与正文分别使用 12 秒等待上限，超时可继续下一镜像，取消和迟到结果不会继续发布。受控回归及完整 **316 套件／4946 项测试**、TypeScript、ESLint 通过，iOS Metro bundle 已包含修改。正文总时长限制不同于 Flutter Dio 的空闲接收超时，真实弱网和设备界面仍需验收。

## React Native 日志地址脱敏

应用新日志中的 URL 用户信息、查询和片段不再依赖 RN 只读 URL 属性来移除；实际 RN URL、内存／存储／文件回归及完整 **315 套件／4941 项测试**、TypeScript、ESLint 通过。已有历史日志不会自动重写，原生及直接控制台日志未覆盖。

## 手动投屏控制地址

按设备描述响应的最终地址或 `URLBase` 正确解析 UPnP 控制路径，避免 RN URL 将控制路径拼接到描述文件名；缺失或非 HTTP(S) 控制地址会报错。真实 RN URL 与受控设备响应、完整 **315 套件／4936 项测试**、TypeScript 和 ESLint 通过，iOS Metro bundle 已包含修改。设备自动发现、iOS 局域网权限和真实投屏仍待宿主支持或设备验收。

## 流式 HLS 播放页嗅探

支持直接通过 `response.body.getReader()` 消费网络响应时识别跨分片 HLS 标记，不提前读取或锁流，前缀上限 4103 字节；受控流及两平台 React 宿主、完整 **314 套件／4930 项测试**、TypeScript 和 ESLint 通过，iOS Metro bundle 已包含修改。依赖可配置 `Response.body` 和可扩展流／reader，`pipeThrough`、异步迭代、原生 WebView 和真实站点尚未验收。

## 播放页相对媒体地址

嗅探结果中的相对视频地址按来源文档 `baseURI` 解析，文本 XHR 使用最终重定向地址。受控脚本与 iOS／Android React 宿主、完整 **314 套件／4923 项测试**、TypeScript 和 ESLint 通过；iOS Metro bundle 已包含修改。该功能扩展尚未在原生 WebView／真实站点验证，自建且无网络地址的 Blob 与独立 `.js` 规则仍不支持。

## API 验证后搜索重试

受控集成回归串联规则引擎、搜索会话、验证码任务、Cookie 存储与确认后重试，检查模拟验证 Cookie／UA 随重试发送并得到结果。完整 **314 套件／4918 项测试**、TypeScript 和 ESLint 通过。验证页面控制器和 HTTP 响应为测试替身，真实原生 WebView、HttpOnly Cookie 与线上验证仍未验收。专用模拟器已启动且独立 App 已安装，但 UI 连接报 `cgWindowNotFound`。

## API 搜索验证识别

启用反爬配置时，API 的 HTTP 错误验证页、Cloudflare 验证头和 HTTP 200 非 JSON 验证页现在进入验证流程；正常 JSON 不按内容关键词误判。此行为有意扩展了 Flutter 原版的 API 错误处理。完整 **314 套件／4917 项测试**、TypeScript 和 ESLint 通过，iOS Metro bundle 已包含修改。合法 JSON 验证错误、Android POST 请求头、HttpOnly Cookie 和真实站点重试仍未解决或验收；模拟器 UI 连接报 `cgWindowNotFound`。

## 播放中缓存策略切换

当前媒体项的 source 缓存配置保持稳定，避免网络或设置变化触发原生重载；新播放项采用新配置。iOS 可更新前向缓冲，Android 当前项缓存大小延后到下次播放并在设置页提示。受控测试及完整 **313 套件／4909 项测试**、TypeScript、ESLint 通过；Flutter 的实时字节缓存语义和设备播放连续性仍未验证或完全实现。

## Blob HLS 播放页嗅探

支持 Fetch／XHR 网络响应的 HLS Blob 前缀嗅探，返回原始 Blob 并忽略旧 XHR 的迟到结果；受控脚本和两平台 React 宿主测试及完整 **313 套件／4905 项测试**、TypeScript、ESLint 通过。原生 WebView 与真实站点仍未验收；页面自行生成且没有网络地址的 Blob 和独立 JS 规则仍不支持。

## 二进制 HLS 播放页嗅探

现代播放页额外识别 Fetch／XHR 的 ArrayBuffer HLS 清单，保留原有文本嗅探；受控脚本和两平台 React 宿主回归及完整 **313 套件／4899 项测试**、TypeScript、ESLint 通过。前导空白扫描上限为 4096 字节；原生 WebView、真实站点、Blob／其他编码和独立 `.js` 规则仍未验收。

## API 片源验证码入口

验证 WebView 接收 API 搜索请求的 URL、查询、方法、请求头和请求体；图片、自动点击及自定义 JS 验证均使用同一请求。该入口修复原版使用空 XPath 地址的情况。受控测试、原版 API 请求参考以及完整 **313 套件／4893 项测试**、TypeScript 和 ESLint 通过。Android WebView 的 POST 不支持自定义请求头，JSON 内容类型无法保证；真实原生请求、验证码、HttpOnly Cookie 和重试尚未验收。

## 验证码 Cookie 来源判断

JS 可见 Cookie 的同站判断不再依赖 RN 不完整的 `URL.origin`，覆盖默认端口、国际化域名和 IPv4／IPv6 等价形式并拒绝跨站。完整检查为 **313 套件／4886 项测试**，后续自定义 JS 完成到保存 Cookie 的集成回归、验证码 65 项测试及最终类型／lint 检查通过。HttpOnly Cookie、原生 WebView 隔离、Hermes 国际化地址及真实站点仍待验收。

## 播放器横屏状态栏

自然横屏和全屏隐藏 RN 状态栏，画中画保留原状态、失焦释放并在恢复普通布局时重新计算。受控测试及完整 **313 套件／4872 项测试**、TypeScript 和 ESLint 通过。Android 底部系统导航栏控制未接入；实际状态栏动画、画中画与方向切换尚未设备验收。

## 全屏导航返回

全屏时普通返回／POP 优先退出全屏，后续返回可离开；路由重置仍可执行。受控测试覆盖重复返回及不重复解析，完整检查为 **313 套件／4869 项测试**，最终 TypeScript、ESLint 和定向回归通过。iOS 手势动画、原生方向和真实播放连续性尚未验收。

## 全屏方向请求顺序

按 Flutter 将全屏方向请求串行化，并在失败后继续处理；独立 iOS 调试桥接允许左右横屏，HTYF SDK 当前仅有单侧横屏锁定。完整 TypeScript、ESLint 与 **313 套件／4866 项测试**通过。新独立包已安装到专用模拟器，但原生旋转、播放连续性和交互尚未验收；独立桥接的调用完成仅表示 UIKit 请求已提交。

## 独立 iOS 全屏方向

独立调试包有可选的 iOS 场景方向桥接，HTYF 继续使用原 SDK；已编译并安装到专用模拟器，受控测试确认切换不会重新解析。完整 TypeScript、ESLint 与 **313 套件／4863 项测试**通过。原生模块注册、方向切换、连续播放、退出时方向和 UI 交互尚未在设备上验收；UIKit 也可能异步拒绝方向请求。桥接参考见 [独立 iOS 说明](../test-support/standalone-ios/README.md)。

## API 模板 Unicode 与本地规则检查

API URL 模板对不完整 UTF-16 使用 Dart 的替换行为，搜索和选集回归与原版 Dart 参考通过；完整 TypeScript、ESLint 及 **312 套件／4860 项测试**通过。专用独立 App 的本地规则记录包含 18 条 XPath／API 模式记录，未发现 `.js` 引用，不能据此确定独立 JS 规则接口。模拟器原生验收及真实站点、独立 JS、全屏和完整 UI／交互仍开放。参考见 [API 模板](../test-support/source-api227/README.md)。

## 首页搜索异常恢复

搜索历史保存失败时仍会执行番剧搜索；分页或 ID 查询意外抛错时会结束加载并呈现空结果，用户可重新提交。旧请求迟到失败不会覆盖新查询，日志写入失败也不会再次阻断搜索。受控会话与实际 React 搜索页面回归通过；完整 TypeScript、ESLint 与 **310 套件／4854 项测试**通过，见 [搜索异常验证](../.htyf-migration/evidence/search-errors225-verification.json)。

历史保存失败后本次关键词可能不会保留；真实存储故障、网络和模拟器交互仍未验收。独立 `.js` 规则、全屏与其他迁移缺口仍开放。

Search now continues if history persistence fails and leaves loading state after unexpected lookup errors; stale failures cannot replace newer results. **310 suites / 4854 tests**, TypeScript and ESLint pass. Real storage/network and simulator acceptance remain open.

## 详情深链异步账号资料

番剧深链现在取得公开资料后立即进入详情，个人评分和评论在后台读取；账号切换会隐藏旧账号结果，迟到响应不会覆盖新账号或用户刚编辑的评论，公开资料刷新也不会清除已加载的个人信息。临时隐藏旧账号信息不会清空已有本地收藏。受控页面和会话回归通过；完整 TypeScript、ESLint 与 **310 套件／4848 项测试**通过，见 [异步详情验证](../.htyf-migration/evidence/subject-async224-verification.json)。

真实账号、弱网与 iOS 原生界面尚未验收；独立 `.js` 规则、全屏和其他迁移缺口仍开放。

Subject deep links now open on public data and load account interest in the background, with guards for account changes, user edits and metadata races. **310 suites / 4848 tests**, TypeScript and ESLint pass. Real-account and native acceptance remain open.

## 详情深链与账号错误

番剧公开资料读取成功后，个人收藏接口失败不会再阻止详情深链打开；若查询期间切换账号或关闭同步，旧账号的评分与评论不会附着到结果。账号查询成功时仍保留个人信息，并将失败记录为警告。受控详情深链和账号竞态回归通过，完整 TypeScript、ESLint 与 **309 套件／4842 项测试**通过，见 [详情账号验证](../.htyf-migration/evidence/subject-public223-verification.json)。

详情深链仍等待个人资料请求结束后导航；真实账号、弱网和模拟器界面未验收。独立 `.js` 规则、全屏与其他迁移缺口仍开放。

Public subject details remain usable after account-interest failure, and old-account interest is discarded if the account changes. **309 suites / 4842 tests**, TypeScript and ESLint pass. Real-account and device acceptance remain open.

## 首页按 ID 搜索

首页按条目 ID 搜索现使用公开条目查询，不再因登录后个人收藏接口失败而丢弃已经取得的番剧；详情页仍按原路径读取个人收藏信息。真实 React 搜索页面与受控 API 回归通过，完整 TypeScript、ESLint 与 **308 套件／4839 项测试**通过，见 [ID 搜索验证](../.htyf-migration/evidence/search-id222-verification.json)。

账号接口失败场景采用受控响应，尚未用真实账号在模拟器复验；普通关键词搜索、网络镜像、所有 UI 与交互仍需持续验收。独立 `.js` 规则、全屏和其他迁移缺口仍开放。

Homepage ID lookup now uses the public subject endpoint independently of account-interest requests, while details retain account enrichment. **308 suites / 4839 tests**, TypeScript and ESLint pass. Real-account simulator acceptance remains open.

## 空 HLS 清单状态

HLS 媒体清单没有分片、主清单没有可用分支，或选中的分支为空时，下载任务现在提示“M3U8 中未找到可下载的分片”，不会创建已完成的空离线视频。受控清单及下载管理器回归通过；完整 TypeScript、ESLint 与 **308 套件／4838 项测试**通过，见 [空清单验证](../.htyf-migration/evidence/hls-empty221-verification.json)。

真实来源、原生文件传输与离线播放仍未验收；在线播放广告过滤、独立 `.js` 规则、全屏及其他迁移缺口仍开放。

Empty media playlists and invalid/empty master variants now fail instead of producing a completed empty download. **308 suites / 4838 tests**, TypeScript and ESLint pass. Native download and playback remain unverified.

## 播放解析所有权与离线切集

播放器每个页面现在持有独立解析所有权：切集时取消该页面未完成的解析，旧页面退出不会取消后来页面的解析。切到离线视频后，迟到的旧解析结果也不会覆盖当前视频。受控播放器、CollectorProvider 与解析宿主回归通过；完整 TypeScript、ESLint 与 **308 套件／4832 项测试**通过，见 [解析所有权验证](../.htyf-migration/evidence/player-lease220-verification.json)。

此次未在专用 iOS 模拟器重载新代码或操作切集；实际原生 WebView 停止时序、全屏播放及其余 UI／功能验收仍开放。独立 `.js` 规则、HttpOnly Cookie 和在线播放 HLS 过滤仍未完成。

Player routes now hold separate ownership of the shared sniffer; switching to offline cancels only the route's own pending parse and stale completions cannot replace it. **308 suites / 4832 tests**, TypeScript and ESLint pass. Native switching and fullscreen remain unverified.

## 验证页桥接退出

验证码 WebView 卸载时现在解除注入句柄并结束待处理页面调用；页面 5 秒未回应时返回空结果，避免验证收尾无限等待，重新挂载或开始导航后允许再次调用。受控宿主和控制器回归通过，完整 TypeScript、ESLint 与 **306 套件／4828 项测试**通过，见 [桥接退出验证](../.htyf-migration/evidence/captcha-detach219-verification.json)。

5 秒上限是 RN 桥接适配，并非 Flutter 原生执行超时；极慢页面可能返回空结果。真实验证码、HttpOnly Cookie、模拟器原生时序、独立 `.js` 规则、全屏及其他缺口仍待完成。

Captcha bridge calls settle on WebView detach or after a bounded 5-second wait, and can recover after reattachment/navigation. **306 suites / 4828 tests**, TypeScript and ESLint pass. Real verification and native timing remain open.

## 无扩展名播放地址下载

下载器现在按 Flutter 对所有播放地址先探测 HLS，而不是依赖 `.m3u8` 后缀或先下载完整文件；非清单响应再回退文件传输。受控回归覆盖无扩展名清单、重定向后相对分片、解析器返回地址及 HTTP 错误；完整 TypeScript、ESLint 与 **306 套件／4826 项测试**通过，见 [地址探测验证](../.htyf-migration/evidence/hls-probe218-verification.json)。

普通文件会先进行探测再开始传输；无 XHR 时 fetch 回退仍可能缓冲未知大小的响应。真实来源、原生网络与后台文件传输尚未验收；在线播放广告过滤、独立 `.js` 规则、全屏及其他迁移缺口仍开放。

All download URLs are now probed for HLS before direct transfer, allowing extensionless parser results to download as playlists. **306 suites / 4826 tests**, TypeScript and ESLint pass. Native transport and provider acceptance remain open.

## HLS 清单接收超时

XHR 清单探测改为收到新字节后重置 15 秒接收超时，避免稳定但缓慢的下载被总时长限制中断；取消和结束均清理计时器。由于原生 XHR 不暴露连接完成事件，响应头前采用 30 秒保护，不能区分 Flutter 的连接与接收阶段；无 XHR 的 fetch 回退仍使用总时长。受控时钟与下载回归通过，完整 TypeScript、ESLint 与 **306 套件／4823 项测试**通过，见 [超时验证](../.htyf-migration/evidence/hls-idle217-verification.json)。

原生事件粒度、后台计时和真实慢速网络尚未验收；在线播放广告过滤、独立 `.js` 规则、全屏及其他迁移缺口仍开放。

XHR HLS probes now use a 15-second receive-idle timeout reset by new bytes, with a bounded 30-second pre-header guard. **306 suites / 4823 tests**, TypeScript and ESLint pass. Native timing and fetch-fallback parity remain open.

## HLS 清单接收上限

支持 XHR 的宿主现在通过原生接收进度探测 HLS 清单，超过 2 MiB 时中止并按根地址回退规则处理；保留重定向地址、规则请求头、取消和 HTTP 错误。缺少 XHR 的环境继续使用原有 fetch 路径。受控传输与下载管理器回归通过；完整 TypeScript、ESLint 与 **306 套件／4819 项测试**通过，见 [接收上限验证](../.htyf-migration/evidence/hls-progress216-verification.json)。

模拟测试不证明 iOS／Android 原生进度事件的频率和中止时序；缺少 XHR 时仍无法按接收字节及时中止，超时也仍按总请求时间处理。真实下载、在线播放过滤、独立 `.js` 规则、全屏及其余缺口继续开放。

HLS probes use native XHR progress when available to abort responses above 2 MiB, preserving redirects, cancellation and HTTP errors; fetch remains the fallback. **306 suites / 4819 tests**, TypeScript and ESLint pass. Native progress and cancellation timing remain unverified.

## HLS 根地址非清单回退

下载地址以 `.m3u8` 结尾但根响应并非清单时，现在按 Flutter 回退下载原文件；根地址 HTTP 错误和无效子清单仍报告失败。声明超过 2 MiB 的响应不调用文本读取，并复用已获取的有效根清单避免重复请求。受控下载回归通过；完整 TypeScript、ESLint 与 **305 套件／4812 项测试**通过，见 [回退验证](../.htyf-migration/evidence/hls-fallback215-verification.json)。

RN `fetch` 没有此处可用的接收进度中断：无长度响应头时需先读取文本，当前检查 JavaScript 文本长度，不能等同于 Flutter 网络接收中的字节上限；实际视频回退及原生下载尚未验收。在线播放广告过滤、独立 `.js` 规则、全屏及其余缺口仍开放。

Non-playlist responses at a root `.m3u8` URL now fall back to direct download; HTTP errors and invalid child playlists remain failures. **305 suites / 4812 tests**, TypeScript and ESLint pass. Streaming byte-limit and native download acceptance remain open.

## 下载全局广告过滤设置

播放设置中的“广告过滤”现可保存并控制下载 HLS 过滤：全局开关或当前规则任一开启即过滤。新建直接下载、播放页解析完成、重试及优先下载均读取相应时点的设置，播放器设置重置会恢复默认关闭。设置页明确标注在线播放暂不支持。受控 HLS 下载、切换时序及设置交互回归通过；完整 **305 套件／4808 项测试**、TypeScript 与 ESLint 通过，见 [全局过滤验证](../.htyf-migration/evidence/force-adblock214-verification.json)。

目标在线播放仍没有 Flutter mpv HLS 广告过滤能力，不能视为原版全局功能完整；真实下载、过滤效果和设置页原生布局尚未验收。无规则提供者时重试仍沿用既有任务规则回退；独立 `.js` 规则、全屏及其余缺口继续开放。

The global ad-filter setting is now persisted and combined with the rule for downloads, retries and priority actions. **305 suites / 4808 tests**, TypeScript and ESLint pass. Online filtering and native acceptance remain open.

## 验证页加载失败

修复自动点击验证后页面加载失败也会触发“验证完成”的问题：RN WebView 的 `onLoadEnd` 同时覆盖失败和成功，现改由成功的 `onLoad` 通知控制器；失败仍写入错误日志。受控宿主测试覆盖失败后不完成及随后成功时完成；完整 TypeScript、ESLint 与 **304 套件／4798 项测试**通过，见 [验证页错误回归](../.htyf-migration/evidence/captcha-error213-verification.json)。

测试未证明真实站点的验证、所有 HTTP 错误行为或原生回调时序。专用模拟器仍显示视频画面，但界面工具点击返回 `noWindowsAvailable`；本轮无法确认最新代码或原生交互。HttpOnly Cookie、独立 `.js` 规则、全屏和其他迁移缺口仍开放。

Captcha completion after a button click now uses the successful load callback rather than the end callback that also follows errors. **304 suites / 4798 tests**, TypeScript and ESLint pass. Native callback timing and real verification remain unverified.

## 验证页同地址刷新

修复验证码 WebView 重复加载同一地址时，原生重载先于新脚本提交导致旧验证脚本执行的问题。现在先提交本次图片／按钮／自定义脚本，再触发同地址刷新；地址变化和首次挂载由 WebView 正常导航。React 宿主与控制器回归通过，完整 TypeScript、ESLint 与 **304 套件／4797 项测试**通过，见 [验证码刷新验证](../.htyf-migration/evidence/captcha-reload212-verification.json)。

测试使用受控 React WebView 替身；iOS／Android 原生更新顺序、真实验证页和 HttpOnly Cookie 获取仍未验收。独立 `.js` 规则、全屏及其他既有迁移缺口仍开放。

Same-URL captcha reloads now wait until the updated script props are committed. **304 suites / 4797 tests**, TypeScript and ESLint pass. Native timing, real challenges and HttpOnly cookies remain open.

## iOS 播放页广告文档导航

播放页 WebView 现在按 Flutter Apple 实现的五组广告文档 URL 模式拒绝 iOS 导航；普通播放页面继续加载，Android 不套用 Apple 规则。宿主组件回归覆盖各模式、普通 URL 和 Android，完整 TypeScript、ESLint 与 **304 套件／4794 项测试**通过，见 [导航验证](../.htyf-migration/evidence/sniffer-navigation211-verification.json)。

这是通过 RN WebView 导航决策提供的部分适配，尚未覆盖 Flutter 原生内容规则中的图片、`devtools-detector.js` 脚本及其他非导航资源；真实 WKWebView 拦截时序和效果还未在专用模拟器验收。独立 `.js` 规则、真实全屏和其他迁移缺口仍未完成。

The iOS playback WebView rejects navigation matching the five Apple source document rules. **304 suites / 4794 tests**, TypeScript and ESLint pass. Image/script content blocking and native WKWebView acceptance remain open.

## 播放页解析日志与请求隔离

播放页开始／结束和现代、旧版视频桥接的关键日志现在进入当前请求的解析日志，旧版过滤与解码日志按原版顺序输出。宿主按当前解析模式接收桥接消息；日志回调同步启动下一集时，旧请求不能把地址交给新请求。TypeScript、ESLint 与 **304 套件／4785 项测试**通过，见 [解析验证](../.htyf-migration/evidence/sniffer-logs210-verification.json)。

Flutter 会复用控制器且初始化时固定解析脚本，目标仍按请求重建 WebView；两者切换行为和原生事件时序尚未完全对齐。独立 App 显示视频画面，但 Metro 曾报告增量构建错误，不能据此认定本轮修改已在模拟器运行；独立 `.js` 规则、真实全屏及其他既有缺口仍待验证。

Selected page lifecycle and modern/legacy bridge logs reach the active request, with parser-mode and reentrant-request isolation. **304 suites / 4785 tests**, TypeScript and ESLint pass. Source controller reuse and native event timing remain unverified; the current simulator has not confirmed this change.

## 当前集下载的来源身份

“下载当前集”现在记录原播放页和线路，并从当前安装规则生成下载头及规则过滤值；规则已删除时显示错误而不创建任务。直接和批量下载共用同一番剧／来源下的非空播放页去重，保留历史记录按任务 URL 匹配的兼容方式。页面组件回归验证元数据可进入离线播放参数；重复页面、不同来源与空页面均有回归。完整 TypeScript、ESLint 与 **304 套件／4779 项测试**通过。详情见 [当前集下载验证](../.htyf-migration/evidence/download-current209-verification.json)。

目标的当前集直接媒体下载是适配入口，Flutter 批量下载会另行解析播放页；受控测试不证明原生下载或离线播放。宿主未提供规则时仍回退路由规则；全局广告过滤、独立 `.js` 规则、真实播放和全屏仍未验收。本轮没有构建或发布 HTYF 包。

Current-episode downloads now retain the source page and road, use the current rule's headers/ad-block flag, and share page deduplication with batch downloads. **304 suites / 4779 tests**, TypeScript and ESLint pass. Direct-media initiation is a target adaptation; native download/offline playback and other previously noted gaps remain open.


## 下载规则广告过滤值

下载播放页解析完成后，现在把实际使用的规则 `adBlocker` 值交给下载任务，覆盖排队时可能过期的值。受控 HLS 回归验证规则开启时过滤插入片段、关闭时保留；实际 React 下载宿主和规则引擎也验证该值传递。原有 **4 项失败**，修复后通过；完整 TypeScript、ESLint 与 **304 套件／4775 项测试**通过。证据见 [下载过滤验证](../.htyf-migration/evidence/download-adblock208-verification.json)。

本次仅覆盖下载侧规则值；全局强制广告过滤开关及原版 mpv 在线过滤能力仍不可用。受控清单不能证明所有原生／网络行为；当前独立 App 未确认加载修改，真实下载、播放和全屏仍待验收。没有构建或发布 HTYF 包。

The selected rule's ad-block flag now travels with a download resolution and replaces a stale queued value before HLS planning. **304 suites / 4775 tests**, TypeScript and ESLint pass. Global forced filtering and native online playback filtering remain unavailable; real-provider and device acceptance remain open.


## 下载重试与优先任务的规则刷新

下载宿主现在向管理器提供实时规则查询。已解析任务重试或优先下载时，重新生成当前规则的 UA／可选 Referer 并读取规则广告过滤值；规则不存在时显示“找不到插件”，不发起传输。重试还按 Flutter 重置可见进度和已下载分片数。覆盖规则变更、随机 UA、旧 Cookie 清除、规则删除、优先下载和暂停后立即恢复；完整 TypeScript、ESLint 与 **304 套件／4773 项测试**通过。详情见 [重试验证](../.htyf-migration/evidence/download-retry207-verification.json)。

正常应用依赖已挂载的下载宿主提供规则；宿主未挂载时管理器保留既有回退，不能视为原版规则查询。全局强制广告过滤仍未实现，直接下载当前集的首次请求头以及原生后台／真实下载、全屏和独立 `.js` 规则仍待验收；没有构建或发布 HTYF 包。

The mounted download host supplies live rule lookup for retry and priority operations. Resolved tasks refresh UA/Referer and rule ad-blocking; missing rules fail before transfer and retry progress resets. **304 suites / 4773 tests**, TypeScript and ESLint pass. Hostless fallback, global forced ad-blocking, direct-download initiation and native acceptance remain open.


## 下载解析后的媒体请求头

对照 Flutter `Plugin.buildHttpHeaders`，下载播放页解析成功后现在使用规则 UA（为空则新选随机 UA）及非空规则 Referer，不再把页面嗅探的 Cookie／Origin／自定义头作为下载头。真实 React 下载宿主、规则引擎和受控脚本组合回归原有 **2 项失败**，修复后通过；完整 TypeScript、ESLint 和 **304 套件／4768 项测试**通过。证据见 [下载头验证](../.htyf-migration/evidence/download-headers206-verification.json)。

该结论仅覆盖解析后新建下载；已解析任务恢复／重试及直接下载当前集可能仍复用旧请求头，Flutter 全局广告过滤开关在目标仍不可用。原生网络、真实下载、独立 App 当前代码及全屏均未验收；没有构建或发布 HTYF 包。

After download page resolution, media headers now follow Source Plugin.buildHttpHeaders rather than captured WebView headers. **304 suites / 4768 tests**, TypeScript and ESLint pass. Resume/retry and direct downloads may still reuse persisted headers; global force-ad-blocking and native acceptance remain open.


## 下载解析与传输队列

按 Flutter 的下载控制器及管理器拆分了解析队列与文件传输队列：传输槽位占满时仍可解析后续剧集；等待解析显示“正在解析视频源”，已解析等待传输显示“排队中”。已解析的优先下载会立即启动，即使常规传输已满。队列按加入顺序处理，覆盖等待时暂停／恢复、取消后迟到结果、删除、成功解析不发取消信号，以及满载优先下载。完整 TypeScript、ESLint 与 **304 套件／4768 项测试**通过。证据见 [队列验证](../.htyf-migration/evidence/download-queues205-verification.json)。

这些是受控组件和管理器测试，不能证明原生 WebView 生命周期、后台传输、进程终止恢复及目标目录所在卷的空间查询完全一致；原版解析器工作器退役、所有错误文案和时序仍需核对。独立 App 尚未确认加载本次代码，真实下载、全屏、验证码及独立 `.js` 规则仍待验收；没有构建或发布 HTYF 包。

Download resolution and file transfer now have independent FIFO queues and limits. Resolved priority downloads can start over the normal transfer limit; tests cover waiting, cancellation, stale results and deletion. **304 suites / 4768 tests**, TypeScript and ESLint pass. Native WebView lifecycle, background transfer, process termination, exact worker retirement and real-device acceptance remain open.


## 下载可用空间检查

对照 Flutter 下载器，已将空间阈值从 32 MiB 调整为 **100 MiB**：容量不足时展示可用空间；原生容量接口失败或返回不可用标记时跳过预检，继续尝试下载。受控下载管理器测试覆盖零空间、阈值前后和原生查询失败；原有 **5 项失败**，修复后通过。完整 TypeScript、ESLint 与 **304 套件／4761 项测试**通过。详情见 [空间检查验证](../.htyf-migration/evidence/download-space204-verification.json)。

现有 RN 文件接口查询应用／数据卷，并非 Flutter 按下载目录查询目标卷；外部目录、低空间真机行为仍需宿主验收。Flutter 的解析与文件传输是两个队列，目标当前共用任务槽位，这一调度差异未修复。本轮没有构建或发布 HTYF 包。

The download preflight now uses the Source 100 MiB threshold, displays available bytes and skips the check when capacity cannot be read. **304 suites / 4761 tests**, TypeScript and ESLint pass. The RN API reports app/data-volume space rather than an arbitrary destination volume; native low-space behavior and separate resolve/transfer queues remain open.


## 播放页 WebView 导航请求

对照 Flutter 的 Android／Apple `loadUrl`，播放页 WebView 的显式 source 现在只传 URL，不再把媒体规则或调用方 Referer 附加到页面请求；规则引擎返回媒体 Referer 的既有接口保留。真实 React 宿主及规则引擎回归原有 **3 项失败**，修复后通过；完整 TypeScript、ESLint 和 **304 套件／4755 项测试**通过。详情见 [导航验证](../.htyf-migration/evidence/sniffer-navigation203-verification.json)。

原生 WebView 仍可能自行生成请求头，受控组件检查不证明实际线上网络一致；此前依赖额外页面 Referer 的站点可能受影响，真实片源需重新验证。当前独立 App 尚未确认运行本次源码，原生下载、全屏、验证码和独立 `.js` 规则仍待验收；没有构建或发布 HTYF 包。

Playback-page navigation now supplies only the URL to the WebView, matching the Source Android and Apple load requests; the RuleEngine media Referer interface remains. **304 suites / 4755 tests**, TypeScript and ESLint pass. Native request headers, provider behavior and running-app acceptance remain unverified.


## 下载时播放页 JavaScript 解析

修复下载解析对 `useWebview: false` 的错误分支：该兼容字段不再绕过下载专用 WebView，所有规则都通过独立租约解析播放页。实际 React 下载宿主、规则引擎与原版脚本端口组成的受控回归中，修复前 `false` 失败、`true` 通过；修复后均取得测试视频地址。并发／取消回归保持通过；完整 TypeScript、ESLint 与 **304 套件／4752 项测试**通过。详情见 [下载解析验证](../.htyf-migration/evidence/download-webview202-verification.json)。

受控 JavaScript 环境不能代表原生 WebView、真实网络或落盘下载；iOS／Android 实际下载、播放和全屏仍待验收。独立 `.js` 规则格式和验证码 Cookie 能力仍不完整。本轮没有构建或发布 HTYF 包。

Downloads now lease a dedicated WebView resolver regardless of the legacy `useWebview` value, consistent with the Source download controller. A real React host/RuleEngine and adapted Source script pass controlled tests; **304 suites / 4752 tests**, TypeScript and ESLint pass. Native WebView, network, downloaded file playback and fullscreen remain unverified.


## 播放媒体显式请求头

继续对照 Flutter，播放器只构建 `user-agent` 和规则非空时的 `referer`；本地播放使用空映射。解析页捕获的 Cookie、Origin 和自定义头不再传入播放器，解析器及下载请求处理未改。新增实际页面组件回归先失败、修复后通过；完整 TypeScript、ESLint 与 **303 套件／4750 项测试**通过。本机 Metro 完整调试 bundle 返回 200 且包含修改；当前模拟器 App 未确认已加载此代码。详见 [验证记录](../.htyf-migration/evidence/player-media-headers201-verification.json)。

这是显式参数对齐，原生网络栈可能自行添加请求头，不能据此宣称实际线上请求完全一致。此前依赖额外捕获头的片源可能受影响，真实站点、全屏、验证码及独立 `.js` 规则仍待验证；没有构建或发布新 HTYF 包。

The explicit media header map now matches Flutter's UA and optional rule Referer; WebView-captured Cookie, Origin and custom headers are not forwarded by the screen. **303 suites / 4750 tests**, TypeScript and ESLint pass, and the standalone Metro bundle includes the change. The running app, actual wire headers and real-provider playback remain unverified.


## 播放器 Referer 请求头

对照 Flutter 的 `PlaybackInitParams.httpHeaders`，媒体请求现在只在规则 Referer 非空时使用规则原值，不再让解析页捕获的同名头覆盖，或把站点根地址作为媒体 Referer。大小写不敏感地移除原有同名头；UA 仍按原版选择。四组页面组件回归原有三组失败，修复后通过；完整 TypeScript、ESLint 和 **303 套件／4749 项测试**通过。证据见 [请求头验证](../.htyf-migration/evidence/player-referer200-verification.json)。

此前依赖默认根地址或捕获 Referer 的站点行为可能改变，与原版一致性尚需实际站点验证；其他捕获头仍作为既有适配保留，和 Flutter 的媒体头并不完全相同。正在运行的独立 App 尚未确认加载本次源码，全屏、真实验证码及独立 `.js` 规则仍未验收。本轮没有构建或发布 HTYF 包。

Online media playback now uses the explicit nonempty rule Referer, removing captured variants and the implicit base-URL fallback, matching the Source selection. **303 suites / 4749 tests**, TypeScript and ESLint pass. Other captured headers remain an adaptation; actual provider behavior and running-app acceptance remain unverified.


## 独立调试 bundle 检查

本机 8098 Metro 完整 bundle 请求首次返回 500，后续请求返回 **200**，生成结果包含最新验证码初始化与播放器错误处理代码。只读运行时检查显示，当前正在播放的 App 仍加载旧的验证码控制器；**完整打包成功不等于热更新已恢复，也不代表新代码已在模拟器运行**。未强制重载正在用于全屏验收的视频。详情见 [Metro 检查](../.htyf-migration/evidence/metro199-verification.json)。

A fresh standalone Metro bundle now returns HTTP 200 and contains the current captcha/player changes after one 500 response. The currently running app still has the old captcha controller, so hot update recovery and native acceptance remain unproven. Playback was left running for the pending fullscreen check.


## 验证脚本 WebView 初始化超时

修复目标控制器把 `init()` 等待绑定到原生视图挂载的问题：初始化请求与实际就绪事件分离，视图未按时挂载时服务的 **10 秒**等待可以结束，并按原版流程发布验证页面和脚本；迟到挂载只发送一次就绪事件。真实控制器＋服务的回归修复前失败、修复后通过；定向检查 **4 套件／44 项**，完整 TypeScript、ESLint 和 **303 套件／4745 项测试**通过。详情见 [本轮验证](../.htyf-migration/evidence/captcha-init198-verification.json)。

超时结束不代表 WebView 已挂载或脚本已执行。真实站点验证码、Cookie／HttpOnly 和独立 `.js` 规则格式仍待实现或验收；独立模拟器的全屏交互也未确认。前一轮临时测试导致 Metro 增量图报错，本轮不宣称新代码已在正在运行的应用中验证；没有构建或发布新 HTYF 包。

The RN captcha controller now separates view publication from the native ready event, allowing the service's ten-second wait to finish when attachment is delayed. Real controller/service regression and **303 suites / 4745 tests**, TypeScript and ESLint pass. Timeout does not prove script execution; real-site captcha and native cookies, independent JS module formats and fullscreen acceptance remain open. The prior Metro incremental graph error means this change has not been accepted in the running simulator.


## 独立模拟器真实视频播放

专用 iOS 模拟器中，已解析的 giriGiriLove 第一集随后显示了连续变化的画面；只读调试状态显示已就绪、未暂停，播放时间由约 **106 秒增长到 129 秒**，总时长约 1561 秒。这是一个片源和一集的观察，之前首次加载耗时较长的原因仍未知。

界面工具能截图，但点击窗口返回 `noWindowsAvailable`，所以全屏是否保持播放仍待用户操作验收。临时本地合成视频测试入口未运行：Metro 增量图报错；入口已恢复，正在播放的原应用未因该错误退出。未执行携带会话请求头的额外媒体请求，未构建或发布新 HTYF 包。完整 UI／交互、其他片源及独立 `.js` 规则仍未完成验收。详情见 [独立播放记录](../.htyf-migration/evidence/standalone-playback197.json)。

The standalone iOS simulator subsequently displayed changing frames for one resolved episode; read-only player state advanced from about 106 to 129 seconds. The cause of its slow initial load is unknown. A window-input failure prevents a fullscreen acceptance claim; a separate synthetic local-video harness did not run due to a Metro incremental graph error and the original temporary entry was restored. No new HTYF package was built or published.


## 播放器重复加载与原生错误：本地调试增量

同一播放器已初始化后，如原生再次发出加载开始与完成事件，即使没有新的显示就绪事件也会结束加载遮罩，且不重复初始化播放器项目。回归通过实际设置更改缓存策略后模拟这组原生事件；**播放位置在原生重载后能否保持仍待验收**。iOS 的 `localizedDescription`／`localizedFailureReason` 和原生初始化字符串错误现在可传给播放器错误处理，Android `errorString` 与缺省提示保留。定向测试 **3 套件／41 项**，完整 TypeScript、ESLint 和 **303 套件／4744 项测试**通过。证据见 [本轮验证](../.htyf-migration/evidence/player-reload196-verification.json)。

模拟器本轮仍停在首次媒体加载中，没有收到新的原生错误；重复加载问题不能解释已观察到的首次加载停滞。真实画面、进度、全屏、独立 `.js` 规则仍未完成验收。本轮没有生成或发布新 HTYF 包。

Repeated native load completion clears the loading overlay without reinitializing the same item; native iOS and Android error shapes are surfaced. **303 suites / 4744 tests**, TypeScript and ESLint pass. Initial media loading remains unresolved on the standalone simulator; position after a native reload, actual playback, fullscreen and standalone JS rule formats remain unverified. No HTYF package was built or published.


## 播放器前后台状态：本地调试增量

对照 Flutter，临时进入 `inactive` 时不再修改播放状态；进入 `background` 时按后台播放设置暂停，并配置原生播放器避免自行在 `inactive` 暂停。组件回归覆盖后台播放开关、暂停状态和恢复前台，TypeScript、ESLint 与 **303 套件／4738 测试**通过。测试和失败记录见 [生命周期验证](../.htyf-migration/evidence/lifecycle195-verification.json)。

独立模拟器此前只显示 26:00 总时长及 00:00；热更新后显示解析成功、播放器加载中。调试状态显示 React 希望播放，但原生加载尚未完成，故原生播放器仍被暂停；**尚不能认定加载停滞原因，也未确认画面、进度和全屏实际表现**。此次增量未重新打包 HTYF。独立 `.js` 规则格式尚无样本或接口规范，仍未支持。


## JavaScript 播放页解析与独立 iOS 调试：1.1.194

原版搜索／选集规则为 XPath 或 API，播放页通过 WebView 执行 JavaScript 并嗅探视频；`useWebview` 是保留的旧字段。目标此前对值为 false 的规则直接返回播放页地址，现改为与原版一样调用解析器。实际规则引擎、WebView 宿主和原版脚本端口的回归先失败，修复后通过。播放媒体 UA 也按原版在解析成功后选择规则 UA 或随机 UA；保留其他捕获头作为现有适配。完整检查 **303 套件／4736 测试**通过。

已有来源商店／导入流程处理 Kazumi JSON 规则；**独立 `.js` 规则的接口尚未明确，不能宣称支持**。本机旧样本为 XPath/API 规则，不代表任意 JS 规则。真实 WebView、站点脚本、Cookie 和独立规则格式仍需验证。

按用户要求，已在临时隔离副本中构建独立 React Native iOS 模拟器 App：`/private/tmp/kazumi-standalone-ios-a0k8hlw9/DerivedData/Build/Products/Debug-iphonesimulator/apps.app`，Metro 为本机 8098。该副本启用 Expo 自动链接、使用 iOS 16.4 并使用单独应用标识；原目标 `ios/` 未改。首版因 Hermes 调试符号缺失而闪退；替换匹配框架及补齐 Expo 启动后，最新版已在专用模拟器启动。首页搜索返回5部，规则管理显示18条，来源搜索31个结果，giriGiriLove加载39集且第一集显示解析成功。播放器显示26:00总时长，但仅观察到00:00，**实际画面、进度和全屏切换尚未确认**。宿主 SDK 在独立 App 中的能力也尚未验收。1.1.193 是修复 JS 路由之前最后一次 HTYF 双平台构建，194 未通过 HTYF 打包或发布。

The Source crawler has XPath/API modes and uses WebView JavaScript for playback-page sniffing. The legacy `useWebview: false` flag no longer skips that parser; regression covers the real engine, host and adapted Source scripts. Online media UA selection follows the Source rule/default choice; other captured headers remain an adaptation. **303 suites / 4736 tests** pass. Standalone `.js` rule formats remain unspecified and unsupported. A separate local RN iOS simulator app was built successfully in a temporary workspace with Expo autolinking, iOS 16.4, a separate bundle ID and Metro port 8098. After fixing Hermes and Expo startup, the independent simulator app opened, returned five search results, listed 18 rules and resolved one giriGiriLove episode from a 39-episode list. Duration displayed 26:00 but only 00:00 was observed; moving frames, progress, fullscreen and host-only APIs remain unverified. No 194 HTYF package was built or published.

证据 / Evidence: [解析与独立构建记录](../.htyf-migration/evidence/js-source194-verification.json)。

## 全屏播放器生命周期：1.1.192 / Fullscreen player lifecycle

切换全屏或横竖屏时保持播放器外层 Provider 的类型和位置，避免 React 卸载并重建原生视频组件；同时保持全屏和普通模式原有安全区值。受控组件回归验证同一个视频实例、暂停状态和播放进度回调，页面回归验证解析中的全屏切换沿用原请求，解析调用保持一次。修复前两项回归分别复现了视频实例卸载和播放器重新挂载；这些测试不等同于实际设备播放验收。

TypeScript、ESLint 和 **303 套件／4730 测试**通过，iOS／Android 包以同一冻结输入构建。本机服务包及分享码已核对；公开配置为 **1.1.189**，远端归档读取超时，本次未发布。界面连接当前落在其他项目，未对其发送输入，**1.1.192 原生全屏切换及播放仍待验收**。完整 UI／交互与所有此前平台、爬虫和原生能力缺口继续开放。首次全量检查因测试文件未使用导入失败，修正后一次 Jest 运行出现段错误；单独重跑通过，记录均保留。

Build **1.1.192** retains the video subtree across fullscreen and orientation changes, preserving its player instance and existing inset semantics. Controlled React tests cover pause state, progress callbacks and a single in-flight resolver; actual native playback remains unverified. TypeScript, ESLint and **303 suites / 4730 tests** pass, with identical-input iOS and Android builds. The loopback package and QR were checked; public configuration remains **1.1.189**, the remote archive request timed out, and this build was not deployed. Earlier UI, crawler and native capability gaps remain open. The initial lint failure and a subsequent Jest segmentation fault are retained alongside the successful isolated rerun.

证据 / Evidence: [本轮验证](../.htyf-migration/evidence/fullscreen192-verification.json)、[本机包](../.htyf-migration/evidence/local-package192.json)、[原生范围](../.htyf-migration/evidence/native-ui192.json)。

## 提示层变换定位：1.1.191 / Tooltip transform coordinates

可见Tooltip使用四个提示层角点及按钮中心/轴端点，逐UI帧换算到所属层的局部坐标，替换包围矩形原点相减。定位点为零尺寸、不占布局、不接收输入或可访问性聚焦；失效/平面退化时隐藏，首个有效UI测量前不闪在旧位置。原长按、释放1500ms、淡入淡出、滚动跟随与身份播报回归保持。

实际组件原有 **23失败／8通过** 的31项对照已记录。理想投影端口30项匹配原版，另1项非共面深度差异保留。审查进一步确认RN原生测量丢弃透视w：补充完整原版C++算术与实际组件边界检查。iOS算术模型18仿射例在原1e-6阈值内匹配，旧AABB算法其中12例偏离；7个child-perspective例仍不匹配。Android Float32误差最大4.2813e-5，原严格阈值保留为2/18匹配，没有改阈值冒充通过。**C++模型/理想端口不是设备或绘制验收。**

完整 **302套件／4726测试**、TypeScript、ESLint和同冻结输入双端构建通过；52项新检查中2项明确验证未解决差异仍存在，不能算作原版匹配。31项原版Dart参考、62项两平台C++算术输出已独立重跑；提取/控件端口/参数/测试类型错误及原始失败均保留，未算作产品反例。第三方完整方法/库来源与许可按原kernel和锁定归档核验，没有安装依赖。

**迁移仍未完成。**透视/完整4D需宿主提供正确绘制矩阵或投影点桥接，`TODO(htyf-native)`保留；不修改目标原生工程。变换键盘、真实测量/JSI/栅格/字体/手势/焦点/反馈及每帧8次测量成本仍未验收，所有此前UI/功能/爬虫/平台缺口继续开放。只读模拟器观测仍落在其他项目，没有发送输入或保存无关截图。191本机包/分享码已校验，公开配置为1.1.189，本轮远端资源GET超时；本任务未发布191。

Build **1.1.191** uses zero-size noninteractive overlay/anchor points to recover the owning overlay's local coordinates for affine transforms. Missing/degenerate measurements hide the visual;first valid UI measurements replace the old initial AABB fallback. Existing timing,scroll,keyboard and ownership regression expectations remain.

The31ideal-port checks initially show **23failures/8passes**. Thirty selected ideal outcomes match;one depth counterexample remains different. Independent review establishes that pinned RN measurement drops homogeneousw. Exact compiled C++ methods with explicit tree/type ports support18iOS affine matches and fix12old-AABB discrepancies. Seven child-perspective mismatches remain. Android Float32 reaches4.2813e-5error;the original1e-6gate remains2/18matches. **No ideal/C++port establishes actual device/paint acceptance.**

**302suites/4726tests**,TypeScript/ESLint and identical-input dual builds pass. Of52newchecks,two deliberately retain knownlimitations and do not count as Source parity.31Dart references and62C++outputs are rechecked;setup/type/harness errors and product failures are preserved distinctly. Source methods/kernel/archive/license are traced without dependency installation. **Full UI/interactions/features/crawler migration remains incomplete.** Perspective/full4Drequires a native paint-matrix/projected-point bridge;transformed keyboard,actualmeasure/JSI/raster/fonts/gestures/focus/feedback/performance and every prior gap remain open. No191native input/acceptance is claimed;the observed simulator shows another project. Loopback/QR match191;public config is1.1.189and the fresh remote archiveGETtimed out. This task did not publish.

证据 / Evidence: [本轮记录](../.htyf-migration/evidence/tooltip191-data.json)、[原版/端口/复跑](../test-support/source-tooltip191/README.md)、[原生算术与差异](../.htyf-migration/evidence/tooltip191-native-comparison.json)、[审查处置](../.htyf-migration/evidence/tooltip191-independent-review.json)、[原生范围](../.htyf-migration/evidence/native-ui191.json)。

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

证据 / Evidence: [本轮记录](../.htyf-migration/evidence/sniffer182-data.json)、[48场景](../.htyf-migration/evidence/sniffer182-comparison.json)、[子框架](../.htyf-migration/evidence/sniffer182-frames-comparison.json)、[原版与适配边界](../test-support/source-sniffer181/README.md)、[来源校验](../test-support/source-sniffer181/provenance.json)、[原生范围](../.htyf-migration/evidence/native-ui182.json)。以下为历史检查点。

## 视频地址与解析生命周期：1.1.180 / Media URI and lifecycle

旧版 iframe 视频解析改为执行完整原版函数及 Dart URI 逻辑：保留最后匹配参数、重复键、相对地址、Unicode／转义和异常语义。Legacy 回调按原版大小写敏感过滤及“解码后地址改变”条件接收，不再额外接收未改变的直链。页面／资源加载错误继续等待解析；组件退出会取消待处理请求，旧句柄在退出后立即拒绝，播放偏移单位修正为秒。

193 例预声明的实际原版 Dart 地址／回调参考与生产代码选定结果全部一致；另 5 例完整原版服务由显式原生控制器端口执行，真实 React 宿主覆盖取消、替换、退出与成功偏移。取消使用目标现有错误类适配，没有声称异常字符串、异步卸载顺序或真实 WebView 等价。TypeScript、ESLint及 **293套件／4006测试**通过；相同输入 iOS／Android 构建完成。

编译 URI 运行时的函数原型、Object isolate 表与分派缓存已隔离到模块内，173 例逐次检查的 476 个宿主对象及全局描述符不变；不使用动态代码生成或新增依赖。Dart BSD 许可已保留在源码与两端运行包。Hermes 只完成字节码编译，该工具不支持执行，未算作原生运行验收。早期不安全缓存方案、8 例中的 5 个真实差异，以及测试参数／计时器／清理 lint 修正前记录均保留。

独立模拟器实际 177 新提交“葬送的芙莉莲”后显示 **5 条**匹配结果，完整 AX／截图及版本记录已保存；这补充了搜索证据。重启加载 180 前连接又切到其他项目，归属检查拒绝输入。**180 原生 URI、真实 WebView 提取与播放尚未验收**；现代脚本／导航、缓存／UA／Cookie／CAPTCHA、网络阶段时钟和平台功能仍有代码与验收缺口。**复杂缩放／旋转／透视仍需坐标适配代码**，既有 shader／网络反例、moonci 实网差异和完整 UI 缺口继续开放。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。**原 Flutter 658 文件及原生工程不变。公开配置仍为**1.1.163**，未发布 180；本机 `http://127.0.0.1:8788/source.json` 提供与 180 iOS 归档哈希一致的调试包，公开二维码不能验证未发布代码。

Build **1.1.180** uses the complete original media decoder and Dart URI semantics, including last matching/duplicate query parameters, relative wrappers, Unicode/escaping and URI errors. Legacy guards/changed-value acceptance match Source; load errors keep waiting, unmount cancels pending work and disposed handles reject. **193 actual Dart URI/callback cases**, plus **5 complete Source service cases** with explicit controller ports, support the selected outcomes; cancellation uses the existing target error adapter. **293 suites/4006 tests**, TypeScript/ESLint and frozen dual builds pass. Runtime function prototypes/isolate/dispatch caches are private;173operations preserve476checked host objects and global descriptors. Dart notices ship in both bundles. Hermes compilation is not execution.

A fresh owned **177** search for “葬送的芙莉莲” displays **5 matching titles**, with full AX/screenshots and version evidence. The180restart was rejected before input after window drift. **Native180URI/WebView/media acceptance and full UI/interaction/features/crawler parity remain incomplete.** Modern scripts/navigation/cache/UA/cookie/CAPTCHA, network clocks, platform features and general tooltip transform code remain open; prior shader/network/live-provider counterexamples are retained. No deployment occurred;public release remains**1.1.163**.

证据 / Evidence: [本轮记录](../.htyf-migration/evidence/media180-data.json)、[193例生产对照](../.htyf-migration/evidence/media180-extended-comparison.json)、[原版与运行时范围](../test-support/source-media180/README.md)、[来源校验](../test-support/source-media180/provenance.json)、[原生边界](../.htyf-migration/evidence/native-ui180.json)。以下为历史检查点。

## 真实片源复核179（构建仍为1.1.178） / Provider routing audit

此前xfdmnext差异已定位到诊断环境：Dart默认使用现有环境代理，Node Fetch默认直连。相同代理策略下，原版／目标均搜索3条并取得1113集；sorani均19条／5集，选定数据与诊断一致。双方直连时xfdmnext均失败，但错误文本仍不同。NodeHTTPS、显式gzip诊断未解决直连失败；未据此修改生产传输或植入本机代理。

另外16条也按相同网络策略补测，合计18条：原版15条搜索／14条章节成功，目标16／14。仍保留moonci实网差异：原版搜索403，目标搜索成功后章节403。以6份实际成功及200／403响应，经完整未改原版默认执行器／Dio、目标Fetch和实际RN-XHR-JS经NodeHTTP桥回放，两分支结果／日志全部一致，共18次真实环回HTTP；选定请求URL／方法／接收正文与显式请求头一致。这不证明两端真实网络、验证码或视频提取等价。

新增6项回归，TypeScript、ESLint及**291套件／3805测试**通过。生产源码／依赖／配置／原生工程无变化，复用输入仍完全一致的178双平台产物；没有虚增构建版本。初始比较把日志记录字段键的排列误判为差异，脚本／输出已保留，现按字段／值／类型比较并保持数组顺序；真实moonci与直连错误文本差异未删除。原版658文件、旧173反例及所有既有网络／shader证据保留。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。**实际设备的片源／cookie／CAPTCHA／视频提取、网络阶段时钟、媒体／平台，以及178复杂绘制矩阵等代码与原生缺口继续开放。界面仍切到其他项目，本轮未操作其他应用内容；最近实际确认177为历史证据。公开包新核对仍为**1.1.163**，本任务未发布。

Audit179 keeps build1.1.178 unchanged. Paired routing exposes an environment-proxy/direct confound: both engines return3search results/1113episodes forxfdmnext and19/5forsorani. Across18public rules,Source has15search/14chapter successes,target16/14;moonci's403/200live response difference remains. Six matched-response cases agree in complete originalDio andtargetFetch/RN-XHR-JS over18loopback requests;selected supplied wire fields match. **291 suites/3805 tests** pass with6new regressions. Existing178artifacts are reused with identical production inputs. **Full native/UI/features/crawler parity remains incomplete.** No deployment occurred;public release remains**1.1.163**.

证据 / Evidence: [本轮记录](../.htyf-migration/evidence/provider179-data.json)、[同网络策略全18条](../.htyf-migration/evidence/provider179/all-comparison.json)、[两条规则对照](../.htyf-migration/evidence/provider179/paired-comparison.json)、[原版与回放范围](../test-support/source-provider179/README.md)、[来源校验](../test-support/source-provider179/provenance.json)。以下为历史检查点。

## 长按提示位置跟踪：1.1.178 / Tooltip target tracking

提示层改为在UI帧上同步测量按钮和所属页面，并用原版positionDependentBox定位。滚动或页面平移后更新坐标，目标不可测／零尺寸时隐藏，恢复后继续定位；当前页面尺寸与键盘遮挡参与计算，不重复播报。首次UI测量前保留初始布局测量，之后以UI测量为准。没有在共享历史测试端口上全局改行为。

4项实际组件回归在旧代码上失败（原13项仍通过），修复后17项全部通过。另重新执行78例原版Dart状态／位置参考，与旧Source输出字节一致，目标全部匹配；这些端口不执行完整Flutter控件或真实JSI。TypeScript、ESLint、**290套件／3799测试**及同输入双端构建通过。

**复杂缩放／旋转／透视仍需坐标适配代码**：当前原生接口提供绘制包围矩形，不能据此重建逆绘制矩阵或透视中心。178原生长按／滚动／帧与绘制未验收；界面只读检查仍落在其他项目，未发送输入。最近实际确认运行177，首页“海贼王”放大镜搜索20条为历史证据，不能算作178提示验收。完整手势竞争、全局焦点、反馈、字体与所有原有UI／功能／爬虫／平台缺口继续开放。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。**公开包仍为**1.1.163**，本任务未发布178。658个原Flutter文件及原生工程不变；177搜索修复、176真实失败和既有网络／shader反例保留。

The tooltip now reads target/route measurements on UI frames, follows scrolling/translation, hides invalid measurements and recovers without re-announcing. Four real-component regressions fail before and pass after;78fresh originalDart state/position cases match through explicit ports. **290 suites/3799 tests**,TypeScript/ESLint and frozen dual builds pass. **General scale/rotation/perspective coordinate adaptation still needs code.** Native178frames/gestures/paint remain unaccepted;the last owned runtime/search confirmation is177. **Full UI/interaction/features/crawler parity remains incomplete.** Public release**1.1.163**was not updated.

证据 / Evidence: [本轮记录](../.htyf-migration/evidence/tooltip178-data.json)、[原版与测量边界](../.htyf-migration/evidence/tooltip178-source-contract.json)、[原版78例对照](../.htyf-migration/evidence/tooltip178-comparison.json)、[原生范围](../.htyf-migration/evidence/native-ui178.json)。以下为历史检查点。

## 首页番剧搜索复核：1.1.177 / Homepage anime search

本轮在独立模拟器实际176重新复现“海贼王”0条，日志为HTTP401。根因是原生URL的hostname只有getter，旧地址改写未生效，请求仍发往需要签名的镜像。177直接构造官方目标地址，避免修改URL属性；实际React Native URL实现的2项回归修复前失败、修复后通过。默认／直连的生产代码在线请求均HTTP200、20条；首页会话/API、卡片与详情导航的受控回归也通过，相关4套件／26项。普通镜像、自定义地址与用户偏好保留，不伪造签名或转发账号令牌。

本地1.1.177通过TypeScript、ESLint、**290套件／3795测试**及相同输入的iOS／Android构建。独立模拟器已同步177，菜单版本有原始AX／截图；原生输入填入“海贼王”后点击放大镜，实际显示20部，包含“海贼王女”“航海王”等匹配结果。结果字段按实际工具输出摘录记录；随后截图采集因系统菜单／跨项目切换被校验拒绝，未冒称保存完整结果截图。早先合并粘贴／Return实际提交了空查询，未算作关键词验收。完整IME、非空关键词Return、详情／历史重查、分页与Android仍待验收。

公开配置新确认仍为**1.1.163**，尚未发布此修复包。`http://127.0.0.1:8788/source.json`已提供177，仅同机临时服务有效；公开二维码不能加载尚未发布的本地代码。176的实际0条／401反例、修复前RN回归失败、整包检查与两端构建均保留。新增原生问题说明了单凭Node测试不足以验收搜索。

177保留了正在进行的长按提示迁移：100毫秒按下、500毫秒长按、松开后的延迟／清理、独立路由提示层等受控测试通过。**提示随滚动移动的锚点跟踪仍需实现**；全局焦点模式、完整手势竞争、原生绘制／反馈／语义也未完成。本轮因用户优先要求搜索，未将这些代码与原生缺口冒称完成。首次整包检查的测试键盘订阅类型错误及提示层清理闭包错误、修正前代码和日志均保留。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。**既有真实片源差异、网络阶段时钟、媒体／下载／平台、字体／阴影／shader反例继续保留。原Flutter658文件与原生工程不变。

Native176 reproduced HTTP401 and no search results: its getter-only URL.hostname left the mirror address unchanged.177 constructs the official URL directly. Two regressions using the actual React Native URL fail before and pass after; **290 suites/3795 tests**, TypeScript/ESLint and frozen dual builds pass. The owned simulator confirms177 and a magnifier search for “海贼王” returns20matching titles. Selected result AX fields are transcribed from the tool output; later guarded screenshots were rejected after window drift. Full IME,verified nonempty Return,detail/history requery,pagination andAndroid remain pending. Public release**1.1.163**was not updated. Partial Tooltip code still needs scrolling-anchor tracking and native gesture/focus/paint/feedback equivalence. **Full UI/interaction/features/crawler parity remains incomplete.**

证据 / Evidence: [搜索对照](../.htyf-migration/evidence/search-home-repro177.json)、[本轮记录](../.htyf-migration/evidence/search-home177-data.json)、[原生范围](../.htyf-migration/evidence/native-ui177.json)、[构建](../.htyf-migration/evidence/frozen-build-1.1.177.json)、[远端身份](../.htyf-migration/evidence/remote-release177.json)。以下检查点为历史记录。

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


## 最新播放器控件与布局检查点：1.1.160 / Player controls and layout checkpoint

本地 **1.1.160** 通过严格 iOS／Android 同输入冻结构建、TypeScript、ESLint 和 **238 套件／2660 项测试**，比159新增226项。按原 Flutter 补入手机截图／锁定按钮、锁定后的输入规则、长按“跳过秒数”对话框与每次初始化的秒数设置（包括0与int64边界）。手机截图保留420ms反馈、PNG导出／相册保存顺序、失败文案和过期回调规则；成功保存不暂停、不隐藏面板、不打开预览。

播放页按原版 fullscreen／PiP／横屏条件铺满窗口，竖屏保留16:9与下方页签；选集改为默认关闭的120ms侧栏，保留宽度、圆角、遮罩、关闭／重开、模式切换重置和当前集定位。补入平板侧边时间标签、手机上方时间、当前倍速、比例图标、Android画中画入口及全屏按钮的原条件。顶部／底部／右侧滑动使用自身实测尺寸、300ms原始线性进度与原Cubic曲线；播放／暂停改用原框架的完整25pt动画路径。禁用动画设置按原页面生命周期捕获。

201组实际原Dart参考场景已重放，数值对照通过；参考中的组件、Canvas、媒体、保存、时钟、IME和系统插值边界明确记录，不等于完整Flutter布局／原生像素验收。5个新图标直接提取原字体且保留此前214个路径。双平台输入摘要：`2a68938bc36c522f94d2a729dcfa87b0eaef4260e86d2d67b3f47486f095c486`。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。** 原版宽屏弹幕编辑与即时自身发送、视频信息／日志、键盘与完整周期工作、控件按下墨水／焦点／字体细节、原生PNG／相册／PiP与多指取消，以及其他全部UI、爬虫、下载、平台流程继续验收和补齐。N1–N10、4个网络时序反例与既有shader像素差异未关闭，阈值没有放宽。独立Kazumi设备清单为Shutdown；CUA只读连接到了其他项目窗口后停止，没有发出输入。160未运行验收，历史最后确认版本仍为153。658个Flutter源文件、`ios/`、`android/`未改；160未上传、提交或推送，远端仍为158。

Local **1.1.160** passed strict frozen iOS/Android builds from identical inputs, TypeScript, ESLint and **238 suites / 2660 tests**, adding226 regressions over159. Original mobile capture/lock actions, locked input rules, the held “跳过秒数” dialog and per-init skip defaults include zero and int64 behavior. Mobile capture keeps420ms feedback, PNG/gallery ordering, original failure copy and obsolete-owner guards; a successful save is silent and does not pause, hide controls or open a preview.

The page now uses original fullscreen/PiP/landscape fill conditions and portrait16:9 with tabs. Episodes open in the closed-by-default120ms side overlay with original sizing/corners/scrim, close/reopen/mode-reset and reveal-current behavior. Tablet side time labels, phone time placement, current rate/aspect icon, Android PiP entry and fullscreen availability follow Source conditions. Control slides use measured own extents,300ms linear controller progress and exact Cubic paint; the25pt play/pause icon uses complete original framework frame paths. Page animation preference is captured at its original lifecycle boundary.

All201 actual Dart reference cases replay identically and pass target numeric comparisons. Recording widget/Canvas/media/gallery/ticker/IME/ui interpolation adapters are explicit; these do not establish full Flutter layout or native raster parity. Five glyphs were extracted from the actual Source font, preserving214 previous outlines. Both builds use the input digest above.

**Full UI/interaction1:1, features and crawler migration remain incomplete.** Original wide danmaku composition/immediate self-send, video-info/log, keyboard/full polling, pressed ink/focus/font details, native PNG/gallery/PiP/multi-pointer cancellation and every other original UI/crawler/download/platform item remain open. N1–N10, four network timing counterexamples and existing shader pixel failures retain their criteria. The owned device is Shutdown; read-only CUA resolved to another project window and no inputs were sent.160 has no native runtime acceptance; historical153 is the last confirmed version. All658 Flutter files and native projects are unchanged. No upload/commit/push occurred; the remote remains158.

证据 / Evidence: `.htyf-migration/evidence/panel160-data.json`, `panel160-source-contract.json`, `panel160-code-review.json`, `native-ui160.json`, `frozen-build-1.1.160.json`, `final-check160.json`, `test-support/source-panel160/provenance.json`. Review is an inline source/delta review; no independent reviewer agent or native acceptance is claimed.


本记录以当前 Flutter 工作树为规格。已写 UI 或存在降级入口不等于原功能已完成。2026-10-27 已在独立“Kazumi UI 验证”iOS 模拟器对照源版并完成部分普通入口验证，最新原生范围见 `../.htyf-migration/evidence/native-ui95.json`；96以后的新增行为按条目验收：113历史互通、114占位/光标和115版本/记录保留已有局部通过；116–127仍未完成逐项原生验收。下列未关闭项仍不能标记“验收通过”。

The current Flutter working tree is the specification. A UI or fallback does not establish parity. On 2026-10-27, source comparison and scoped ordinary-entry checks ran in the independent Kazumi UI 验证 iOS simulator; see `../.htyf-migration/evidence/native-ui95.json`;Additions after 96 are accepted item by item: scoped 113 history, 114 placeholder/caret and 115 runtime/history checks passed; 116–127 remain unaccepted. The unresolved items below remain unaccepted.

## 离线 HLS 的 JS 适配与剩余范围 / Offline HLS JS Adaptation and Remaining Scope

1.1.84–85 已通过 iOS 普通入口的本地 AVC/AAC TS HLS 播放、正确时长、历史重开、缓存复用和结束后重播。`mux.js@6.3.0`（Apache-2.0）、`aes-js@3.1.2` 与 `base64-js@1.5.1`（MIT）均为纯 JS，不新增原生模块。`src/services/offline-hls.ts` 保留原清单、密钥和分片，以完整文件标记复用派生 MP4，离开页面可取消当前调用者。真实媒体测试覆盖 AES-128 与 discontinuity，尚不能代替这些分支的设备验收。

Local AVC/AAC TS HLS playback, correct duration, history reentry, cache reuse and EOF replay passed through the ordinary iOS entry in1.1.84–85. These pinned libraries are pure JS; no native module was added. Original resources remain intact and only complete derived MP4 files are reused. AES-128 and discontinuities have real-media regression coverage but still require native acceptance.

1.1.90 已加入纯 JS fMP4/MAP 本地封装，支持初始化段、电影片段相对寻址、AES-128 显式 MAP IV 与序号媒体 IV、时间戳原点／不连续段重建，以及已由下载器展开的字节范围。独立模拟器的范围清单和加密清单均从正常来源／下载／离线入口显示真实画面与八秒时长；两份派生文件相同，全部192帧和708608字节解码音频等同原创源媒体，原缓存及密钥未变。历史重开复用原派生文件，媒体请求数不增加。Source旧离线解析器不识别MAP，此处不能当作Source离线fMP4已通过的证据。

Version1.1.90 adds pure-JS local fMP4/MAP adaptation, AES-128 initialization/media IV handling, fragment-relative offsets, period rebasing and ranges already flattened by the downloader. Ordinary range/encrypted download and offline paths show real frames and an eight-second duration in the independent simulator. Both actual derived files are identical; all192decodedframes and708608PCMbytes match the original fixture. Original resources/key remain unchanged, and history reentry reuses the same file without media requests. This does not establish Source offline fMP4 support.

当前仍明确拒绝主清单／外部分轨、尚未展开的本地字节范围、TS中AVC/AAC之外的编码及集内编码配置变化，避免静默丢失音视频。这些继续作为 JS 适配项。还需验证TS加密、原生不连续时间戳、长片性能、取消、Android，并处理派生缓存磁盘预算和旧派生文件清理。N6后台队列／目录差异仍未关闭。

Master/external renditions, unflattened local ranges, non-AVC/AAC transport streams and within-episode configuration changes remain explicitly unsupported. They remain JS adaptation work. Native TS encryption/discontinuities, full-length performance/cancellation, Android, derived-cache budget and obsolete-file cleanup remain open, along with N6.

Evidence: `../.htyf-migration/evidence/native-ui84.json`, `native-ui85.json`, `native-ui90.json`, `fmp4-range90-native-equivalence.json`, `fmp4-encrypted90-native-equivalence.json`. Libraries: [mux.js](https://github.com/videojs/mux.js/), [aes-js](https://github.com/ricmoo/aes-js), [base64-js](https://github.com/beatgammit/base64-js). Format constraints: [RFC8216 §3.3/§4.3.2.5](https://www.rfc-editor.org/rfc/rfc8216.html), [W3C ISO BMFF media segments](https://www.w3.org/TR/mse-byte-stream-format-isobmff/#media-segments), checked2026-10-27.

## 需要宿主能力的差异 / Host Capability Gaps

| ID / 源功能 | 已评估方案与原因 / Evaluation | 当前实现与用户影响 / Current fallback | 所需接入与验收 / Required work and criterion |
|---|---|---|---|
| N1 Syncplay 同步播放 | 源 `lib/services/player/syncplay_client.dart` 使用 JSON/TCP + STARTTLS。RN fetch/WebSocket 无原始 TCP/就地 TLS 升级；宿主共享清单没有 TCP socket 模块。没有可用的、已配置的协议网关。 | 164已写原版首页／创建／加入／服务器面板、校验、复制与持久化；真实连接端口仍缺，生产尝试会明确失败，未伪造入房。 / Source sheets/forms wired; genuine transport remains absent. | 宿主提供 TCP/STARTTLS 或经验证的兼容网关；两设备登录同房、暂停/seek/漂移校正、断线重连通过。 / Integrate transport; validate room, seek, drift and reconnection. |
| N2 DLNA 自动设备发现 | 源 UDP/SSDP 搜索。HTTP 可以读取已知设备描述并发送 SOAP，不能代替 UDP 组播；共享清单没有 SSDP/UDP bridge。 | 手动填写设备描述 URL，通过 AVTransport SetURI/Play 投屏；不能自动列设备，也不能转发原媒体鉴权头或本地文件。 / Manual description URL; no discovery/auth-header forwarding/local-file serving. | UDP bridge + 本地网络/组播权限或受控发现服务；同网设备发现、退出清理、授权媒体与离线媒体在电视上播放通过。 |
| N3 mpv 解码器、渲染/OpenSLES、Anime4K/GLSL | 系统播放器和宿主允许的 RN/Expo 视频接口没有源 mpv 参数/GLSL shader 链。切换开关不能产生等价结果。 | 对应设置显示说明，使用系统硬件解码与原画质，不提供无效开关。 / System decoding/original quality. | 原生播放器扩展/受支持的等价 shader 管线；同一视频验证性能、字幕、画质与恢复默认。 |
| N4 硬件键盘自定义映射/桌面窗口行为 | 触屏及读屏动作可由 JS 实现；当前宿主没有完整全局 keydown、窗口大小/置顶/托盘接口。 | 点击显隐、双击暂停、长按倍速、拖动快进、系统音量/屏幕亮度已有 JS 接口实现（原生手势体验待验收）；键盘设置明确限制。 / Touch equivalents with explicit keyboard limitation. | 宿主提供受当前小程序作用域约束的键盘/窗口事件；验证输入框不误触、按键映射、退出解绑。 |
| N5 ECH 与应用内 HTTP/SOCKS 代理 | JS fetch/WebView 使用宿主网络栈，不能设置 ECH 或统一拦截所有媒体/页面请求；未找到已配置的宿主代理接口。 | GitHub/Bangumi 镜像与网络测试可用；代理遵循设备/宿主设置。 / Mirrors and device network configuration. | 宿主网络适配；同规则的 API、WebView、媒体、下载均通过，并验证退出恢复。 |
| N6 后台下载与目录授权 | 已接入宿主共享 `@kesha-antonov/react-native-background-downloader@4.6.3`，具备原生文件传输、暂停/恢复、现存任务重连；HTTP Range 分片继续使用 FS 验证206。JS 不运行时不能规划下一批 HLS 分片。iOS 用户强杀会取消系统任务，这是平台约束。 | 原生文件任务可后台传输（待真机验证）；重开后队列暂停，点继续恢复已完整分片/原生任务。HLS 全队列杀进程持续、自定义共享目录未等价。 / Native file transfers plus explicit queue resume. | 仅对确需的 HLS 后续调度提供宿主 worker、目录选择授权；锁屏/系统回收/用户强杀分别测试，断网恢复、取消/删除无残留。 |
| N7 PiP、后台音频、相册、外部播放、方向 | 已调用现有 RN Video/Expo/SDK 接口；包编译成功不能证明宿主 entitlement、Activity、媒体会话、相册权限或 OS scheme 完整。 | 165外播接Android固定viewer4.0.1 ACTION_VIEW＋video/mp4和iOS独立Referer AVKit，移除VLC通用面板；OS未验收，iOS预加载呈现／NowPlaying／PiP与根卸载仍有差距。PiP、帧导出／相册、方向与后台接口保留待验收。 / Registered external ports wired; concrete Native timing/lifecycle gaps remain. | 真机验证 PiP 进退/恢复 UI、锁屏/耳机事件、截图帧/权限拒绝、外部播放器回跳、横竖屏与退出恢复。必要宿主配置人工接入。 |
| N8 系统深链 | `kazumi://bangumi/:id` 与 search 已映射 React Navigation；JS 不能注册 OS URL scheme。 | 应用内路径可用；从系统拉起待确认。 / Internal routing only verified by code. | 宿主注册/转发 scheme；冷启动、热启动、非法ID和返回栈测试。 |

| N10 验证码原生 Cookie／profile | SDK／WebView 无完整的按规则隔离 Cookie 读取／清理导出；全局同步不能代替隔离。 | 仅同源 JS 可见 Cookie 和真实通过事件后的 HTML 收割；HttpOnly／重定向 profile 未等价。 / Reduced JS-visible-cookie/harvest path. | 见 [N10](#n10)：宿主提供作用域内 profile／完整 Cookie 导出与清理，验证两规则和其他小程序隔离、并发取消及两平台。 |

原生边界的 `TODO(htyf-native)` 位于 PlayerScreen、VideoPlayer、cast、download-manager、SettingsScreen、RootNavigator，链接本文件。未修改 `ios/` / `android/`。

Native integration boundaries carry `TODO(htyf-native)` comments pointing here. The native source trees were not modified.

## 数据和服务差异 / Data and Service Gaps

| ID | 具体差异与当前处理 / Gap and current handling | 完成条件 / Acceptance criterion |
|---|---|---|
| D1 Flutter/旧 RN 数据互通 |113历史snapshot/JSONL/旧Hive/检查点/隔离已接通，899新增Dart参考与84HTTP通过；独立iOS实际HTYF→Flutter→HTYF 11条交换、统计与小程序重启保留已验。收藏/屏蔽代码保留。 / Source history protocol and ordinary native Flutter exchange passed. |原生增量/超限/中断/进程重启/Android、收藏屏蔽跨端、真实云盘及广义DTO仍待验收。旧HTYF本地已知条目/删除有显式适配；旧私有云端JSON需单独迁移，不再由正常历史同步读写。 |
| D2 弹弹play 授权与远程行为 | 原源从环境注入 app ID/key，本机没有这些有效凭据。UI 可配置签名信息；已实现 SHA256/Base64 签名、自动/手动匹配和本地导入。未擅自拷贝/伪造凭据。源“发送”实际也是本地回显，目标明确标注本地显示。 | 使用有效授权验证映射、全剧集匹配、简繁转换、缓存、屏蔽/时间偏移；本地导入无需服务凭据。 |
| D3 外部服务端到端 | API/规则、Bangumi 账号、WebDAV、trace.moe 和媒体站点的请求/合并有测试；未使用用户真实 Token、云盘或5–10条实际播放规则做设备验收。 | 配置合法测试账号/媒体，完成真实登录/同步/失败重试/验证码/多站播放；验证请求头、HLS 音轨、离线播放和截图。 |
| D4 更新分发 | 本地1.1.127的iOS/Android包已构建，2026-10-28核对远端仍是1.0.28。一个 zipUrl 对应两个不同平台包的策略尚未确定。 / Local1.1.127 builds exist; remote1.0.28 remains older. | 发布方部署平台匹配的配置/包，核对远端版本/哈希，在两平台扫码添加/打开/更新通过。不能用旧远端包的运行结果验收新代码。 |

## UI 对照与待测项目 / UI Comparison and Pending Checks

源码对照已覆盖绿色 TonalSpot 配色、MiSans、24/28 点卡片、设置分组、五标签详情、观看统计/历史下载入口、底部面板、平板设置双栏、主题切换与局部胶囊避让。相近实现包括 Gorhom 树内 bottom sheet、原生 Animated 弹幕固定轨道、RN 手势和 Expo 视频原始帧导出。

Source comparison covers TonalSpot green/MiSans, card/group geometry, detail tabs, watch statistics, sheets, tablet settings, theme switching, and local capsule avoidance. Adaptations use Gorhom in-tree sheets, native Animated danmaku lanes, RN gestures, and Expo video frame export.

以下不能由 Jest 模拟替代：

- Flutter 隔离副本 SDK 3.47.8 已运行，独立 iOS 模拟器可对照源和目标；已保存引导、我的、规则和部分设置截图，其余页面的同数据/同视口对照仍待完成。
- 手机/平板、横竖屏、系统安全区、胶囊 SDK 同步/异步就绪，以及长标题只截断该行。
- 60% 与88% snap 下的长列表、最终操作按钮、键盘输入、下滑关闭、遮罩、Android返回、焦点恢复和大字体/读屏。
- 弹幕高密度、长文字/倍速/暂停/seek 的可读性、性能与源实际体验；分配轨道碰撞和稳定性已有纯函数回归。
- 触控进度/亮度/音量、全屏恢复、电视投屏与图片缩放的原生体验。1.1.40 使用宿主已固定的 ExpoBrightness 57.0.2 的应用亮度接口及 SDK 系统音量接口，退出后恢复亮度；没有请求 Android 系统亮度权限。真实手势和硬件键同步尚待双平台运行验收。

These checks require real devices and source/target screenshots: safe areas/capsule readiness, rotation, sheets at both snaps with long content and keyboard/back/focus, large text/screen readers, dense danmaku and video gestures/casting/image zoom. 1.1.40 uses the existing host ExpoBrightness module and SDK system-volume APIs; brightness is restored on player exit. Gesture and hardware-key acceptance is pending. Jest coverage is not device evidence.

## 方案依据 / Primary References

- [Gorhom Bottom Sheet](https://gorhom.dev/react-native-bottom-sheet/)：使用协调滚动与树内 provider；未使用 RN Modal/原生全屏窗口。
- [Material Color Utilities](https://github.com/material-foundation/material-color-utilities)：采用与源 Flutter Material 3 对应的 TonalSpot。
- [React Native View Shot interoperability](https://github.com/gre/react-native-view-shot#interoperability-table)：视频截图不支持，因此已移除，改用 [Expo Video generateThumbnailsAsync](https://docs.expo.dev/versions/latest/sdk/video/) 与 [ImageManipulator](https://docs.expo.dev/versions/latest/sdk/imagemanipulator/)，不会用黑色视频层截图冒充成功。
- [React Native Video v6 props](https://docs.thewidlarzgroup.com/react-native-video/docs/v6/component/props/)：画质轨道选择只支持Android；PiP及后台能力有原生宿主要求。
- [Background Downloader](https://github.com/kesha-antonov/react-native-background-downloader)：采用宿主已固定的4.6.3，不修改原生源；iOS强杀限制见其说明。
- [Syncplay protocol](https://syncplay.pl/about/protocol/) 及 [STARTTLS 实现](https://github.com/Syncplay/syncplay/blob/master/syncplay/protocols.py)：不能用 WebSocket 直接假装兼容原服务器。

2026-10-27 N5 补充：网络设置与引导保留源版 ECH 选项，但禁用并注明当前宿主暂不支持；调用旧 ECH 设置不会悄悄发送普通直连请求。图片默认选用已接入的 wsrv.nl 镜像，源版默认 ECH 的差异仍待宿主能力关闭。规则仓库可选择 gh-proxy / ghfast / GitCode / 直连；gh-proxy 的 ECH 握手本身仍未实现。

Android 引导仍有更新来源步骤，但本版本通过 HTYF 更新；独立 APK 的 GitHub/F-Droid 下载、安装及自动更新没有在宿主中伪装实现。该步骤不作为原版更新功能已验收的证据。


### 外观设置补充（候选 1.1.34，未完整验收）

Flutter 的 Android 动态配色依赖 `dynamic_color`，屏幕帧率切换依赖 `flutter_displaymode`。HTYF JS SDK 0.2.25 未提供对应原生 API。iOS 原版已禁用动态配色；迁移版保留相同禁用行。Android 当前也禁用并说明宿主限制，帧率详情明确不可用，不能计为等价完成。九种静态种子配色与 HCT 配色卡为 JS 实现；OLED 的 surface/onSurface/onPrimary/onSecondary 角色按原版规则恢复，原生运行验证仍待完成。

## P1 播放设置尚未完成的 JS 行为（不能计入原生阻塞）

1.1.39 按源 `player_settings.dart` 重建五组设置。广告过滤尚未接通并禁用；1.1.42 已接通控件300ms滑动及选集按压弹簧，禁用动画开关可用，但 HUD/播放图标和完整时序仍待补齐。它们仍属于待实现项，不能据此宣布需要修改原生宿主。下一步分别核对源 HLS 过滤算法/实际播放清单路径，以及 `PlayerItemPanel`、Seek/Speed/Adjustment HUD 的动画时长和曲线。错误提示开关已连接 NativeVideo 错误事件的额外提示，1.1.41 已接入源 actionable error 映射、原始诊断5秒提示和 Dismiss 动作，原生错误场景仍待验收。内部 mpv 日志流及等级不属于 NativeVideo 已暴露事件，保持禁用，归入 N3。

## N9 低内存模式缓存预算适配 / Cache budget adaptation

源 `PlaybackCachePolicy` 使用 mpv `demuxer-max-bytes` 与 `demuxer-max-back-bytes`，分别为 2 MiB / 1500 MiB，且即时响应设置和网络变化。目标通过现有 SDK `getNetworkState` / `addNetworkListener` 跟踪 Wi-Fi、以太网、移动数据；未知状态保留前值，并防止过时异步读取覆盖新网络事件。保留跟随网络/始终开启/始终关闭及本地播放豁免。

允许的 `react-native-video` 6.19.3 对 iOS 暴露 AVPlayer `preferredForwardBufferDuration`，对 Android 暴露 `source.bufferConfig` 的时间预算，没有 mpv 的字节预算接口。当前 JS 适配：低内存模式前向5秒，Android 1–5秒及无后向缓存；标准模式采用平台默认的前向策略（Android 15–50秒、后向120秒）。这能减少预读，但不是源字节预算的 1:1 实现。精确字节限额需要宿主扩展；未修改原生源。

验收：同一远程/本地测试流分别切换三种策略，验证移动网络切换、前后台刷新、设置重启持久化以及内存/预读流量；在支持精确字节预算前，不能将此项记为完全等价。

## P2 弹幕页面和实际渲染验收

1.1.43 按源重建弹幕设置与单条屏蔽编辑；默认值、滑杆范围和按类别原子重置已接通，屏蔽词与凭据不随重置清空。来源筛选、规范化去重、墙钟滚动、独立固定弹幕5秒、暂停/seek与海量滚动叠加有六项回归。默认字体使用源 MiSans 的 SkParagraph 填充与描边，系统字体暂走原生文字多方向描边。原生时序/密度/长文/字形性能仍待对照；源发射时保留原始批次索引的来源筛选与 stagger 排序、发射时屏蔽由回归覆盖，仍需补原生轨迹对比。`pauseOnDanmakuEdit` 已存储并在设置展示，但源播放器输入栏尚未迁移，不能将其计为行为完成。弹弹play服务凭据保留到独立本地配置路由，未在源主设置页增加配置字段；无凭据时手动弹幕工具提供入口，属于显式接入适配。

## P3 详情页仍待完成的界面工作

1.1.45已实测竖屏静态卡片/概览/追番菜单。1.1.46按源保留已渲染图片与名称后补元数据，支持Next评分数组和缺失分布刷新，修正已缓存页签残留loading；1.1.47修正追番按钮内容偏移、页签实际字宽和FAB几何。使用RN原生图片模糊不能直接视为源0.5倍下采样+7.5 sigma过滤的等价实现；当前FAB阴影使用Flutter `kElevationToShadow[6]` 三层近似，实际Material动态阴影仍须对照。骨架微光、标签空白宽度、完整操作菜单/保存封面/复制标题、源点评编辑器和各详情卡片、懒加载竞态/独立滚动、滑动及Hero/返回时序均为JS待完成项。


### 规则测试页 1.1.86–87 / Rule Test Page

已按源版三阶段重写。1.1.87首屏五张卡片边界与原版同视口零像素差；空输入错误、真实测试结果、片段及保留关键词的重置已有范围明确的原生证据。标题在胶囊避让后退回左对齐，仍需按Source NavigationToolbar评估最小居中位移；键盘/浮动标签动效、长响应及嵌套触摸滚动、停止/取消、宽屏/大字体、进度与展开时序、复制失败仍未验收。见`../.htyf-migration/evidence/native-ui87.json`。

The three-stage page was rewritten from the source. All five initial card bounds match the same-viewport source with zero pixel deltas. Empty-input errors, real results, fragment and keyword-preserving reset have scoped native evidence. Header centering after capsule avoidance, keyboard/floating-label motion, long responses/nested touch scrolling, stop/cancellation, wide/large text, progress/expansion timing and copy failure remain open. This geometry result does not establish full interaction parity.


### 标题、键盘与展开区 1.1.89 / Header, Keyboard and Expansion

已从实际安装的Flutter参考应用提取SDK源码并核对产物哈希，源码指纹见`../.htyf-migration/evidence/flutter-reference/sdk-source-fingerprints.json`。Source NavigationToolbar标题碰撞、200ms展开的原始进度/剩余距离/反向曲线和颜色已接入。独立模拟器通过普通规则测试页标题避让、软件键盘保留位置/候选词/回车执行，以及结果收起后移除隐藏按钮并重开。Source SDK源码不再缺失，但终态截图不证明中间帧或快速反向时序。

The exact SDK source embedded in the installed reference app is now fingerprinted against its artifact. Source toolbar clamping and expansion raw progress, remaining duration, reverse presentation and color interpolation are implemented. Ordinary portrait checks passed for title clearance, software keyboard/prediction/Return submission and result collapse/removal/reopening. End-state captures do not establish intermediate frames or rapid interruption timing.

直接触摸坐标在旧绑定和重新绑定后均报`noWindowsAvailable`；仅通过CUA工具操作，没有改用其他触控注入技术。实际拖动/嵌套末项、横屏/大字体/系统字体、深色键盘、精确动效与其他页面仍开放。此工具限制不等于已证明应用触摸缺陷，也不妨碍继续JS实现。详见`../.htyf-migration/evidence/native-ui89.json`。

Direct coordinate touch fails with noWindowsAvailable on both old and fresh CUA bindings. No alternative input-injection technology was used. Real drag/nested end-of-content, landscape/large/system fonts, dark keyboard, precise motion and other pages remain pending; the tool limitation does not establish an application touch defect.


### 规则编辑器错误 1.1.91 / Editor Errors

已按Source显示FormatException/ApiRuleFormatException类型前缀，搜索配置校验先于选集构造，JSON请求头/查询/正文与选集变量按Source求值顺序处理。普通入口空搜索URL和非法JSONPath的文字相同，单/双行错误背景边界同视口各项零像素差；失败保留草稿，未保存退出/重开保持原规则。详见`../.htyf-migration/evidence/native-ui91.json`和`editor-error91-layout-comparison.json`。多错误优先级有回归，原生多错误、详细Dart JSON解析行/指针、URI允许协议/GET正文模板、JSONPath边界、键盘/滚动/动效和其他尺寸仍未关闭。

Source exception prefixes and construction/validation order are implemented. Two ordinary inline errors match the Source literal text and background bounds in the same viewport; drafts survive failure and installed rules survive unsaved exit/reentry. Multi-error order has regression coverage. Native multi-error cases, detailed Dart JSON diagnostics, URI/GET-body validation, JSONPath edges, keyboard/scroll/motion and other sizes remain pending. This does not establish whole-page or whole-app parity.


### API 契约与编辑器 1.1.92 / API Contract and Editor

直接运行原版Dart3.13.7的七个文件及源锁定依赖，生成118条路径的校验/读取、38个请求及65个JSON场景，共340项对照。目标补齐GET未使用正文、URI主机校验、API站点头、数字字段顺序、JSON行/指针，以及联合选择/过滤/UTF-16长度/正则语义。`jsonpath-rfc9535@1.3.0`仅提供解析器；未采用其查询求值器。原生弯引号正文错误文案和740×144背景边界与Source相同；Unicode正则联合规则从普通草稿得到真实1结果/1线路/2集，退出重开后原规则未变。详见`../.htyf-migration/evidence/native-ui92.json`及`../test-support/source-api-contract/README.md`。

Actual Source classes and locked dependencies generate340 contract checks:118 paths at two stages,38 requests and65 JSON cases. The target implements inactive GET-body handling, URI host validation, site API headers, numeric-key order, JSON diagnostics, unions/filters, UTF-16 length and Source regex semantics. The third-party package supplies only the parser. Native evidence covers the invalid-body message/background, real Unicode-union search/chapter parsing and unsaved-draft isolation.

**仍需JS工作：**Dart64位整数精度与int/double字符串差异、Dio数组/嵌套查询与表单的实际线上序列化、更多异常URI/解析器边界。**仍需原生验收：**未使用GET正文变量/POST反向错误、JSON行/指针、多错误先后、键盘/完整滚动/动效、其他尺寸和Android。当前CUA坐标/滚动输入返回`noWindowsAvailable`，多行AXsetValue不支持且键盘会替换智能引号；这些是验收通道限制，不代表功能通过或宿主能力阻塞。Source与目标均未保存这轮草稿。整体1:1仍未完成。

**Remaining JS work:** Dart int64 precision and int/double text, Dio array/nested query/form wire serialization, and additional URI/parser boundaries. **Pending native acceptance:** inactive GET-body/POST reversal, JSON line/caret, multi-error ordering, keyboard/scroll/motion, other sizes and Android. CUA coordinate/scroll failure, unsupported multiline AX editing and smart quotes limit current input; these are acceptance-channel constraints, not a functional pass or native capability blocker. Whole-app1:1 parity remains incomplete.


### 时间表 1.1.93–98 / Timeline

按源文件重写季度选择、七天数量/分页、Source卡片元数据与评分、排序/筛选面板；修正季度范围/镜像端点/四页直连、日期星期、连续重试和同分顺序。原生当前与2025冬季数量及相应操作序列下首批结果一致。94星期栏/前三卡背景边界差0；95空态上下位置恢复，但底色轮廓仍有1–3像素未解释差异，未计为严格像素通过。93换行/标题截断已拒收并修正。证据`../.htyf-migration/evidence/native-ui95.json`。

Source season/week selectors, counted pages, metadata/rating cards and options are implemented, with corrected historical endpoints/date ranges/four-page direct queries, date weekdays, retry guard and stateful tie ordering. Current and2025winter counts and first results under matching sort sequences have native evidence.94week/first-three-card bounds match;95empty vertical alignment is corrected, with unresolved1–3px fill-contour differences.93was rejected for wrapping/truncation. See the bounded native95report.

1.1.96已补齐Dart长列表同键重排（275次实际List.sort输出）、历史逐页累积/途中排序及部分加载显示，以及Flutter弹性指示器边界公式（856个原版方法Dart输出）。组件测试覆盖过期回调、手势接管及读屏选中；新增行为仍待原生验收，见`timeline96-data-motion.json`与`native-ui96.json`。

1.1.97补齐Source跨天临时换位/一页移动、字色进度及Cubic缓动：252组方法轨迹、8988个文字进度值和1003个缓动值通过。renderer验证有状态子页保留/切换冻结更新、旧回调隔离、主题中途变化及无惯性松手；颜色通道为文档化sRGB适配器，未执行原生Color。连续触摸/异步取消的精确帧、字形栅格和性能仍待设备验证。

1.1.98补齐星期栏初始/夹取居中、独立Source缓动、跟随页面和手动拖动；770组原版方法轨迹通过。旧截图测得星期文字低2px，已按指示器底边和数量文字的labelLarge继承语义修正，尚未原生复验。`timeline98-nested-source-audit.json`确认宽屏需要共享外层及附着内层的拖动/边界/惯性协调，不能以单列表缩高代替。

1.1.99已接入共享外层/附着内层协调器、原版拖动/惯性/回弹、尺寸调整/活动重建、加载居中和语义拖动；数值模型与原版Dart方法逐项对照通过，详见`timeline99-nested-scroll.json`。**仍需JS/运行时工作：**Source PageView实际附着/保活及偏移恢复生命周期、指针/触控板输入、按压墨水/焦点、异常日期模型；系统字体/大字号季度标题和胶囊避让复核。**仍需设备验收：**96–99全部新增行为，尤其共享标题/列表的真正手势、速度、回弹、活动尺寸变化和加载/错误布局，页偏移保留、星期字形、20年列表末项、读屏焦点/动作、Android及其他页面。空态底色1–3px及旧字形轮廓差异仍开放。不能将确定性适配器的调度顺序当作原生引擎调度通过。

Version1.1.99connects the shared outer/attached-inner coordinator, normal Source drag/ballistic/bounce algorithms, dimension adjustment/activity resets, loading centering and semantic drag routing, verified against actual Dart methods. See `timeline99-nested-scroll.json`. **Remaining JS/runtime work:** Source PageView attachment/keep-alive/offset restoration, pointer/trackpad input, ink/focus, malformed dates, system-font/large-text quarter/capsule sizing. **Pending device checks:** all96–99additions, especially real shared-header gestures/velocity/rebound, active resize and loading/error geometry, retained page offsets, glyphs, final season controls, accessibility focus/actions, Android and other screens. Prior1–3pxempty and glyph contour differences remain open. A deterministic adapter's declared callback order is not native engine scheduling evidence.

CUA返回`Sky Computer Use native pipe closed before response`，含重置会话后的三次连接尝试均失败。最后一次清除筛选/打开季度的结果未知；最后确认目标为2026秋季/评分排序/只看在看空态。恢复连接后先读取独立窗口，再恢复测试开关，勿通过修改应用数据库替代界面操作。原版已由`flutter-timeline95-restored.ax.txt`确认恢复当前季度、热度排序、无筛选。这是验证通道中断，不代表UI通过或原生能力阻塞，完整迁移仍未完成。

CUA's native pipe closed across three attempts including a reset. The last target clear-filter/open-picker attempt has unknown outcome; last confirmed target state is2026autumn/rating/only-watching empty. Reconnect, inspect the independent window, then restore test switches through UI. The Source default state was restored and captured. This is an acceptance-channel failure, not a functional pass or native capability blocker. Migration remains incomplete.

1.1.96重新读取操作文档并尝试连接独立模拟器，仍报同一管道错误；未使用其他技术操作或截取UI，未把代码/数值对照记作原生通过。迁移目标保持active，其余JS/UI工作仍可继续。 / The96reconnect still failed; no alternate UI input/capture was used. Numeric/code checks are separate from native acceptance, and the migration goal remains active.

1.1.97重连独立模拟器仍报同一管道错误；本轮源码与renderer进展不代表原生验收，完整迁移保持进行中。 / The97native reconnect still fails; code and renderer progress does not establish native acceptance. The complete migration remains active.

1.1.98的getState应用清单可读，但getApp分别以名称/标识符绑定Simulator均报-10005cgWindowNotFound；只读simctl确认独立设备仍Booted。当前CUA没有launch_app接口，已异步请用户重新显示独立窗口。没有替代输入/截图技术，未操作其他模拟器。 / Inventory is readable, but binding Simulator returns cgWindowNotFound; the independent device remains Booted. The available CUA lacks an app-launch interface. A window-restoration request is pending while code work continues; no alternate UI input/capture was used.

1.1.99重读CUA文档后重新绑定Simulator仍报`-10005 cgWindowNotFound`；没有取得新UI状态或截图，窗口恢复的异步请求仍在等待。代码工作继续，完整迁移保持进行中。 / A fresh99binding still returns cgWindowNotFound. No new UI state/capture was obtained; the asynchronous restoration request remains pending while implementation continues.


## 搜索 1.1.100：代码进展与未关闭项 / Search Code Progress and Open Work

主搜索页已按Source重写搜索栏/历史、独立草稿与提交、约束变化时保留输入、统计/排序/筛选、自适应结果和翻页；筛选面板支持标签、20年季度/自选日期、星期、评分/排名及会话收藏过滤，确认关闭后才提交。日期选择与下拉/滑块数值采用安装版Flutter方法参考，308查询契约和984控件场景通过。86套件/726测试及双平台构建均通过；这些证据不覆盖原生布局、触摸、帧或键盘。

The main Search page now follows Source submission/history, retained draft input, counts/sort/filters, responsive results and paging. The filter sheet commits after dismissal and includes tags,20-year seasons/custom dates, weekdays, ranges and session collection filters. Actual installed-framework references cover308query-contract and984control scenarios;86suites/726tests and dual builds pass. These establish no native layout, touch, frame or keyboard acceptance.

仍需实现或细化的JS行为：滑块TapDown/拖动接管和独立overlay/标签时序、值指示器形状/重叠；下拉菜单背景展开/行渐入与大字布局；日期路由/模式尺寸动画、居中月列表、字段几何与局部视口；chip选中绘制及展开标题颜色插值。初始非法日期范围的防断言保护也不是原版断言行为的等价完成。图片搜索只修正标题取值与返回主搜索流程，整页仍需还原；不能把这些项目归为宿主阻塞。

Remaining JS work includes slider TapDown/drag ownership and separate overlay/label timing, value-indicator shape/overlap; dropdown growth/row fades/large text; date route/size motion, centered month scrolling, field/local-viewport geometry; chip paint and expansion color interpolation. The invalid-initial-range guard is not equivalent to Source assertions. Image search only received title/return-flow corrections; its whole page still needs restoration. These are not host blockers.

操作连接持续报cgWindowNotFound，没有100新增原生通过项。需恢复独立窗口后，以Source同数据/同尺寸核对全部状态、手势/键盘/焦点、宽屏/大字/读屏和Android。SDK现有triggerHaptic只声明impact/notification/selection，未找到Source Android longPress的明确等价类型；共享清单不含expo-haptics，未任意替换振动或添加原生模块。证据：`../.htyf-migration/evidence/search100-ui.json`、`native-ui100.json`及`test-support/source-search-controls/README.md`。

CUA still reports cgWindowNotFound; there is no new100native acceptance. Reconnect the independent window and compare matching Source data/viewports, gestures/keyboard/focus, wide/large-text/accessibility and Android. The SDK declares impact/notification/selection haptics without an explicit Source Android longPress mapping; shared modules omit expo-haptics. No arbitrary vibration substitute or native dependency was added.


## 搜索 1.1.101 滑块交互 / Search Range Interaction

100列出的滑块按下/独立计时已继续实现：初始dx为0、100ms按下期限、快速点击保留down坐标、长按、回调所有权、松手立即收起光圈和独立500ms标签计时；重合首次方向选中不建立新计时。保留最后手柄、原版线性控制器/缓动、减少动画5%及刻度密度/中心/活动轨道参数已有实现。六段不改写的Dart方法1296场景/9360步通过，完整87套件/730测试及双平台构建通过。

Version101 implements the pending press/separate-timer model: zero initial delta,100ms deadline, quick-tap down coordinates, long holds, callback ownership, immediate overlay reversal and an independent500ms label timer. Deferred directional selection adds no new timer. Last-thumb order, controller/easing,5% reduced motion and Source tick/track parameters are connected. Six unchanged Dart methods pass1296scenarios/9360steps;87suites/730tests and dual builds pass.

这些Dart适配器不执行实际竞技场、Timer/Ticker、字体/形状或焦点。Source在提前赢得竞技场时可早于100ms触发；实际多指/滚动竞争、帧采样/JS延迟、hover/focus和阴影仍未验收。气泡仍是通用矩形，Source路径/三角/颜色/重叠和根Overlay边界尚须实现；菜单/日期动效、图片搜索整页及其他页面继续开放。CUA再次报cgWindowNotFound，本轮没有原生截图/交互通过项。证据：`../.htyf-migration/evidence/search101-range-interaction.json`、`native-ui101.json`和`test-support/source-range-interaction/README.md`。

The adapters execute no actual arena, Timer/Ticker, font/shape raster or focus. Source may send TapDown earlier after an early arena win; native multitouch/scroll competition, frame sampling/JS latency, hover/focus and shadows remain unaccepted. Tooltips still use a generic rectangle: Source path/triangle/color/overlap/root-overlay bounds need implementation. Menu/date transitions, image search and remaining pages stay open. CUA again reports cgWindowNotFound; no native pass was added.


## 搜索 1.1.102 气泡与局部覆盖层 / Search Value Indicators

101所列通用矩形已替换：Source复合路径/三角、圆角、标签位置、原版缩放/边界和重叠描边先后均已接入；已有Skia模块使用Float32混合颜色，字体分数高度、系统字体测量、树内覆盖层逐帧坐标及局部胶囊避让有回归。离散手柄/活动轨道/光圈和刻度改用Source2点内缩坐标，触摸换算保持原范围。1500组实际Source向量/位置参考和90套件/739测试、双平台构建通过。没有新增原生依赖或修改原生工程。

The generic101rectangle is replaced with Source compound path/tip, corners, label placement, scale/edges and stroke-before-fill overlap. Existing Skia retains Float32 mixed colors; fractional font metrics, measured system fonts, per-frame tree-overlay coordinates and local capsule avoidance have renderer checks. Discrete thumbs/track/radial/ticks now use the Source2point inset while touch conversion remains unchanged.1500actual Source vector/center cases,90suites/739tests and dual builds pass. No native dependency/source change was added.

原生JSI、真实层级、滚动/触摸帧、字体/颜色/栅格、大字和Android仍未验收。当前颜色规则依据官方dart:ui实现，不能替代安装版引擎截图。hover/focus反馈、精确语义区域和手柄/阴影仍有JS工作；菜单/日期动效、图片搜索及其余页面继续开放。首次Jest在V8 GC中进程崩溃；未改代码重放和最终完整检查通过，没有确定运行时根因或宣称修复。证据`search102-indicator.json`、`native-ui102.json`、`search102-node-crash.json`及`test-support/source-range-indicator/README.md`。

Native JSI/layer order, scroll/touch frames, fonts/colors/raster, large text and Android remain unaccepted. Current official dart:ui color rules do not replace installed-engine comparison. Hover/focus, precise semantic regions and thumb/shadow paint still need JS work; menu/date motion, image search and other pages stay open. One Jest process crashed in V8 GC; an unmodified replay and final full check passed, without a proven runtime cause or claimed fix.


## 图片搜索 1.1.103 / Image Search

早期通用搜图页已替换为Source双入口、完整预览/选择/识别状态、宽窄屏/矮窗口布局、最佳与其他片段、帮助和返回搜索。选图不压缩、不自动识别，取消保留旧结果；原图按原字节image/jpeg发送，URL为无体POST。完整响应模型与int64/int-vs-double校验、Source显示排序和滚动/输入保留已有参考及回归。新增7个原版图标，总计184；没有新增依赖或修改原生工程。740组实际Dart模型/辅助方法/布局场景、25项相关测试及完整95套件/764测试、双平台构建通过。

The generic image-search page is replaced by Source inputs, preview/picking/recognition states, responsive/short layouts, best/other matches, help and search return. Picking keeps original bytes, does not auto-recognize and preserves old results on cancellation. Raw image/jpeg and bodyless URL POST contracts, complete typed response validation, display/sort and scroll/input retention have references/regressions. Seven exact icons bring the count to184; no dependency/native project change.740actual Dart model/helper/layout scenarios,25related tests,95suites/764tests and dual builds pass.

仍需实现/核验：链接输入框精确Material默认几何与标签/提示动效；默认按钮/对话框文字与触摸区、禁用/前景/主题颜色过渡、墨水/焦点/滚动条；更多URI语法与规范化后的外部打开字节。当前fetch使用12秒总预算，未等同Source独立连接/接收空闲超时。相册提供方stat回退是待验收的平台适配。布局分支的滚动恢复仅验证了RN属性，真实重挂载/夹取/帧序、外部链接/图片失败、键盘/焦点/大字/读屏/Android、原始字节真实识别仍需Source/目标对照。CUA仍cgWindowNotFound，没有新增截图或原生通过项。

Still open: exact default field geometry/label-hint motion; button/dialog text/touch targets, disabled/foreground/theme color transitions, ink/focus/scrollbar; broader URI grammar and normalized launch bytes. Fetch's12s total budget is not Source separate connect/receive inactivity timing. Provider stat fallback requires native acceptance. Scroll restoration props do not prove native remount/clamping/frame order. External/image failures, keyboard/focus/large text/accessibility/Android and real original-byte recognition need Source/target device comparison. CUA still returns cgWindowNotFound; no new screenshot/native pass is claimed.

证据/Evidence: `search103-ui.json`, `image-search103-source-audit.json`, `native-ui103.json`, `test-support/source-image-search/README.md`.


## 搜图链接输入框 1.1.104 / Outlined Image URL Field

103中静态标签/背景色边框补丁已替换：Source16点/行高1标签几何缩放75%、16点输入起始、真实缺口/圆角弧和独立描边、原版基线/高度/48点后缀、167毫秒剩余计时与锁定/翻转曲线、20毫秒提示淡入及5%减少动画计时。使用Float32颜色和逐帧段落宽度，保留输入节点；装饰留白聚焦与外部指针边界/粘贴区域有原生替身回归。2109组实际Dart布局/向量参考、98套件/774测试和双平台严格构建通过，没有新增依赖或原生工程修改。

The103static label/background patch is replaced by Source16pt/height1label scaling,16pt input start, real gap/corner paths and separate stroke, baseline/height/48pt suffix rules,167msremaining timing with latched/flipped curves,20mshint fades and5%reduction. Float32color/live paragraph widths preserve the input node. Decorated-padding focus and outside-pointer/paste boundaries have native-adapter regressions.2109actual Dart layout/vector scenarios,98suites/774tests and dual builds pass; no dependency/native-project changes.

仍未关闭：真实Skia PathBuilder/段落/色彩矩阵/字形/JSI/Worklet与帧顺序；系统字体和极端字号/换行；原生输入/光标/选区/剪贴板菜单/readonly焦点/键盘；嵌入宿主中的指针坐标转换/滚动手势；hover/墨水/按钮默认反馈，以及其他页面/URI/超时/爬虫/数据缺口。Cua仍cgWindowNotFound，没有新增截图或设备通过项。2109参考仅执行复制方法和显式尺寸/文字度量/向量适配器，不运行Flutter widget/引擎/字体或栅格。当前dart:ui文档只支持适配器的RRect原语，并非安装引擎验证。

Still open: real Skia PathBuilder/paragraph/color-matrix/glyph/JSI/worklet/frame execution; system/extreme text; native input/caret/selection/clipboard menus/readOnly/keyboard; embedded-host pointer coordinates/scroll arbitration; hover/ink/default feedback and other pages/URI/timeout/crawler/data gaps. CUA still returns cgWindowNotFound with no new device pass. References execute copied methods and explicit metric/vector adapters, not Flutter widgets/engine/fonts/raster. Current dart:ui docs support RRect primitives only.

证据/Evidence: `search104-ui.json`, `native-ui104.json`, `test-support/source-image-field/README.md`.


## 追番页 1.1.105 / Collection page

Source六分类/默认在看、别名AND搜索/四排序、列表海报/大字动作公式、逐条菜单、路由内布局/搜索输入保留与六分类滚动、状态先远后本地/取消收藏警告、按步骤同步/失败保留及仅收藏WebDAV适配已实现。Bangumi全同步采用Source合并组/分页/200ms读和250ms写预约/逐步本地提交，只POSTtype；默认本地优先。移除原版没有的启动/后台/防抖Bangumi全同步，防止旧逻辑覆盖远端评价/进度。1098实际Dart数值和750合并参考、106套件807测试、双平台严格构建通过；未新增依赖/原生改动。

Source categories/default watching, AND alias search/sorting, list/poster/scale formulas, per-entry menus, route-local layout/input retention and offsets, remote-before-local status changes/delete choices and sequential sync are implemented. Bangumi full sync follows Source merge groups/pagination/reserved read-write slots and incremental local puts, posting type only; default priority is local. The invented automatic full sync was removed.1098Dart numerical and750merge references,106suites/807tests and dual builds pass; no dependency/native changes.

仍开放：精细默认控件绘制/字体布局/焦点/hover/墨水/颜色形状帧，同步AnimatedSwitcher和进度条缺口/末端点；NativePageView生命周期/手势/滚动/Scrollbar、Hero、键盘/输入坐标/选区、六页滚动替换/中断/无障碍、桌面快捷键N4、大字体/Android；真实账户与服务器D3；完整DartDTO和微秒持久化/传输错误/镜像/登录缓存/评价共享限速。Info与设置仍存在旧状态/全同步路径，需要继续修正。JSONWebDAV仅收藏隔离不等于SourceHive/事件日志互通D1；其他页面与爬虫清单继续有效。CUA仍cgWindowNotFound，无新增设备通过项。

Still open: default widget/font/focus/hover/ink/color-shape frames, sync icon switch/progress gap/stop dot, native PageView/scroll/gesture/scrollbar/Hero, keyboard/input/selection/coordinate mapping, offset replacement/interruption/accessibility, desktop shortcutsN4, large text/Android and real servicesD3. Dart DTO/microsecond persistence/transport/mirror/login-cache/shared review rate limits and legacy Info/settings paths need further work. Scoped JSON WebDAV is not Source Hive/event-log interoperabilityD1. Other page/crawler gaps remain. CUA still returns cgWindowNotFound; no new device acceptance.


## 账号及收藏入口 1.1.106 / Account and collection entry points

旧Info/历史/播放器/设置的全量上传路径已移除，所有状态修改等待远端成功后再写本地，只发送type，并共用取消收藏三选项；EOF不再修改评价进度或启动全同步。账号保存/连接/启用/全同步/逐条状态共用队列，评价与状态共用250ms写预约，账号改变后排队请求取消。验证草稿不会提前替换配置，失败保留不同的已验证账号。Bangumi设置按Source重写账号折叠卡、授权码显隐/错误/辅助槽、验证保存/连接重试/启用、进度与偏好；输入段落/缺口/167ms控制器共享，disabled/readOnly分离。安装版ExpansionTile/Expansible等7文件已只读提取；54组完整进度paint参考及111套件826测试、双平台严格构建通过。

Legacy full collection uploads are removed from detail/history/player/settings paths. State changes wait for remote success, post type only and share Source delete choices; EOF no longer edits evaluation progress or syncs accounts. Credentials/connect/enable/full sync/status share a queue; evaluation/status writes share250msreservations with stale-account guards. Draft failure preserves a different verified account. Source Bangumi settings, shared outlined input state and progress are implemented. Seven installed framework sources were extracted read-only;54complete painter vectors,111suites/826tests and strict dual builds pass.

仍待继续：ListTile/大字基线与默认radio动画/按钮/hover/焦点/墨水；输入辅助/错误淡入和尺寸、光标/选区/菜单/键盘/系统字体；折叠的辅助功能公告/实际帧与宿主返回；Source全局ScaffoldMessenger提示目前仍由页面overlay承担，跨页面持续/位置/动效未等价。WebDAV页面/旧Hive与事件协议D1未完成；DTO/Dart数值/微秒存储、Dio超时/错误/认证镜像等传输语义与D3真实服务未完成；其他页面、追番滚动/页头手势/Hero、爬虫与原生清单继续。Cua仍cgWindowNotFound；没有新设备通过项，也未发布。

Still open: default list/radio/button/hover/focus/ink/large-text geometry, helper/error size/fades and native input/selection/keyboard/system fonts, expansion announcements/frames/host Back, and global ScaffoldMessenger toast ownership/persistence/placement/motion. WebDAV screens/Hive-event protocolsD1, DTO/numeric/microsecond/Dio/mirror transportD3, other pages/collection header scrolling/Hero/crawler and native gaps remain. CUA still returns cgWindowNotFound, with no new device acceptance or publication.


## 同步设置 1.1.107 / Sync settings

同步首页的服务卡、实时状态、响应式阈值和WebDAV/服务器两页已按Source重建。服务器先校验/持久化再OPTIONS测试，失败保留配置并关闭主开关/三内容；密码显隐、Next/Done、错误/忙碌/返回/重试已连接。手动历史和屏蔽词各自同步，保留其他已备份域及时间；启用屏蔽词立即同步。安装版客户端源码和47组实际Dart验证器/主机名、114套件842测试/严格双平台构建通过。没有真实服务器数据操作或107设备验收。

Source service cards/live states/responsive thresholds and WebDAV/server pages are implemented. Configuration validates/persists before OPTIONS; failure retains configuration and disables master/all content. Secure visibility, keyboard actions, busy/error/Back/retry and separate history/shield scopes are wired. Installed client source,47actual Dart validator/host cases,114suites/842tests and strict dual builds pass. No real server data or107device acceptance occurred.

D1仍是待实现代码：Source的/kazumiSync收藏Hive/collectchanges、历史snapshot/JSONL、屏蔽词每设备JSON与远端提交/隔离未实现；当前/kazumi-htyf-v1独立快照不等价。自动服务的Source启动WebDAV初始化/历史/屏蔽词、Bangumi ping、屏蔽词500毫秒本地编辑与播放器全屏历史触发仍待改写，不能当作原生阻塞。默认按钮/焦点/hover/墨水/tooltip、输入尺寸/淡入/选区/光标/系统字体、大字/跨页面toast和其余UI/爬虫继续开放。

D1 remains implementation work: Source Hive/collection changes, history snapshot/JSONL, per-device shield JSON and remote publish/quarantine are missing; isolated HTYF snapshots are not equivalent. Source startup initialization, Bangumi ping,500ms shield scheduling and fullscreen-triggered history sync also need JS changes. Default controls/input/text/toasts, other UI/crawler, large text/accessibility/Android and native motion remain open. The user reopened the independent window; CUA briefly observed cached UI but then lost it with noWindowsAvailable. No candidate-version/visual acceptance is claimed.


## 屏蔽词 1.1.108 / Shield interoperability

逐条时间/设备/删除、int64/int-vs-double、UTF16/排序/JSON、串行仓库/投影/损坏保留与元数据优先恢复已按Source实现。WebDAV屏蔽词目录/筛选/OPTIONS读取、每设备文件、cache上传/删除目的/MOVE与失败清理、上传期间再次编辑排队已连接。编辑器异步草稿保留/重复/失败和删除版本可用。启动初始化→屏蔽词→历史、本地500ms防抖、restore不回传循环、手动取消防抖/关闭与卸载已覆盖；旧全量后台/15s/收藏变化触发移除。旧近似屏蔽合并/批量setter删除，保留只读旧快照适配器。

Source shield state/repository/metadata-first repair and exact per-device file publication are implemented. Edits during upload queue a second pass; failure retains merged local state and cleans temporary files. Async editor drafts/duplicate/failure/delete, startup ordering and500ms local-only scheduling are covered. Fabricated background/15s/collection-driven full snapshots and approximate shield writes are removed; a read-only legacy snapshot adapter remains.

254组完整Source状态/仓库/提交、95组完整安装版目录方法的结构树/核心边界、126组实际Dart日期，共475新增参考通过；121套件861测试及双平台严格构建通过。XML树/Hive/时钟/错误由明确适配器提供；没有原版原始XML解析器、Dio、真实服务器、Flutter widget或原生加密/JSI验收。Expo57清单固定crypto57.0.3新增一包，异步16字节接口无开发弱随机回退，锁文件原有依赖版本与原生工程不变。

475new actual Dart references and121suites/861tests plus strict dual builds pass. Explicit structural XML/Hive/clock/error adapters do not execute the raw source XML parser, Dio, servers, Flutter widgets or native crypto/JSI. Exact expo-crypto57.0.3 matches the current Expo57 manifest and adds only that dependency; native app source remains unchanged.

继续：Source NoAuth→Basic/Digest/nonce、302/Dio超时/流与原始XML语法；收藏Hive/变更、历史事件/旧Hive/检查点/隔离；Bangumi启动ping/全局toast、播放器全屏历史触发；默认控件和其他页面/爬虫。Crypto/MMKV/帧/输入、真实云盘/Flutter交换和Android全部待验收。独立设备Booted已只读确认，但CUA输入仍无可见结果或noWindowsAvailable，本轮未新增设备通过项，未发布。

Auth/redirect/Dio/raw-parser behavior, collection/history protocols, startup Bangumi/global toasts, fullscreen-history trigger and remaining UI/crawler stay open. Native crypto/MMKV/input/frames, legitimate WebDAV/Flutter exchange and Android remain unaccepted. Independent device liveness was verified read-only, while CUA input still failed; no new device acceptance or publication is claimed.


## 认证与原生标签诊断 1.1.110 / Auth and native label diagnosis

Source安装版Auth/DigestParts/MD5/WdDio.req完整方法共有584组实际Dart对照：首次无认证、Digest优先/Basic、过期nonce、原版MD5-sess/auth-int等细节、UTF8/URI与请求重试。现有expo-crypto用于异步MD5和16字节随机nonce，配置身份比较URL/用户名/密码三元组，初始化重置会话；仅302重试并保留方法/正文/额外头。原版WebDAV没有总超时配置，旧20秒Abort被移除。8次本机HTTP以实际目标代码和Node密码学适配器验证Basic/Digest/过期nonce/302正文重放/301不跟随；未连接真实账号或云盘。

584actual Dart references cover complete installed authentication/request methods.8real loopback requests exercise actual target code with explicit Node crypto adapters. This does not establish RN native fetch, ExpoCrypto/JSI, Dio streaming/errors, multiple header values, broad Dart URI normalization, raw source XML parsing or legitimate server/Flutter exchange. Those remain open.

独立设备通过普通入口和宿主菜单确认了109实际运行，保存了Source与目标Sync/WebDAV画面。109服务器页在ImageFieldLabelPaint调用宿主没有的builder.dispose时崩溃；无dispose宿主形状的回归复现了相同位置。110修复可选builder释放，避免React卸载期间释放画布仍引用的段落；状态标签按Skia字形宽度参与Yoga布局，仍允许窄约束收缩。123套件870测试与双平台构建通过。加载110时CUA原生pipe断开，getApp失败，重置后仍失败；110实际运行/崩溃消失/标签换行修复尚未设备确认。

The independent simulator confirmed109through the host menu and ordinary navigation. Server entry crashed at missing builder.dispose; a host-shaped regression reproduced it.110uses optional builder disposal, render-thread-safe retained paragraphs and shaped chip width.123suites/870tests and both strict builds pass, while110device acceptance remains pending after CUA's native pipe failed during launch. Source/target screenshots and exact original error are in native-ui110.json. No publication occurred.

仍需完成收藏/历史数据协议、全局toast与启动/全屏触发、其他默认控件/UI/播放器/爬虫；原生N1–N9和真实服务D2/D3、设备/Android与分发D4均未关闭。请勿将这次认证/诊断回归视为全应用1:1完成。


## 收藏 Hive 互通 1.1.111 / Collection Hive interoperability

完整Source生成适配器与安装版Hive CE2.19.3帧/CRC/类型/键排序已按当前收藏模型接通。元数据/别名刷新不虚构状态事件；本地状态、删除以及Bangumi全量同步写入原版日志，恢复不回传循环。旧HTYF条目与已知删除仅一次转换。原版变更ID冲突、时间排序与缺失条目处理按完整mergeWebDav方法执行，替换近似LWW收藏合并。Source数据文件位于/kazumiSync/collectibles.tmp和collectchanges.tmp，采用原版cache上传/删除目的/MOVE与清理。并发读失败等待全部传输结束，避免重试交错；每次收藏同步均排队。旧JSON后端仅继续服务历史并保留其已有其他域字段。

106actual Dart cases execute installed frame/CRC/registry/reader/writer and generated adapters plus the complete Source WebDAV merge method.17real loopback requests read original Dart fixtures and publish both target files, then the original Dart reader/adapters accept them with Unicode/tag totals/changes retained.8auth requests also pass.125suites/882tests and strict dual builds pass. Memory keystore/DTO/logger and Node crypto adapters are explicit: this does not execute native Hive filesystem/MMKV/JSI, React Native binary fetch, a Flutter UI or a real user server.

仍开放：历史snapshot/JSONL/旧Hive导入/检查点/隔离；Source界面DTO的完整int64/num/非法字段与失败时序；原生持久化/网络/服务交换；全部UI/其他功能/爬虫。原版Hive整数保留bigint，常规uint32收藏/变更键支持；目标UI模型仍使用JS number，不能把当前格式测试扩大为所有DTO边界证明。设备仍Booted但CUA native pipe失败，111运行与110崩溃/标签修复待复验。

History events/legacy import, broad DTO boundaries, native storage/network/server interoperability and remaining UI/crawler/native work stay open. The independent device is Booted while CUA binding fails; no111runtime or110fix acceptance is claimed. Hive CE's BSD notice is retained in docs/licenses/hive-ce.txt, extracted from the original installed NOTICES.Z. No dependency/native app source changes or publication occurred.






## 独立窗口恢复与输入标签 1.1.112 / Native recovery and field labels

CUA连接已恢复，111实际版本、同步状态标签单行和服务器进入不再崩溃已有截图；空地址错误/聚焦与Bangumi账号/偏好展开已复验。新的111标签省略缺陷留有原始截图。112只调整绘制宽度上取整，保留Source小数布局和真实缺口；125套件882测试与双构建通过。已在宿主菜单确认1.1.112，服务器地址、用户名和Access Token标签完整显示，普通进入/校验/聚焦/返回没有崩溃。

The host capsule confirmed1.1.112; server URL/username/token labels are complete, and ordinary navigation/validation/focus/return no longer crashes. Native exact intermediate frames, keyboard/selection/caret, wide/large-text/dark layouts, Android and collection/shield/server exchange remain unaccepted.322Source history reference cases were generated while waiting, but target history protocol implementation/comparison is still pending. Historical connection failures above are retained as past evidence, superseded by native-ui112.json for current connection state. Full migration remains incomplete; no publication occurred.


## 观看记录互通 1.1.113 / History interoperability

本地 **1.1.113** 已通过双平台严格构建及 **130 套件／907 项测试**。观看记录已接入 Flutter 的 snapshot/JSONL、旧 Hive 导入、版本与删除合并、日志队列和检查点；867 组完整 Dart 历史参考、32 组 Hive 参考及 84 次本机 HTTP 验证通过。独立 iOS 模拟器中，HTYF 保留原有 10 条来源/类型记录并导入 1 条原版 Hive 记录，Flutter 实际读取并重新上传全部 11 条；除 generatedAt 外字段完全一致。HTYF 回读、3 部／5 集统计及小程序重启后 11 条保留均已验证。

整体 UI 与交互 1:1 尚未完成。当前同数据画面对照发现输入光标仍为系统蓝色、历史封面失败时缺少原版电视占位图，继续修正。原生增量日志、异常中断/超限恢复、全屏触发、完整进程重启、Android、收藏/屏蔽跨端与真实账号/云盘、其余播放器/爬虫和 N1–N9 能力仍待实现或验收。658 个 Flutter 源文件、目标原生工程及依赖未变，未提交、推送或发布。

Local **1.1.113** passed strict dual-platform builds and **130 suites/907 tests**. History now uses Flutter snapshot/JSONL, legacy Hive import, version/delete merging, journal queues and checkpoints.867 complete Dart history cases,32 Hive cases and84 local HTTP requests passed. On the independent iOS simulator, HTYF retained10 existing source/kind rows and imported1 Source Hive row. Actual Flutter read and republished all11 rows with every field except generatedAt equal. Target read-back,3 subjects/5 episodes and11 rows retained after mini-app restart were verified.

Whole-app UI/interaction1:1 remains incomplete. Same-data comparison exposed a system-blue input caret and a missing Source TV placeholder for failed history covers; these remain open fixes. Native incremental journals, interruption/oversize recovery, fullscreen triggers, full process restart, Android, collection/shield exchange, real accounts/cloud, remaining player/crawler and N1–N9 work remain pending.658 Flutter files, target native app source and dependencies are unchanged. No commit, push or publication occurred.


## 占位图和输入光标 1.1.114 / Placeholder and input caret

本地 **1.1.114** 已通过双平台严格构建及 **130 套件／907 项测试**。共享图片组件现在按封面尺寸缩放原版电视占位图，避免资源固有 200×200 尺寸被裁掉；输入框按 Flutter 显示普通绿色光标、错误红色光标。独立 iOS 模拟器已实际运行114并截图确认这两项修复，原有11条历史与3部／5集统计保留。113实现的原版历史 snapshot/JSONL/Hive、899组 Dart 参考、84次历史 HTTP、实际 Flutter 双向11条交换及小程序重启证据均保留，相关协议代码本轮未改。

完整 UI 与交互 1:1 仍未完成。iOS 的 React Native 输入框共用光标/选区 tint，尚不能独立还原错误状态下的绿色选区；精确选区透明度、手柄、键盘和中间动画帧仍开放。全局跨页提示、启动 Bangumi 连接、其余 UI/播放器/爬虫、原生增量/异常恢复、Android、真实账号/云盘与 N1–N9 继续处理。Flutter 源658文件、目标原生工程和依赖未变，未提交、推送或发布。

Local **1.1.114** passed strict dual-platform builds and **130 suites/907 tests**. The shared image component sizes the original TV placeholder to its cover instead of clipping its intrinsic200x200 bitmap. Outlined fields now use Flutter's green normal caret and red error caret. Actual independent iOS runtime114 and screenshots confirm these two fixes;11 history rows and3 subjects/5 episodes remain.113history snapshot/JSONL/Hive,899 Dart cases,84 history HTTP requests, actual11-row Flutter round-trip and mini-app restart evidence are retained; protocol code is unchanged this round.

Whole-app UI/interaction1:1 remains incomplete. RN iOS shares one caret/selection tint, preventing an independently green selection with an error caret. Exact selection opacity, handles, keyboard and intermediate frames remain open. Global cross-route notices, startup Bangumi connection, remaining UI/player/crawler, native increment/failure recovery, Android, real accounts/cloud and N1–N9 remain pending.658 Flutter files, target native source and dependencies are unchanged. No commit, push or publication occurred.


## 根提示生命周期与Bangumi启动 1.1.115 / Root toast lifecycle and startup

本地 **1.1.115** 已通过双平台严格构建及 **132 套件／920 项测试**。提示已接入根部宿主，按 Flutter 保留 push 中的提示，并在页面 pop/replace/remove 后按版本清理旧提示；导航后新提示、嵌套设置栈、过期计时器与动作微任务均有回归。旧页面 MaterialSnackBar 入口保留兼容桥接。启动时仅在 Bangumi 同步已启用时执行账号 ping，失败保留开关和 Token，并发出原版重试文案，不自动执行全量收藏同步；5项启动用例使用合成网络响应，无真实账号。

独立 iOS 已确认实际115版本、正常主页/历史入口及11条记录保留。Flutter 原版来源不可用提示已截图；目标截图在点击3967毫秒后才完成，超过2000毫秒提示期，**目标提示显示与导航生命周期尚未通过原生验收**。原版返回后无提示的2626毫秒截图也不能区分超时与页面清理。整体 UI/交互1:1继续开放：提示动画/阴影/滑动/action换行/键盘、旧入口重复文字、输入选区、其余播放器/爬虫、原生异常恢复、Android、真实云盘与N1–N9仍需实现或验收。113历史互通及114占位图/光标证据保留。Flutter源658文件、目标原生工程和依赖未变，未提交、推送或发布。

Local **1.1.115** passed strict dual-platform builds and **132 suites/920 tests**. Toasts now use a root host: pushes retain them, page pop/replace/remove clears old requests with revision guards, and post-navigation notices, nested settings stacks, stale timers and microtask actions have regression coverage. Legacy MaterialSnackBar callers use a bridge. Enabled Bangumi startup now pings the account; failure retains the switch/token and posts Source retry wording without automatically syncing all collections.5 startup cases use synthetic network responses, with no real account.

Independent iOS confirmed runtime115, ordinary main/history entry and11 retained records. Actual Flutter's unavailable-source toast was captured. The target screenshot completed3967ms after clicking, beyond its2000ms display period, so **native target-toast visibility/navigation lifetime remains unaccepted**. Source absence after pop at2626ms also cannot distinguish timeout from page cleanup. Full UI/interaction1:1 remains open: toast motion/shadow/swipe/action overflow/keyboard, repeated legacy notices, input selection, remaining player/crawler, native recovery, Android, real cloud and N1–N9 need further implementation or acceptance.113history and114placeholder/caret evidence remain valid.658 Flutter files, target native source and dependencies are unchanged. No commit, push or publication occurred.


## 提示动画/布局/关闭 1.1.118 / Toast motion, layout and dismissal

本地 **1.1.118** 已通过双平台严格构建，当前 UI 代码通过 **133 套件／929 项测试**（原始日志 `verify-ui116.log`）。提示按安装版 Flutter 接入250毫秒进出、方向锁定曲线、完成入场后开始计时、动作单次触发、向下滑动关闭与取消恢复；动作换行、字体缩放后的按钮留白、键盘底部位置及读屏分支已接通。新增 **447组实际 Dart 对照**（24动画、360布局、63释放判断）和9项回归；这些数值/替身检查不能代替实际原生帧验收。

独立模拟器最后确认的实际版本仍为 **1.1.115**，历史11条保留；114占位图/光标及113历史双向交换证据保留。本次置前并返回主屏幕后可读取独立窗口，但打开红糖云服再次报 `native pipe closed`，**118未新增原生验收通过项**。提示精确物理阴影、跨页Hero、对话框层级、宽屏/键盘/大字/读屏实际帧及旧入口重复文案仍需处理。完整UI/播放器/爬虫、原生增量/异常恢复、Android、真实账号/云盘与N1–N9继续开放，整体1:1未完成。Flutter源658文件、目标原生工程和依赖未变，未提交、推送或发布。

本轮实现始于116；并行运行的既有CLI将版本推进至118，116构建被输入变化保护拒绝。保留其进程、版本和共享dist，在同一既有目标的不可变临时快照中完成118双端构建，并逐文件确认与当前输入一致后更新artifacts。没有新建迁移目标。公开地址200、远端仍1.0.28，三个分享二维码按118构建核对。

Local **1.1.118** passed strict dual-platform builds. Current UI code passed **133 suites/929 tests** in the original `verify-ui116.log`. Toasts follow installed Flutter's250ms entrance/reverse and direction-locking curves, start the display timer after entrance completion, invoke an action once, and support downward dismissal/cancel restoration. Action overflow, scaled button padding, keyboard floor and screen-reader branches are connected. **447 actual Dart cases** cover24motion/360layout/63release cases, with9new regressions; numeric/mocked checks do not establish native-frame parity.

The last confirmed independent runtime remains **1.1.115**, with11retained history rows.114placeholder/caret and113two-way history evidence remain valid. After foreground/Home, the independent Springboard was readable, but opening 红糖云服 again failed with `native pipe closed`; **no new118native acceptance is claimed**. Exact physical shadows, cross-route Hero, dialog layering, wide/keyboard/large-text/screen-reader frames and identical legacy notices remain open. Full UI/player/crawler, native incremental/recovery, Android, real accounts/cloud and N1–N9 still require work; whole-app1:1is incomplete.658Flutter files, target native source and dependencies are unchanged. No commit, push or publication occurred.

Implementation began as116. An existing concurrent CLI advanced version metadata to118, and the116build was rejected by its input-change guard. Its process/version/shared dist were preserved;118was built twice in an immutable temporary snapshot of this same existing target and installed into artifacts only after all inputs matched. No new migration target was created. Public URLs return200, remote remains1.0.28, and all three share QRs match118.



## 提示入口与异步结果 1.1.119 / Direct notices and async feedback

本地 **1.1.119** 已通过双平台严格构建及 **134 套件／937 项测试**。17个页面和组件的18处旧提示入口改为直接发送根提示请求，连续相同文案也会重新显示；规则任务不再通过字符串状态/effect转发，React批处理不会吞掉相同结果。收藏同步、规则更新、屏蔽词保存按原版保留离页后的控制器结果；封面保存、缓存清理、搜图外链等保留原版mounted检查。缺规则4秒动作提示、播放器2秒/5秒诊断与Dismiss动作直接发送；静默错误不清除已有提示。新增8项回归，118的动画/布局/手势及447组实际Dart对照保持。

独立模拟器最后确认的实际版本仍为 **1.1.115**，113历史双向交换与114占位图/光标证据保留。置前/Home后可读独立主屏幕，但打开宿主再次报native pipe closed；后续窗口菜单选择又返回其他调试窗口，未操作其应用内容，**119没有新增原生验收项**。其他Source提示调用、对话框/导入任务语义、精确物理阴影、跨页Hero、FAB/键盘/大字/读屏与实际帧仍待继续。完整UI/播放器/爬虫、原生增量/恢复、Android、真实账号/云盘、N1–N9和分发仍开放；整体1:1未完成。Flutter源658文件、依赖和目标原生工程未改，未提交、推送或发布。

双端构建使用同一既有目标的不可变临时快照，完成后全部输入和index.js与当前目录逐一匹配，再更新artifacts；既有CLI进程和共享dist保留。公开地址200、远端仍1.0.28，三个分享二维码按119构建核对。

Local **1.1.119** passed strict dual-platform builds and **134 suites/937 tests**.18legacy emitters across17pages/components now post directly to the root host, so identical consecutive messages restart. Rule-task feedback is sent per completion rather than through string state/effects, preserving identical batched results. Source controller outcomes for collections/rule updates/shield saves survive page removal; cover/cache/image-link flows retain Source mounted guards. The missing-rule4s/action and player2s/5s/Dismiss requests post directly; quiet errors retain an existing toast.8new regressions pass, while118motion/layout/dismiss code and447actual Dart cases remain unchanged.

The last confirmed independent runtime remains **1.1.115**.113two-way history and114placeholder/caret evidence remain valid. Foreground/Home allowed a Springboard read, but host input failed native pipe closed; later Window-menu selection returned another debugging window, whose app content was left untouched. **No119native acceptance is claimed.** Other Source notices, dialog/import task semantics, physical shadows, cross-route Hero, FAB/keyboard/large-text/accessibility geometry and actual frames need more work. Full UI/player/crawler, native incremental/recovery, Android, real accounts/cloud, N1–N9and distribution remain open; whole-app1:1is incomplete.658Flutter files, dependencies and target native source are unchanged. No commit, push or publication occurred.

Both builds used an immutable temporary snapshot of this same existing target. Every input and index.js matched the current tree before installing artifacts; the existing CLI process/shared dist were preserved. Public URLs return200, remote remains1.0.28, and all three share QRs match119.



## 规则更新与启动交互 1.1.120 / Rule updates and startup interaction

本地 **1.1.120** 已通过双平台严格构建及 **136 套件／949 项测试**。启动规则检查改为原版5秒提示和“全部更新”动作；启动、规则商店与管理页共享目录缓存、版本判断和更新结果。批量最多并发准备4条，分类统计成功/不兼容/旧版本/失败，统一提交并在写入失败后回滚。编辑、导入、删除和排序也进入同一操作队列，排序保留乐观投影及版本保护；单条更新显示原版大小的忙碌指示器。取消规则文件选择不再显示虚构的成功提示。排序入口同时捕获同步索引错误与异步写入失败，使用原版失败提示。

新增12项回归，包含 **692组实际Dart控制器/版本/文案参考**；规则身份键使用运行Dart遍历1,112,064个Unicode标量生成的1023项简单小写映射，保留原版对İ、希腊字母等的处理。目录/规则加载和文件写入的对照使用显式适配器；实际目标启动动作、单次MMKV写入和整批失败回滚使用替身网络/存储验证，不能代替真实原生IO、网络或UI帧验收。Flutter源658文件、依赖和目标原生工程未改；双端包来自同一既有目标的不可变临时快照，与当前全部输入匹配，共享dist保留。

独立设备仍启动，但界面工具再次报native pipe closed；**120未完成原生加载或UI验收**，最后确认运行的仍为1.1.115。113历史互通与114占位图/光标的已验范围保留。完整Plugin DTO/导入语法/规则仓库传输、其余提示/对话框/默认控件、所有页面/播放器/爬虫、原生增量/恢复、Android、真实账号/云盘、N1–N9与分发继续开放，整体UI/交互1:1未完成。公开地址200、远端仍1.0.28，三个二维码按120构建解码核对；未提交、推送或发布。

Local **1.1.120** passed strict dual-platform builds and **136 suites / 949 tests**. Startup now uses Source's 5-second notice and Update all action. Startup, catalog and management share catalog caching, version checks and update outcomes. A batch prepares at most four downloads concurrently, counts updated/incompatible/stale/failed results, commits once and rolls back on write failure. Editing, importing, deleting and reordering use the same queue; reorder keeps optimistic projection and revision guards. Single-rule updates show the Source-sized busy indicator. Cancelling a rule-file picker no longer fabricates success feedback. Reorder catches both immediate index errors and queued write failures using Source feedback.

Twelve new regressions include **692 actual Dart controller/version/message cases**. Rule-name identity uses 1,023 simple lowercase mappings generated by running Dart over 1,112,064 Unicode scalars, preserving Source behavior for İ and Greek letters. Reference loaders/model/file boundaries use explicit adapters. The actual target startup-action path, single MMKV write and whole-batch rollback use mocked network/storage; they do not establish native IO/network/frame parity. The 658 Flutter files, dependencies and target native source are unchanged. Both packages use an immutable temporary snapshot of this same existing target, match every current input and preserve shared dist.

The independent device remains booted, but CUA again reports native pipe closed. **120 has no confirmed native load or UI acceptance**; the last confirmed runtime remains 1.1.115. Scoped 113 history and 114 placeholder/caret acceptance is retained. Full Plugin DTO/import grammar/repository transport, remaining notices/dialogs/default controls, all screens/player/crawler, native incremental/recovery, Android, real accounts/cloud, N1–N9 and distribution stay open. Whole-app UI/interaction 1:1 is incomplete. Public URLs return 200, remote remains 1.0.28 and all three QRs match the 120 builds. No commit, push or publication occurred.



## 规则导入与数字存储 1.1.121 / Rule import and numeric persistence

本地 **1.1.121** 已通过双平台严格构建及 **138 套件／962 项测试**。补齐原版完整规则模型的默认值、类型检查和序列化，以及 JSON 对象、链接字符串、混合数组和分享链接尾随文字的导入处理。规则导入继续使用原版名称/API接纳条件，编辑器完整性校验独立保留。分享、编辑草稿、API JSON 请求正文和本地规则保存使用原版数字语义，保留 int64、double、负零与字段顺序；旧 HTYF 的 baseUrl 字段仅在本地旧数据恢复时显式转换。

新增13项回归，包含 **634组实际Dart完整模型/导入/编解码参考**，以及运行Dart遍历1,112,064个Unicode标量生成的1031项简单大写映射。目标导入器、操作队列、单次MMKV写入、旧数据恢复、编辑/分享与请求正文已做集成验证；网络和原生存储使用替身，不能代替实际UI、JSI或网络验收。120的控制器/启动提示与历史互通证据保留。Flutter源658文件、依赖和目标原生工程未改；双端包来自同一既有目标快照并与当前输入匹配，共享dist保留。

独立窗口已重新确认 **1.1.115及11条历史记录**，并显示121更新提示；点击更新后工具返回其他调试窗口，**121实际运行和原生UI尚未确认**。文件导入/剪贴板对话框的反馈、保存和离页行为，列表筛选/排序/失败提示仍有已核实差异，下一步继续补齐。完整规则网络传输/响应、所有页面/播放器/爬虫、原生增量/恢复、Android、真实账号/云盘、N1–N9与分发继续开放，整体UI/交互1:1未完成。公开地址200、远端仍1.0.28，三个二维码按121构建解码核对；未提交、推送或发布。

Local **1.1.121** passed strict dual-platform builds and **138 suites / 962 tests**. Full Source rule-model defaults, type checks and serialization now back imports of JSON objects, link strings, mixed arrays and links followed by prose. Public imports use Source name/API acceptance while the stricter editor validator stays separate. Rule shares, editor drafts, API JSON request bodies and local persistence retain int64, double, negative zero and field order. Former HTYF baseUrl fields are adapted only during legacy local hydration.

Thirteen new regressions include **634 actual complete-model/import/codec Dart cases** and 1,031 simple uppercase mappings generated by running Dart over 1,112,064 Unicode scalars. Target importer, queued repository, single MMKV write, legacy hydration, editor/share and request-body integration use mocked network/native storage, so they do not prove actual UI, JSI or network behavior. Prior controller/startup/history evidence is retained. The 658 Flutter files, dependencies and target native source are unchanged. Both packages match a frozen snapshot of this same target and shared dist is preserved.

The independent window reconfirmed **1.1.115 and 11 history records** and showed a 121 update prompt. After the update click CUA returned another debug window; **121 runtime and native UI are unconfirmed**. Audited file/clipboard-dialog feedback, saving/unmount behavior and list filter/order/failure state still need implementation. Full rule transport/response, all screens/player/crawler, native incremental/recovery, Android, real accounts/cloud, N1–N9 and distribution remain open. Whole-app UI/interaction 1:1 is incomplete. Public URLs return 200, remote remains 1.0.28 and all three QRs match the 121 builds. No commit, push or publication occurred.



## 规则文件、对话框与列表交互 1.1.122 / Rule files, dialogs and list interactions

本地 **1.1.122** 已通过双平台严格构建及 **141 套件／975 项测试**。规则文件导入已分开处理取消、空文件、解析失败与读取/保存失败；剪贴板导入在保存期间阻止重复提交、编辑和返回，保存失败保留草稿并只显示原版行内重试文案。分享对话框关闭后忽略复制结果，复制失败使用原版提示；删除确认和提交有独立保护。规则筛选改为Dart去空白/简单小写和逐字段匹配；仓库采用UTF16名称比较与Dart排序，同键顺序也对照原版。各仓库页面分别维护加载/失败，目录数据继续共享；管理页批量更新后按目录新鲜度恢复失败提示。

新增13项回归，包含 **1,200组实际Dart仓库/管理页筛选、排序与排序可用条件对照**，覆盖Unicode大小写、字段边界和相同排序键的重排；行模型和状态使用显式适配器。实际目标解析器/操作队列/存储、剪贴板保存/重试/返回/离页与两个仓库页面的状态隔离均有验证，原生存储、网络和UI基础组件仍使用替身。121完整规则模型/导入/数字保存与既有历史证据保留。Flutter源658文件、依赖和目标原生工程未改；双端包来自同一既有目标快照并与当前输入匹配，共享dist保留。

**整体UI与交互1:1仍未完成。** 独立模拟器仍启动，最后确认运行 **1.1.115及11条历史记录**；121更新提示后窗口漂移，121/122实际运行未确认，等待窗口操作协调期间继续代码工作。导入框浮动标签/错误装饰、多行输入、对话框固有宽度/按钮/键盘/动画、其余默认控件与所有页面/播放器/爬虫，完整规则传输/响应、原生增量/恢复、Android、真实账号/云盘、N1–N9和分发继续开放。公开地址200、远端仍1.0.28，三个二维码按122构建核对；未提交、推送或发布。

Local **1.1.122** passed strict dual-platform builds and **141 suites / 975 tests**. File imports distinguish cancellation, empty files, parse failures and read/save errors. Clipboard saving blocks duplicate submission, editing and Back; failure retains the draft with Source inline retry feedback. Share completion is ignored after its dialog closes, copy failures use Source feedback, and deletion confirmation/commit are guarded. Search uses Dart trim/simple lowercase and per-field matching. Catalog name ordering uses UTF16 comparison and Dart sorting, including equal-key reordering. Loading/failure belongs to each catalog page while data stays shared; management restores its failure banner from catalog freshness after a batch update.

Thirteen new regressions include **1,200 actual Dart catalog/manage filter, ordering and reorder-eligibility cases**, covering Unicode, field boundaries and equal-key partitions with explicit row/status adapters. Tests exercise the actual parser/queued repository/storage, clipboard save/retry/Back/unmount paths and two catalog components with independent loading/failure state. Native storage, network and UI primitives are mocked. Prior full model/import/numeric persistence and history evidence is retained. The 658 Flutter files, dependencies and target native source are unchanged. Both packages match a frozen snapshot of this same target; shared dist is preserved.

**Whole-app UI/interaction 1:1 remains incomplete.** The independent simulator is booted; the last confirmed runtime is **1.1.115 with 11 history records**. Focus drifted after the 121 update prompt, so neither 121 nor 122 runtime is confirmed. Code work continues while window coordination is pending. Import-field floating labels/error decoration, multiline input, intrinsic dialog/action/keyboard/motion behavior, remaining controls and all screens/player/crawler, complete rule transport/response, native incremental/recovery, Android, real accounts/cloud, N1–N9 and distribution stay open. Public URLs return 200, remote remains 1.0.28 and all three QRs match 122 builds. No commit, push or publication occurred.



## 规则导入框布局与动效 1.1.123 / Rule input layout and motion

本地 **1.1.123** 已通过双平台严格构建及 **144 套件／985 项测试**。规则导入框改为原版填充轮廓、多行输入和基线对齐浮动标签：文字左边距24，标签按75%缩放，输入按原版4–8行高度裁定。移除外置标签和静态红色错误框；正常聚焦显示2点轮廓，错误/禁用沿用原版无边框。错误文字间距、淡入/反向续接、标签抖动、提示淡入、边框/颜色与悬停填充均按原版时序接通；保存时禁用并失焦，保留换行、原版纠错默认值、主题键盘和系统/自定义字体入口。

新增10项回归，包含 **1,364组实际Flutter方法对照**：1296组完整InputDecorator布局/绘制，55组RenderEditable原始高度方法和13组抖动分支边界。方法从已安装原版Kernel只读提取，运行时使用显式段落/RenderBox适配器；组件、时序和JSI能力测试使用替身。实际Babel输出已验证工作线程函数元数据。121模型/导入/数字保存、122文件/对话框/列表逻辑及既有历史证据保留。Flutter源658文件、依赖和目标原生工程未改；双端包匹配同一目标的冻结快照，共享dist保留。

**整体UI/交互1:1仍未完成。** 独立设备仍启动，最后确认运行 **1.1.115及11条历史记录**；121更新提示后窗口漂移，123实际运行和输入框原生验收未确认。真实字体/自动换行/基线、光标/选区/IME、系统字体回退、第一帧/中间帧、大字/读屏仍开放；iOS光标与选区tint限制保留。下一步处理对话框固有宽度、随字级变化的留白和按钮整体竖排溢出。其余页面/播放器/爬虫、完整规则传输/响应、原生增量/恢复、Android、真实账号/云盘、N1–N9和分发继续。公开地址200、远端仍1.0.28，三个二维码按123构建核对；未提交、推送或发布。

Local **1.1.123** passed strict dual-platform builds and **144 suites / 985 tests**. Rule import uses Source filled-outline multiline input with a baseline-aligned floating label: 24-point text inset, 75% label scale and original 4–8-line preferred height. The external label/static red error frame is removed. Normal focus uses a 2-point outline; error/disabled states retain Source border-none behavior. Error spacing/fade/reversal, label shake, hint fade, border/color and hover timing are connected. Saving disables and blurs the editor while newline submission, Source correction defaults, theme keyboard and custom/system-font paths are retained.

Ten new regressions include **1,364 actual Flutter-method cases**: 1,296 complete InputDecorator layout/paint outputs, 55 original RenderEditable height outputs and 13 shake boundaries. Methods were extracted read-only from the installed Source Kernel and run with explicit paragraph/RenderBox adapters. Renderer/timing/JSI capability tests use mocks. Actual Babel worklet metadata is checked. Previous model/import/numeric storage, file/dialog/list behavior and history evidence is retained. The 658 Flutter files, dependencies and target native source are unchanged. Both packages match a frozen snapshot of this same target and shared dist is preserved.

**Whole-app UI/interaction 1:1 remains incomplete.** The independent device is booted; last confirmed runtime is **1.1.115 with 11 history records**. Focus drifted after the 121 update prompt; 123 runtime and native field acceptance are unconfirmed. Actual font/wrapping/baselines, caret/selection/IME, system-font fallback, first/middle frames, large text and accessibility remain open, including the iOS shared caret/selection tint limitation. Next are intrinsic dialog width, text-scale padding and whole-column action overflow. Remaining pages/player/crawler, full rule transport/response, native incremental/recovery, Android, real accounts/cloud, N1–N9 and distribution continue. Public URLs return 200, remote remains 1.0.28 and all three QRs match 123. No commit, push or publication occurred.



## 规则对话框与按钮布局 1.1.124 / Rule dialog and action layout

本地 **1.1.124** 已通过双平台严格构建及 **146 套件／994 项测试**。添加、导入、分享和删除规则改用同一原版对话框：按480内容、标题和按钮固有宽度，在560上限与24点外边距内确定宽度；短内容不再撑满可用高度。按钮合计超宽时整列逐个排列，保留8点间距和末端对齐。大字模式的部分留白按原版由24缩至8；按钮可见背景与48点点击区域分开，保留普通40点背景与删除88×48的显式最小尺寸。已打开的键盘、浮动键盘和窗口缩放使用根视口测量，Android窗口缩小后不重复扣减键盘；内边距接通100毫秒减速变化。关闭的对话框不再挂载测量、键盘或返回监听。

新增9项回归，包含 **2,232组实际Flutter方法对照**：2100组完整OverflowBar固有/干布局/正式布局，11组对话框留白比例、33组按钮缩放留白、48组IntrinsicWidth约束和40组点击区域尺寸。子项尺寸/段落为显式适配器，组件验证覆盖宽窄屏、大字、内容收缩、按钮、根视口/键盘与关闭状态；不能替代完整Flutter组件树或原生字体、输入、焦点、墨水和帧验证。实际Babel线程函数元数据已检查。既有规则模型/导入/数字保存、输入框和历史证据保留。Flutter源658文件、依赖和目标原生工程未改，双端包匹配同一既有目标快照，共享dist保留。

**整体UI/交互1:1仍未完成。** 独立设备仍启动，界面工具只读返回其他调试窗口；最后确认的本项目运行版本仍为 **1.1.115及11条历史记录**，124没有新增原生验收。原版150毫秒淡入/退场保留及路由所有权、闭环焦点/语义、按钮精确墨水/悬停阴影、实际字体/输入/选区/IME/键盘帧仍开放。下一步已核实：添加选项需按M3 ListTile布局和文字角色对齐；导入/复制图标各有原版专用字形。其余页面/播放器/爬虫、完整规则传输/响应、原生恢复/增量、Android、真实账号/云盘、N1–N9与分发继续。公开地址200、远端仍1.0.28，三个二维码按124构建核对；未提交、推送或发布。

Local **1.1.124** passed strict dual-platform builds and **146 suites / 994 tests**. Add/import/share/delete rule dialogs share Source intrinsic layout: 480-point content plus title/action intrinsics, bounded by 560 and 24-point outer insets. Short bodies shrink to content. An overflowing action row becomes a full end-aligned column with 8-point spacing. Selected padding scales from 24 to 8 for large text. Visible button material is separate from the 48-point tap frame, retaining ordinary 40-point material and the explicit destructive 88×48 minimum. Existing/docked/floating keyboard and root viewport measurement avoid deducting Android resize twice, with 100ms decelerate inset changes. Closed dialogs own no layout, keyboard or Back subscriptions.

Nine new regressions include **2,232 actual Flutter-method cases**: 2,100 complete OverflowBar intrinsic/dry/perform layouts, 11 dialog-padding ratios, 33 button-padding scales, 48 intrinsic-width constraints and 40 tap-frame sizes. Child/paragraph sizes are explicit adapters; component tests cover wide/narrow/large text, body shrink, buttons, root/keyboard and closed-state behavior. They do not prove the full Flutter widget tree or native fonts/input/focus/ink/frames. Actual Babel metadata is checked. Prior model/import/numeric storage, field and history evidence is retained. The 658 Flutter files, dependencies and target native source are unchanged. Both packages match a frozen snapshot of this same target and shared dist is preserved.

**Whole-app UI/interaction 1:1 remains incomplete.** The independent device is booted, but the read-only UI connection still selected another debug window. Last confirmed own runtime remains **1.1.115 with 11 history records**; 124 has no new native acceptance. Retained route ownership/150ms fades, closed-loop focus/semantics, exact button ink/hover shadow and actual fonts/input/selection/IME/keyboard frames stay open. Next audited gaps are M3 ListTile option layout/text roles and dedicated import/copy glyphs. Remaining pages/player/crawler, full rule transport/response, native recovery/incremental behavior, Android, real accounts/cloud, N1–N9 and distribution continue. Public URLs return 200, remote remains 1.0.28 and all three QRs match 124. No commit, push or publication occurred.



## 规则添加选项与图标1.1.125 / Rule option layout and glyphs

本地 **1.1.125** 已通过双平台严格构建及 **148 套件／1001 项测试**。规则添加选项接入原版M3 ListTile基线、重叠修正和紧凑布局：起始16、末端24点留白，24/20点图标，最小上下留白14；文字换行或放大时按实际段落高度扩展。标题/副标题使用bodyLarge/bodyMedium，保留原配色和20/12点圆角。按压200毫秒、悬停/焦点50毫秒基础高亮及中断反向续接已接入。导入与复制分别使用原版content_paste_go_rounded和copy_rounded字形，旧201个图标映射和SVG轮廓全部保留。

新增7项回归，包含 **2,208组实际Flutter ListTile方法输出**：2160组双行基线/紧凑/对齐与48组单行/密度/附件组合。组件回归覆盖真实绑定的几何、文字角色、点击、大字换行、系统文字指标回退和高亮时序；字体、渲染与计时仍是显式替身，不能替代原生像素/输入/帧验证。Babel线程函数元数据、原版字体及Icons声明已核对。原有模型/导入/数字保存、输入框、对话框和历史证据保留。Flutter源658文件、依赖和目标原生工程未改；两端包匹配同一代码快照，共享dist保留。

**整体UI/交互1:1仍未完成。** 界面工具已选中独立Kazumi窗口并看到旧121更新提示，随后再次切回其他调试窗口；未操作其他应用。设备仍启动，最后确认本项目运行 **1.1.115及11条历史记录**，125没有新增原生验收。下一步已核实原版对话框150毫秒内容easeOut、遮罩ease和退场保留/返回完成时机；闭环焦点/语义、完整墨水/涟漪、实际字体/输入/选区/IME/帧仍开放。其余页面/播放器/爬虫、完整规则传输/响应、恢复/增量、Android、真实账号/云盘、N1–N9与分发继续。公开配置和资源返回200，远端仍1.0.28；三个二维码按125构建解码核对，未提交、推送或发布。

Local **1.1.125** passed strict dual-platform builds and **148 suites / 1001 tests**. Rule-add options use Source M3 ListTile baselines, overlap correction and compact layout: start16/end24 padding, 24/20-point icons and minimum14 vertical padding. Wrapped/enlarged paragraphs determine height. Titles/subtitles use bodyLarge/bodyMedium with Source colors and20/12radii. Basic pressed200ms and hover/focus50ms highlights retain interrupted reversal and alpha endpoints. Import/copy use original content_paste_go_rounded/copy_rounded glyphs, preserving all201prior mappings and SVG outlines.

Seven new regressions include **2,208 actual Flutter ListTile-method outputs**:2,160two-line baseline/compact/alignment cases and48single-line/density/accessory combinations. Component tests cover geometry, roles, callbacks, large/wrapped text, native metric fallback and highlight timing. Font/renderer/timing seams remain explicit mocks, not native pixel/input/frame acceptance. Babel metadata, the original font and Icons declaration are checked. Prior model/import/numeric storage, field/dialog and history evidence is retained. The658Flutter files, dependencies and target native source are unchanged. Both packages match one frozen code snapshot; shared dist is preserved.

**Whole-app UI/interaction1:1remains incomplete.** CUA selected the owned Kazumi window and saw the old121update prompt, then drifted to another simulator; no other app was operated. The owned device remains booted; last confirmed runtime is **1.1.115with11history records**.125has no new native acceptance. Next audited work is the Source150ms content easeOut/barrier ease transitions, retained exit and pop-completion timing. Closed-loop focus/semantics, complete ink/ripple, actual fonts/input/selection/IME/frames remain open. Other pages/player/crawler, full rule transport/response, recovery/incremental behavior, Android, real accounts/cloud, N1–N9and distribution continue. Public config/archive return200, remote remains1.0.28; all three QRs decode to125. No commit, push or publication occurred.



## 根级规则弹层生命周期 1.1.126 / Root rule-dialog lifetime

本地 **1.1.126** 已通过双平台严格构建及 **150 套件／1015 项测试**。添加、导入、分享和删除规则的弹层改由根级管理，发起页面不再持有其挂载状态。返回结果先交给调用页面，旧弹层保留到退场结束；导入和分享的异步状态也随弹层保留。一次性句柄、首次显示前关闭、当前弹层返回、被其他弹层覆盖时直接移除、保存中拦截返回和旧动画回调隔离均已接通。

150 毫秒线性进度分别驱动内容 easeOut 与遮罩 ease 淡变；中断后按剩余进度计算退场时间，保留原版减弱动画比例。退场或被覆盖的弹层不再接收点击；Android 返回监听跟随当前弹层。新增 14 项 JS／组件回归覆盖页面卸载后保留本地状态、结果先于退场完成、四类真实规则入口、保存返回拦截、复制反馈和中断回调。字体、输入和时序使用显式替身；原版路由源码为只读核对，未宣称执行完整 Flutter Navigator 或新增实际 Dart 路由用例。Babel 线程函数元数据及既有全部方法、字形和历史证据保留；Flutter 源 658 文件、依赖及目标原生工程未改，两端包匹配同一冻结代码快照。

**整体 UI／交互 1:1 仍未完成。** 规则弹层之间的覆盖、退场已接通；它们与页面程序导航、替换、手势及其他通用弹层的统一层级仍需处理。原版主题捕获、焦点请求／恢复／闭环遍历、Android 下层读屏隔离与语义公告、完整墨水／涟漪、真实输入／选区／IME／键盘与动画帧仍开放。126 已同步到本地源，并从独立窗口宿主菜单保存实际版本 1.1.126 的文字及截图；后续控件映射又返回系统窗口菜单，规则弹层尚未原生验收。11 条历史记录最后确认于 115，设备仍启动。全部页面、播放器、爬虫、规则传输／响应、恢复、Android、账号／云盘、N1–N9 和分发继续。公开配置及资源返回 200，远端仍 1.0.28，三个二维码按 126 构建核对；未提交、推送或发布。

Local **1.1.126** passed strict dual-platform builds and **150 suites / 1015 tests**. Add, import, share and delete rule dialogs are root-owned. Their mounted state survives the initiating page. Results reach callers before the old subtree finishes reversing; import/share asynchronous state stays mounted through exit. Single-use handles, early dismissal, current-dialog pop, immediate removal of a covered dialog, saving Back guards and stale completion isolation are connected.

A 150 ms linear controller drives separate content easeOut and barrier ease fades, with proportional interrupted reverse duration and the Source reduced-motion scale. Reversing or covered dialogs ignore input; the Android Back subscription follows the current dialog. Fourteen new JS/renderer regressions cover retained local state after page disposal, result-before-exit order, all four real rule helpers, saving Back guards, copy feedback and interrupted callbacks. Font, field and timing seams are explicit mocks. Installed route code was audited read-only; no full Flutter Navigator or new actual-Dart route execution is claimed. Babel metadata and prior method, glyph and history proofs are preserved. The 658 Source files, dependencies and target native source are unchanged; both packages match one frozen snapshot.

**Whole-app UI/interaction 1:1 remains incomplete.** Dialog-to-dialog covering and exit are connected. Unified ordering with programmatic page navigation, replacement, gestures and other generic dialogs remains open, alongside theme capture, focus restoration/closed-loop traversal, Android underlay semantics and announcements, complete ink/ripple and actual input/selection/IME/keyboard/animation frames. The owned local source was synced to 126 and its host menu confirms runtime 1.1.126, with saved AX and PNG. Subsequent control mapping returned a system Window menu; no rule-dialog acceptance is claimed. Eleven history records were last confirmed on 115; the device remains booted. All pages, player, crawler, rule transport/response, recovery, Android, accounts/cloud, N1–N9 and distribution remain active. Public config/archive return 200, remote remains 1.0.28, and three QRs match 126. No commit, push or publication occurred.



## 规则弹层与页面共栈 1.1.127 / Shared root navigation

本地 **1.1.127** 已通过双平台严格构建及 **155 套件／1038 项测试**。规则弹层接入页面所在的同一根导航栈：新页面可覆盖原弹层，返回后保留原输入和异步状态；移除被页面覆盖的弹层不会误删页面。当前弹层返回后，结果先交给调用者，退出界面按原层级保留在随后推入的新页面下方，直到原版 150 毫秒淡出结束再清理。首次显示前的入栈／出栈、重复绑定与保存返回拦截也已接通。透明弹层下方及页面进出期间的可见加载动画继续运行；不透明页面完全覆盖后暂停，并保留嵌套页面的选择状态。

新增 23 项回归覆盖实际根栈连接、页面覆盖／返回／移除、退出层级与清理等待、首次显示前取消、焦点返回监听和提示条归属。8 组实际已安装导航库参考输出（4 组完整 StackView 状态方法、4 组 StackRouter／动作）复现并校正“退出界面提前丢失或被排到新页面上方”的差异。子组件、原生字段、时序和导航端口仍有显式替身；这不是完整 Flutter Navigator 或原生帧执行。规则弹层关闭不再被当作页面移除来清掉提示条，真正页面移除仍保留原处理。Babel 元数据、既有全部 Source 方法／字形／历史证据保留；Flutter 源 658 文件、依赖和原生工程未改。导航工厂沿用已安装 MIT 实现，许可证随包保留；两端包匹配同一冻结快照。

**整体 UI／交互 1:1 仍未完成。** 替换／重置／深链接导航的完整生命周期、其他通用弹层与菜单、主题捕获、焦点恢复／闭环遍历、读屏隔离、完整墨水及真实字体／输入／选区／IME／键盘／动画帧仍继续。127 尚未加载或原生验收；最后确认运行 126（已保存独立宿主菜单文字与截图），11 条历史记录最后确认于 115。本轮读到独立首页，坐标操作随后报 noWindowsAvailable，未新增规则 UI 验收。其他页面、播放器、爬虫、完整规则传输／响应、恢复、Android、账号／云盘、N1–N9 和分发保持原范围。公开配置及资源返回 200，远端仍 1.0.28，三个二维码按 127 构建核对；未提交、推送或发布。

Local **1.1.127** passed strict dual-platform builds and **155 suites / 1038 tests**. Rule dialogs share the page root stack. A covering page retains the same dialog state, returning exposes it, and removing a covered dialog preserves the page. Pop delivers the result first; the exiting subtree remains below a subsequently pushed page until the Source 150 ms fade completes. Readiness, native push/pop before the first screen frame, duplicate binding and saving Back guards are connected. Visible loading continues across transparent popups and page entry/reverse, pauses under opaque coverage, and preserves local/nested selection.

Twenty-three new regressions cover the production navigation port/screen, page covering/return/removal, retained layer order and cleanup, early cancellation, focused Back and toast ownership. Eight actual installed-library reference cases (four complete StackView state-method cases and four StackRouter/action cases) reproduce and correct dropped or incorrectly reordered exit layers. Renderer, native field, timing and navigation seams use explicit adapters; no full Flutter Navigator or native-frame execution is claimed. Dialog removal does not count as a PageRoute removal for toast clearing. Babel metadata and all prior Source-method, glyph and history proofs are preserved. The 658 Flutter files, dependencies and native source are unchanged. The local navigation factory retains the installed MIT implementation and packaged license; both archives match one frozen snapshot.

**Whole-app UI/interaction 1:1 remains incomplete.** Replacement/reset/deep-link lifecycle, generic dialogs/menus, theme capture, focus restoration/closed-loop traversal, semantics, complete ink and actual fonts/input/selection/IME/keyboard/animation frames remain open. Candidate 127 has not been loaded or natively accepted. Last confirmed runtime is 126 with saved owned host-menu AX/PNG; eleven history records were last confirmed on 115. This turn observed the owned home, but coordinate input then failed with noWindowsAvailable. All other pages, player, crawler, full rule transport/response, recovery, Android, accounts/cloud, N1–N9 and distribution retain their original scope. Public config/archive return 200, remote remains 1.0.28 and three QRs match 127. No commit, push or publication occurred.



## 原生规则弹窗文字修复 1.1.128 / Native action-label repair

本地 **1.1.128** 已通过双平台严格构建、TypeScript、ESLint 及 **155 套件／1040 项测试**。修复规则弹窗的原生文字折行差异：原本能放下的“取消”“导入规则”被宿主小数宽度取整挤成两行，现保留原版单行高度，仅为字形绘制预留整点宽度；按钮尺寸、内边距、触控区域和溢出判断保持原版小数值。真正受宽度限制的大字号长按钮仍可换行。新增两项回归覆盖这两种情况；没有新增实际 Dart 或导航库参考执行，既有全部证据保留。

独立「Kazumi UI 验证」已确认实际运行 **1.1.128**。保存的宿主菜单、添加／空导入／无效输入和历史页 AX／PNG 证明：动作文字恢复单行；无效输入显示原版错误并保留内容，取消后仍为 6 条规则；更新后仍有 11 条历史。此前 127 也完成同一路径实测，并保留错误截图。这些仅接受普通 iOS 路径与本次折行修复，**整体 UI／交互 1:1 尚未完成**。导航替换／重置、通用及任务弹层、主题／焦点／读屏、完整墨水与真实键盘／IME／选区／动画帧、其余页面、播放器、爬虫、完整传输／服务、Android、N1–N9 和分发继续。Flutter 源 658 文件、依赖和原生工程保持不变；远端仍 1.0.28，三个二维码已按 128 构建核对，未提交、推送或发布。

Local **1.1.128** passed strict iOS/Android builds, TypeScript, ESLint and **155 suites / 1040 tests**. Rule-dialog action labels that fit were incorrectly wrapped by host fractional-width rounding. They now retain the Source intrinsic line height, with whole-point space reserved only for glyph painting. Source fractional button dimensions, padding, tap frames and overflow thresholds are preserved; genuinely constrained large-text actions still wrap. Two new regressions cover both branches. No new actual Dart or navigation-library reference execution is claimed; all inherited proofs are retained.

The independent Kazumi UI 验证 simulator confirms actual runtime **1.1.128**. Saved menu, add/empty-import/invalid-input and history AX/PNG show single-line actions, Source invalid-input feedback with retained text, cancellation leaving six rules, and eleven history records retained after update. The same ordinary path was exercised on 127 and its failure captures are preserved. This accepts only those ordinary iOS checks and the label repair; **whole-app UI/interaction 1:1 remains incomplete**. Replacement/reset, generic/task overlays, theme/focus/semantics, full ink and actual keyboard/IME/selection/frames, remaining pages, player, crawler, full transport/services, Android, N1–N9 and distribution remain open. The 658 Flutter files, dependencies and native source are unchanged. Remote remains 1.0.28, three QRs match 128, and no commit, push or publication occurred.

证据：`.htyf-migration/evidence/rule-action128-data.json`、`rule-action128-source-audit.json`、`native-ui128.json`、`native-ui127-recheck128.json`、`rule-action128-worklet-check.json`、`frozen-build-1.1.128.json`、`final-check128.json`。后续差异见 `rule-action128-next-overlay-audit.json`。



## 根弹层替换生命周期 1.1.129 / Root replacement lifetime

本地 **1.1.129** 已通过双平台严格构建、TypeScript、ESLint 及 **157 套件／1053 项测试**。规则根弹层新增独立的替换清理状态：原结果先完成，旧子树在新页面下方保留原输入与进入动画，等新页面展示后销毁，不误走返回淡出。连续替换会延续等待；替换页面提前返回会结束静默保留。弹窗自己的原版 150 毫秒进入结束前，宿主零时长打开回调不能提前清理旧层；失效回调也不会重新插回已取消弹窗。被其他监听器拦截的 beforeRemove 只记录意图，实际根路由状态改变后才完成结果。没有后续导航事件的静默销毁也会清理旧卡片。

新增 13 项回归覆盖服务／根栈／界面、进入时钟不重启、状态保留、返回与焦点归属，以及被拦截／首次显示前移除／连续替换／提前返回。新增 8 组完整已安装导航库参考执行（5 组状态方法、3 组打开／关闭回调），保留原 8 组及全部 Source／Dart／字形／历史证据。平台、路由、描述符、原生绘制和时序等仍有显式适配／替身；没有新增实际 Dart、完整 Flutter Navigator 或原生替换帧执行，不能扩大为整个导航框架等价。

**整体 UI／交互 1:1 尚未完成。** 129 已构建但尚未实际加载或原生验收；最后已保存的独立运行版本仍为 **128**，包括规则动作折行修复、普通添加／空导入／无效输入／取消和 11 条历史保留。界面工具再次跨窗口映射，重建连接后仍返回其他应用，未操作其应用内容。替换／重置／深链的真实帧与并发边界、标记路由及 PopScope／本地历史退栈、通用与任务弹层、主题／焦点／读屏、完整墨水与真实键盘／IME／选区、其余页面、播放器、爬虫、完整传输／服务、Android、N1–N9 和分发继续。Flutter 源 658 文件、依赖和原生工程未改。远端仍 1.0.28，三个二维码按 129 核对；未提交、推送或发布。

Local **1.1.129** passed strict iOS/Android builds, TypeScript, ESLint and **157 suites / 1053 tests**. Root rule dialogs distinguish replacement completion from pop: return the old result, retain its subtree/input and existing forward clock below the entering page, then dispose with the old scene. Consecutive replacements inherit the wait; an early pop ends silent retention. Zero-duration native popup open callbacks await the Source 150 ms presentation, and stale opens cannot resurrect cancelled dialogs. A vetoed beforeRemove records intent without closing; only actual root-state removal completes the result. Silent disposal also reconciles old cards without another navigation event.

Thirteen new regressions cover store/root-stack/UI lifetime, unchanged entry clocks, local-state retention, Back/focus ownership, veto, first-frame cancellation, chained replacement and early pop. Eight new complete installed-library executions (five state-method and three open/close callback cases) supplement the prior eight and all inherited Source/Dart/glyph/history evidence. Platform, route, descriptor, native renderer and timing boundaries use explicit adapters/doubles. No new actual Dart, full Flutter Navigator or native replacement-frame execution is claimed; this does not establish complete navigation-framework equivalence.

**Whole-app UI/interaction 1:1 remains incomplete.** Candidate 129 is built but has not been loaded or natively accepted. Last saved independent runtime is **128**, with repaired action labels, ordinary add/empty-import/invalid-input/cancel checks and eleven retained history records. UI mappings again crossed windows after reconnect; no unrelated app content was operated. Actual replacement/reset/deep-link frames and concurrency, marked-route PopScope/local-history unwinding, generic/task overlays, theme/focus/semantics, full ink and actual keyboard/IME/selection, other pages, player, crawler, full transport/services, Android, N1–N9 and distribution remain open. The 658 Flutter files, dependencies and native source are unchanged. Remote remains 1.0.28, three QRs match 129 and no commit, push or publication occurred.

证据：`.htyf-migration/evidence/rule-retirement129-data.json`、`rule-retirement129-source-contract.json`、`rule-retirement129-source-audit.json`、`rule-retirement129-worklet-check.json`、`native-ui129.json`、`frozen-build-1.1.129.json`、`final-check129.json`。参考执行见 `test-support/source-navigation-retirement/`；后续差异见 `rule-retirement129-next-overlay-audit.json`。



## 任务所有者与加载卡片 1.1.130 / Task owner and loading Card

本地 **1.1.130** 已通过双平台严格构建、TypeScript、ESLint 及 **160 套件／1076 项测试**。按 Flutter 原始任务代码接通一个所有者持有一个可替换任务：用户取消等待清理后回调，替换或销毁抑制旧任务后续动作，迟到异常被消费，选择结果 false 与取消区分。历史每张卡片独立持有请求；移除卡片取消自己的加载与请求。播放源获取列表接入同一根弹层任务；正常完成先关闭加载再跳转，失败在线源保持原版提示。

加载卡片对齐原版 margin 4、padding 24、圆角 12、阴影高度 8、48 加载指示器及 16 间距；16 号文字继承 bodyMedium 的 1.43 行高，卡片整体与遮罩分别淡入淡出，移动端遮罩不可点击仍允许返回取消。新增 **13 组实际原 Dart 控制器／任务／句柄执行**和 **23 项回归**。上下文、通知器、渲染、字体度量、网络、时序等边界明确使用适配／替身，没有运行真实 Flutter 组件树或原生逐帧对比；全部既有 Dart、字形、历史和 16 组导航库参考证据保留。

**独立模拟器已实际运行 1.1.130，历史 11 条记录保留；整体 UI／交互 1:1 尚未完成。** 本轮已保存宿主版本菜单和历史页证据。加载卡片真实几何／文字／系统返回／取消／进入退出帧、其他任务调用（评论、验证码、深链、更新、收藏）、通用弹层、主题／焦点／读屏、完整墨水、真实键盘／IME／选区、其他页面、播放器、爬虫与完整传输／服务、Android、N1–N9 和分发继续。Flutter 源 658 文件、依赖和原生工程未改。远端仍 1.0.28，三个二维码按 130 核对；未提交、推送或发布。

Local **1.1.130** passed strict iOS/Android builds, TypeScript, ESLint and **160 suites / 1076 tests**. The original Flutter task contract now owns one replaceable task per owner: user cancellation waits cleanup before notification, replacement/disposal suppresses obsolete effects, late errors are consumed, and false remains a choice result. Each history card owns its request/loading lifetime. Playlist loading uses the same root task route; success dismisses before Player navigation, while failed online lookups keep the Source unavailable message.

The loading Card uses Source margin4, padding24, radius12, elevation8, a48indicator and16gap. Size16text inherits bodyMedium height1.43. The whole card and barrier fade independently; mobile non-dismissible masks still allow Back cancellation. **Thirteen actual unchanged Dart controller/task/handle scenarios** and **23 new regressions** cover the slice. Context/notifier/render/font/network/timing boundaries have explicit adapters or doubles; no actual Flutter widget tree or native frame comparison is claimed. All inherited Dart, glyph, history and16installed-navigation reference cases remain verified.

**The independent simulator now actually runs1.1.130 with eleven retained history records; whole-app UI/interaction1:1 remains incomplete.** Host runtime-menu and history captures are saved. Actual loading geometry/text/systemBack/cancellation/entry/reverse frames, other task callers (comments/captcha/deep-links/update/collect), generic overlays, theme/focus/semantics, full ink and real keyboard/IME/selection, other pages, player, crawler/full transport/services, Android, N1–N9 and distribution remain open. The658Flutter files, dependencies and native source are unchanged. Remote remains1.0.28, threeQRs match130, and no commit/push/publication occurred.

证据：`.htyf-migration/evidence/task130-data.json`、`task130-source-contract.json`、`task130-source-audit.json`、`task130-call-sites.json`、`task130-worklet-check.json`、`native-ui130.json`、`frozen-build-1.1.130.json`、`final-check130.json`；原 Dart 参考见 `test-support/source-dialog-task/`。



## 追番同步根弹层 1.1.131 / Collect sync root dialog

本地 **1.1.131** 已通过双平台严格构建、TypeScript、ESLint 及 **162 套件／1087 项测试**。追番同步接入原版任务所有者：计划和优先级在打开时固定；覆盖页面保留弹窗，所有者销毁取消，迟到结果不导航；返回设置时先完成弹窗结果再 push 对应设置页。同步中拦截返回、遮罩和重复开始；被移除但尚在退出动画中的路由立即停止后续步骤和进度更新，仍 active 的覆盖路由继续。原有失败后保留成果、双前置成功才回传及重试流程保留。

弹窗按原版 392 内容宽／440 最大宽、24 外边距、28 圆角、64 图标、600 字重标题和独立动作栏间距计算；设置行使用真实段落基线、14 号标题和 24 图标，动作按钮使用 20 图标、24×12 内边距、48 最小高度和 28→16 按压形状。图标切换保留退出子树及各实例创建时的 200 毫秒／零时长。新增 **288 组实际原 Flutter Dart ListTile／TitleAlignment 布局参考**及 **11 项回归**，保留全部既有参考。段落、渲染、路由、动画时序等仍有明确适配／替身，不能扩大为 Flutter 组件树或原生逐帧等价。

**整体 UI／交互 1:1 尚未完成。** 已在独立设备保存原版 Flutter“开启收藏同步”参考截图（工具原始 JPEG）；131 已构建但尚未加载或完成目标截图与布局比对，最后确认的 HTYF 运行版本为 **130**，历史 11 条保留。工具再次跨窗口，下一次操作返回其他设备的未确认删除提示；已停止应用内操作，未执行删除确认。实际同步运行／失败／重试／成功、系统返回与并发销毁、进出帧、主题／焦点／读屏／完整墨水／真实键盘／IME／选区、其他任务调用与页面、播放器、爬虫及完整传输／服务、Android、N1–N9 和分发继续。Flutter 源 658 文件、依赖和原生工程未改。远端仍 1.0.28，三个二维码按 131 核对；未提交、推送或发布。

Local **1.1.131** passed strict iOS/Android builds, TypeScript, ESLint and **162 suites / 1087 tests**. Collect sync now uses the original task owner: snapshot plan/priority on open, retain a covered dialog, cancel on owner disposal, suppress stale navigation, and complete the choice before pushing its settings route. Running blocks Back, mask dismissal and duplicate starts. Removed routes stop progress/follow-up steps immediately while retained exit subtrees still exist; active covered routes continue. Completed changes, upload-after-both-success and retry behavior are preserved.

The dialog uses Source392body/440maximum,24insets,28corners,64icon,600title and independent action padding. Setup rows consume actual paragraph baselines with14point titles and24icons; StateAction keeps20icons,24x12padding,48minimum and28to16pressed shape. Icon switching retains outgoing subtrees and each controller's creation-time200ms/zero duration. **288 new actual original Flutter Dart ListTile/TitleAlignment layout cases** and **11 new regressions** supplement all inherited evidence. Paragraph/render/route/timing boundaries use explicit adapters or doubles; full Flutter widget-tree or native-frame equivalence is not claimed.

**Whole-app UI/interaction1:1 remains incomplete.** The actual Flutter no-service collect-sync dialog was captured in the owned device as original CUA JPEG bytes. Candidate131is built but has not been loaded or captured for the declared target/layout comparison. Last confirmed HTYF runtime is **130**, with eleven retained histories. UI routing crossed windows again and a subsequent operation returned another device's unconfirmed deletion prompt; app-content inputs stopped and no deletion confirmation was issued. Actual sync running/failure/retry/success, systemBack/disposal races and transition frames, theme/focus/semantics/full ink/real keyboard/IME/selection, other task callers/pages, player, crawler/full transport/services, Android, N1–N9 and distribution remain open. The658Flutter files, dependencies and native source are unchanged. Remote remains1.0.28, threeQRs match131, and no commit/push/publication occurred.

证据：`.htyf-migration/evidence/collect131-data.json`、`collect131-source-contract.json`、`collect131-source-audit.json`、`collect131-call-sites.json`、`collect131-worklet-check.json`、`native-ui131.json`、`collect131-native-comparison-plan.json`、`frozen-build-1.1.131.json`、`final-check131.json`；参考执行见 `test-support/source-collect-listtile/`，原版截图见 `.htyf-migration/evidence/simulator/flutter-collect-sync131.jpg`。



## API 请求与响应 1.1.132 / API request and response

本地 **1.1.132** 已通过严格 iOS／Android 构建、TypeScript、ESLint 和 **163 套件／1184 项测试**。本轮对齐 API 查询与表单编码、重复键／空值／嵌套集合、大小写请求头覆盖、显式 Content-Type 优先级、int64／double 无损响应与 JSONPath 数字比较、诊断片段及剧集查询参数。请求或响应体读取被取消后，即使底层忽略取消信号，迟到结果也不会继续发布。

新增 **96 组实际原始 Dart／Dio 参考**（60 请求、34 响应／路径、2 取消）和 **97 项目标回归**。另通过临时环回服务执行 **20 次真实 HTTP 请求**，原始 Dart／Dio IO 与目标生产 API／Node fetch 各 10 次，对照 URI、UTF8 正文、所选有效请求头和数值响应。参考直接运行未改动的原始策略、模型、默认执行器与 PluginSiteClient；工厂、随机默认头、Cookie 存储和错误映射边界明确。结果不代表手机网络栈或完整爬虫验收。

**全 UI／交互 1:1 和完整迁移仍未完成。** 132 未原生加载；最后确认实际 HTYF 运行版本为 **130**，历史 11 条保留。131 的 Flutter 追番同步弹窗参考截图保留，目标截图／布局与逐帧比对尚未完成。因上一轮工具跨到其他模拟器，本轮没有发出应用内操作。原版分离的 12 秒连接／接收超时与目标现有 15 秒总超时、NetworkErrorMapper 的错误类型／状态／文案、显式空 Content-Type、复杂 URI／MIME、完整 CookieJar、真实规则／验证码／手机传输仍有差异或待验证。其他页面、弹层任务、评论／深链／更新、播放器、Android、N1–N9 和分发继续。Flutter 源 658 文件及原生工程未改；远端仍 1.0.28，三个二维码按 132 解码核对；未提交、推送或发布。

Local **1.1.132** passed strict iOS/Android builds, TypeScript, ESLint and **163 suites / 1184 tests**. This slice aligns API query/form serialization, repeated/null/nested values, case-insensitive header overrides, explicit Content-Type precedence, lossless int64/double responses and numeric JSONPath comparisons, trace fragments and episode query parameters. Cancellation during request or body reading suppresses late publication even when the underlying operation ignores its signal.

**96 new actual original Dart/Dio cases** (60 request, 34 response/path, 2 cancellation) and **97 new target regressions** passed. An ephemeral loopback service also compared **20 real HTTP requests**, ten each from original Dart/Dio IO and the production target API with Node fetch, covering URI, UTF8 payload, selected effective headers and numeric responses. Unchanged original strategy/models/default executor/PluginSiteClient execute directly; factory/random-default-header/cookie-store/error-mapper boundaries are explicit. This does not establish mobile networking or full crawler acceptance.

**Whole-app UI/interaction 1:1 and migration remain incomplete.** Candidate 132 has not been loaded natively; the last confirmed HTYF runtime is **130**, with eleven histories retained. The historical 131 Flutter collect-sync dialog capture is preserved; its target geometry and native-frame comparison remain pending. No app-content inputs were issued this round after prior cross-device UI routing. Separate Source 12-second connect/receive timeouts versus the existing target 15-second total timer, NetworkErrorMapper types/status/messages, explicit null Content-Type, exotic URI/MIME, full CookieJar, legitimate rules/captcha/mobile transport remain different or unverified. Other pages/dialog tasks/comments/deep links/updater/player, Android, N1–N9 and distribution remain active. The 658 Flutter source files and native projects are unchanged; remote remains 1.0.28 and three QRs match 132. No commit, push or publication occurred.

证据 / Evidence: `.htyf-migration/evidence/api132-data.json`, `api132-source-contract.json`, `api132-source-audit.json`, `api132-local-http.json`, `native-ui132.json`, `frozen-build-1.1.132.json`, `final-check132.json`; 可复现实际 Dart 参考 / reproducible Dart references: `test-support/source-api132/README.md`.



## 分集讨论 1.1.133 / Episode discussion

本地 **1.1.133** 已通过严格 iOS／Android 构建、TypeScript、ESLint 和 **166 套件／1206 项测试**。播放器分集讨论已接入原版独立任务：切换讨论不会切换视频；列表加载可返回取消，页面覆盖保留任务，所有者销毁或播放选择变化会抑制迟到结果。分集列表按原版跨类型分页，讨论按列表位置取数，不再以显示集号搜索前 100 个普通剧集。

界面补齐原版元数据标题／预留副标题、分集类型、分集选择器、讨论数量／排序／刷新、空态／错误、刷新失败保留内容和回复展开身份。选择器使用 20×24 外边距、480×600 最大尺寸、28 圆角及真实段落基线；错误重试保留 StateAction 的 24×12 内边距、20 图标和 28→16 按压形状。新增 **162 组实际原 Flutter Dart 布局参考**和 **22 项回归**，覆盖旧请求、取消、覆盖／销毁、开发模式重挂载与保留状态。明确使用渲染／文字／网络／动画适配边界，尚不能视为 Flutter 组件树或原生逐帧等价；此前 132 的 96 组 API 参考及 20 次环回 HTTP 证据保留。

**全 UI／交互 1:1 和完整迁移仍未完成。** 133 未原生加载，最后实际确认 HTYF **130** 及历史 11 条；本轮没有操作模拟器界面。分集讨论的真实 Bangumi 服务、播放／离线集身份、滚动／手势／过渡帧、字体／焦点／提示／读屏／键盘／墨水及主题仍待比对，131 追番同步目标画面也未验收。其他页面、验证码／深链／更新任务、播放器、爬虫／完整传输、Android、N1–N9 和分发继续。Flutter 源 658 文件及原生工程未改；远端仍 1.0.28，三个二维码按 133 解码核对；未提交、推送或发布。

Local **1.1.133** passed strict iOS/Android builds, TypeScript, ESLint and **166 suites / 1206 tests**. Player discussion now uses the original independent task workflow: selecting a discussion does not switch video; Back cancels list loading, coverage retains the task, and owner disposal or playback selection changes suppress stale results. The episode list paginates all types and resolves discussions by ordinal position, replacing a displayed-sort search within the first hundred normal episodes.

The view adds Source metadata/title/reserved subtitle/type, episode picker, discussion count/order/refresh, empty/error states, retained failed-refresh content and reply identity. Picker geometry uses 20×24 insets, a 480×600 maximum, 28-point corners and measured paragraph baselines; error retry preserves StateAction 24×12 padding, a 20-point icon and a 28→16 pressed shape. **162 new actual original Flutter Dart layout cases** and **22 new regressions** cover stale work, cancellation, coverage/disposal, development remount and retained state. Renderer/text/network/animation boundaries are explicit; Flutter widget-tree or native-frame equivalence is not established. Prior 132 evidence of 96 actual API cases and 20 loopback HTTP requests is preserved.

**Whole-app UI/interaction 1:1 and migration remain incomplete.** Candidate 133 has not been loaded natively; the last confirmed HTYF runtime is **130**, with eleven histories. No simulator app-content inputs were issued this round. Real Bangumi service, playback/offline identity, scrolling/gestures/transition frames, glyphs/focus/tooltips/semantics/keyboard/ink/theme need comparison; the 131 collect target capture is also unaccepted. Other pages/captcha/deep-link/updater tasks, player, crawler/full transport, Android, N1–N9 and distribution remain active. The 658 Flutter source files and native projects are unchanged; remote remains 1.0.28 and three QRs match 133. No commit, push or publication occurred.

证据 / Evidence: `.htyf-migration/evidence/episode133-data.json`, `episode133-source-contract.json`, `episode133-source-audit.json`, `episode133-call-sites.json`, `episode133-worklet-check.json`, `episode133-native-comparison-plan.json`, `native-ui133.json`, `frozen-build-1.1.133.json`, `final-check133.json`; Dart reproduction: `test-support/source-episode-listtile/README.md`.



<a id="n10"></a>
## N10

验证码原生 Cookie 与隔离 profile / Native captcha cookies and isolated profiles

本地 **1.1.134** 已通过严格 iOS／Android 构建、TypeScript、ESLint 和 **173 套件／1263 项测试**。来源页验证码改为原版根任务：图片输入／自动验证／完成弹窗、后台 WebView 和源码脚本；提交后 8 秒超时在开始收尾时停止，图片加载保留 15 秒超时。成功与取消共享一次 Cookie／卸载收尾，取消同步认领结果，页面销毁或替换不会再发布迟到成功。

验证后能解析的 HTML 直接显示并去重、提示“验证成功”；否则先显示原版 3 秒完成弹窗，再检索。弹窗使用 420 最大宽／372 内容、28 圆角、来源标签和左标题、16 动作栏间距、128 图片容器／88 图片／40 或 72 进度图形；输入框保持常浮动标签、不填充背景和 12 圆角。新增 **28 组实际原 Dart 参考**（20 脚本、8 服务收尾／取消）及 **57 项回归**。原服务／移动控制器／单次收尾执行未改动，原生／Cookie／存储等边界明确；Node VM、渲染和宿主参数检查不能替代真实浏览器／原生验收。

**完整 UI／交互 1:1 和迁移仍未完成。** 新增 N10：现有 SDK／WebView 没有导出完整、按 WebView／规则隔离的 Cookie 读取／清理接口；当前桥接只读取同源 JS 可见 Cookie，无法等价导出 HttpOnly。iOS 使用独立临时存储；Android 不启用会清除全局 Cookie 的 incognito。完整 CookieJar／UA／会话、有效性跟踪和旧整页路由清理仍是 JS 工作。134 尚未原生加载；最后确认实际 HTYF **130**、历史 11 条。本轮没有界面操作；真实站点／脚本／Cookie、验证码及其他页面／任务／播放器／爬虫／服务、Android、N1–N10 和分发继续。Flutter 源 658 文件及原生工程未改，远端仍 1.0.28，三个二维码按 134 解码核对；未提交、推送或发布。

Local **1.1.134** passed strict iOS/Android builds, TypeScript, ESLint and **173 suites / 1263 tests**. Source verification now uses the original root task with image/automated/completion dialogs, a headless WebView and original mobile scripts. The eight-second post-submit timeout stops when finalization starts; image loading retains its fifteen-second timeout. Success/cancellation share cookie/unload finalization, cancellation claims the outcome synchronously, and disposal/replacement suppress stale success.

Parseable harvested HTML displays immediately with grouped URL deduplication and Source success text; otherwise the three-second completion dialog precedes retry. Geometry uses a 420-point maximum/372-point content width, 28-point corners, provider row/left title, 16-point action padding, 128-point image container/88-point image/40 or 72-point loading indicator, and always-floating unfilled input with 12-point corners input. **28 new actual original Dart cases** (20 scripts, eight service finalization/cancellation cases) and **57 new regressions** passed. Unchanged original service/mobile controller/single-flight execute with explicit native/cookie/storage boundaries. Node VM, renderer and host-prop checks do not establish native/browser acceptance.

**Whole-app UI/interaction 1:1 and migration remain incomplete.** New N10 records missing complete, WebView/rule-scoped native cookie read/clear APIs. The reduced bridge reads same-origin JS-visible cookies and cannot export HttpOnly equivalently. iOS uses a private store; Android incognito, which clears global cookies, is unused. Full CookieJar/UA/session semantics, validity tracking and legacy full-page route cleanup remain JS work. Candidate 134 has not been loaded natively; last confirmed HTYF runtime is **130**, with eleven histories. No app-content inputs were issued this round. Live providers/scripts/cookies, verification and other pages/tasks/player/crawler/services, Android, N1–N10 and distribution remain active. The 658 Flutter files and native projects are unchanged; remote remains 1.0.28 and three QRs match 134. No commit, push or publication occurred.

证据 / Evidence: `.htyf-migration/evidence/captcha134-data.json`, `captcha134-source-contract.json`, `captcha134-source-audit.json`, `captcha134-call-sites.json`, `captcha134-worklet-check.json`, `captcha134-native-capability.json`, `captcha134-native-comparison-plan.json`, `native-ui134.json`, `frozen-build-1.1.134.json`, `final-check134.json`; Dart reproduction: `test-support/source-captcha/README.md`.

原版移动控制器调用平台 CookieManager，按原页面 URI 读取 Cookie 并清理；已核对 SDK 0.2.25、WebView 14.0.1 导出类型及 iOS／Android 实现。`sharedCookiesEnabled` 可同步全局 HTTP 存储，但不能导出每个规则／profile 的完整 Cookie 或只清理该 profile。DOM 无法读取 HttpOnly，这属于 [RFC 6265 的非 HTTP API 限制](https://httpwg.org/specs/rfc6265.html#rfc.section.4.1.2.6)。没有新增原生包或修改原生工程，也未清理宿主全局 Cookie。当前仅支持已真实发出通过事件、能直接收割 HTML 或使用 JS 可见 Cookie 的流程；HttpOnly／跨源原 URI／重复验证 profile 不保证等价，不能据此宣布完整爬虫完成。

Source mobile code reads/clears native cookies. Installed SDK/WebView exports and both native implementations were inspected. Shared-cookie synchronization uses global HTTP storage and does not provide complete rule/profile export or scoped cleanup. HttpOnly is excluded from non-HTTP APIs by [RFC 6265](https://httpwg.org/specs/rfc6265.html#rfc.section.4.1.2.6). No native package/source or host-global cookie changes were made. The reduced path requires an actual verified event and supports harvested HTML/JS-visible cookies; HttpOnly, cross-origin original-URI and repeated-verification profile equivalence remain unproven.

所需人工宿主接入：为当前小程序／规则的 WebView 提供受作用域约束的 profile ID、完整 Cookie 导出和只清理该 profile 的能力；保留原 URI、UA 与取消收尾次序。JS 侧另行完成 CookieJar／UA／会话及有效性跟踪。验收必须包含同源 JS Cookie、HttpOnly、跳转、两规则隔离、取消与成功并发、重试／重启、Android／iOS，并确认其他小程序 Cookie 不变。

Required host integration: app/rule-scoped WebView profile identifiers, complete cookie export and profile-only cleanup, preserving original URI/UA/cancellation order. CookieJar/UA/session/validity remain separate JS work. Acceptance covers JS-visible/HttpOnly cookies, redirects, two-rule isolation, cancel/success races, retry/restart and both platforms, without changing other mini-app cookies.

后台页面使用完整视口并裁剪在不可交互的小容器内，默认屏幕尺寸依据 [InAppWebView 官方说明](https://inappwebview.dev/docs/webview/headless-in-app-webview/)；真实原生视口／脚本注入时机仍未验收。The clipped headless host keeps a full viewport, following the [official default-size contract](https://inappwebview.dev/docs/webview/headless-in-app-webview/); native viewport/injection timing is not accepted.


## 验证码会话 1.1.135 / Verification session

本地 **1.1.135** 已通过严格 iOS／Android 构建、TypeScript、ESLint 和 **174 套件／1305 项测试**。本轮修正验证码后的会话行为：Cookie／UA 只在本次应用会话中保留，不再读写旧持久化键；每条规则独立保存，按原版 domain 与根路径匹配子域，跨协议／端口可复用，保留覆盖和多域同名 Cookie 的原始次序。Dart 的名称／值校验、引号、Unicode trim 和空值处理也已对齐参考。

UA 按整条规则保存最后一次非空值，在检查 Cookie／URI 前记录；仅当请求有匹配 Cookie 时使用。XPath 搜索／POST 和 API 按此规则发送，验证 UA 覆盖 API 显式 UA。XPath 章节按原版 `includeCookies=false`，不附带验证 Cookie 或播放专用 UA。新增 **34 组未改动原 Dart 管理器场景／58 个快照**，依赖及档案哈希与源锁文件一致（`cookie_jar 4.0.9`）；**42 项新增回归**通过。只有日志被替换，CookieJar／URI／Cookie 均为实际 Dart 实现；JS 请求、进程模块和存储检查仍有明确测试边界。

**完整 UI／交互 1:1 和迁移仍未完成。** N10 的完整原生 Cookie 导出与隔离 profile／清理能力仍缺失。特殊 Dart／WHATWG URI 与 RN URL 行为、有效性跟踪、旧整页验证码路由／邮箱清理、所有尚未验收的 UI／任务／播放器／爬虫／服务、真实规则及 Android 继续。135 尚未原生加载；最后确认实际 HTYF **130**、历史 11 条。本轮未操作应用界面。658 个 Flutter 源文件及原生工程未改，远端仍 1.0.28，三个二维码按 135 解码核对；未提交、推送或发布。

Local **1.1.135** passed strict iOS/Android builds, TypeScript, ESLint and **174 suites / 1305 tests**. Verification cookies and UA now remain in the current app session without reading/writing old persisted keys. Independent per-rule jars follow the original domain/root-path, scheme/port, insertion/overwrite ordering and duplicate names across domains. Pair validation, quotes, Unicode trim and empty values match the exercised Dart reference.

The most recent nonempty UA belongs to the whole rule and is saved before cookie/URI validation. XPath GET/POST and API requests apply it only with a matched cookie header; it overrides explicit API UA. XPath chapters preserve Source `includeCookies=false` and omit verification cookies/playback-only UA. **34 unchanged original Dart manager scenarios / 58 snapshots** run with Source-locked dependencies/archive hashes including `cookie_jar 4.0.9`; **42 new regressions** passed. Only logging is replaced in Dart. JS request/module/storage tests retain explicit adapter boundaries.

**Whole-app UI/interaction 1:1 and migration remain incomplete.** N10 native full cookie/profile acquisition and scoped cleanup remain unavailable. Exotic Dart/WHATWG URI and RN URL behavior, validity tracking, legacy captcha route/mailbox cleanup, pending UI/tasks/player/crawler/services, live providers and Android remain active. Candidate 135 is not natively loaded; last confirmed runtime is **130**, with eleven histories. No app-content inputs this round. The 658 Flutter files and native projects are unchanged; remote remains 1.0.28, three QRs match 135, and no commit, push or publication occurred.

证据 / Evidence: `.htyf-migration/evidence/cookie135-data.json`, `cookie135-source-contract.json`, `cookie135-source-audit.json`, `native-ui135.json`, `frozen-build-1.1.135.json`, `final-check135.json`; actual Dart reproduction: `test-support/source-cookie135/README.md`.

该检查点修正 N10 段落中列出的 JS 会话／CookieJar／UA 工作；该段落的 134 描述保留为历史记录。N10 宿主能力缺口及其全部原生验收要求继续。This checkpoint supersedes the N10 section’s historical134JS cookie/session/UA status; host capabilities and all native acceptance remain open. [Pinned dependency documentation](https://pub.dev/packages/cookie_jar/versions/4.0.9) distinguishes in-memory DefaultCookieJar from persistent storage; recorded source/package hashes establish the exercised implementation.


## 来源检索 1.1.136 / Source search and validity

本地 **1.1.136** 已通过严格 iOS／Android 构建、TypeScript、ESLint 和 **176 套件／1334 项测试**。规则管理页已接通本次会话的“搜索通过”：正常非空检索和成功收割记录精确规则名，后续失败／删除再安装不抹去已有标记，重启后从空状态开始。标签保留版本／可更新／搜索通过顺序及原版三组色板，使用 Material titleMedium／bodySmall／labelSmall，副标题仅显示 URI host。

来源检索改为每规则写回归属和共享销毁取消：替换查询不提前中止旧请求，过期成功／失败不再写回或记录错误；收割结果不废弃当前查询，后续有效结果按原版顺序合并／去重。初始关键词保留原值，手动检索使用 Source trim；收割使用当前已安装规则，浏览器关键词使用 Dart 编码。空成功／异常归属与日志级别也按原版处理。经路由／调用者／持久化静态审计后，移除无人调用的整页验证码 WebView、路由类型、全局单槽 HTML 邮箱和引擎消费路径；实际验证码仍由当前来源的根任务持有。

新增 **21 组未改动原 Dart 服务／有效性／Session／DTO 场景，共 66 个快照**，以及 **29 项回归**（23 服务参考／归属／会话、5 管理页与实际 RuleCard 渲染、1 当前规则切换）。插件／解析器、MobX 容器、异常／取消和日志有明确适配边界，渲染测试没有执行真实字体／原生交互。**完整 UI／交互 1:1 及迁移仍未完成。** 所有未验收页面、根任务／路由／播放器／爬虫／服务、真实站点、Android 和 N1–N10 继续；N10 原生 Cookie／隔离 profile 能力仍有缺口。136 未原生加载，最后实际确认 HTYF **130**、历史 11 条。本轮无应用界面输入；658 个 Flutter 源文件和原生工程未改，三个二维码与 136 一致，远端仍 1.0.28；未提交、推送或发布。

Local **1.1.136** passed strict iOS/Android builds, TypeScript, ESLint and **176 suites / 1334 tests**. The actual manager now displays session-scoped, exact-name search validity from successful source queries/harvests. Failure/removal/reinstallation keeps earlier success; a new app session starts empty. Version/update/search-pass tags retain Source order, per-kind colors and Material text roles; subtitles show URI host without port.

Source queries now use per-rule write ownership and shared lifetime cancellation. Replacement does not abort older transport; stale success/error/log output is suppressed. A harvest keeps the current query owner so later active results merge/deduplicate in Source order. Initial keywords remain raw; manual queries use Source trim; harvested parsing uses the current installed rule and browser queries use Dart encoding. Empty success, error attribution/messages/levels follow Source. After a static caller/linking/persistence audit, the unused full-page captcha route/WebView, global one-slot HTML mailbox and implicit engine consumption are removed. Verification remains owned by the live root source task.

**21 unchanged original Dart service/validity/session/DTO cases / 66 snapshots** and **29 new regressions** passed. Plugin/parser, observable containers, typed exception/cancel and logger boundaries are explicit. Renderer checks do not prove native text, layout or interaction. **Whole-app UI/interaction 1:1 and migration remain incomplete.** Native pages/tasks/routes/player/crawler/services, live providers, Android and N1–N10 remain active, including N10 full native cookie/profile acquisition. Candidate 136 is not natively loaded; last confirmed runtime/history is **130 / eleven records**. No app-content inputs this round; 658 Flutter files/native projects are unchanged, three QRs match 136, remote remains 1.0.28, and no commit/push/publication occurred.

证据 / Evidence: `.htyf-migration/evidence/source-search136-data.json`, `source-search136-source-contract.json`, `source-search136-source-audit.json`, `source-search136-route-audit.json`, `source-search136-call-sites.json`, `native-ui136.json`, `frozen-build-1.1.136.json`, `final-check136.json`; actual Dart reproduction: `test-support/source-search136/README.md`.

此检查点完成先前列出的 JS 有效性跟踪与旧验证码路由／邮箱清理。旧段落保留为历史证据；原生 Cookie/profile、UI/交互和全量请求传输仍未验收。This supersedes earlier pending JS validity/legacy captcha route/mailbox notes, while all original native/visual/transport acceptance stays open. 规则卡选中形状/220ms动效、焦点分离/拖动/语义及各种宽度字号仍需完整原生对照；本次标签和样式角色接通不能证明整张卡1:1。


## 站点请求 1.1.137 / Site requests

本地 **1.1.137** 已通过严格 iOS／Android 构建、TypeScript、ESLint 和 **177 套件／1366 项测试**。XPath 站点请求现在使用原版 `baseUrl + '/'` Referer，排除播放专用 Referer；POST 按实际 Dart 保留 URL 查询串／片段，同时发送最后值表单并保持键的初始顺序。关键词和表单使用原版转义，孤立 UTF16 代理项按 Dart UTF8 替换为 U+FFFD。站点默认 Connection 已补齐，未改变播放请求默认值。

API／XPath 共用单次文本请求，不再在网络失败后更换验证指纹重试；HTTP 失败保留正文、状态和头，错误文本按实际原版枚举输出。fetch 和正文读取都能在原生忽略 AbortSignal 时结束取消，迟到结果不会继续发布。原生 Dio 错误对象／堆栈并未伪造，当前错误原始记录明确属于 fetch 适配层；原版分开的 12 秒连接／接收时钟与现有 15 秒总预算仍有差异。

新增 **32 项回归**。保存 **683 组实际 Dart 参考**（667 URI／XPath VM，16 原执行器／客户端／mapper／Dio），其中生产直接比较 **16 请求／错误 + 12 关键词**，不是 683 组全部移植通过。调查的直接编译候选仅 643／667 一致：24 组极大端口整数差异和 Uint8Array 原型写入尚未解决，**没有接入生产**。完整 URI 仍为 JS 待办。**完整 UI／交互 1:1、爬虫及迁移仍未完成**；原生 UI／传输／超时／真实规则、全部原始页面任务播放器服务、Android、N1–N10 和分发继续。137 未原生加载，最后实际 HTYF **130**、历史 11 条。本轮无应用界面输入；658 个 Flutter 源文件及原生工程未改，三二维码与 137 一致，远端仍 1.0.28；未提交、推送或发布。

Local **1.1.137** passed strict iOS/Android builds, TypeScript, ESLint and **177 suites / 1366 tests**. XPath now uses Source `baseUrl + '/'` Referer, excluding playback-only Referer. Original Dart POST retains its URL query/fragment while sending the last-value form map in first-key order. Keyword/form escaping includes Dart UTF8 replacement of lone UTF16 surrogates. Site Connection defaults are present without changing playback headers.

API/XPath share single-attempt text transport with no verification-UA substitution/retry. HTTP failure body/status/headers and actual Source enum-qualified error text are preserved. Fetch/body cancellation races native operations that ignore AbortSignal and suppresses late publication. Raw errors are explicitly fetch adapter records, not fabricated native Dio objects/stacks. Source separate twelve-second connection/receive timing still differs from the existing fifteen-second total budget.

**32 new regressions** passed. **683 actual Dart reference cases** are retained (667 URI/XPath VM, sixteen original executor/client/mapper/Dio); production directly compares **sixteen wire/error and twelve keyword cases**, not all 683. The compiled candidate matches 643/667 but has 24 extreme-port integer divergences and an intrinsic Uint8Array prototype mutation; **it is not integrated**. Full URI remains JS work. **Whole-app UI/interaction 1:1, crawler and migration remain incomplete.** All original pages/tasks/player/services, native UI/transport/timeouts/live providers, Android, N1–N10 and distribution stay active.137 is not natively loaded; last confirmed runtime/history is **130 / eleven records**. No app-content input; 658 Flutter files/native projects are unchanged, three QRs match137, remote remains1.0.28 and no commit/push/publication occurred.

证据 / Evidence: `.htyf-migration/evidence/http137-data.json`, `http137-source-contract.json`, `http137-source-audit.json`, `xpath137-compiled-probe.json`, `native-ui137.json`, `frozen-build-1.1.137.json`, `final-check137.json`; actual Dart reproduction: `test-support/source-xpath137/README.md`.

直接 Dart 编译调查依据 [官方 JS interop 文档](https://dart.dev/interop/js-interop/usage)，但实测反例阻止接入。The [official JS interop mechanism](https://dart.dev/interop/js-interop/usage) was investigated; retained VM/prototype counterproof prevents shipping the candidate. 这些 URI／整数／原型问题属于 JS 工作，不列为宿主阻塞。原生定时、连接状态、TLS／代理／重定向／字符集／头处理、N10 和全部 UI 验收保持开放。


## 规则卡片动画 1.1.138 / RuleCard decoration motion

本地 **1.1.138** 已通过严格 iOS／Android 构建、TypeScript、ESLint 和 **179 套件／1397 项测试**。本轮补齐规则管理与规则仓库的卡片装饰动画：外框使用原版 220ms 强调曲线，图标底座使用 220ms 线性曲线；选择、取消、安装和主题变化可从当前浮点颜色／圆角继续过渡。内层 Material 裁切与图标即时变化，保留点击／长按，支持减少动画设置、透明弹窗下继续计时、后台页面暂停恢复及卸载保护。

新增 **31 项回归**，其中 **20 组／136 快照**运行从原版 Kernel 提取的实际 Flutter 框架方法，覆盖中断、反转、相同目标、零时长、仅时长变化、秒运算顺序及结束边界。Widget、Tween 颜色／圆角、控制器生命周期和时钟是明确适配边界；没有将它们冒充实际 Color／BoxDecoration／原生渲染验收。**完整 UI／交互 1:1、爬虫及迁移仍未完成**。原生帧、文字几何、ink／focus／语义、宽窄与大字号、全部原功能、URI、网络分阶段时钟、Android、N1–N10 和分发继续。只读界面重连仍选到其他项目，未发出应用界面输入；138 未原生加载，最后实际 HTYF **130**、历史 11 条。658 个 Flutter 源文件和原生工程未改，三二维码与 138 一致，远端仍 1.0.28；未提交、推送或发布。

Local **1.1.138** passed strict iOS/Android builds, TypeScript, ESLint and **179 suites / 1397 tests**. Rule management/catalog decoration now has the Source 220ms emphasized outer curve and independent 220ms linear badge curve. Selection, installation and theme retargets preserve current unrounded channels/radius. Inner Material clip/icon update immediately; tap/long-press, reduced animation, transparent-popup ticking, inactive-page muting/resume and disposal guards remain connected.

**31 new regressions** include **twenty cases / 136 snapshots** executing actual unchanged Flutter framework methods extracted from the Source Kernel. Widget, tween color/radius, controller lifecycle and scheduling are explicit adapters, not actual Color/BoxDecoration/native rendering executions. **Whole-app UI/interaction 1:1, crawler and migration remain incomplete.** Native frames/text/geometry/ink/focus/semantics, narrow/wide/large-font states, all original features, URI, staged network timers, Android, N1–N10 and distribution remain active. Read-only CUA reconnection still selected another project, so no app-content inputs were issued.138 is not natively loaded; last confirmed runtime/history is **130 / eleven records**.658 Flutter files/native projects are unchanged, three QRs match138, remote remains1.0.28; no commit/push/publication occurred.

证据 / Evidence: `.htyf-migration/evidence/rule-card138-data.json`, `rule-card138-source-contract.json`, `rule-card138-source-audit.json`, `rule-card138-worklet-check.json`, `native-ui138.json`, `frozen-build-1.1.138.json`, `final-check138.json`; reproduction and adapter boundaries: `test-support/source-rule-card138/README.md`.

颜色文档参考 [Flutter Color.lerp](https://api.flutter.dev/flutter/dart-ui/Color/lerp.html)，实际 dart:ui Color／色域／native RGBA／抗锯齿仍是适配与原生验收边界。框架方法运行证据只覆盖声明的方法；不能证明原生 UI／交互 1:1。


<a id="catalog-action139"></a>

## 规则仓库墨水交互 1.1.139 / Catalog action ink

本地 **1.1.139** 已通过严格 iOS／Android 构建、TypeScript、ESLint 和 **181 套件／1483 项测试**。规则仓库安装／更新按钮保留原来的安装流程、防重复请求和既有 20pt 主色形变加载指示器；补齐已安装图标颜色、108×48 最小尺寸、固定 16pt 横向内边距／6pt 间距、体育场形墨水裁切及卡片内层 26pt 裁切。移除整颗按钮 0.8 透明度反馈，接入独立按压／悬停／焦点高亮及 iOS InkRipple 的触点移动、扩散、确认和取消时序，支持尺寸变化、暂停恢复和销毁。

新增 **86 项回归**；**64 组实际原版／框架方法或构造器对照**包含 32 状态色、12 动作树和 20 波纹场景／185 快照。Widget、控制器生命周期、时钟、颜色及画布为明确适配边界，不能证明原生渲染或布局一致。138 后续清单曾把 `ActivityIndicator` 的别名误判为原生指示器，本轮已核对并纠正，无需替换现有形变指示器。**完整 UI／交互 1:1、爬虫及迁移仍未完成**：Android InkSparkle、文字／图标／阴影过渡和主题墨水顺序仍有 JS 工作；原生手势竞争、键盘／无障碍派发、全局焦点模式、真实几何／字体／帧／JSI／抗锯齿及所有原功能、URI、网络分阶段时钟、N1–N10 和分发继续。139 未原生加载，最后实际 HTYF **130**、历史 11 条；本轮无界面输入。658 个 Flutter 源文件和原生工程未改，三二维码与 139 一致；远端仍 1.0.28，未提交、推送或发布。

Local **1.1.139** passed strict iOS/Android builds, TypeScript, ESLint and **181 suites / 1483 tests**. Catalog install/update keeps original owner/action wiring, duplicate guards and the existing20pt primary morph loader. Installed colors,108×48 minimum, fixed16pt horizontal padding/6pt gap, stadium ink clipping and immediate26pt inner card clipping are connected. Whole-button0.8opacity feedback is replaced by separate pressed/hover/focus highlights and the iOS InkRipple geometry/confirm/cancel projection, live resizing, ticker and disposal behavior.

**86 new regressions** include **64 unchanged Source/framework method or constructor cases**:32 style states,12 action trees and20 ripple scenarios/185 snapshots. Widget/controller scheduling/color/canvas adapters are explicit; these are not actual layout/native renderer executions.138 incorrectly inferred a native spinner from its alias; inspection corrected that audit and preserved the existing morph loader. **Whole-app UI/interaction1:1, crawler and migration remain incomplete.** Android InkSparkle, text/icon/elevation/shadow transitions and theme ink ordering remain JS work. Native gesture arena/keyboard/assistive/global focus, actual text/geometry/frames/JSI/raster, every original feature, URI, staged network timers,N1–N10 and distribution remain active.139 is not natively loaded; last confirmed runtime/history is **130 / eleven records**. No app-content input;658 Flutter files/native projects unchanged,three QRs match139,remote remains1.0.28; no commit/push/publication occurred.

证据 / Evidence: `.htyf-migration/evidence/catalog-action139-data.json`, `catalog-action139-source-contract.json`, `catalog-action139-source-audit.json`, `catalog-action139-worklet-check.json`, `native-ui139.json`, `frozen-build-1.1.139.json`, `final-check139.json`; reproduction and boundaries: `test-support/source-catalog139/README.md`.

Android Sparkle shader、图标／默认文字样式 200ms 过渡、Material 高度／阴影动画与主题 ink 绘制次序是后续 JS 实现工作，不作为 Native 能力阻塞移交或标记完成。SVG 圆形裁切和时钟状态只是当前 iOS 波纹投影；必须继续实际原版／HTYF 手势与同帧比对。


<a id="ink-sparkle140"></a>

## 平台墨水与着色器 1.1.140 / Platform ink and shader

本地 **1.1.140** 已通过严格 iOS／Android 构建、TypeScript、ESLint 和 **184 套件／1515 项测试**。规则仓库墨水反馈现在按平台分流：Android 接入原版 InkSparkle 的 617ms 时序、28 个 uniform、闪光／底色独立权重、构造时捕获的颜色／中心／半径及实时分辨率；确认／取消保持原版 no-op，iOS 保留 InkRipple。共享着色器程序只异步编译一次，未就绪或失败时跳过绘制，不替换成另一种墨水效果；暂停恢复、尺寸变化和销毁已接入。

新增 **32 项回归**。**20 组／190 快照**运行实际未修改的原版／框架方法，另有实际 CanvasKit 编译／有限预乘像素测试及带明确原生边界的 Android 按钮交互测试。着色器从原包的 Metal 文本保留数学运算并转换为 SkSL；原版 Metal 在本机 GPU 离屏执行 27 组，与实际 CanvasKit 27 组比较。**18 组达到预先声明的 2/255 通道容差，9 组超差，涉及 25,216 像素；完整像素等价未通过。**原版显式 mod 与初版 builtin mod 的输出相同，未消除差异。所有原始缓冲、统计及通过／失败图均保留，没有放宽容差或删除反例。这是离屏计算，不是手机 App 的原生验收。

**完整 UI／交互 1:1、爬虫及迁移仍未完成。**9 组像素反例、顶点坐标／后端数值与实际 Android／RN 渲染链继续调查；原生 JSI／着色器首帧／手势／键盘／无障碍／全局焦点／真实几何字体裁切、文字图标与阴影过渡、主题墨水顺序及所有原功能、URI、网络分阶段时钟、N1–N10 和分发继续。140 未原生加载，最后实际 HTYF **130**、历史 11 条。本轮无模拟器界面输入；GPU 工具未读取屏幕或创建窗口。658 个 Flutter 源文件与原生工程未改，三二维码与 140 一致，远端仍 1.0.28；未提交、推送或发布。

Local **1.1.140** passed strict iOS/Android builds, TypeScript, ESLint and **184 suites / 1515 tests**. Catalog ink now selects Android InkSparkle617ms/28uniforms with separate sparkle/base alpha weights, captured color/center/radius and live resolution/noise size. Confirm/cancel retain Source inherited no-op; iOS keeps InkRipple. The shared shader cache compiles once asynchronously, skips unavailable programs without another ink substitute, and connects ticker/resize/disposal behavior.

**32 new regressions** include **twenty unchanged Source/framework-method cases /190 snapshots**, an actual CanvasKit compile/finite-premultiplied-render test and actual Android hook/action tests with an explicit native boundary. Original Metal math executes in27headless GPU cases and mechanically translated SkSL in27actual CanvasKit cases. **18meet the predeclared2/255channel tolerance;9fail, affecting25,216pixels. Full pixel equivalence is unproven.** Explicit original mod specialization produces the same output as builtin mod and does not resolve the counterexamples. Raw buffers, statistics and passing/failing images are retained; tolerance was not relaxed and failures were not dropped. Headless computation is not native mobile app acceptance.

**Whole-app UI/interaction1:1, crawler and migration remain incomplete.** Pixel counterexamples, vertex/backend arithmetic and actual Android/RN pipeline require investigation. Native JSI/cold shader/gesture/keyboard/assistive/global focus/real geometry/text/clipping, text/icon/shadow transitions, theme ink ordering and every original feature,URI,staged network clocks,N1–N10 and distribution stay active.140 is not natively loaded; last confirmed runtime/history remains **130 / eleven records**. No simulator app-content input,screen read or window creation;658 Flutter files/native projects unchanged,three QRs match140,remote remains1.0.28; no commit/push/publication.

证据 / Evidence: `.htyf-migration/evidence/ink-sparkle140-data.json`, `ink-sparkle140-source-contract.json`, `ink-sparkle140-render-plan.json`, `ink-sparkle140-render-result.json`, `ink-sparkle140-render-provenance.json`, `native-ui140.json`, `frozen-build-1.1.140.json`, `final-check140.json`; reproduction/boundaries: `test-support/source-ink-sparkle140/README.md`.

9组离屏像素反例并非已接受的最低平台适配，也不单列为宿主 Native 能力阻塞。保留原版数学并继续定位顶点坐标／后端差异，最终必须取得同平台、同种子、同构建模式与实际输入下的原版／HTYF证据。编译通过、参数一致、时序回归与宽松外观相似都不足以替代该验收。


<a id="button-foreground141"></a>

## 按钮颜色与背景过渡 1.1.141 / Button foreground and background

本地 **1.1.141** 已通过严格 iOS／Android 构建、TypeScript、ESLint 和 **186 套件／1554 项测试**。规则仓库按钮接入文字／图标独立的 200ms 线性颜色过渡、未取整中间色重定向、缩减动效 5%、路由暂停恢复及安装状态替换时的真实控制器销毁；elevation 数值使用原版曲线，背景保留原版延迟、中途 build 及严格完成后的重建行为。

新增 **39 项回归**，**22 组／139 快照**执行未修改的原版框架方法，周围的主题／颜色／控制器环境有明确适配边界。原字体与布局保留；白色字形 mask 再染色只通过 96/240 组绘制对照，已拒绝。生产代码改为在 UI 线程以当前浮点动画色创建段落，**240/240 组实际 CanvasKit 对照通过**；这只验证该段落构造与绘制方式，本地 Skia 原生 TextStyle/Color 接口转为 8 位 SkColor，CanvasKit 浮点结果不能证明原生浮点保真；此差异仍需排查，原生字体传递、JSI、性能和手机字形尚未验收。

**完整 UI／交互 1:1、爬虫及迁移仍未完成。**完整 ThemeData／文字样式插值、主题墨水顺序和 Material 实体阴影继续处理，elevation 数值并不等于阴影像素一致。140 的 27 组着色器原始基准仍有 9 组／25,216 像素超差；本轮精确重放 Metal 坐标已验证 12/12，但着色器重放仍有 9 组／25,086 像素超差，坐标偏差不能单独解释问题。全部反例和 2/255 容差保留。原生手势／焦点／键盘／无障碍／布局裁切、原页面与功能、URI、网络分阶段时钟、N1–N10 和分发均保持开放。141 未原生加载，最后实际 HTYF **130**、历史 11 条。658 个 Flutter 源文件与原生工程未改，三个二维码与 141 一致；远端仍 1.0.28，未提交、推送或发布。

Local **1.1.141** passed strict iOS/Android builds, TypeScript, ESLint and **186 suites /1554 tests**. Catalog buttons now own independent200ms linear text/icon color controllers, retarget unrounded values, scale new reduced-motion transitions to5%, honor route ticker visibility and destroy controllers on installed/button replacement. Elevation values follow the Source curve; background deferral preserves intervening-build and strict completion-rebuild behavior.

**39 new regressions** and **22 unchanged framework-method cases /139 snapshots** retain explicit theme/color/controller adapters. Original font/style/layout stay intact. The rejected white-glyph-mask recoloring matched only96/240raster cases. Production instead creates a paragraph with the current float animation color on the UI thread: **240/240actual CanvasKit comparisons pass**. This verifies that scoped construction/painting method. Pinned native TextStyle/Color converts to8bit SkColor, so CanvasKit float success does not establish native float preservation; that pipeline difference,font transfer,JSI,phone glyphs and performance remain open.

**Whole-app UI/interaction1:1,crawler and migration remain incomplete.** Full ThemeData/TextStyle interpolation,theme ink ordering and Material physical shadows require further work; an elevation scalar does not prove shadow pixels. The unchanged140raw shader benchmark retains9/27failing cases and25,216outlier pixels. Exact Metal-coordinate replay is verified12/12, but shader replay still retains9failures/25,086pixels: coordinate bias alone does not resolve the discrepancy. All counterexamples and2/255tolerance remain. Native gesture/focus/keyboard/assistive/layout/clipping,original pages/features,URI,staged network clocks,N1–N10 and distribution remain open.141 is not natively loaded; last actual runtime/history stays **130 / eleven records**.658Flutter files/native projects unchanged;three QRs match141,remote remains1.0.28;no commit,push or publication.

证据 / Evidence: `.htyf-migration/evidence/button-foreground141-data.json`, `button-foreground141-source-contract.json`, `button-foreground141-render-provenance.json`, `text-paint141-result.json`, `text-paint141-mask-result.json`, `coordinate-replay141-result.json`, `native-ui141.json`, `frozen-build-1.1.141.json`, `final-check141.json`; reproduction/boundaries: `test-support/source-button141/README.md`.

保持开放：实际宿主字体 provider 在 UI runtime 的传递、每帧段落分配性能、JSI 与当前色抗锯齿；完整 ThemeData/TextStyle/root theme 插值、实体阴影与真实输入焦点；shader hash/noise/dot/trig/后端算术及 Android App 管线。旧版本“颜色/elevation未实现”的子项已由当前实现替代，完整视觉/交互验收仍未通过；旧记录作为历史证据保留。


<a id="text-color142"></a>

## 原版文字颜色编码 1.1.142 / Source text color encoding

本地 **1.1.142** 已通过严格 iOS／Android 构建、TypeScript、ESLint 和 **188 套件／1562 项测试**。本轮修正规则仓库按钮动画文字的颜色编码：原版 Flutter 3.47.8 的 `dart:ui TextStyle` 会把颜色舍入为 8 位 ARGB，而 Skia 直接接收小数时会截断。现在仅在段落绘制入口按原版舍入／夹取，控制器内部保留未取整值，避免中途反向和主题重定向丢失精度。原字体、文字布局、普通／骨架文字路径及已有文字／图标控制器保留。

新增 **8 项回归**。**1045 组**实际未修改的原版文字颜色方法与 **1045 组**实际 C++ 颜色转换全部匹配，编码字节容差为零；旧的 1043 组有效范围输入保留 **780 组截断反例**。另有 **240/240 组实际 CanvasKit 绘制对照通过，最大像素差为零**，组合使用实际生产段落函数、C++ 转换和原版编码色。版本依据是原版构建元数据与官方同版 Material 字节完全匹配；`dart:ui` 文件来自官方同版源码，颜色构造／JSI 提取／绘制工厂为明确适配器，并非手机原生全链路验收。141 的浮点绘制成功与失败 mask 记录均作为历史范围证据保留。

**完整 UI／交互 1:1、爬虫及迁移仍未完成。**完整 ThemeData／TextStyle 过渡、主题墨水顺序、Material 实体阴影、实际字体传递／JSI／性能／字形抗锯齿、手势／焦点／键盘／无障碍与全页面验收继续。原始 140 着色器仍有 9 组／25,216 像素超差；141 精确坐标重放仍有 9 组／25,086 像素超差，容差保持 2/255。全部原功能、URI、网络分阶段时钟、N1–N10 与分发继续开放。窗口菜单曾短暂选中独立 Kazumi，但随后连接切到另一设备；没有成功的应用内输入或 142 运行确认，最后实际 HTYF **130**、历史 11 条。658 个 Flutter 源文件与原生工程未改，三个二维码与 142 一致；远端仍 1.0.28，未提交、推送或发布。

Local **1.1.142** passed strict iOS/Android builds, TypeScript, ESLint and **188 suites /1562 tests**. Catalog animated text now follows Source Flutter3.47.8 `dart:ui TextStyle` rounded8bit ARGB encoding before the pinned Skia float bridge truncates channels. Only the paragraph paint boundary rounds/clamps; controller values stay unrounded for interruption/theme retargets. Original font/layout, normal/skeleton text and independent text/icon controllers remain.

**Eight new regressions** include **1045 unchanged Source-method encodings and1045actual C++ conversions**, all matching at exact-byte tolerance0. The old direct-float path retains **780counterexamples among1043in-range cases**. **240/240actual CanvasKit paint comparisons pass with zero maximum pixel difference**, composing production paragraph construction, actual C++ conversion and Source-encoded colors. Original build metadata records the version and official same-tag Material bytes exactly match original Kernel source. The dart:ui files come from the official matching tag; RGBA construction/JSI extraction/factory adapters are explicit. This is not phone-native pipeline acceptance. Earlier141float-method success and rejected mask evidence remain scoped historical records.

**Whole-app UI/interaction1:1,crawler and migration remain incomplete.** Full ThemeData/TextStyle transitions,theme ink ordering,Material physical shadows,native font transfer/JSI/performance/glyph AA,gesture/focus/keyboard/assistive and all-page acceptance remain. Original140shader benchmark retains9failures/25,216pixels;141exact-coordinate replay retains9failures/25,086pixels at unchanged2/255tolerance. All original features,URI,staged network clocks,N1–N10 and distribution stay open. Window-menu selection briefly showed owned Kazumi, but subsequent binding switched devices; no successful app-content input or142runtime confirmation. Last actual runtime/history remains **130 / eleven records**.658Flutter files/native projects unchanged;three QRs match142,remote remains1.0.28;no commit,push or publication.

证据 / Evidence: `.htyf-migration/evidence/text-color142-data.json`, `text-color142-source-contract.json`, `text-color142-render-provenance.json`, `text142-native-result.json`, `text142-paint-result.json`, `native-window142-recheck.json`, `native-ui142.json`, `frozen-build-1.1.142.json`, `final-check142.json`; reproduction/boundaries: `test-support/source-text-color142/README.md`.

142 原版实际源码证明文字 color 路径本来就编码8位ARGB，因此141“需要保留原生浮点文字色”的假设不再作为此路径要求。当前舍入入口通过真实C++截断桥和实际绘制对照；宿主实际二进制版本、字形与时钟/JSI/性能仍需原生证据。不得将此处编码修正推广为所有颜色空间、Paint/Shader或全UI已经等价。


<a id="network-phase142"></a>

## 网络阶段时钟后续核对 / Network phase-clock follow-up

142 完成后的只读核对确认：原版 PluginSiteClient/Dio 分别限制连接12秒、响应头等待12秒、响应正文相邻数据块间隔12秒，默认不设置发送超时；下载客户端另用15/30秒。当前共享站点 Fetch 仍是15秒总预算。RN Fetch 在 XHR.onload 后才返回响应，不能将其返回点当作刚收到响应头；XHR虽可观察响应头/增量数据，却没有公开socket/TLS连接完成事件。现有RNFS下载器的Android连接/读取时钟不具备通用POST/body参数，iOS也不提供分离连接时钟；SDK puppeteer是浏览器执行接口。未采用改变请求语义的替代方案。

Readonly inspection after142 confirms separate12s Source connection/header-wait/body-idle clocks, with no default send timeout; downloads use15/30s. The current site Fetch uses a15s total budget. RN Fetch resolves after XHR.onload, not at the header boundary. XHR exposes headers/incremental text but no public socket/TLS-connected event. Existing RNFS download timers cannot preserve generic POST/body semantics and do not expose separate iOS connection timeouts; SDK puppeteer is browser execution. No substitute changing request semantics was adopted.

`network-phase142-next-audit.json` 保存了文件哈希和4个明确标注为源码推导的时序反例；这些不是实际网络/原生计时测试。下一步需执行实际Dio阶段逻辑和受控传输，再完善已有接口能准确支持的阶段并明确剩余能力，不能把响应头事件当作连接完成，也不能仅把总超时从15改成12。全部爬虫与网络范围继续开放。

The audit retains hashed sources and four explicitly constructed timeline counterexamples; these are not actual network/native timing tests. Next work must execute the Source phase logic and controlled transport, preserve exact method/body/header/cookie/cancellation/error behavior, and retain unresolved capabilities. Headers are not a connection-complete event; replacing15s with12s total does not reproduce the contract. All crawler/network scope remains open.


<a id="network-cancel143"></a>

## 站点取消与实际网络时钟对照 1.1.143 / Site cancellation and real network timing

本地 **1.1.143** 已通过严格 iOS／Android 构建、TypeScript、ESLint 和 **189 套件／1573 项测试**。共享站点请求现在把调用者主动取消映射为原版 `NetworkException.cancel` 的类型、提示和字符串格式；原始取消原因保留在明确标注的 Fetch 适配信息中，不伪装为 DioException。请求前取消不发起网络操作，Fetch／正文读取忽略原生取消时仍及时拒绝并消费迟到结果，API 不发布迟到正文；计时器和监听均清理。内部 15 秒预算不误标为调用者取消。

新增 **11 项回归**，先对旧实现观察到 10 项失败、1 项既有负例通过，再验证修正。实际执行 **10 组 Dio 原版对照**：9 组真实 DartIO 环回 HTTP 和1组仅替换 `openUrl` Future 的连接超时用例；目标端另执行9组真实 Node Fetch，每个保留对照轮次共18次HTTP请求。未修改的原版错误映射器与异常类参与执行，12秒配置为明确的启动适配，未运行整个 DioFactory。等待响应头／接收正文时的取消类型、提示匹配且原始原因保留；Node Fetch 不等于手机 RN Fetch，受控连接用例不是实际 socket 连接耗时证据。

**4 个实际网络计时结果差异仍未修复**：慢响应头、持续长正文、首块正文等待和正文静默间隔。原版持续接收27秒正文可成功，目标15秒总预算提前中断；13秒响应头／正文间隔在原版约12秒超时，当前目标可成功。全部原始差异及修正前取消反例保留，未把总预算改名为原版阶段时钟。

**完整 UI／交互 1:1、爬虫及迁移仍未完成。**12秒连接／响应头／正文间隔、实际宿主网络与上层取消守卫、完整 ThemeData／文字样式过渡、主题墨水顺序、实体阴影、字体／JSI／性能／实际字形与输入焦点验收继续。140 原始着色器仍有9组／25,216像素超差，141坐标重放仍有9组／25,086像素超差，容差保持2/255。全部原页面、历史、播放器、下载、URI、爬虫／服务、N1–N10与分发继续开放。143没有原生运行确认，最后实际 HTYF **130**、历史11条。658个 Flutter 源文件与原生工程未改，三个二维码与143一致；远端仍1.0.28，未提交、推送或发布。

Local **1.1.143** passed strict iOS/Android builds,TypeScript,ESLint and **189 suites /1573 tests**. Shared site requests now map explicit caller cancellation to Source `NetworkException.cancel` type,message and string format, retaining the original cause in clearly marked Fetch-adapter metadata rather than fabricating DioException. Pre-cancelled calls perform no request; ignored native fetch/body aborts are raced,late results consumed,late API response publication suppressed and timers/listeners cleaned up. The internal15s budget is not misclassified as caller cancellation.

**Eleven new regressions** first observed10failures and one existing negative-case pass. **Ten actual Dio reference cases** comprise9real DartIO loopback HTTP cases and one controlled openUrl-Future timeout case. Nine actual target Node Fetch cases make18HTTP requests per retained comparison run. Unchanged Source mapper/exception classes execute;12s bootstrap options are explicit,not whole DioFactory execution. Before-header/during-body cancellation now matches Source public error and retains the caller cause. Node Fetch is not phone RN Fetch; controlled openUrl timing is not actual socket-connect evidence.

**Four real timing outcome differences remain unresolved**: slow headers,long continuously receiving body,first-body wait and quiet body gap. Source accepts a27s continuously receiving body while the target15s total budget aborts it;13s header/body waits time out near12s in Source but can succeed in the target. Raw comparisons and original cancellation counterexamples are retained; a total budget is not renamed as a Source phase clock.

**Whole-app UI/interaction1:1,crawler and migration remain incomplete.** Separate12s phase clocks,actual host network/higher-level cancellation guards,full ThemeData/TextStyle transitions,theme ink ordering,physical shadows,font/JSI/performance/real glyph/input/focus and native acceptance remain. Original140shader benchmark retains9failures/25,216pixels;141coordinate replay retains9failures/25,086pixels at2/255. Every original page,history,player,download,URI,crawler/service,N1–N10 and distribution stays open.143has no native runtime confirmation;last actual runtime/history remains **130 / eleven records**.658Flutter files/native projects unchanged;three QRs match143,remote remains1.0.28;no commit,push or publication.

证据 / Evidence: `.htyf-migration/evidence/network-cancel143-data.json`, `network-cancel143-source-contract.json`, `network143-real-comparison.json`, `network143-real-comparison-before-cancel.json`, `network143-execution-provenance.json`, `native-ui143.json`, `frozen-build-1.1.143.json`, `final-check143.json`; reproduction/boundaries: `test-support/source-network143/README.md`.

143修正共享站点取消的公开错误，但不代表更高层预检查守卫或实际宿主网络完全等价。4个真实传输结果反例与原始原包着色器9反例持续开放；下一步需用真实连接阶段通知及响应头/正文事件准确驱动12秒时钟，不得牺牲POST/body、cookie/配置、错误正文和取消清理，也不能把headers误认为connected。


<a id="theme144"></a>

## 根主题颜色过渡 1.1.144 / Root theme color transition

本地 **1.1.144** 已通过严格 iOS／Android 构建、TypeScript、ESLint 和 **192 套件／1606 项测试**。根主题由立即换色改为原版默认的 **200 毫秒线性过渡**：页面、弹窗和浮层继承同一个控制器，覆盖当前映射的34个颜色角色。中途切换从未舍入颜色重新计时，相同映射目标不重启；新缩减动效为10毫秒，单独改变缩减设置不重算正在运行的时钟。导航亮度在中点切换，状态栏遵循原版 MaterialApp，立即使用目标主题。

新增 **33 项回归**，旧版在实际 App 根节点的立即跳色断言失败后修正。实际执行 **21 组／152 快照**的未修改 Flutter ColorScheme.lerp、Color.lerp、颜色编码及隐式动画方法；49个 ColorScheme 输入字段由明确的构造适配提供，生产端比较其中34个已映射角色，原始通道容差1e-14，离散字段和舍入颜色完全相同。种子颜色端点沿用固定 MDC0.3.0，未运行完整 ThemeData 构造；时钟、对象身份、Tween和角色映射为明确适配。审查补充实际 Reanimated4.7.1 订阅 Hook 回归（只替换原生注册表）：旧实现5次重复订阅，稳定回调后仅注册1次、卸载注销1次，修正前结果与构建保留。手动帧验证页面／弹窗／浮层共用、反向、系统色方案、OLED、缩减动效、过期／乱序JS回调和卸载；这些不代表原生 JSI／帧性能验收。

**完整 UI／交互 1:1、爬虫及迁移仍未完成。**完整 ThemeData 相等性与未映射字段、字体切换和子控件未舍入颜色传递仍有差距；根原始颜色保留不等于所有子控件已完整还原。空闲帧回调仍常驻、每帧JS／React投影、旧可变调色板绑定、真实并发浮层、实体阴影、主题墨水顺序、字形／输入／焦点和原生帧表现继续验收。现有遮罩与滚动条字符串只沿用目标适配值，未认定为原版全部平台和状态一致。

143的4个真实网络计时反例、140原始着色器9组／25,216像素超差和141坐标重放9组／25,086像素超差仍保留，着色器容差保持2/255。全部原页面、任务、历史、播放器、下载、URI、爬虫／服务、N1–N10与分发继续开放。144尚未确认原生运行，最后实际 HTYF **130／11条历史**。658个 Flutter 源文件与原生工程未改；三个二维码与144一致，远端仍1.0.28，未提交、推送或发布。

Local **1.1.144** passed strict iOS/Android builds, TypeScript, ESLint and **192 suites / 1606 tests**. Root colors now follow Source's default **200ms linear transition**, with one inherited controller above pages, dialogs and overlays for34currently mapped roles. Retargeting starts from current unrounded channels; equal mapped targets retain the run. New reduced-motion runs take10ms without retiming an existing run. Navigation brightness switches at halfway; StatusBar immediately adopts the target, as Source MaterialApp does.

**33 new regressions** follow an observed immediate-switch failure at the actual App root. **21 cases /152 snapshots** execute unchanged Flutter ColorScheme.lerp, Color.lerp, color encoding and implicit-animation methods. All49ColorScheme inputs use an explicit constructor adapter; production compares34mapped roles with1e-14raw-channel tolerance and exact discrete/rounded outputs. Endpoints reuse pinned MDC0.3.0, not full ThemeData construction. Identity, tween, controller and role projection are explicit adapters. An additional review regression executes the pinned Reanimated4.7.1 hook with only the native registry replaced:5registrations before,1after stable callback memoization and1unregistration on disposal;earlier results/builds are retained. Manual-frame tests cover shared page/dialog/overlay context, reverse/system/OLED/reduced settings, stale/reordered JS work and disposal; they do not establish native JSI/frame performance.

**Whole-app UI/interaction1:1,crawler and migration remain incomplete.** Full ThemeData equality/unmapped fields, actual font transitions and nested unrounded-color propagation remain. Root raw values alone do not restore all child interpolation. Idle frame callbacks, per-frame JS/React projection, mutable legacy palette binding, concurrent portals, physical shadows/theme ink ordering/glyph/input/focus/native frames and full platform scrollbar states remain unaccepted. Four network timing counterexamples, original140shader9failures/25,216pixels and141coordinate replay9failures/25,086pixels remain at2/255. Every original page/task/history/player/download/URI/crawler/service/N1–N10/distribution stays open.144native load is unconfirmed; last actual **130 /11histories**.658Flutter files/native projects unchanged;three QRs match144,remote1.0.28;no commit,push/publication.

证据 / Evidence: `.htyf-migration/evidence/theme144-data.json`, `theme144-source-contract.json`, `theme144-execution-plan.json`, `theme144-worklet-check.json`, `native-ui144.json`, `frozen-build-1.1.144.json`, `final-check144.json`; reproduction/boundaries: `test-support/source-theme144/README.md`.



<a id="catalog-theme145"></a>

## 目录字体与原色过渡 1.1.145 / Catalog inherited family and raw foreground

本地 **1.1.145** 已通过严格 iOS／Android 构建、TypeScript、ESLint 和 **196 套件／1635 项测试**。规则目录按钮现在按原版保留**根主题与 Material 文字各自独立的200毫秒线性过渡**：按钮字体从当前插值字体重新定向，原始启用前景色传入子控制器；禁用 `withOpacity` 保留原版经 ARGB 对 RGB 和 alpha 的舍入。已安装文字使用显式根主题 labelLarge 字体。切换设置时不再立即跳到目标字体。

控制器选出的字体一致传到 FlutterText、AppText、原生动画文字和骨架测量，段落／原生布局分支随当前字体选择，自定义参数不会泄漏给 NativeText。继承主题的颜色组件不再直接订阅尚未生效的设置，避免提前触发子控件重建。稳定帧回调、代际／顺序及卸载保护覆盖离散字体的JS发布与反向切换；空闲 RAF 尚待处理。

新增 **29 项回归**；实际执行 **18 组／217 快照**的未修改 Flutter TextStyle.lerp／相等性、Color 及隐式动画方法，比较字体选择、未舍入前景色和控制器状态，原色容差1e-14。构造器、完整 ThemeData 的投影、固定标签样式、时钟／对象／Tween与未使用分支均有明确适配；系统字体端点是身份标记，不是实际平台字体查找。实际 Reanimated Hook 的测试仅替换原生注册表；字体／段落测试使用渲染替身，不等于原生布局、字形或性能验收。独立审查发现并修复骨架遗漏字体覆盖参数的问题，失败日志与修正后回归均保留。

**完整 UI／交互1:1、功能和爬虫迁移仍未完成。**其余直接读取字体设置的组件、完整 Material 继承树／ThemeData／TextStyle 可选字段、其它子控件原色、图标完整主题身份、阴影／着色／墨水顺序和真实字形、布局、输入、JSI、帧性能继续处理。原版弹幕在播放器初始化时缓存字体设置，目标端仍有响应式读取差距，不能直接并入根主题。旧可变调色板的并发隔离与空闲RAF也继续开放。

143的4个真实网络计时反例、140原始着色器9组／25,216像素超差及141坐标重放9组／25,086像素超差仍保留，着色器容差不变为2/255。全部原页面、任务、PopScope、历史、播放器、下载、URI、爬虫／服务、N1–N10与分发继续开放。145没有原生运行确认，最后实际 HTYF **130／11条历史**。658个 Flutter 源文件与原生工程未改；三个二维码与145一致，远端仍1.0.28，未提交、推送或发布。

Local **1.1.145** passed strict iOS/Android builds,TypeScript,ESLint and **196 suites /1635 tests**. Catalog buttons now preserve the separate **200ms linear root-theme and Material text transitions**,retargeting from the current family and unrounded foreground. Enabled colors stay raw;disabled withOpacity retains Source ARGB rounding of RGB and alpha. Installed text uses explicit root labelLarge family. Settings no longer immediately replace the rendered catalog family.

The selected family reaches FlutterText/AppText/animated native text/skeleton measurement and matching paragraph/native layout branches without leaking custom props. Inherited color consumers no longer subscribe directly to unapplied settings targets. Stable callbacks,generation/order/disposal guards protect discrete family publication and reversal. Idle RAF remains pending.

**29 new regressions** include **18 actual unchanged-method cases /217 snapshots** for TextStyle.lerp/equality,Color and implicit animation,comparing family,raw foreground and controller state at1e-14channel tolerance. Constructors,ThemeData projection,constant label properties,clock/identity/tween and unused branches are explicit adapters;system font is an identity sentinel,not actual platform font lookup. Actual Reanimated hook tests replace its native registry;renderer/paragraph fakes do not establish native layout/glyph/performance. Independent review found the missing skeleton-family override;observed RED and fixed regression are retained.

**Full UI/interaction1:1,features and crawler migration remain incomplete.** Other font readers,the complete Material inheritance tree/ThemeData/optional TextStyle fields,nested raw roles,full icon-theme identity,physical shadows/tint/ink ordering,actual layout/glyph/input/JSI/frame performance,concurrent legacy palette and idle RAF remain. Source Danmaku caches font at player initialization;the target's reactive reading is a separate lifecycle gap. Four real network timing differences,original140shader9failures/25,216pixels and141coordinate replay9failures/25,086pixels remain at2/255. Every original page/task/PopScope/history/player/download/URI/crawler/service/N1–N10/distribution remains active.145native runtime is unconfirmed;last actual **130 /11histories**.658Flutter files/native projects unchanged;three QRs match145,remote1.0.28;no commit,push/publication.

证据 / Evidence: `.htyf-migration/evidence/catalog-theme145-data.json`, `catalog-theme145-source-contract.json`, `catalog-theme145-code-review.json`, `catalog-theme145-worklet-check.json`, `native-ui145.json`, `frozen-build-1.1.145.json`, `final-check145.json`; reproduction/boundaries: `test-support/source-catalog-theme145/README.md`.



<a id="card-theme146"></a>

## 卡片根主题字体与装饰原色 1.1.146 / Card root family and raw decoration

本地 **1.1.146** 已通过严格 iOS／Android 构建、TypeScript、ESLint 和 **199 套件／1666 项测试**。规则管理与目录两类卡片的标题、说明、标签、更新时间文字，现在按原版显式 ThemeData 文字样式继承**已求值的根主题字体**，在根过渡中点切换；右侧目录按钮保留145的独立 Material 文字过渡。两类卡片使用局部调色板快照，原始根颜色同时传入外层220ms强调曲线与徽标220ms线性控制器的初始化和重定向，避免中途先舍入为8位。缩减时卡片时长0、仅时长变化不重算旧模拟、隐藏恢复和中途挂载仍按原方法处理。

新增 **31 项回归**。实际执行 **24组根主题→BoxDecoration／曲线／隐式动画轨迹，327快照**，以及2个原色探针，共26组／329主快照。BoxDecoration.lerp／相等性、BorderRadiusGeometry.lerp、ThreePointCubic及已有颜色、文字、时钟方法参与执行；构造器、统一圆角标量、固定2点边框颜色、空可选项、ThemeData投影、时钟和系统字体身份等均为明确适配。原色／半径容差1e-11，字体选择及8位投影完全相同；不是完整几何、字体查找或绘制引擎验收。

圆角修正为原版 `a.add((b.subtract(a))*t)` 的运算顺序，颜色仍按 Color.lerp 顺序。原始146几何适配程序／结果／计划保留，严格数值反例和修正对照可复查。独立审查指出原quarter测试不能分别保护raw初始化与重定向；新增actual midpoint探针把正确结果、只量化初始、只量化目标区分为 `#4c4c80ff`、`#4d4c80ff`、`#4c4d80ff`，实际Hook测试已覆盖。卡片帧回调保持稳定，layout卸载清理及时停止旧owner；实际Reanimated Hook测试只替换原生注册表，没有据此宣称原生帧／JSI／性能通过。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。**其它字体、完整Material文字继承树、ThemeData相等性及未映射字段、弹幕初始化字体缓存、其它嵌套原色、完整几何／阴影／着色／墨水、真实字形／布局／输入／焦点／JSI／帧时序和性能继续处理。最终RN颜色仍投影为8位，Flutter盒绘制使用Float32，这个绘制差距尚未取得原生像素验收。局部调色板不等于全局可变颜色并发问题已解决；空闲RAF仍开放。

143的4个真实网络计时反例、140原始着色器9组／25,216像素超差及141坐标重放9组／25,086像素超差仍保留，着色器容差保持2/255。全部原页面、任务、PopScope、历史、播放器、下载、URI、爬虫／服务、N1–N10与分发继续开放。146没有原生运行确认，最后实际HTYF **130／11条历史**。658个Flutter源文件与原生工程未改；三个二维码与146一致，远端仍1.0.28，未提交、推送或发布。

Local **1.1.146** passed strict iOS/Android builds,TypeScript,ESLint and **199 suites /1666 tests**. Rule-management and catalog card title/subtitle/tag/caption now follow explicit evaluated root ThemeData family at its midpoint;the trailing catalog action retains145's independent Material text transition. Both card bodies read local palettes. Unrounded root roles reach initialization and retarget of existing outer220ms emphasized and badge220ms linear controllers,reduced card duration0,duration-only retention,hidden-resume and mid-transition mount.

**31 new regressions** include **24 actual root→BoxDecoration/curve/implicit traces327snapshots plus2raw-input cases,26cases/329primary snapshots**. Unchanged BoxDecoration.lerp/equality,BorderRadiusGeometry.lerp,ThreePointCubic and inherited color/style/clock methods execute. Constructors,uniform scalar radii,fixed2point border color,null optional fields,ThemeData projection,clock/identity/tween and system-family sentinel are explicit adapters. Raw/radius tolerance1e-11;family and8bit projection match exactly. This is not full geometry/typeface/engine acceptance.

Radius arithmetic now follows Source add/subtract/multiply;Color retains its own interpolation order. Prior146geometry-adapter program/results/plan and strict counterexample are preserved. Independent review improved a quarter-case test blind spot:actual midpoint results distinguish correct raw #4c4c80ff,initial-only rounding #4d4c80ff and target-only rounding #4c4d80ff. Actual-hook tests cover both inputs. Stable callbacks/layout disposal are tested with the pinned Reanimated hook and a native-registry adapter;native frames/JSI/performance are not established.

**Whole-app UI/interaction1:1,features and crawler migration remain incomplete.** Other fonts/Material owner trees/full ThemeData equality/unmapped fields/Danmaku cached font/nested raw roles/full geometry/shadows/tint/ink/native glyph/layout/input/focus/JSI/frame epochs/performance remain. RN still uses final8bit colors versus Flutter Float32 box paint;native pixel equivalence is unaccepted. Two local palettes do not solve global legacy concurrent color reads;idle RAF remains. Network4timing differences,original140shader9failures/25,216pixels and141replay9failures/25,086pixels remain at2/255. Every original page/task/PopScope/history/player/download/URI/crawler/service/N1–N10/distribution stays active.146native load is unconfirmed,last actual **130 /11histories**.658Flutter files/native projects unchanged;three QRs match146,remote1.0.28;no commit/push/publication.

证据 / Evidence: `.htyf-migration/evidence/card-theme146-data.json`, `card-theme146-source-contract.json`, `card-theme146-code-review.json`, `card-theme146-radius-comparison.json`, `card-theme146-worklet-check.json`, `native-ui146.json`, `frozen-build-1.1.146.json`, `final-check146.json`; reproduction/boundaries: `test-support/source-card-theme146/README.md`.



<a id="player-font147"></a>

## 播放器弹幕字体与事件归属 1.1.147 / Player font and event ownership

本地 **1.1.147** 通过严格 iOS／Android 构建、TypeScript、ESLint 和 **201 套件／1689 项测试**，新增 **23 项回归**。本次按 Flutter `PlayerItem` 的实际创建条件补齐弹幕字体缓存：在有效播放器初始化完成或初始化失败时读取字体；切换设置、关闭再打开弹幕、缓冲、seek、全屏和重复就绪通知保持该值。新集数、新 URI 和同 URI 重试分别创建新的初始化身份；弹幕测量、SkParagraph 与原生 fallback 共用缓存字段。

独立审查发现并修复了 React 提交前的旧事件窗口：新解析一开始同步使旧 session 失效，旧 load/error/progress/end 等回调不能影响新一集或发布过期反馈。测试先复现同 batch 的错误泄漏，再验证修复；路由测试明确检查同 URI 重试及旧查询立即失效。Source 的6个原文件及生命周期追踪保留，**本次没有新增可执行 Flutter／Dart 对照或原生像素证据**。RN onLoad/error 是对原版 native open 完成边界的明确适配，实际时序、字形与字宽仍须原生对比。

**完整 UI／交互 1:1、功能与爬虫迁移仍未完成。**播放器其它初始化缓存、弹幕 canvas 生命周期、空弹幕开关对应的原版选择面板及持久化、完整播放器 UI，和其它页面的字体／Material 继承、几何、阴影、墨水、输入、焦点、JSI／帧性能继续处理。4个网络时序反例、原始着色器9组／25,216像素及坐标重放9组／25,086像素超差保留，着色器容差仍为2/255；全部原任务、PopScope、历史、下载、URI、爬虫／服务、N1–N10、Android、深链接、更新与分发继续开放。

147 尚无原生运行／UI 验收确认，最后实际 HTYF 运行与历史证据仍是 **130／11条**。658个 Flutter 源文件和原生工程未改，三个二维码与147一致，远端仍1.0.28；未提交、推送或发布。

Local **1.1.147** passed strict iOS/Android builds, TypeScript, ESLint and **201 suites /1689 tests**, including **23 new regressions**. The danmaku family is captured at the owned PlayerItem initialization boundary, including an initialization error. Settings changes, layer enable/toggle, buffering, seek, fullscreen and repeated ready notifications retain it. New episodes, URIs and same-URI retries have distinct owners. Width measurement, SkParagraph and native fallback consume the same cached flag.

Independent review found and closed stale callbacks arriving after a replacement begins but before React commits. The upstream generation is invalidated synchronously; old native events cannot overwrite the replacement or publish obsolete feedback. A same-batch regression failed before the fix. Route tests verify identical retry URI, increasing generation and immediate old-query invalidation. Six unchanged Source files and the lifecycle trace are retained. **No new executable Flutter/Dart oracle or native pixel evidence is claimed.** RN onLoad/error explicitly adapts native-open completion; actual timing, glyphs and metrics remain unaccepted.

**Whole-app UI/interaction 1:1, features and crawler migration remain incomplete.** Other player initialization caches, canvas lifetime, empty-toggle source selection/persistence, complete player UI and every remaining page/font/Material/geometry/shadow/ink/input/focus/JSI/frame requirement stay open. All4network timing counterexamples, original shader9failures/25,216pixels and replay9failures/25,086pixels remain at2/255. Every original task/PopScope/history/download/URI/crawler/service/N1–N10/Android/deep-link/updater/distribution requirement continues.147native runtime/UI is unconfirmed;last actual **130 /11histories**.658Flutter files/native projects unchanged;three QRs match147,remote1.0.28;no commit/push/publication.

证据 / Evidence: `.htyf-migration/evidence/player-font147-data.json`, `player-font147-source-contract.json`, `player-font147-code-review.json`, `native-ui147.json`, `frozen-build-1.1.147.json`, `final-check147.json`; Source trace and boundaries: `test-support/source-player-font147/README.md`.



<a id="danmaku-sheet148"></a>

## 独立弹幕源与生命周期 1.1.148 / Dedicated source flow and lifecycle

本地 **1.1.148** 通过严格 iOS／Android 构建、TypeScript、ESLint 和 **207 套件／1756 项测试**，新增 **67 项回归**。已接入独立的原版三步弹幕源流程：搜索、选番、选集，以及每番最近5项／隐私模式、结果类型与截断提示、加载／空／错误／返回／关闭；超过25集显示筛选，超过100集显示分段与集号跳转，64点行高及300ms跳转可被用户拖动中断。搜索与分集响应按原版必要字段验证，异常数据进入失败状态。

竖屏使用88%上限底部面板及已注册的滚动适配器，横屏使用右侧面板，宽度min(440,46%)、左侧28圆角、120ms过渡。竖屏在原生onDismiss后才销毁root，开始下滑即通知关闭，尚未挂载viewport的退出也有明确终点。实际执行已安装的Modal／Portal／constants代码，明确替换native view、registry及RAF边界，复现并修复present下一帧前dismiss导致portal无法挂载的死锁；**这是JS实现级回归，不是原生动画或手势验收**。

HUD空弹幕开关打开专用面板，明确开关持久化；画布和发射节拍随播放器项保留，清空可见弹幕不删除尚未到期的批次，回调到期时检查暂停／开关。自动匹配移到播放器初始化后，不阻塞解析；手动选择先使当前自动加载失效，根面板跨换集使用持久controller，两份已开始的请求按完成顺序追加；页面真正销毁后不能再fetch／修改。独立审查前后6项Important已修复并复核。4个图标从hash一致字体导出，保留原202轮廓，总206个。

**完整 UI／交互 1:1、功能与爬虫迁移仍未完成。**已知差异明确保留：番组列表首帧先88%、测量后额外snap，不等同Flutter同次布局shrink-wrap；原生中途关闭仍使用完整200ms，原版控制器按进度缩短。D2有效授权／真实服务、原始comment解析与顺序、原版自动ID映射、数字词法／int64、逐请求去重与当前全数组去重、100ms调度，以及其它播放器缓存、完整Material默认样式／主题／字形／布局／键盘／手势／焦点／JSI／帧性能继续处理。4个网络计时反例、原始shader9组／25,216像素和重放9组／25,086像素超差（2/255不变），及所有原页面、任务、PopScope、历史、下载、URI、爬虫／服务、N1–N10、Android、深链、更新、分发仍开放。

148没有原生运行／UI确认，最后实际仍是 **130／11条历史**。658个Flutter源文件和原生工程未改，三个二维码与148一致，远端仍1.0.28；未提交、推送或发布。

Local **1.1.148** passed strict iOS/Android builds, TypeScript, ESLint and **207 suites /1756 tests**, with **67 new regressions**. The dedicated Source search→anime→episode flow includes subject-specific recent5/private mode,type/truncation metadata,loading/empty/error/back/close,25/100thresholds,filters/segments and64pt rows with interruptible300ms jumps. Search/episode DTO fields fail explicitly rather than inventing plausible empty data.

Portrait uses the88% adaptive surface and registered scrollables;landscape uses min(440,46%) right panel,28left corners and120ms motion. Native onDismiss owns portrait disposal;pan-down notifies at close start and no-viewport exits have an authoritative endpoint. The installed Modal/Portal/constants execute in an explicit native-view/registry/RAF adapter, reproducing and fixing pre-present dismissal deadlock. **This is JS implementation evidence,not native animation/gesture acceptance.**

HUD empty toggle opens the dedicated picker and explicit toggles persist. Canvas/emitter phase survives enable changes;visible-only clear preserves scheduled batches,which check playing/enabled at due time. Automatic matching starts after native init without blocking parsing. Manual selection invalidates the current automatic owner;the persistent player controller survives episode changes and appends both already-started result batches in completion order. Disposed pages cannot fetch/mutate. Independent review closed6Important issues.4exact icons preserve202prior outlines,206total.

**Full UI/interaction1:1,features and crawler migration remain incomplete.** Known differences remain:initial anime88%→measurement→extra snap versus same-layout Source shrink-wrap;full200ms native partial reverse versus Source-scaled controller. D2 real credentials/service,raw comment parse/order,original auto-ID mapping,numeric lexical/int64,per-request versus whole-array dedup,100ms scheduling,other caches/full Material/theme/font/layout/keyboard/gesture/focus/JSI/frame requirements remain. Network4,shader original9/25,216pixels and replay9/25,086pixels at2/255,and every original UI/task/PopScope/history/download/URI/crawler/service/N1–N10/Android/deep-link/updater/distribution requirement continue.148native runtime/UI unconfirmed,last **130 /11histories**.658Flutter files/native projects unchanged;three QRs match148,remote1.0.28;no commit/push/publication.

证据 / Evidence: `.htyf-migration/evidence/danmaku-sheet148-data.json`, `danmaku-sheet148-source-contract.json`, `danmaku-sheet148-code-review.json`, `danmaku-sheet148-native-dependency-provenance.json`, `danmaku-sheet148-worklet-check.json`, `native-ui148.json`, `frozen-build-1.1.148.json`, `final-check148.json`; boundaries: `test-support/source-danmaku-sheet148/README.md`.



<a id="sheet149"></a>

## 弹幕面板原生布局与路由动效 1.1.149

本地 **1.1.149** 已通过严格 iOS／Android 构建、TypeScript、ESLint 和 **210 套件／1802 项测试**，新增46项回归。竖屏弹幕选择器改为根路由拥有一个250／200ms控制器，关闭时按当前进度计算剩余时长；面板高度由当前原生布局直接决定，番组结果页不再先用88%再等待JS测量和额外吸附动画。保留原版legacyDecelerate／Split位置曲线、独立入口spring、36点把手和28圆角；垂直拖动、700速度／0.5进度阈值、取消、外部返回中断和销毁输入保护已接入。覆盖后恢复是明确记录的原生手势适配，仍待原版同状态验收。

实际执行原版Flutter曲线／位置方法24组、792个采样，并运行已安装RN的Yoga C++算法4组固定尺寸布局探针；独立审查发现的横向误触和反向位置跳动均已修复。**这些是有明确替换边界的实现证据，不代表完整Flutter布局、原生帧或手势一致。**

独立「Kazumi UI 验证」已从130更新并通过菜单确认实际运行 **149**，原11条历史保留，既有8秒离线缓存可进入播放器并显示播放完成。弹幕面板入口点击未确认成功；最后只读观察再次跨到另一模拟器，随即停止输入。新版面板的原生高度／曲线／键盘／手势、完整Material／字体／主题／布局，D2真实凭据与原始解析／自动ID／去重／调度、播放器其它功能、全部页面与爬虫／服务／N1–N10继续验收。4个网络计时反例及shader原始9组／25,216像素、重放9组／25,086像素超差保留，2/255阈值未放宽。**完整 UI／交互1:1、功能和爬虫迁移仍未完成。**658个Flutter源文件及原生工程未改；三个二维码与149一致，远端仍1.0.28，未提交／推送／发布。

Local **1.1.149** passed strict iOS/Android builds, TypeScript, ESLint and **210 suites /1802 tests**, including46 new regressions. The dedicated portrait picker now uses one root-owned250/200ms controller with proportional reverse, direct intrinsic Yoga sizing, original curve/Split mapping and separate entrance spring. It removes the JS-measurement fallback and second snap from this picker. Vertical activation, drag thresholds, cancellation, reverse interruption and disposed-event guards are covered;cover restoration remains an explicit adapter choice.

Unchanged Flutter curve/position methods executed24cases/792samples, plus4fixed-metric installed Yoga C++ cases. Independent review closed both Important findings. These bounded adapters do not establish the original full Flutter/native pipeline. The owned simulator actually runs149, retains11history rows and opened/completed an existing8-second cached player item. Dedicated sheet opening was not confirmed, and the final read-only observation drifted to another device;input stopped. **Full UI/interaction1:1,features and crawler migration remain incomplete.** Native sheet/gesture/font/layout/Material/performance,D2 real service and remaining player/API/crawler/platform requirements stay open,along with4network and9+9shader counterexamples at the original2/255 criterion.658source files/native projects unchanged,three QRs match149,remote1.0.28;no commit,push or publication.

证据 / Evidence: `.htyf-migration/evidence/sheet149-data.json`, `sheet149-source-contract.json`, `sheet149-code-review.json`, `flutter-reference/sheet149-position.json`, `sheet149-yoga-layout.json`, `native-ui149.json`, `frozen-build-1.1.149.json`, `final-check149.json`. Historical148checker remains unchanged;its pre149green result and338-file target archive are preserved by the incremental149check.



<a id="danmaku150"></a>

## 弹幕数据与缓存 1.1.150

本地 **1.1.150** 已通过严格 iOS／Android 构建、TypeScript、ESLint 和 **212 套件／1961 项测试**，新增159项回归。对齐了原版按标题识别在线集号、离线原始集号、自动弹幕ID、原始数据解析与缓存格式、逐批去重及异常时保留已加入内容的行为；讨论区使用同一集号。离线补拉成功后按仍存在的下载记录写入原下载目录，切集或退出播放器不再丢失该缓存。

原版 Dart 执行120组参考场景（46组预期失败），使用固定版本 MobX，并明确标记传输、颜色类型、画布及下载仓库等替换边界。独立代码复核已修复缓存写入被播放器会话条件错误拦截的问题；这些结果不代表真实 D2 服务、原生网络或完整 UI 一致。独立模拟器菜单实际确认149，已点击150本地更新，但随后界面连接跨设备；150运行、弹幕面板及对应交互仍未验收。

**完整 UI／交互1:1、功能和爬虫迁移仍未完成。** 下载开始独立抓取弹幕、真实服务／网络时序、弹幕调度、播放器其它功能、全部页面和平台流程继续处理。4个网络时序反例及shader原始9组／25,216像素、重放9组／25,086像素差异保留，2/255阈值未放宽。658个 Flutter 源文件和原生工程保持不变；三个二维码对应150，远端仍1.0.28，未提交／推送／发布。

Local **1.1.150** passed strict iOS/Android builds, TypeScript, ESLint and **212 suites /1961 tests**, including159 new regressions. Automatic episode identity, raw comments/cache formats, per-completion batch deduplication, partial application on errors and discussion identity now follow the source. Successful offline fallback writes to the surviving download record's original directory independently of the player session.

120 original Dart reference cases include46 expected failures with explicit adapters and pinned MobX. Independent review closed the cache ownership finding. The owned simulator confirmed149 and accepted the150 update action, but later UI observation drifted to another device;150 runtime and native picker interactions remain unverified. **Full UI/interaction1:1, feature and crawler migration remain incomplete.** Download-start fetching, real services/network timing, scheduling and remaining original/native/platform scope stay open. Existing4network and9+9shader failures remain under the original criteria.658source files/native projects unchanged;three QRs match150,remote1.0.28;no commit,push or publication.

证据 / Evidence: `.htyf-migration/evidence/danmaku150-data.json`, `danmaku150-source-contract.json`, `danmaku150-code-review.json`, `native-ui150.json`, `frozen-build-1.1.150.json`, `final-check150.json`, `test-support/source-danmaku150/provenance.json`.



<a id="download151"></a>

## 下载弹幕独立抓取 1.1.151

本地 **1.1.151** 已通过严格 iOS／Android 构建、TypeScript、ESLint 和 **213 套件／2005 项测试**，新增44项回归。下载任务现在会独立获取并缓存弹幕，不再依赖此前播放过该集；视频下载可先完成，较晚返回的弹幕继续按原版规则处理。目录最多检查10次，每次未就绪等待3秒；暂停、失败或记录移除时退出。抓取按新增已解析任务／实际解析成功时的设置触发，恢复已有地址的任务不重复抓取；空地址和弹幕失败不影响原有错误／下载流程。

原下载目录用于缓存、恢复与删除，并兼容旧版包含字面百分号的路径。独立复核发现并修复了旧路径误解码、恢复重复抓取及空地址误触发三处问题。执行了原版异步抓取／文件写入方法和状态常量的15个参考场景；定时器、仓库和传输等替换边界已记录，不代表完整原生下载器或真实服务验收。

**完整 UI／交互1:1、功能和爬虫迁移仍未完成。** 当前原生菜单实际确认仍以149为准，150仅执行更新操作，151运行与下载弹幕流程未验收。原版分离的解析／传输队列、完整播放器和全部页面、字体／Material／布局／手势、服务／网络／平台流程继续处理。4个网络时序反例及shader原始9组／25,216像素、重放9组／25,086像素差异保留，2/255阈值未放宽。658个Flutter源文件及原生工程未改，三个二维码对应151；本地包字节与iOS产物一致，远端仍1.0.28，未提交／推送／发布。

Local **1.1.151** passed strict iOS/Android builds, TypeScript, ESLint and **213 suites /2005 tests**, including44 new regressions. Fresh resolved downloads now fetch raw comments independently of prior playback and media completion. The job preserves10live-directory checks with3000ms waits, status/removal guards, trigger-time settings and failure isolation. Saved-URL resumes do not refetch. Original directories and legacy raw percent paths are preserved for caching, resuming and deletion;independent review closed3findings.

15cases executed the original extracted async/writer methods andstatus constants, with explicit timer/repository/transport adapters. **Full UI/interaction1:1,feature andcrawler migration remain incomplete.** Actualownedruntime remains149;150updatewasattempted,151native wasnotaccepted. Fullresolver/transferqueue behavior,player/pages/Material/font/layout/gestures/services/network/platform scope andexisting4network/9+9shader counterexamples remain open under unchanged criteria.658source files/native projects unchanged,three QRs match151,localbytes matchtheiOSartifact,remote1.0.28;no commit,push orpublication.

证据 / Evidence: `.htyf-migration/evidence/download151-data.json`, `download151-source-contract.json`, `download151-code-review.json`, `native-ui151.json`, `frozen-build-1.1.151.json`, `final-check151.json`, `test-support/source-download151/provenance.json`.



<a id="clock152"></a>

## 播放器弹幕调度 1.1.152

本地 **1.1.152** 已通过严格 iOS／Android 构建、TypeScript、ESLint 和 **216 套件／2210 项测试**，新增205项回归。弹幕改用独立的一秒定时器与逐条延迟回调，不再等100ms画布轮询投递；同秒三条的延迟为0／333／666ms。按原版先把时间偏移四舍五入到毫秒，再做Duration／int64计算；缓冲允许排队、到期时决定是否投递。来源／颜色在排队时确定，播放／缓冲／开关／代次／owner／屏蔽在到期时检查；seek使旧回调失效，HUD／尺寸清画布保留回调。

原版代码执行156组时间计算、15组延迟计算和17组调度场景，共188组；独立复核的240项检查及TypeScript通过，未发现严重或重要代码问题。定时器、原生位置／播放器、画布及非弹幕周期工作有明确替换边界；restart方法仅提取、未执行。测试对Jest嵌套零延迟定时器的一虚拟刻度差异作明确记录，333／666ms没有轮询容差；这些结果不代表物理计时或原生帧一致。

独立「Kazumi UI 验证」已通过菜单确认实际运行 **152**，原11条历史保留，既有8秒离线缓存进入并播放完成。实际打开了弹幕源面板，验证了搜索失败状态、返回后保留关键词／最近搜索及底部取消关闭。**真实D2成功结果、弹幕字形／时序和完整UI／交互1:1仍未验收；功能和爬虫迁移仍未全部完成。** 其余PlayerItem缓存设置、完整seek／键盘定时器重启、画布运动／暂停切换／布局／字体／手势／性能、全部页面／服务／下载队列／平台流程继续处理。4个网络时序反例及shader原始9组／25,216像素、重放9组／25,086像素差异保留，2/255阈值未放宽。658个Flutter源文件和原生工程未改；三个二维码对应152，本地包字节匹配iOS产物，远端仍1.0.28，未提交／推送／发布。

Local **1.1.152** passed strict iOS/Android builds, TypeScript, ESLint and **216 suites / 2210 tests**, including 205 new regressions. A separate 1000 ms interval and per-comment timers replace polling for admission. Three-comment delays are 0/333/666 ms. Timeline rounding, Duration/int64 arithmetic, buffering versus pause, and the guards applied when scheduling or delivering now follow the inspected Source paths. The 188 original reference cases use explicit adapters. Independent review passed 240 focused checks and TypeScript with no Critical or Important findings. The extracted restart method remains unexecuted; virtual zero-delay timing does not prove physical frame timing.

The owned simulator actually runs 152, preserves 11 history rows, opens and completes an existing 8-second offline clip, and opens the portrait picker. Search failure, returning with the keyword and recent history, and footer cancellation were observed. **Real D2 success, native comment rendering and timing, full UI/interaction 1:1, features and crawler migration remain incomplete.** Other cached settings, full seek and keyboard timer restart, canvas motion, layout, fonts, gestures, performance, all original pages, services, download queues and platform flows remain open. The existing 4 network and 9+9 shader counterexamples retain their original criteria. All 658 source files and native projects are unchanged. Three QRs match 152, local bytes match the iOS artifact, and the remote release remains 1.0.28. No commit, push or publication.

证据 / Evidence: `.htyf-migration/evidence/clock152-data.json`, `clock152-source-contract.json`, `clock152-code-review.json`, `native-ui152.json`, `frozen-build-1.1.152.json`, `final-check152.json`, `test-support/source-clock152/provenance.json`.



<a id="canvas153"></a>

## 播放器弹幕画布／设置1.1.153

本地 **1.1.153** 已通过严格 iOS／Android 构建、TypeScript、ESLint 和 **219 套件／2274 项测试**，新增64项回归。补回播放器内独立的“弹幕设置”面板，按 Flutter 提供“外观／播放”双页、字号／透明度／区域／行距／类型、停留时间／跟随倍速、简繁转换，以及时间校准和屏蔽规则入口。当前画布与全局默认值分开，播放器首次有效初始化时缓存选项；面板修改立即应用，透明度保留原始值而持久化到两位小数。时间校准保留±180秒、逐秒按钮、36档滑块、恢复同步和初始化纠正后的下一帧失效回调。切换播放器后，旧面板不能再开始写入设置或屏蔽规则；已开始的屏蔽仓库写入保持原语义。

45组原 Dart 参考执行覆盖32组画布／设置与13组时间校准；显式替换了存储、紧凑布局、画布选项桥及帧队列，未执行完整 Flutter 控件或真实画布绘制。独立审查101项专项检查通过，修复1项旧屏蔽面板回调问题。完整验证首次在Node24.19的V8垃圾回收阶段段错误退出；失败记录保留，使用本机已有Node24.18重跑全部检查通过。**完整UI／交互1:1、功能与爬虫迁移仍未完成。** 原版完整“更多”弹出菜单、seek／键盘定时器重启、原生字体／轨道／尺寸变化／逐帧回收／像素／手势／性能和全部原有页面／功能／服务／平台流程继续处理。4个网络时序反例、shader原始9组／25,216像素和重放9组／25,086像素差异保留，2/255阈值未放宽。

独立「Kazumi UI 验证」菜单确认实际运行153，11条历史保留，既有8秒离线缓存进入并完成播放。当前通用播放设置面板已打开，但专用双页弹幕设置及校准／屏蔽原生跳转尚未验收：工具滚动报窗口定位错误，离屏点击未到达目标；未将其记为通过。 658个Flutter源文件和原生工程未改；三个二维码对应153，本地包字节匹配iOS产物，远端仍1.0.28，未提交／推送／发布。

Local **1.1.153** passed strict iOS/Android builds, TypeScript, ESLint and **219 suites / 2274 tests**, including64 new regressions. The dedicated in-player danmaku sheet now provides the original appearance/playback pages, current-canvas controls, duration/follow speed, conversion and separate offset/shield destinations. Canvas options are owned by the first valid player initialization rather than live global defaults. Offset normalization, deferred initialization invalidation, one-second buttons,36 slider divisions and reset follow the inspected Source. Obsolete sheet callbacks cannot begin writes; repository writes already started retain their original semantics.

The45 actual Dart scalar cases use explicit storage, compact context, option bridge and frame-queue adapters. They do not establish full Flutter-widget or native canvas equivalence. Independent review passed101 focused checks and found one shield-lifetime issue, now fixed. The first full run crashed in Node24.19 V8 garbage collection; that failure is retained, and all checks passed under installed Node24.18. **Full UI/interaction1:1, feature and crawler migration remain incomplete.** The complete more-menu, seek/keyboard restart, native fonts/tracks/resize/frame retirement/raster/gestures/performance and all remaining original scope stay open. Existing network and shader counterexamples retain the same acceptance criteria.

The owned simulator menu confirms153, with11 retained histories and the existing8-second cached clip opening and completing. The generic tools sheet opens, but dedicated danmaku pages and offset/shield native flows remain unaccepted because scrolling/window mapping and offscreen actions did not reliably reach the intended entry. All658 Source files and native projects remain unchanged. Three QRs match153; local bytes match the iOS artifact; remote remains1.0.28. No commit, push or publication.

证据 / Evidence: `.htyf-migration/evidence/canvas153-data.json`, `canvas153-source-contract.json`, `canvas153-code-review.json`, `canvas153-verify-crash.json`, `native-ui153.json`, `frozen-build-1.1.153.json`, `final-check153.json`, `test-support/source-canvas153/provenance.json`.



<a id="menu154"></a>

## 播放器菜单／定时关闭1.1.154

本地 **1.1.154** 已通过严格 iOS／Android 构建、TypeScript、ESLint 和 **225 套件／2320 项测试**，新增46项回归。播放器“更多”改为 Flutter 原版紧凑／宽屏弹出菜单，恢复比例、倍速、超分辨率选项和独立弹幕设置入口；宽屏保留独立设置按钮及原SVG。当前比例与默认倍速在每次播放初始化开始时读取，修改全局默认值只影响下一次初始化。菜单、子菜单、拖动控件及失效回调按所有权管理；已有 PiP、截图、下载、轨道和本地弹幕工具继续可达，其完整原版HUD／详情界面仍需迁移。

定时关闭按原服务逐秒递减，补回到期暂停、不可点击遮罩关闭的提示、重复、取消、自定义时分滚轮及零时长校验。25组实际原 Dart 执行覆盖13组定时与12组菜单标量场景；Flutter控件、原生滚轮投影／惯性、实际时钟及画面不由这些替身证明。独立审查修复2项功能入口问题和1项尺寸／拖动生命周期问题。首次全量保留1项旧比例测试失败；核对原初始化代码后修正预期，原媒体／buffer／4:3尺寸断言保留，重跑全部检查通过。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。** 完整播放器HUD、宽屏编辑、视频详情／日志、seek／键盘、一起看／投屏／外部播放／GPU流程、原生字体／轨道／尺寸／逐帧／像素／手势／性能以及全部原有页面／服务／平台流程继续处理。4个网络时序反例、shader原始9组／25,216像素和重放9组／25,086像素差异保留，2/255阈值未放宽。

独立「Kazumi UI 验证」已出现1.1.154更新提示；本次最后确认的实际运行版本仍为1.1.153。界面连接在点击期间反复跨到其他窗口，154安装完成、历史保留、新菜单／双页弹幕设置／定时滚轮及到期交互均未取得原生验收，不把更新提示当作运行成功。 658个Flutter源文件和原生工程未改；三个二维码对应154，本地包字节匹配iOS产物，远端仍1.0.28，未提交／推送／发布。

Local **1.1.154** passed strict iOS/Android builds, TypeScript, ESLint and **225 suites / 2320 tests**, including46 new regressions. The original compact/wide player popup, current aspect/speed choices and direct dedicated danmaku settings are restored. Wide controls use the exact original settings SVG. Aspect and default speed are captured at playback initialization start. Menu, scrub and obsolete callbacks retain ownership guards. Existing PiP/capture/download/track/local-danmaku tools remain reachable while the full original HUD/info UI is still being ported.

The original periodic shutdown path now includes expiry pause, non-barrier dismissal, repeat, cancel, custom hour/minute wheels and zero-duration validation. The25 actual Dart cases cover13 timer and12 menu scalar scenarios with explicit platform/widget adapters. They do not prove native wheel projection/physics, physical clocks or Flutter rendering. Independent review fixed two Important reachability issues and one geometry/scrub-lifetime issue. The first full run retained one obsolete live-aspect test expectation; after checking the Source initialization boundary, the test was corrected without dropping media/buffer/4:3 assertions, and all checks passed.

**Full UI/interaction1:1, feature and crawler migration remain incomplete.** The full player HUD, wide editor, info/log diagnostics, seek/keyboard, Syncplay/casting/external/GPU workflows, native fonts/tracks/resize/frames/raster/gestures/performance and all remaining original scope stay open. Existing network and shader counterexamples retain their acceptance criteria.

The owned Kazumi simulator visibly detected1.1.154, but the last confirmed runtime remains1.1.153. Shared-window routing drifted during actions;154 installation/history preservation, new popups, dedicated danmaku pages, timer wheels and expiry interactions remain natively unaccepted. An update prompt is not runtime proof. All658 Source files and native projects remain unchanged. Three QRs match154; local bytes match the iOS artifact; remote remains1.0.28. No commit, push or publication.

证据 / Evidence: `.htyf-migration/evidence/menu154-data.json`, `menu154-source-contract.json`, `menu154-code-review.json`, `native-ui154.json`, `frozen-build-1.1.154.json`, `final-check154.json`, `test-support/source-menu154/provenance.json`.



<a id="hud159"></a>

## 播放器HUD／交互1.1.159

本地 **1.1.159** 已通过严格 iOS／Android 冻结构建、TypeScript、ESLint 和 **230 套件／2434 项测试**，新增114项回归。补入 Flutter 原版快进／亮度音量／长按倍速三类HUD，保留隐藏时显示值、格式、图标、颜色、裁剪／阴影与动画常量。拖动和进度条共用暂停、预览、移出取消／移回、串行提交、恢复及失效回调生命周期；直接跳转期间旧进度不再覆盖预览和历史。精确音量按80ms同步，切集清理旧计时器；初始化缓存手势／长按／自动播放默认值。

初始续播定位纳入受控队列，完成后才显示就绪控件；原生命令拒绝不能冒充初始化成功。真实React Native响应器和Pressability验证了水平轴、跨集旧长按／点击清理、长按移出与读屏点击入口。67组实际原Dart场景覆盖HUD状态／seek／几何／音量／重启方法；另执行12组本机CoreMedia转换并重放。独立复审修复11项Important与3项Minor，当前审查范围没有遗留阻断。保留了首次类型错误、旧测试缺少完成事件、原生截断和手势生命周期等失败记录；不把后补回放伪称先写测试。

**完整UI／交互1:1、功能与爬虫迁移仍未完成。** 公共Float精度无法证明精确CMTime一致，播放中的位置查询和命令也不是原子操作；真实暂停／播放完成、Android回调及媒体竞态尚未验收。完整播放器右侧控件、宽屏编辑、视频详情／日志、键盘及完整周期工作、一起看／投屏／外部播放／GPU、其余全部UI／功能／爬虫／下载／平台流程继续处理。4个网络时序反例、shader原始9组／25,216像素及重放9组／25,086像素差异保留，2/255阈值未放宽。

当前独立「Kazumi UI 验证」设备清单显示Shutdown；本轮CUA连接到了其他模拟器，Window菜单操作被路由成其他宿主菜单，随后停止输入。未启动设备或改动其他设备数据／进程；新包实际运行、HUD／手势／媒体交互仍未原生验收。历史最后确认的Kazumi版本为153。 658个Flutter源文件和原生工程未改。三个二维码对应159，本地服务包与iOS产物字节一致；远端目前为1.1.158，159没有上传，本轮未提交／推送／发布。155是本轮HUD工作流及证据文件名，实际交付候选版本以159构建回执为准。

Local **1.1.159** passed strict frozen iOS/Android builds, TypeScript, ESLint and **230 suites / 2434 tests**, including114 new regressions. The three original seek, brightness/volume and held-speed HUDs now retain Source display state, formatting, icons, theme roles, clipping/shadows and animation constants. Surface and progress inputs share pause/preview/cancel/serial commit/resume ownership. Old progress/history ticks are gated during direct seeks;80ms volume sync and init defaults have explicit lifecycle boundaries.

Owned resume initialization gates readiness and cannot treat rejected commands as success. Actual RN responder/Pressability handlers cover axis capture, replaced-pointer cleanup, held movement and accessibility clicks.67 actual Dart scenarios and12 actual CoreMedia conversion cases have explicit adapters and replay evidence. Independent review closed11 Important and3 Minor findings. Retained failures distinguish type/test-event adaptation and actual native conversion/lifecycle bugs; post-review RED replay is labeled honestly.

**Full UI/interaction1:1, feature and crawler migration remain incomplete.** Public Float precision cannot prove rational CMTime equality; playback position reads and commands are not atomic. Native pause/play completion, Android callbacks, gestures, frames/raster/physical behavior and media races remain unaccepted. Full right controls/wide editor/info/logs/keyboard/polling, Syncplay/cast/external/GPU, all remaining original pages/features/crawler/download/platform scope and existing network/shader counterexamples remain active under unchanged criteria.

The owned Kazumi device currently reports Shutdown. The bounded CUA connection reached another simulator and misrouted a Window-menu action to its host menu, then input stopped. No new runtime/HUD/gesture/media acceptance is claimed; historical153 remains the last confirmed Kazumi runtime. All658 Source files and native projects remain unchanged. Three QRs match159; served local bytes match iOS. Remote is1.1.158;159 was not uploaded. No commit, push or publication was performed in this repair turn. HUD155 is a workstream/evidence name;159 is the actual built candidate.

证据 / Evidence: `.htyf-migration/evidence/hud159-data.json`, `hud159-source-contract.json`, `hud155-code-review.json`, `native-ui155.json`, `hud155-version159.json`, `frozen-build-1.1.159.json`, `final-check159.json`, `test-support/source-hud155/provenance.json`.

