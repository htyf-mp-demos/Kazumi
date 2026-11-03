# iOS WebView Worker probe

This standalone development probe checks only worker mechanics. It is not a
script-source runtime and must not be shipped as an application entry point.

On the dedicated Kazumi UI verification simulator (iOS 26.5), using the
standalone RN app and the existing `react-native-webview` module:

- With `allowData={false}`, the worker imported an authored Blob ES module,
  its `fetch('data:...')` rejected under `connect-src 'none'`, an intentionally
  spinning worker was terminated, and a new worker imported the module. The
  visible result was `PASS module + network block + terminate + restart`.
- With `allowData={true}`, the same data fetch succeeded under
  `connect-src data:` and the other checks still passed. The visible result was
  `PASS module + network control + terminate + restart`.

The worker posts `started` before spinning; the parent terminates it after
receiving that message. This distinguishes successful interruption from a
worker that never started. Both cases used a full reload with the probe copied
temporarily into the watched `src/dev` path. The original application entry
point was restored and the simulator returned to the application afterwards.
The Metro debug project uses a symlinked `src` and may cache changes outside
that watched directory, so editing this file alone does not establish which
version ran.

For a repeat, temporarily copy `WorkerProbe.tsx` to the watched `src/dev`
directory and mount it in a development-only root; use the default for the
restricted run and pass `allowData` for the control run. Fully reload the
dedicated simulator between variants and restore the entry point afterwards.
Use only the authored probe code; it does not load third-party rule files.

This does not establish HTTPS blocking, every browser network API, process or
cookie isolation, memory limits, nested-worker termination, Android behavior,
or a secure runtime for untrusted rules. Production bridging and the drpy
engine remain unimplemented.

`ScriptWorkerProbe288.tsx` exercises the reusable experimental WebView host and
session rather than the standalone mechanism probe. On the same simulator it
displayed `PASS worker search detail play cancel` using an authored default
export module, the drpy result mapper, and a cancelled spinning call. Reproduce
by temporarily copying that file into the watched `src/dev` directory, mounting
it as the development root, then restoring the original root. Its cancellation
result proves the promise rejected; it does not independently verify the
terminated worker process or production sandbox safety.

`ScriptNetworkProbe289.tsx` tests the asynchronous Worker-to-RN request bridge.
Its explicit test handler permits only `https://api.bgm.tv/v0/subjects/1`, uses
an unauthenticated GET, and returns the response text to an authored test rule.
On the dedicated iOS simulator the display was `PASS network bridge: 第一次的親密接觸`;
the test then mapped a fixture episode and play result. The rule was synthetic;
the HTTP response alone came from the public service. The temporary development
root was removed afterwards. This is not a general request implementation or a
security approval for arbitrary domains, redirects, credentials or cookies.

`ScriptNetworkProbe290.tsx` uses the experimental XHR host implementation with
the same explicitly authorized public URL and an authored rule requesting
`buffer: 1`. On the dedicated iOS simulator it displayed
`PASS XHR binary bridge: 第一次的親密接觸`: the worker received a Uint8Array and
decoded the actual public response. The episode and playback result are test
fixtures. The normal app root was restored after the probe. Automatic redirects,
cookie isolation, native buffering, Android and arbitrary rules were not tested.

`ScriptCharsetProbe291.tsx` feeds constructed GBK bytes through the XHR-host
and worker bridge. On the dedicated iOS simulator it displayed
`PASS GBK worker decode: 你好`, after checking response-header precedence,
configured GB18030 and rejection of an unknown charset. The XHR in this probe
is a fixture; this does not verify an actual GBK website or Android. The
temporary development root was removed and the normal app home was restored.

`ScriptDrpy3Probe293.tsx` temporarily loads upstream drpy3 and its published
`百忙无果1.js` source through `buildDrpy3Bootstrap`. On the dedicated iOS
simulator it displayed `PASS official drpy3 search: 测试`: the actual rule
transformed a controlled fixture response into its search result, and the
engine returned a play plan. No site was contacted by this probe. In that run
no HTML parser was supplied and detail was not verified. The
source has no relative imports; arbitrary dependencies, security isolation,
drpy2, Android and integration into the app remain unverified.

`NitroNetworkProbe301.tsx` calls the optional NitroFetch client factory and
reports whether the native object can be created to a temporary loopback
server on port 55118. The dedicated iOS standalone app reported
`{"available":false}`. This verifies absence in that development build only;
it does not test redirects, cookies or any other host. The temporary entry and
copied probe were removed and the standalone app relaunched afterwards.

`NitroRedirectProbe302.tsx` and `nitro-redirect-probe-server.cjs` exercise the
same network bridge against loopback ports 55120 and 55121. A separate temporary
iOS RN build linked the host-listed NitroFetch 1.8.0 pod and used the distinct
bundle ID `org.kazumi.nitroprobe`; the mini-program and host native code were
not modified. With the old debug App stopped to prevent its Metro reload from
reporting, the dedicated simulator returned
`{"pass":true,"final":1,"denied":0,"cancelled":1,"cookieIsolation":true}`. The probe covers
authorized and denied redirects, fixture credential removal across ports,
302 no-follow, one non-UTF-8 binary body, rejected ambiguous ASCII bytes, and
server-observed cancellation. It also seeds a fixture Cookie using ordinary
RN networking and verifies the Nitro request neither sends nor overwrites it.
The isolated test App was removed, the original
debug App relaunched and the loopback service stopped. This does not verify
other apps' cookie stores, arbitrary binary responses, live sites or Android.

