# Source search contracts

`source-parser.dart` and `source-date-time.dart` contain the complete original
application code at source commit `8830e82`. Only the parser's import path is
changed to the isolated local date helper. Display helpers and the request-body
builder are extracted unchanged into probe parts. `extraction.json` records
original and copied hashes; regeneration refuses changed source copies.

```sh
node scripts/generate-search-reference.mjs
```

The generator uses the isolated Dart 3.13.7 SDK, empty package map and private
cache. Its 308 scenarios cover parsing, draft serialization, readable history,
filter summaries, effective dates, int64 lookup parsing and actual request
bodies. The copied Source currently passes month `startMonth - 1` to DateTime:
Q1 therefore yields December–March. This behavior is preserved and tested.
Integer ranges retain decimal strings to avoid JavaScript precision loss.
The transport encodes nonfinite doubles and negative zero explicitly so JSON
fixture serialization does not erase them.

Session tests separately exercise the Source controller's raw-count offsets,
three-page duplicate skip limit, deduplication, init/add ownership, stale
generations, zero-ID lookup and failed/empty/filtered distinctions. HTTP adapter
tests use mocked responses. Full Source BangumiItem malformed-schema parity,
real network behavior, UI, keyboard, gestures, accessibility and native layout
are not established by these fixtures.
