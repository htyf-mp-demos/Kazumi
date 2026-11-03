# Public provider and expression reference, 173 / 174

18 public upstream rules were fetched without changing user storage. Target and
unchanged Source engines searched `海贼王`, then requested chapters for the first
result, using anonymous process-only cookie/header/config ports. Source and target
live executions are separate requests: target 15 searches / 14 chapters; corrected
Source 16 / 15. `sorani` errors and `xfdmnext` transport outcomes differ. One
explicit target retry of `xfdmnext` also failed. These differences remain open.

The initial Source recorder failed inside its own Map interceptor. Those outputs
are retained under `evidence/provider173/superseded-recording-type`; they are not
Source application failures. The typed recorder was checked on AGE before the
corrected 18-rule execution. No original Source file was edited.

`replay/` contains 31 captured, content-decoded HTTP payloads from the target live
run; the two network failures have no payload and are excluded explicitly.
`replay-extra/` contains two separately declared xfdmnext payloads from Source's
successful live run, re-encoded from Dio's decoded text. All 33 cases match the
actual original default executor/Dio and both production target branches (Fetch
and RN-XHR-JS with a Node HTTP bridge), including outcomes and logs. The two
replays issued 99 loopback HTTP requests. This does not establish TLS, compressed
wire bytes, native cookies, CAPTCHA, video, or native transport parity.

`expression/` declares 16 public XPath queries against the real original VM
selector / expressions packages. Seven pre-fix string escape differences are
retained separately; all 16 match after the lexical fix. Expected results come
from the original VM, not a replacement evaluator.

Local reproduction (from the target, Node 24.18.0; live scripts contact public
services, replay scripts use loopback):

```sh
node .htyf/provider173-live.cjs
node .htyf/compare-provider173-replay.cjs
ENGINE171_CASE_DIRECTORY=test-support/source-provider173/replay-extra/ ENGINE171_EVIDENCE_PREFIX=provider173-replay-extra node .htyf/compare-provider173-replay.cjs
XPATH172_REFERENCE=test-support/source-provider173/expression/ XPATH172_PREFIX=provider173-expression node .htyf/compare-xpath172.cjs
npm test -- --runInBand __tests__/provider173-expression.test.ts __tests__/provider173-replay.test.ts
```

Original raw declarations, outcomes, requests and failed attempts are retained.
`provenance.json` pins the recorded inputs; rerunning live services can change
their responses. 174 additionally changes only the search container's accessibility
grouping so its editable field and action buttons remain individually exposed.
Neither these references nor successful builds establish full UI 1:1 acceptance.
