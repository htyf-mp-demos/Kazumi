# Provider routing and response reference

Audit179 keeps build1.1.178 unchanged. The public rules are pinned copies of the
reviewed173 catalog; no account, CAPTCHA, WebView/page script, or media is used.

The initial Node Fetch / original Dart comparison reproduced an apparent
`xfdmnext` failure. It used different routes: Dart's actual HttpClient defaults
to `findProxyFromEnvironment`, while Node Fetch used its default direct route.
Only proxy presence and route kinds are recorded. Proxy endpoints and
credentials are not recorded or inserted into the application.

Under the existing environment proxy policy, original Dio and production target
Fetch both return3search rows/1113episodes for `xfdmnext`, and19rows/5episodes for
`sorani`, with selected data and diagnostics matching. Under explicit direct
policy, both fail `xfdmnext`; their error texts still differ. Buffered NodeHTTPS
and explicit gzip diagnostics did not fix the direct failure. These diagnostic
ports are not production transports or evidence of native timing equivalence.

The remaining16rules were also executed under the paired environment policy.
Across all18, Source has15search/14chapter successes and target16/14. The genuine
remaining live difference is `moonci`: Source search403, target search200 then
chapter403. Live payloads are separate and cannot establish byte equality.

`replay/` declares4captured successful search/chapter responses for the first two
rules. `response-status/` independently declares2additional moonci200/403
responses. The complete unchanged original engine/default executor/Dio and
target Fetch plus actual RN-XHR-JS through a NodeHTTP bridge replay the same
bytes. All6cases match results/logs in both target branches over18real loopback
requests; selected intended URL/method and received body/supplied headers match.
Gzip/TLS/native cookies/OS scheduling/CAPTCHA/video/fullcrawler parity is not
accepted. The Jest regression uses an explicit byte/event fixture port.

The first record comparator incorrectly treated insertion order of the named
`level`/`message` fields as a log-value difference. Its script and outputs are
retained under `provider179/superseded-key-order`; deep strict field comparison
preserves array order and values/types. The real moonci difference, direct error
text difference, all older173counterexamples, and the initial red assertion are
retained. No production behavior was changed to make these checks pass.

Reproduce the paired live check with the existing environment configuration:

```sh
node --use-env-proxy .htyf/provider179-envproxy.cjs
node .htyf/provider179-assert.cjs envproxy-results.json
```

Reproduce matched loopback references with the declared fixtures:

```sh
ENGINE171_CASE_DIRECTORY=test-support/source-provider179/replay/ ENGINE171_EVIDENCE_PREFIX=provider179-replay node .htyf/compare-provider173-replay.cjs
ENGINE171_CASE_DIRECTORY=test-support/source-provider179/response-status/ ENGINE171_EVIDENCE_PREFIX=provider179-status node .htyf/compare-provider173-replay.cjs
```

These commands produce evidence files and must not overwrite an immutable
checkpoint without first archiving it. Full native app acceptance remains open.