`ScriptDrpyNitroProbe303.tsx` loads the same official drpy3 and CCTV rule
recorded below using the per-hop Nitro client in the separately built iOS test
App. Initially, search succeeded but detail failed because the rule's request
URL contained a literal query space. After encoding spaces before authorization
and rerunning from a full App restart, the test process reported 11 search
results, 100 episodes for `新闻联播`, three playback candidates and nine HTTP
200 responses. It did not play a video or verify proxy/WASM functionality.
Generate `src/dev/Drpy3ProbeAssets303.ts` with the generator described below,
copy the probe into `src/dev`, mount it temporarily and run a loopback reporter
on port 55122. The upstream distribution is not included in the App, and the
probe is not its normal rule flow. Temporary assets and entry were removed;
the original standalone App was relaunched, but its window was not rechecked.

`ScriptQueueProbe304.tsx` temporarily mounts the real Worker host in the
dedicated iOS standalone App and connects it to `DrpySourceDriver`. Two
synthetic search/detail calls each wait 1.8 seconds; with a 3-second per-call
timeout both complete, a third queued detail call can be cancelled, and the
subsequent play call succeeds. The app reported
`{"pass":true,"cancelled":true,"search":1,"episodes":1,"play":1}`.
This verifies the tested Worker timing and mapping only; it does not exercise
the regular rule-management UI or a real source. The temporary dev entry and
probe copy were removed, the original app relaunched, and the loopback server
stopped; the relaunched window was not visually checked.

`ScriptRuleEngineProbe307.tsx` uses the same 303 assets and temporary iOS App,
but routes the real CCTV rule through `RuleEngine.search`, `fetchRoads` and
`resolveVideo` with candidate index 1. The loopback-only
`script-engine-probe-server.cjs` received `{"pass":true,"results":11,
"episodes":100,"media":true}` on the dedicated simulator. This checks a
resolved address, not video playback, normal installation, candidate selection
UI, proxy or WASM. The temporary dev files and App were removed, the reporter
stopped and the regular debug App relaunched without visual confirmation.

`ScriptRuntimeProbe308.tsx` passes a narrowly restricted test network policy
and the 303 assets to the actual collector Provider. On the dedicated iOS
simulator it returned `{"pass":true,"results":11,"episodes":100,
"cancelled":true,"opened":2,"repeated":11}`: search, detail and direct
media resolution reused one Worker; cancellation during a search caused a
replacement, and the next search completed. This probe does not play the
media, provide general network authorization, test Android or exercise normal
rule installation. Its temporary App, entry files and reporter were removed;
the regular debug App was relaunched without visual confirmation.

`ScriptAssetsLazyProbe311.tsx` uses `createDefaultDrpy3Runtime` directly in
the collector Provider with a narrowly scoped CCTV request policy. In a fresh
dedicated iOS App, the first rule search triggered engine download and cache
creation, then returned `{"pass":true,"hadCache":false,"hasCache":true,
"results":11,"episodes":100,"media":true}`. This is a programmatic
probe, not normal app installation or media playback. Temporary source, App,
cache and reporter were removed; the regular App was relaunched without visual
confirmation.

`ScriptAssetsProbe310.tsx` runs twice in a freshly installed iOS test App. On
the first launch the default loader fetched all four fixed-revision engine
files from the upstream URL, verified them with Expo Crypto and cached them;
the CCTV rule returned 11 results, 100 episodes and a direct media URL. After
restarting the App the result was `{"pass":true,"source":"cache",
"persisted":true,"results":11,"episodes":100,"media":true}`. This does
not exercise ordinary installation, HTML parsing, video playback or Android.
The temporary test App, downloaded cache, source entry and reporter were
removed, and the original debug App was relaunched without visual confirmation.

`ScriptRuleStorageProbe309.tsx` runs twice in a freshly installed dedicated
iOS test App. The first launch creates one JSON and one script rule in the
actual rule store; after terminating and relaunching the App, the loopback sink
received `{"pass":true,"phase":2,"rules":2,"exact":true}`. This verifies
the test rule's local persistence across a process restart, not a system file
picker or general script compatibility. The isolated test App and its data were
removed and the original debug App relaunched without visual confirmation.

`OrientationProbe305.tsx` uses a separate local iOS test build linked against
the host-listed orientation-locker 1.7.0. On the dedicated simulator it
reported portrait `402×874`, landscape `874×402`, portrait `402×874`, and
portrait after a rapid enter/exit. `PlayerOrientationProbe305.tsx` then used
`player-orientation-probe-server.cjs` and a 30-second synthetic MP4 at the
path specified in that server. The actual `VideoPlayer` reported progress of
approximately 1, 2 and 3 seconds across the switch, one native load event, and
portrait dimensions after exit. These programmatically driven probes do not
exercise rule resolution, physical device orientation or visual controls.
The temporary root and test App were removed, the regular debug App relaunched,
and the loopback service stopped; the relaunched window was not visually checked.

The temporary upstream files matched commit
`e5b89fd779de2a7552feec74d5bd020962ccd2f2` from
https://github.com/hjdhnx/drpy3 (MIT):

| File | SHA-256 |
| --- | --- |
| `dist/drpy3.esm.min.js` | `8667743578a94f0f8caeded099927a4e5bec50097373a862800a2225ceff465a` |
| `dist/drpy3-peer.js` | `a4f5945e03205271c58c5315fdf69c397e5e2e6df2e9c02d173d246e05a1dcf1` |
| `dist/drpy3-globals-capture.js` | `34b6bec266f905f641deafc5416473c3924aa3dc3406dadda32a8e4c6de78c6d` |
| `dist/drpy-core-lite.min.js` | `e88c529cdfe280177216efb44b14a503e32319932333896f22fe59304cd88d8e` |
| `docs/百忙无果1.js` | `25c0d8ad88ab287a62af92d101e686b5f9896f0ad0a59dd252d6a12fdcf38427` |

For reproduction, supply these files in one temporary directory with the
example named `source.mjs`; run `generate-drpy3-probe-assets.py` with that
directory and `src/dev/Drpy3ProbeAssets293.ts` as arguments, copy the probe to
`src/dev`, and temporarily mount it as the development root. Afterwards remove
both generated files and restore the root. No upstream distribution files or
additional packages are included in the application by this probe.

