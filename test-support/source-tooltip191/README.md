# Tooltip 绘制坐标参考 / Tooltip paint-coordinate reference

本轮在既有提示状态机／positionDependentBox之上增加定位点适配：可见时挂载四个提示层角点、按钮中心和两条轴线端点，均为零尺寸、不可交互／不可访问性聚焦且禁止展平的视图。UI帧将这些点换算回所属层的局部坐标；原生测量失效或平面退化时隐藏，恢复后继续，不重播提示语。初始同步包围框回退移除，等待首个有效UI测量后显示，避免先闪在错误位置。

**不能把理想定位点测试当作原生透视验收。**独立审查确认锁定RN0.86.3的 `Transform::applyWithCenter` 仅使用向量x/y，不除以w；Reanimated4.7.1的 `measure` 经由该路径。适配能改善仿射缩放、旋转、斜切、翻转，但现有接口不能提供Flutter要求的透视绘制点。保留完整逆单应算法供能提供正确投影点的边界使用；实际原生透视、完整4D可见性及变换键盘仍有缺口。源码旁的 `TODO(htyf-native)` 指向迁移缺口文档。

The adapter samples zero-size overlay and anchor points while visible and resolves them in the owning overlay's local plane. Missing/degenerate measurements hide rather than retain stale positions; the first valid UI measurement is required before painting. Existing timing/gesture/announcement behavior stays independently tested.

**Ideal point ports are not native perspective evidence.** Pinned RN `Transform::applyWithCenter` drops homogeneous w, and Reanimated `measure` uses that path. Affine layout points can support scale/rotation/skew/reflection correction. Native projective points cannot be reconstructed faithfully from the current interface. The general inverse-homography algorithm remains available for a correctly projected point port, while native perspective, full4Dvisibility, transformed keyboard and all broader UI acceptance remain open.

## 原版来源 / Source provenance

`vendor/provenance.json`记录从已冻结的原Flutter调试kernel按原始URI与长度前缀提取的25个文件。24个vector_math2.4.2文件与原锁文件对应的公开归档逐字节相同，归档SHA-256为 `f36f9f3be64c6198714492bb455c11056e33e2f85d9a0b676a48301e44fdcf47`；完整许可保存在 `vendor/vector_math/LICENSE`，没有安装依赖。`vendor/matrix_utils.dart`同样来自原kernel。

`probe.dart`按字节保留完整原版 `RawTooltip._buildTooltipOverlay`、`MatrixUtils.transformPoint`、`positionDependentBox`；真实DartVM执行原版vector_math，控件/布局/MediaQuery为显式记录端口。31例包含30个选定场景及1个非共面深度反例。`source-results.json`中的定位点由Dart理想投影生成，**不是RN原生测量模拟**。30个选定结果与生产算法一致，非共面反例保留差异。原版控件、原生WebView/设备、手势arena、字体、语义/反馈及实际栅格不在这些端口内执行。

The25kernel-extracted files and unchanged complete methods are hash-traced. All24vector_math files match the Source-locked archive;the full license is retained without installing a dependency. The actual Dart VM executes the complete Source methods and math with explicit widget/layout ports. Thirty selected ideal-point outcomes match;one noncoplanar-depth counterexample remains different. These point samples are ideal Dart projections, not a model of RN native measurement, and do not establish widget/device/paint/gesture/accessibility parity.

## 回归与记录 / Regression evidence

实际React组件在修复前为 **23失败／8通过／31总项**。修复后理想端口的30项匹配及1项明确未解决的反例记录均通过检查，不能据此声称31项都与原版一致。旧提示回归保持原有数值和时序，更新测量端口以表示零尺寸点；3项原本检查静态style数组的用例改为在UI帧后检查合成样式，原失败日志及更改前测试保留。

最初提取器误把命名参数的花括号当成方法体，后续显式控件端口少了const构造及positionDelegate字段，第一次执行又漏传cases参数；这些夹具错误分别保留，均不是产品反例。首次全量类型检查发现测试NodeMock props为unknown，已在测试边界加入运行时类型检查。原产品反例为实际执行后的23项断言失败。

The real component initially reports23failures/8passes. The ideal-port checks retain30matches plus1explicit unresolved difference. Historical tests keep their numeric/timing expectations while sampling the composite UI-frame style and providing point measurements; pre-update fixtures/logs remain. Extractor/port/argument/typecheck mistakes are retained separately and are not counted as product failures.

