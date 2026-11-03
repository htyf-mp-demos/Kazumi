# 分集讨论选择行参考 / Discussion episode row reference

162 组实际 Dart 布局／干布局／基线结果使用未修改的原 Flutter
RenderListTile／TitleAlignment 提取方法。文件与既有收藏同步参考逐字相同；
本组输入针对没有 leading、24 号 trailing、8 内部最小垂直间距、14 号
labelLarge 标题和 16 号 bodyLarge 副标题，包含单行／多行、宽度、缩放、
缺省／实际基线和 RTL。

162 actual Dart layout/dry-layout/baseline results execute unchanged extracted
original RenderListTile/TitleAlignment methods. Source/probe bytes match the
existing collect-sync reference. Inputs cover no leading,24point trailing,
8point internal vertical minimum,14point labelLarge title and16point bodyLarge
subtitle, single/multiline, widths/scales/default/actual baselines and RTL.

```bash
python3 .htyf/generate-episode133-reference.py
node_modules/.bin/jest --runInBand __tests__/source-episode-listtile-reference.test.ts
```

段落／RenderBox／约束边界为明确适配器，不能视为完整 Flutter 组件树、
原生字形／布局／墨水／焦点／帧或全部分集讨论流程验收。
Paragraph/RenderBox/constraints are explicit adapters. This does not validate
the full Flutter widget tree, native glyphs/layout/ink/focus/frames or the full
discussion workflow.