`ScriptDrpy3DetailProbe294.tsx` adds a caller-supplied bundled official jsoup
parser and controlled responses for the search, HTML detail page and two
episode API pages. On the dedicated iOS simulator the displayed result was
`PASS official drpy3 detail: 第1集,第2集`; the second episode produced the
expected play plan. Node also verified the detail title and relative cover URL.
No real website or video was used. The root and generated files were restored.

The parser inputs from the same upstream commit were `cli/htmlParser.js`
(SHA-256 `57fd4d165819d10c0d0238227b5f58a41ff3194de367ab679d7724be6ee9b2c1`)
and `cli/jsonpathplus.min.js`
(SHA-256 `f6ed124c5ae9126499176a2a523dfb2acc9aacfa7521ae15f5ca8f0fff0aa3a3`).
They were temporarily bundled with the local cheerio 1.2.0 and esbuild 0.25.5
using `--bundle --platform=browser --format=esm --minify`. The output was
420,820 bytes, SHA-256
`006817268f900f1b875b2e0fefb92b081c4230653670535b6923c1553a40e3a8`.
Save it as `htmlParser.bundle.mjs` beside the temporary files before running
the generator; use output `src/dev/Drpy3ProbeAssets294.ts` and mount the 294
probe. These extra libraries were used only in the temporary experiment and
are not established as available host dependencies or shipped with the app.

`ScriptDrpy3LiveProbe295.tsx` temporarily loaded the same official engine and
rule with an XHR handler authorized only for the public search endpoint. On the
dedicated iOS simulator the search `动漫` returned `HTTP 403`; before the
diagnostic change the rule turned it into `results: 0`, and after a full reload
the display was `规则请求失败：HTTP 403`. A separate local curl request also
received 403. The cause of the server response is not established, and no
detail or playback was tested. The normal app root was restored. This probe
uses actual network traffic and its result can change with the site or network.

`ScriptDrpy3CctvProbe296.tsx` temporarily used the official `央视频-dr3.js`
rule with the same drpy3 distribution and the React Native XHR host, restricted
to the public API endpoints needed by this probe. On the dedicated iOS
simulator, searching `新闻` yielded 11 results; the first, `新闻联播`, yielded
100 episodes and the first episode returned the three named plans `2000Proxy`,
`850`, and `450`. The displayed status showed nine HTTP 200 responses across
initialization, search, detail and play resolution. These are live responses,
not fixtures, and may change. The probe did not play a video, operate the
rule's local proxy, or test WASM decryption; returned plans are not playback
evidence. The normal application root and simulator home were restored.

The rule is `docs/央视频-dr3.js` at upstream commit
`e5b89fd779de2a7552feec74d5bd020962ccd2f2`, SHA-256
`e33fa9f28f224bb06167bbfb7b2ac985eacbbc557d5da2110ef91a71ad654616`.
For a repeat, use this file as `source.mjs` with the distribution described
above, generate `src/dev/Drpy3ProbeAssets296.ts`, temporarily mount the 296
probe, then remove the generated files and restore the root. Its timeout is
45 seconds because initialization can make several sequential requests. No
upstream runtime, source, WASM or parser was added to the application bundle.

`ScriptDrpy3RoutingProbe297.tsx` repeats the CCTV live chain and passes its
returned candidates to the experimental playback adapter. The first live run
exposed a missing proxy base (`&url=...`); after configuring a routing marker,
the simulator displayed `ROUTING PASS proxy blocked 850 direct` with 11 search
results, 100 episodes and nine HTTP 200 responses. The marker is not an actual
server. The probe neither opens the resolved direct address in a player nor
tests proxying, decryption or CDN playback. It uses the same 296 assets and is
only a development root; restore the original root and remove generated files
after repeating it.

`ScriptDrpy3PlaybackProbe298.tsx` extends the CCTV probe by handing its `850`
candidate and returned headers to the existing `VideoPlayer`. On the dedicated
iOS simulator it displayed actual CCTV video; the accessible status advanced
from `VIDEO progress 4s` to `VIDEO progress 13s`. This verifies the one tested
direct candidate at that time, not the proxy, WASM decryption, other candidates
or normal app integration. The video test was stopped and the app root restored.

`ScriptDrpyPageProbe298.tsx` and `sniffer-page-probe-server.cjs` test a separate
`parse:1` path with a local HTML page that creates a video tag dynamically.
The app's test report returned `pass`, meaning the actual `VideoSnifferHost`
found `/fixture-video.mp4` and preserved offset 7; the local server also
observed the authored fixture Cookie and User-Agent. The UI tool was focused on
another simulator at the time, so the pass was observed through the local test
report rather than a target-window screenshot. The server was stopped and the
temporary root removed. The host currently does not apply arbitrary rule
headers to the initial WebView request. The fixture path returned HTTP 404;
this checks URL detection, not playback of that fixture.

`NativeNetworkProbe299.tsx` and `native-network-probe-server.cjs` check whether
the existing `RNCNetInfo` native module is available. The standalone iOS app
reported `{"available":false,"type":"unknown"}` to the loopback test server;
this does not establish availability in the HTYF host or test network changes.
The temporary application root was removed and the local server stopped.


`ScriptAppPlaybackProbe312.tsx` tests the normal runtime configuration end to
end in an isolated standalone iOS app: it imports the same official rule as
`ScriptCctvSource310`, saves it through the rule controller, searches `新闻`,
loads episodes and resolves the first episode without explicitly selecting a
playback candidate. The report was `{"pass":true,"results":11,"episodes":100,"progressMs":3000}`; the default resolver skipped the unavailable proxy candidate.
To reproduce, create `test-support/script-worker/ScriptCctvSource310.ts`
exporting the 296 rule above as `exampleSource`, mount the probe in an isolated
debug app with the existing native modules and start a loopback report server
on port 55131 (see `script-engine-probe-server.cjs`). Restore the app root and
remove the generated rule and isolated app afterwards. Live data can change.
This did not exercise the system file picker or visually inspect the editor,
and does not verify the HTYF host, Android, proxy or WASM support.


