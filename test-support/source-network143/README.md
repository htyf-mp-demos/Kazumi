# Source network143 cancellation and timing

Run from the verified existing HTYF target:

```sh
node .htyf/compare-network143.cjs
node_modules/.bin/jest --runInBand __tests__/source-network143.test.ts __tests__/source-http137.test.ts __tests__/source-api132-reference.test.ts
```

The comparison binds a disposable HTTP server to a random127.0.0.1port. It
executes cached Dio5.11.0, as pinned by original pubspec.lock, through the real
DartIO HttpClient on nine loopback cases. NetworkErrorMapper and
NetworkException are unchanged copies of the original source. The12s
connect/receive options are explicitly constructed from inspected Source
configuration, not execution of the whole DioFactory/PluginSiteClient stack.
Unused connectivity_plus is an explicit throwing stub; no unknown/network-label
case is covered. One additional connection-timeout case replaces only
HttpClient.openUrl with a13s Future; it executes the actual Dio12s timeout but
is not a real socket-connect timing test.

The target comparison executes the production requestSourceSiteText and
abortableRequest through pinned Babel and actual Node Fetch sockets. This is
not native RN Fetch, which resolves only after XHR.onload. Nine target cases
and nine Source cases produce18actual loopback requests. Method/form body,
HTTP bad-response body/status, cancellation before headers/during body,
13s header/body gaps and27s continuously receiving body are retained.
Observed timeout intervals are declared11.5–13.5s around the Source12s deadline,
with exact outcome/body/error requirements. Scheduler jitter tolerance is not
permission to change clocks or accept native equivalence.

Four Source-vs-target outcome differences remain: slow headers, long continuous
body, first-body gap and quiet body gap. Their original before-cancel receipts,
outputs and code hashes are retained. Production still has a15s total budget;
this checkpoint does not implement Source phase clocks. Do not label headers
as connection completion or rename that total budget as a Source phase timer.

The cancellation mismatch is corrected: caller abort becomes Source
NetworkException.cancel with its original message/toString. The caller reason
is retained inside a clearly identified fetch-adapter rawError, never
fabricated as DioException. Before-fetch cancellation performs no request;
ignored platform fetch/body cancellation is raced, late completions consumed,
API raw response publication suppressed and timers/listeners cleaned up.
Only the external owner signal proves cancellation. The unresolved internal
15s deadline keeps its existing classification.

Eleven regression tests first failed10/11against142for missing Source
cancellation behavior (the internal-budget negative case already passed),
then pass after the scoped fix. Actual loopback cancellation before headers
and during the body also matches Source public error type/text and retains
the caller cause. Native network/JSI/glyph/gesture/UI acceptance, full crawler
semantics/live providers/URI,phase clocks and all original UI/N1–N10 scope stay
open. No native source,source Flutter files,external accounts or remote release
were modified. The initial Dart analyzer could not write its user cache in the
sandbox; direct Dart compilation/execution succeeds and is the reported proof.
