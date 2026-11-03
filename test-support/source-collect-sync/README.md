# Flutter Bangumi merge reference

Run `node scripts/generate-collect-sync-reference.mjs` from the target root.
It verifies the original Source manifest, copies the complete merger/type/
mapping/priority bodies with only imports replaced by Dart parts, and invokes
the isolated Dart 3.13.7 SDK. TypeScript never generates the expected results.

750 cases cover every local/remote status pair, all three priorities, equal/
older/newer timestamps, missing sides, duplicate IDs, and ascending operation
groups. `probe.dart` explicitly adapts identity, date, remote and storage DTOs.
Only `planBangumi` executes: neither `mergeWebDav` nor Hive, actual remote DTO
decoding, HTTP/auth/rate limits, widget or native behavior are covered here.
Source and copy hashes appear in `provenance.json`.

The target's separate JSON WebDAV protocol still differs from the Source
Hive/event-log format (D1). Numeric/model and mocked renderer tests are not
device evidence or whole-app migration completion.