`SharedHtmlProbe314.js` checks whether a Worker can synchronously ask the
WebView page to parse HTML through `SharedArrayBuffer` and `Atomics`. On the
dedicated iOS 26.5 Kazumi simulator the isolated test App reported
`{"parentShared":"undefined","parentAtomics":"object","isolated":false,"domParser":"function","workerShared":"undefined","workerAtomics":"object","workerDomParser":"undefined"}`.
This rules out that bridge in this tested WebView configuration; it does not
establish behavior on Android or all iOS WebViews. To repeat, temporarily mount
the probe as the isolated debug App root and start the loopback report server
with `KAZUMI_PROBE_PORT=55134`; remove the temporary root and App afterwards.
The original Kazumi debug App was relaunched without visual inspection.


`ScriptBinaryRequestProbe315.tsx` and `binary-request-probe-server.cjs` verify
the binary POST path through the real Worker, host bridge and NitroFetch client.
The dedicated iOS simulator reported `{"pass":true,"first":"0080ff","final":"0080ff"}`:
the first request and the same-origin 307 follow-up both contained the selected
Uint8Array slice exactly. To repeat, start the fixture on loopback port 55135,
copy the probe to the watched `src/dev` folder and temporarily mount it in the
isolated app with NitroFetch, then restore the app entry and remove that app.
The rule and server were constructed fixtures; this does not verify a real
source, Android or the HTYF host. The original debug app was relaunched without
visual confirmation.


`ScriptBinaryResponseProbe316.tsx` and `binary-response-probe-server.cjs`
exercise binary responses through the real iOS Worker, native NitroFetch
client and host bridge. The isolated simulator App recovered bytes for ASCII
`00 41 7f`, UTF-8 `你😀`, and raw non-UTF-8 `00 80 ff`; it rejected an iOS
UTF-8 BOM whose bytes had been stripped and a chunked response without a
verifiable length. Reproduce with the loopback fixture on port 55136 and the
probe mounted in the isolated app, then remove the temporary entry and app.
This is a local constructed fixture, not a live source or Android/HTYF host
acceptance. The original debug app was relaunched without visual confirmation.


`ScriptProxyProbe317.tsx` tests the actual upstream drpy3 engine in a WebView
Worker using the official CCTV rule and controlled responses: `proxy()` rewrites
a fixture HLS playlist into proxy URLs. A separate authored rule returns a 302
proxy response; the real rule engine resolves it to a public fixture media URL.
On the dedicated iOS simulator the report was
`{"pass":true,"cctvPlaylist":true,"redirect":"https://cdn.test/fixture.mp4"}`.
To repeat, generate `src/dev/ScriptCctvSource310.ts` from the 296 rule, copy the
probe to `src/dev`, mount it in the isolated app and run the loopback report
server with `KAZUMI_PROBE_PORT=55137`; remove the generated files, root and app
afterwards. This checks a constructed playlist and URL, not CDN playback, the
local HTTP server, proxy segments, WASM, Android or the HTYF host. The original
debug app was relaunched without visual confirmation.


`ScriptCandidatePlaybackProbe318.tsx` and `candidate-playback-probe-server.cjs`
exercise an authored drpy3 rule whose first candidate is empty and whose second
points to a synthetic local MP4. The isolated app on the dedicated iOS
simulator reported `{"pass":true,"progressMs":3000,"loads":1}` through
the real Worker, rule engine and `VideoPlayer`. To repeat, set
`KAZUMI_PROBE_VIDEO` to a local synthetic MP4, start the loopback server on
55138, temporarily mount the probe in the isolated debug app, and restore the
root and remove the app afterwards. This is not a real source, visual UI or
fullscreen test; the original debug app was relaunched without visual checking.


`ScriptWasmAssetProbe320.tsx` imports the official CCTV rule from its public
pinned URL into the isolated rule store, then loads its relative 2,993,334-byte
`_lib.cctv.worker.new.js` through the actual Worker and default network policy.
The source SHA-256 is
`0436b9c03b13a54c8f4293246d8d0ac87433a7875a0cdf1a265210f327892df5`. The
dedicated iOS simulator reported `{"pass":true,"wasm":true,"networkBlocked":true,"imported":true,"cctvProxy":true,"cancelled":true,"restarted":true}`.
It checked a blocked direct `data:` fetch and cancellation/restart of a spinning
Worker after enabling dynamic evaluation. The CCTV proxy input was a synthetic
188-byte TS packet without video payload: this does not verify actual encrypted
video decryption, HLS proxy playback, all network isolation, Android, HTYF host
or the system import UI. Reproduce by starting `script-engine-probe-server.cjs`
with `KAZUMI_PROBE_PORT=55139`, copying the probe into `src/dev`, mounting it
in the isolated app with the already available NitroFetch and Expo Crypto
modules, then restoring the root and uninstalling the app. The original debug
app was relaunched without visual confirmation.

`ScriptRealCctvPrefixProbe321.tsx` uses the pinned 296 upstream CCTV rule,
its SHA-256-checked glue from probe 320, and a locally obtained 65,536-byte
prefix of a real public CCTV TS segment. The raw segment and glue are temporary
fixtures and are not included in the repository. The dedicated iOS simulator
reported `{"pass":true,"stage":"upstream-argument-error","wasm":"true|function|undefined"}`.
The unmodified rule failed at `h264Data.length`; after awaiting WASM readiness,
a separate check could allocate/free memory, observed `_CNTV_jsdecVOD8`, and
confirmed that `_jsdecVOD` was absent. The upstream Node drpy3 runtime produced
the same rule argument error with the same prefix. In temporary diagnostic
copies, fixing the missing argument alone exposed a WASM readiness race, then
waiting for readiness exposed the missing export; no corrected decryption or
media playback was established. Only the first 65,536 bytes were available;
the full 2,681,632-byte segment timed out on this network.

