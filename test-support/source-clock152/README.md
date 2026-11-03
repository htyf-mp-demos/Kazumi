# Original PlayerItem danmaku timing reference

156 Duration/offset/int64 cases,15 stagger calculations and17periodic/emitter scenarios execute the unchanged Source PlayerDanmakuController/Timeline andgeneratedMobX, plus exactextracted PlayerItem sourcefilter/type/emitter/getPlayerTimer methods andMyController shieldmethod. The driver deliberately supplies player state anditem source/color fields; it doesnotexecute full PlayerItem.initState/settings caching.

Virtual Zone timers record requested1000msperiodic events andeach Future.delayed deadline withchronologicalregistration order. Nativeplayer/state synchronization, non-emission history/audio/PiP/brightness/widget work andcanvascontent admission areexplicit adapters. Existing150Color/MobX/reference dependencies are reused without Source mutations. This is not native clock/frame/layout/gesture/JSI/network orfullplayer acceptance.

Success/error outcomes andSource arithmetic/entryorder/color/guard effects arecompared. Dart UnsupportedError versusJS diagnostictext remainsunaccepted. Sourcevirtualzero-delaycallbacksrun aftertheperiodicevent atthesametimestamp;JestnestedsetTimeout(0) firesonevirtualticklater. Testsdeclarethatadapter exactly forzero-delayentries,while333/666msnonzerodeadlines have notolerance. This isnot evidence of physicaltimer latency.

RN double seconds areexplicitly adapted totruncated/clamped signedmicroseconds;Source arithmetic consumesintegerDuration values. Actualnativeposition precision remainsunaccepted. OtherPlayerItem cachedsettings, interactive/keyboard timerrestart, canvasframe/raster/lifetimes/measurement/performance andwholeUI/functionality/crawler/native scopes remainopen. Existing147glyph assertions nowflush anactualasynczero-delaycallback;they retain theirpriorfont/measurement/clear/ownership contracts.

Run fromtarget:
`python3 .htyf/prepare-clock152-reference.py`
`.htyf/tools/dart-3.13.7/dart-sdk/bin/dart --packages=.htyf/clock152-reference/.dart_tool/package_config.json .htyf/clock152-reference/probe.dart test-support/source-clock152/cases.json test-support/source-clock152/results.json`

The original `_restartPlayerTimer` method is extracted unchanged but not invoked by these17scenarios. Interactive/keyboard timer-cancel/restart behavior remains unexercised andopen.