## 复跑 / Reproduce

从 `htyf` 使用现有Node24和本地DartSDK，不安装依赖 / From the target with existing Node24/Dart:

```sh
python3 .htyf/extract-tooltip191-reference.py
python3 .htyf/prepare-tooltip191-reference.py
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart test-support/source-tooltip191/probe.dart test-support/source-tooltip191/cases.json /private/tmp/tooltip191-source.json
node .htyf/compare-tooltip191.cjs
npm test -- --runInBand __tests__/tooltip191-transform.test.tsx __tests__/tooltip176-icon.test.tsx __tests__/tooltip176-reference.test.ts __tests__/search175-icon.test.tsx
npm run verify
```

`compare-tooltip191.cjs`显式只比较理想投影端口，不证明锁定RN测量满足该投影约定。原生边界反例另行记录。完整迁移目标和所有未通过项目保持开放。

The comparator is explicitly an ideal-projection algorithm check. Pinned-native boundary counterexamples are separate. Full migration and every unaccepted requirement remain open.

## 已确认的原生算术差异 / Confirmed native arithmetic differences

`native-reference/`保留独立审查的完整C++方法、显式类型／树端口、两平台Float头、31×2结果、编译器信息和许可。完整原版 `applyWithCenter`、矩阵／向量乘法及 `Rect::boundingRect` 按字节保留；模型明确处理左上角transformOrigin的中心补偿。它没有建立真实UIManager树／Yoga／设备／JSI环境。Root另行重编译两份算术探针并核对全部62项输出，使用生产工具重新比较。

iOS模型的18个仿射场景在原1e-6逻辑点阈值内匹配，旧AABB算法其中12例不匹配；2个平面奇异场景隐藏。10个透视相关场景有7个明确差异，另3个公共父层恰好抵消，不表示透视边界已解决。`identity--perspective` 的原生模型结果为 `[100.224,229.824]`，原版为 `[97.78125,225.5625]`。初步审查举例漏掉中心补偿，完整C++执行值已取代该示意值。

Android Float32的仿射误差最大约4.2813e-5逻辑点。Root保留最初1e-6阈值，报告 **2/18匹配、16项数值差异**；没有为得到绿灯而放宽该门槛。审查附带1e-4／1e-3结果仅为精度诊断，不能视为完整原生验收。7个child-perspective差异在两端都保留。非共面行即使在丢弃深度的原生度量中恰好相同，也不计为解决4D缺口。

新增21个实际组件检查使用iOS C++度量端口：18仿射定位、2奇异隐藏和1明确保留透视差异；连同31个理想端口检查，共52项新增检查。**其中两项检查是验证已知缺口仍存在，不能计作原版行为匹配。**

The saved C++ probe uses complete byte-exact pinned methods with explicit type/tree/origin ports and actual platform Float headers. Root independently recompiles both binaries and replays all62outputs through production geometry. It is compiled arithmetic, not UIManager/Yoga/device/JSI execution. iOS matches18affine cases at the original1e-6threshold and fixes12historical AABB discrepancies. Seven child-perspective cases remain different on both platforms. Android Float32 reaches4.2813e-5error;the original strict gate remains2/18matches,with16numeric differences retained. Reviewer1e-4/1e-3diagnostics are not silently substituted for that gate. A coincident noncoplanar result never closes4Dparity.

Twenty-one additional real-component checks use the iOS arithmetic port:18affine,2singular and1retained perspective mismatch. Together with31ideal-port checks,there are52new checks. Two deliberately verify known limitations and must never count as Source parity. Native measurement, render, pointer, focus and full migration acceptance remain false.

可持久复跑的本地命令 / Durable local reproduction commands (macOS with existing Apple clang):

```sh
node .htyf/recheck-tooltip191-native.mjs
node .htyf/compare-tooltip191-native.cjs
```

审查原始 `native-reference/reproduce.sh` 保留其临时目录路径，只作为审查历史；上述新命令使用已保存的C++源码并在新临时目录编译，不依赖原临时目录或修改checkout。Source与native输入、严格差异和审查处置分别记录。

The original reviewer script retains its historical temporary paths. The durable root commands compile the saved C++ in a new temporary directory, compare retained outputs and replay production geometry without modifying checkout.