To repeat, generate `src/dev/CctvRealFixture321.ts` from the unmodified pinned
rule, a real segment prefix as Base64 and the glue used by probe 320, exporting
`cctvSource`, `realTsPrefix` and `cctvGlue`. Copy the probe to `src/dev`, mount
it in the isolated App with the existing native modules, and run the loopback
report server on port 55141. Remove the generated fixture, temporary App root,
server and isolated App afterwards. The original debug App was relaunched
without visual confirmation. This probe does not verify live CDN playback,
complete segments, Android, the HTYF host, or all WASM modules.

`ScriptJsonRequestProbe322.tsx` and `json-request-probe-server.cjs` exercise
POST data through the real iOS Worker, host bridge and NitroFetch. The dedicated
simulator reported `{"pass":true,"array":true,"explicitBody":true}` for a
JSON array and for an explicit string body accompanied by unused data. To repeat,
start the loopback fixture on port 55142, copy the probe into `src/dev` and
mount it in the isolated app, then remove the temporary root and app. The
fixture is constructed locally; it does not verify a real source, the HTYF host,
Android, all request data shapes, or media playback. The original debug app was
relaunched without visual confirmation.

`ScriptFormRequestProbe323.tsx` and `form-request-probe-server.cjs` verify
form and query serialization through the iOS Worker, host bridge and
NitroFetch. On the dedicated simulator the local service received a decoded and
re-encoded string form containing invalid UTF-8 and a BOM, ordered repeated
form pairs, and a query whose first duplicate key was replaced in place. The
report was `{"pass":true,"stringForm":true,"repeatedPairs":true,"query":true}`.
To repeat, start the loopback server on port 55143, copy the probe into
`src/dev`, mount it in the isolated app, and remove the temporary root and app
afterwards. The original debug app was relaunched without visual inspection.
This constructed fixture does not verify a real source, Android, or the HTYF
host.

`ScriptErrorFallbackProbe324.tsx` uses the actual pinned drpy3 distribution,
a constructed rule, the default script network policy and a controlled second
response. On the dedicated iOS simulator it reported
`{"pass":true,"fallback":true,"policy":true,"diagnostic":true}`: a prohibited
loopback request was rejected by policy, the rule saw an error response and
used the fallback, and an all-failed search produced the existing diagnostic.
No request to the denied address is needed. To repeat, export the four pinned
296 distribution assets as `distribution` in `src/dev/Drpy3FallbackAssets324.ts`,
copy the probe into `src/dev`, mount it in the isolated debug app and run
`script-engine-probe-server.cjs` with `KAZUMI_PROBE_PORT=55144`. Remove the
generated files, entry, temporary App and result server afterwards. The original
debug app was relaunched without visual confirmation. This does not verify a
real source, Android or the HTYF host.

`ScriptPersistentStoreProbe325.tsx` uses the pinned drpy3 engine and a
constructed rule with the app's MMKV storage. On the dedicated iOS simulator
it reported `{"pass":true,"count":1,"isolation":true,"failedCall":true}`;
after terminating and relaunching the same isolated app it reported the same
result with `count:2`. It also checks another rule name cannot read the first
rule's counter and that a write made before a thrown rule error is committed.
To repeat, generate `src/dev/Drpy3StoreAssets325.ts` with the four pinned 296
engine assets exported as `distribution`, copy the probe into `src/dev`, mount
it as the isolated app root and start `script-engine-probe-server.cjs` on port
55145. Relaunch without uninstalling between reports, then remove the generated
files, temporary root, server and app. The original debug app was relaunched
without visual confirmation. The probe uses a constructed rule and does not
verify real-source login, Android or the HTYF host.

`ScriptOfficialStoreProbe326.tsx` uses the unchanged pinned upstream
`docs/百忙无果2.js` (SHA-256
`100746aaf63c8ed09d1de497686fbbd3196dd1fe74f6a0b7c491645dd164343a`), the
pinned engine, default rule-store configuration and a controlled search
response. Before the import fix the dedicated iOS Worker failed to resolve
`drpy3`. After the fix, it reported `before:false, stored:true, search:true,
cache:true, requests:1`; after terminating and relaunching the same app it
reported `before:true` with the same successful results. A later separate run
also verified a constructed rule's dynamic `import('drpy3')` after init. To
repeat, export the pinned 296 engine assets and the source as `distribution`
and `exampleSource` in `src/dev/Drpy3OfficialAssets326.ts`, copy this probe,
mount it in the isolated app and start `script-engine-probe-server.cjs` with
`KAZUMI_PROBE_PORT=55146`; relaunch without uninstalling, then remove the
temporary files, entry, App and server. The original debug app was relaunched
without visual confirmation. This uses controlled data and does not verify the
real website, detail parsing, Android or the HTYF host.

`ScriptModuleGraphProbe327.tsx` and `module-graph-probe-server.cjs` exercise a
constructed static dependency graph through the actual pinned drpy3 engine,
WebView Worker and NitroFetch on the dedicated iOS simulator. The root imports
a module that redirects to a new directory, imports a nested module and a
three-byte `?bytes` asset, and imports the pinned `drpy3` engine. The report
was `{"pass":true,"redirect":true,"nested":true,"bytes":true,"reused":true,"missingBase":true,"requests":4}`.
To repeat, export the four pinned 296 engine assets as `distribution` in
`src/dev/Drpy3GraphAssets327.ts`, copy the probe into `src/dev`, mount it in the
isolated app, and run the loopback fixture on port 55147. Remove the generated
files, temporary entry, app and server afterwards. The original debug app was
relaunched without visual inspection. The fixture does not test a real source,
cycle support, dynamic relative imports, Android or the HTYF host.

