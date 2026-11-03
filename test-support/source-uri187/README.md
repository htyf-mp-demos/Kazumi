# Source URI contract187

The production candidate executes the complete original `normalizeEpisodeUrl` and the pinned Dio5.11.0 `RequestOptions.uri` getter, plus Dart URI primitives for the actual request, POST-query, chapter-page, host and validation callsites. The reference runner uses real original Dart VM/Dio, with no network.

232original +108port-boundary +726extended +120adapter cases all match. Their declarations and reference outputs are retained separately. The442production crawler-entry cases plus2actualRNURL regressions originally produced284failures/160passes; the focused7-suite685-test run passes after integration. These checks do not prove all UI/native/transport parity. Independent review additionally supplied15,368actualDartoperations (malformed Unicode/percent input and deterministic randomized authorities/ports); root replay through production TS exports has zero differences, preserved under `.htyf-migration/evidence/uri187-review/` and `uri187-review-replay.json`.

The JS compiler's integer parser cannot represent the VM's int64 ports faithfully. Two private SDK integer entrypoints delegate to the already Source-verified `sourceRuleInt`; successful large ports remain BigInts internally, and original VM parser diagnostics reconstruct Dart FormatException values. This avoids URL-regex substitution/collisions. Public URI results are strings, booleans or ordered query pairs.

The final private runtime passes1186operations while476host objects are nonextensible and their descriptors/global descriptors are checked after each operation. This is isolated Node VM evidence, not Hermes execution. Generic query-entry mapping added one compiler `Function.prototype.call$1$1` write: the initial guard rejected it, its complete body was reviewed and it is redirected to the same private prototype. All earlier prototype outputs/failed guard logs remain unchanged.

The first726case comparator read JSON through Node require, losing numeric-key input order. Its285/220differences are preserved. The corrected comparator passes raw JSON through the actual production rule decoder; reference values and input bytes are unchanged. The first full check also exposed Node type imports in a test-only fixture loader; the CJS fixture IO boundary fixes that without new dependencies.

Reproduction (Node24; no install):

```sh
.htyf/tools/dart-3.13.7/dart-sdk/bin/dart compile js --csp -O1 .htyf/uri187-final/main.dart -o .htyf/uri187-final/compiled-original.js
node .htyf/patch-uri187-int-port.cjs --check
node .htyf/package-uri187-final.cjs
node .htyf/install-uri187.cjs --check
node .htyf/audit-uri187-runtime.cjs
node node_modules/jest/bin/jest.js --runInBand __tests__/uri187-native-url.test.ts __tests__/uri187-crawler-url.test.ts __tests__/uri187-query-boundary.test.ts
```

The compile input, compiler output, original Source/Dio hashes and adapter scope are in `provenance.json`. Dart BSD notices are included in the production module and copied to both bundles; Dio's existing MIT notice remains in docs/licenses/dio.txt.
