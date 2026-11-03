# Original download danmaku async reference

15 declared cases execute the unchanged `_fetchAndCacheDanmakuAsync` and `_writeDanmakuToFile` methods, plus unchanged `DownloadStatus` int constants extracted from the recorded Flutter source. Original150API/DTO/raw-entry code executes against declared raw JSON fixtures. Temporary files use actual Dart FileIO.

Explicit adapters: virtual Zone Timer (including the initial zero-delay Future), live repository/model snapshots, logger capture, canned raw transport and150Color type shell. Target queued/complete fixture names map explicitly to original pending/completed int constants. This is not the original complete downloader, resolver pool, repository/Hive, native scheduler, real HTTP/auth or native UI acceptance. Paused/failed/missing records skip;10empty checks wait3000ms each andneverread an11th. Raw duplicate/unknown/negative/empty-text entries persist unchanged.

The first driver snapshot did not await the actual tenth-case FileIO completion. The final driver waits for the original completion logger for expected successful writes; statuses now use original int constants instead of an enum adapter. Only the final results are used.

Run from target:
`python3 .htyf/prepare-download151-reference.py`
`.htyf/tools/dart-3.13.7/dart-sdk/bin/dart --packages=.htyf/download151-reference/.dart_tool/package_config.json .htyf/download151-reference/probe.dart test-support/source-download151/cases.json test-support/source-download151/results.json`