`ScriptDynamicModuleProbe328.tsx` and `dynamic-module-probe-server.cjs` verify
literal relative dynamic imports with the pinned drpy3 engine, real Worker and
NitroFetch on the dedicated iOS simulator. A static module redirects to a new
directory and dynamically loads a module with a `?bytes` dependency and another
nested dynamic import. The report was `{"pass":true,"lazy":true,"nested":true,"bytes":true,"identity":true,"reused":true,"origin":true,"cancelled":true,"restarted":true,"requests":8}`.
The probe checks no early fetch, concurrent and subsequent reuse, entry-module
identity, cross-origin rejection, cancellation and Worker rebuild. To repeat,
export the four pinned 296 engine assets as `distribution` in
`src/dev/Drpy3DynamicAssets328.ts`, copy the probe into `src/dev`, mount it in
the isolated app and run the loopback server on port 55148. Afterwards remove
the generated files, entry, app and server. The original debug app was
relaunched without visual confirmation. This constructed fixture does not
verify real sites, Android, HTYF host or every JavaScript import syntax.

`ScriptComputedModuleProbe329.tsx` and `computed-module-probe-server.cjs`
exercise computed dynamic imports on the dedicated iOS simulator with the pinned
drpy3 engine, real Worker and NitroFetch. A constructed rule imports a template
path and a side-effecting expression concurrently, imports `drpy3` through a
variable, catches an expression failure, and invokes a nested module with a
computed path. The report was `{"pass":true,"lazy":true,"expression":true,"error":true,"engine":true,"nested":true,"reused":true,"origin":true,"requests":3}`.
To repeat, export the four pinned 296 engine assets as `distribution` in
`src/dev/Drpy3ComputedAssets329.ts`, copy the probe, mount it in the isolated
app and start the loopback fixture on port 55149. Remove generated files,
entry, app and server afterwards. The original debug app was relaunched without
visual confirmation. The fixture does not establish compatibility with real
sites, Android, the HTYF host or all JavaScript expression forms.

`ScriptLocalBundleProbe330.tsx` creates a controlled folder in the isolated
app's cache and snapshots it through the actual iOS RN filesystem. The pinned
drpy3 engine and Worker then load static and computed dynamic dependencies and
a binary `?bytes` resource exclusively from the snapshot. The report was
`{"pass":true,"fs":true,"static":true,"dynamic":true,"bytes":true,"remote":false}`.
To repeat, generate `src/dev/Drpy3LocalBundleAssets330.ts` using the pinned 296
assets, copy the probe to `src/dev`, temporarily mount it as the app root and
run `script-engine-probe-server.cjs` on port 55150. Afterwards remove the
generated files, temporary entry, app and server. The probe removes only its
own cache directory. The original debug app was relaunched without visual
inspection. It does not open the system picker or verify Android or real sites.

`ScriptJsonResultProbe331.tsx` runs a constructed source using the pinned drpy3
engine in the dedicated iOS Worker. Its search, detail, play and proxy hooks
return JSON strings, as in migrated drpy/TVBox sources. Through the actual rule
engine the report was `{"pass":true,"search":true,"detail":true,"play":true,"proxy":true}`.
To repeat, generate `src/dev/Drpy3JsonResultAssets331.ts` using the pinned 296
assets, copy the probe into `src/dev`, mount it as the isolated app root and
start `script-engine-probe-server.cjs` on port 55151. Afterwards remove the
generated files, temporary entry, app and server. The original debug app was
relaunched without visual confirmation. This does not test a real website,
HTML parsing, Android, or the HTYF host.

`ScriptLocalCctvProbe332.tsx` writes the unmodified pinned CCTV source and its
2,993,334-byte companion glue to the isolated app's cache. It snapshots the
files, serializes and restores the rule, and loads the actual glue through the
drpy3 Worker to process a constructed empty-payload TS packet. It also reads a
700,000-character text containing `<` through the Worker bridge. The report was
`{"pass":true,"bytes":2993334,"files":4,"persisted":true,"localWasm":true,"proxy":true,"bridge":true,"remote":2}`.
The two remote operations used controlled replies; no real site was contacted.
To repeat, generate `src/dev/Drpy3LocalCctvAssets332.ts` using the pinned 296
assets, export the unchanged `source.mjs` and the 320 glue as `cctvSource` and
`cctvGlue` in `src/dev/CctvLocalFixture332.ts`, mount the probe in the isolated
app and start `script-engine-probe-server.cjs` on port 55152. Remove the
generated fixtures, temporary entry, app and server afterwards. The original
debug app was relaunched without visual confirmation. Real encrypted media,
system picker, large-link sharing, Android and the HTYF host remain untested.

`ScriptDrpy2Probe333.tsx` uses the pinned drpy3 runtime and the dedicated iOS
Worker to load a constructed legacy declarative JSON rule through the normal
file import and rule engine. It also loads the unchanged pinned upstream
`docs/百忙无果[官].js` (SHA-256
`8b08c9736f036ed330de50c1347c7fda62c0f5ae40fc5e4bf9167c7e7efa7332`)
and verifies its synchronous request reports the unsupported capability. The
report was `{"pass":true,"search":true,"detail":true,"originalDr2Loaded":true,"syncDiagnostic":true,"requests":1}`.
The one asynchronous request returned controlled JSON. To reproduce, generate
`src/dev/Drpy3LegacyAssets333.ts` using the pinned 296 assets, export the pinned
legacy source as `legacySource` in `src/dev/Drpy2Example333.ts`, mount the probe
in the isolated app and start `script-engine-probe-server.cjs` on port 55153.
Remove the generated assets, temporary entry, app and server afterwards. The
original debug app was relaunched without visual confirmation. Legacy sync
network, real providers, Android and the HTYF host remain untested or unsupported.

