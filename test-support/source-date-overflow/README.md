# Core Dart date overflow reference

`node scripts/generate-date-overflow-reference.mjs` executes actual Dart3.13.7 DateTime.tryParse under Asia/Shanghai and records126parse/microsecond/year results. It covers the native signed64bit sum before timezone/range checks, including large-year wraparound and supported-date endpoints. No Flutter widget or installed-device timezone validation is implied.

126组直接执行Dart核心日期解析，包含64位整数溢出、微秒、边界和时区；不等同设备时区或界面验收。
