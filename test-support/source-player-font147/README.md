# PlayerItem font ownership trace147

The retained Dart files are byte-identical Source files, not an executable Flutter oracle. The before-audit records their hashes and the explicit RN initialization-event adaptation before tests or production changes.

Source trace: VideoPage._buildPlayerBody conditionally creates PlayerItem only when playback.loading is false; VideoPageController.changeEpisode stops playback before parsing; stop/resetForInit set loading true; PlayerController.init sets loading false after native open/platform setup or owned initialization error. PlayerItem.initState reads useSystemFont once, and DanmakuOption.fontFamily uses that field. Parsing, buffering, enabled flag and route lifetime are different owners.

Target tests exercise real React components and settings/runtime; native Video, native font provider/SkParagraph and unrelated presentation dependencies are test adapters. onLoad/error is the available target init-completion boundary. Exact Source open timing, native glyphs/metrics/raster/JSI/frame timing are pending. No synthetic Dart lifecycle or model snapshot is reported as Source execution.