`ScriptDefaultHtmlProbe335.tsx` verifies the production runtime factory's
bundled HTML parser with the pinned upstream engine and the same upstream rule
and controlled responses as probe 294. The engine loader is replaced only in
the probe to avoid a network dependency; the parser comes from the application
factory. On the dedicated iOS simulator the isolated app reported
`{"pass":true,"search":true,"html":true,"episodes":2,"play":true,"requests":4}`.
No real website or video was requested. The temporary app, entry, fixture and
report server were removed and the normal local app was relaunched without
visual verification. To reproduce, generate `Drpy3ProbeAssets294.ts` as above,
copy this probe to `src/dev`, mount it as the isolated app root, and start
`script-engine-probe-server.cjs` on port 55155. Restore the app root afterwards.

`ScriptNativeCharsetProbe336.tsx` and `charset-native-probe-server.cjs` test the
actual iOS NitroFetch 1.8 client and Worker bridge using loopback fixtures.
The server returns GBK `你好` with a simple charset declaration, the same bytes
with a trailing content-type parameter, and UTF-8 `你` incorrectly labeled
GBK. The dedicated simulator reported
`{"pass":true,"plain":{"content":"你好"},"withOption":{"content":"你好"},"extra":{"content":"你好"},"binaryRejected":true,"fallback":{"content":"你"}}`.
The last case confirms NitroFetch can fall back to UTF-8 without exposing that
fact; a strict GBK decoder instead returns `浣�`. Thus the new native text path
is useful for correctly declared GBK, but is not byte-exact for malformed or
mislabelled data. Binary requests remain rejected if raw bytes are unavailable.
Only local fixtures were used. Mount the probe in the isolated app and run the
server on port 55156; afterwards restore the app and stop the server. The
validation app, temporary entry and server were removed, and the regular local
app was relaunched without visual verification.

`ScriptLargeRemoteProbe337.tsx` and `large-remote-probe-server.cjs` exercise
an oversized-after-escaping response via the actual iOS NitroFetch client,
WebView Worker and local HTTP fixture. The server sends 700,000 `<` characters
followed by Chinese text and an emoji. The dedicated simulator reported
`{"pass":true,"length":700004,"start":true,"end":true,"headers":"HTTP 200"}`.
Run the local server on port 55157 and mount the probe in the isolated app to
reproduce. The test checks the Worker result, not a real website. Temporary
entry, app and servers were removed; the regular local app was relaunched
without visual verification. At that stage non-scalar text and payloads above
the existing limit were rejected when escaped payloads could not be sent.
The later probe 338 extends this to JSON-serializable nested host responses.

`ScriptPackedBridgeProbe338.tsx`, using the same loopback server, exercises
large nested module and storage fixtures alongside the network response. On the
dedicated iOS simulator the isolated app reported
`{"pass":true,"module":true,"store":true,"network":true}`. This uses the
real Worker and native network client but synthetic module/storage data; it
does not establish an end-to-end real site or source-rule test. Reproduce by
mounting probe 338 in the isolated app and starting the probe 337 server.
Afterward the entry, test app and server were removed; the original local app
was relaunched without visual verification.

`ScriptLocalNoNetworkProbe339.tsx` verifies local rule execution when the
remote request factory throws immediately. With the pinned engine supplied as
test data, the dedicated iOS simulator read a temporary directory snapshot,
loaded a static module, a dynamic module and a local binary asset, and returned
`{"pass":true,"fs":true,"static":true,"dynamic":true,"bytes":true,"remote":false}`.
This deliberately simulates a missing remote client; it does not establish
that the test binary itself lacks NitroFetch, or test a network source. Generate
`Drpy3ProbeAssets294.ts` as documented for probe 294, mount this probe in the
isolated app, and run `script-engine-probe-server.cjs` on port 55158. The
fixture directory, temporary app, entry and report server were removed and the
regular local app was relaunched without visual verification. A fresh default
engine download still requires network access.

`ScriptMirrorAssetsProbe340.tsx` and `mirror-assets-probe-server.cjs` exercise
pinned-engine fetching with an intentionally failed direct request, a loopback
mirror returning tampered content and a loopback mirror serving the four
pinned reference files. On the dedicated iOS simulator, the actual asset loader,
Expo SHA-256, Worker and engine reported
`{"pass":true,"search":true,"cached":true,"direct":4,"bad":4,"good":4}`.
This uses synthetic endpoints and a per-probe in-memory cache; it does not
verify the availability of real GitHub mirrors or the production persistent
cache. The server expects the four hash-verified reference files at
`/private/tmp/kazumi-drpy3-reference`. Mount the probe in the isolated app and
run the server on port 55159 to reproduce. Temporary entry, test app and server
were removed; the regular local app was relaunched without visual verification.

`ScriptRuleImportProbe341.tsx` and `rule-import-probe-server.cjs` exercise
GitHub page URL normalization plus the actual iOS import and runtime chain.
A loopback source redirects to a different directory; the downloaded script
imports a sibling module and runs a search in the real Worker. An HTML response
is also rejected. The dedicated simulator reported
`{"pass":true,"github":true,"redirect":true,"dependency":true,"search":true,"htmlRejected":true}`.
The GitHub conversion was checked locally without connecting to GitHub, and the
site and rule data were controlled fixtures. Generate `Drpy3ProbeAssets294.ts`
as for probe 294, mount probe 341, and run the server on port 55160 to reproduce.
The temporary entry, fixture, app and server were removed; the regular local app
was relaunched without visual verification. The test does not exercise the
native UI or prove real site availability.

