# Source shield state/repository/commit reference

From the target root run `node scripts/generate-shield-reference.mjs` with the pinned Dart3.13.7 SDK. It reads the Flutter source without modifying it and executes complete unchanged state, validation, repository, serial-queue and remote-committer bodies. Only imports are rewritten. Explicit adapters provide in-memory Hive/settings/logger, a fixed clock and supplied device ID; native Random.secure, Flutter widgets, Dio and servers do not run.

254 cases cover160codec/merge scenarios,54repository edit/restore/corruption/event sequences and40remote-committer fault traces. `provenance.json` hashes originals, copies, adapters and probe. Tests compare actual target functions and repository operations against these outputs. Older HTYF metadata adaptation has separate target tests and is not attributed to Flutter.

原Flutter文件只读；参考执行完整Source方法。Hive/时钟/日志由明确适配器提供，设备ID预设，未执行原生随机数、Flutter界面或网络。254组结果用于核对完整状态/仓库/远端提交控制流；不等同设备或真实云盘互通验收。