`ScriptCookieHeaderProbe342.tsx` and `ScriptCookieFlowProbe342.tsx` use the
loopback `cookie-header-probe-server.cjs`. The dedicated iOS NitroFetch 1.8
client returned two test `Set-Cookie` lines as one comma-joined header, including
an Expires date with its own comma. A second probe used the fixed drpy3 engine's
`reqCookie` to obtain the first test cookie, explicitly sent it to a subsequent
local request, and obtained a search result. A separate rule parsed a 403 HTML
response as JSON; after the diagnostic change the report was
`{"pass":true,"search":true,"http403":true,"diagnostic":"Error: Error: 规则请求失败：HTTP 403"}`.
These are synthetic local cookies, not a real account or site; this does not
prove handling of multiple cookies, redirects that set cookies, native cookie
jars, or Android. Generate `Drpy3ProbeAssets294.ts` as for probe 294, mount the
flow probe, and run the server on port 55161. Temporary entry, fixture, app and
server were removed; the normal local app was relaunched without visual review.

`ScriptLiveSourceProbe343.tsx`, `ScriptLivePlaybackProbe343.tsx` and
`ScriptLiveRestartProbe343.tsx` retest the pinned official CCTV rule described
above on the dedicated iOS simulator using the app's default runtime and
network policy. A fresh isolated app loaded the pinned engine, searched `新闻`,
returned 11 results and 100 episodes, and resolved a media URL; after a process
restart the loader explicitly reported `cache` and repeated the search. The
next probe installed the rule through the actual controller and the native
player reached 3 seconds after one load. A further process restart restored the
stored rule source without installing again and repeated search, episode
loading and 3 seconds of playback with one load. Exact reports are recorded in
`live-source343-evidence.json`. This is live public data and can change.

For reproduction generate `src/dev/ScriptCctvSource343.ts` by exporting the
hash-verified `source.mjs` from the pinned rule above as `exampleSource`, copy
the desired probe to `src/dev`, mount it in the isolated app, and run
`script-engine-probe-server.cjs` on port 55162. Run the install probe before the
restore probe without uninstalling the isolated app between them. The test app,
source entry and service were removed afterward; the ordinary local app was
relaunched but not visually inspected. This did not exercise the system file
picker, UI fidelity, fullscreen interaction, Android, actual HTYF host,
proxy-backed candidates or WASM decryption.

`ScriptScreenHeadersProbe345.tsx` mounts the ordinary `PlayerScreen` with the
actual script Worker and native video player. Its synthetic script supplies a
User-Agent, Referer and custom header for a loopback MP4. The server in
`screen-headers-probe-server.cjs` records whether each header reached the
server and rejects a mismatch. The dedicated iOS simulator reported all three
as true; see `screen-headers345-evidence.json`. Copy the probe into `src/dev`,
mount it only in an isolated simulator app with the existing native modules,
and start the server on port 55164 to repeat. This verifies a media request,
not playback progress, a real provider, Android or the HTYF host. Restore the
normal entry and remove the temporary copy, test app and server afterward.

`ScriptDownloadProbe346.tsx` queues a synthetic script episode through the
actual collector provider, Worker, download resolver and download manager. The
loopback server checks the selected line, script-provided request headers and
serves one byte-range HLS asset. On the dedicated iOS simulator it completed
6,787,176 bytes with both line flags preserved and all three headers observed;
see `script-download346-evidence.json`. Copy the probe to `src/dev`, mount it
in an isolated app and start `script-download-probe-server.cjs` on port 55165.
The direct-file test failed because the simulator's `nsurlsessiond` was
unavailable; the successful byte-range case uses foreground transfer. This
does not verify background downloads, real providers or Android. Remove the
isolated app, temporary entry and server, then restore the normal debug app.

`ScriptCancellationProbe347.tsx` starts two episode resolutions using the
same synthetic rule and the actual Worker. Once the first reaches a host
request, it is cancelled; the second still resolves successfully. The dedicated
iOS result is recorded in `cancellation347-evidence.json`. Copy the probe into
`src/dev`, mount it in an isolated app, and run `script-engine-probe-server.cjs`
with port 55166. This checks resolution timing, not a finished download or real
provider. Remove the temporary entry, test app and server afterward.

`ScriptConcurrentPagesProbe351.tsx` executes the unchanged pinned upstream
`docs/百忙无果2.js` against simulated 36-page episode and HTML responses. It
uses the actual drpy3 Worker and runtime while counting host requests. The
recorded iOS result (`concurrent-pages351-evidence.json`) has 36 episodes,
37 requests and peak concurrency 16. To reproduce, copy the probe into
`src/dev` and generate its adjacent source module from the checked-in fixture:

```sh
python3 - <<'PY'
from pathlib import Path
import json
source = Path('test-support/script-worker/fixtures/drpy3-official-351.js.txt').read_text()
Path('src/dev/Drpy3ConcurrentSource351.ts').write_text('export const officialSource = ' + json.dumps(source, ensure_ascii=True) + ';\n')
PY
KAZUMI_PROBE_PORT=55885 KAZUMI_PROBE_RESULT=/private/tmp/kazumi-concurrent-pages351.json node test-support/script-worker/script-engine-probe-server.cjs
```

Mount the probe only in the isolated app on the dedicated simulator. The
responses are simulated; this does not verify a live website, Android or the
HTYF host. Remove both temporary source modules, the isolated app and server,
and restore the ordinary debug entry afterward.

`ScriptUnknownCharsetProbe352.tsx` uses the actual WebView Worker and HTTP
adapter with synthetic raw-byte responses. It checks the unknown-charset UTF-8
fallback (including BOM and invalid bytes), GBK decoding and binary byte
preservation; see `unknown-charset352-evidence.json`. Copy the probe to
`src/dev`, mount it only in the isolated dedicated simulator app, and run the
result sink with `KAZUMI_PROBE_PORT=55886` and a suitable
`KAZUMI_PROBE_RESULT`. It does not test a real website or native transport.
Remove the temporary source, app and server and restore the debug entry.
