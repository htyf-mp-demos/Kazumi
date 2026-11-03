# Danmaku sheet layout and route motion Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans inline and one fresh-context final review.

**Goal:** Remove deferred first88% intrinsic sizing and fixed200ms partial dismissal from the dedicated portrait danmaku picker.

**Architecture:** Use the existing root route linear shared controller (250/200ms,remaining fraction,reduced0). A bottom anchored native Yoga surface resolves its content height during layout and applies a percentage translation from the original Flutter legacyDecelerate curve. Keep the separate entrance spring. Use pinned RNGH3 native-scroll wrappers and competing vertical pan,Source drag controller/clamp/threshold700/0.5/Split continuation. No Gorhom portal for this one picker;all other pickers unchanged.

**Tech Stack:** RN0.86.3/Reanimated4.7.1/RNGH3.3.0,existing root dialog store.

**Spec:** Unmodified lib/bean/dialog/adaptive_bottom_sheet.dart;lib/pages/player/danmaku_source_sheet.dart;actual original kernel framework source in .htyf/vendor-reference/flutter-sheet149 with provenance sheet149-framework-source.json.

## Global Constraints

Source658 files and native projects unchanged. Root navigation,return-before-disposal,covered-route history and ownership retained. No publish/upload. Full migration stays active. No native pixel/timing/gesture acceptance from mocks.

## Review Focus

Close during entry must reverse from current linear value with no geometric inversion or second controller.
Short/long/multiline/large-font results must size in native layout,cap at88% and remain scrollable.
Drag canceled/lost to scroll must not strand progress or pop route;close begins below0.5 or downward velocity>700.
Reversing/covered panel must not accept gesture input or keep callbacks after disposal.
Reduced motion and landscape120ms retain existing semantics.

## Task 1: Dedicated route-owned portrait sheet

Files: new src/components/SourceRouteBottomSheet.tsx,new src/utils/source-sheet-motion.ts;modify DanmakuSourceSheet.tsx,SourceDialogRouteHost.tsx,SourceDialogRouteContext.ts.

- [x] Write failing UI/route/gesture tests showing no numeric snap measurement,root partial reverse,Splitting and layout constraints.
- [x] Run and retain assertion RED;add minimal new module scaffolds only where necessary to execute failing assertions.
- [x] Implement route-owned surface,percentage translation/intrinsic layout,source pan and separate entrance.
- [x] Update previous UI assertions to the new rendering boundary while retaining flow/loading/back/filter/jump assertions.
- [x] Run focused tests,type/lint/fullverify;fix regressions.
- [x] Fresh-context read-only code review;fix Critical/Important findings.
- [x] Build isolated149 artifacts,verify Source/native/QR/local bytes,update status with explicit native limitations.

## Ledger

Initial evidence: final-check148 rerun passed. No149 native input or runtime version proof. Reviewer assesses supported JS/layout implementation separately from original native renderer/gesture arena.

Final149: 210 suites/1802 tests,strict isolated iOS+Android build,input83e3dc464dbd0f64665773bf5768f24fd941a0e037ce9ecf713d70f95f89ec5a. Reviewer149 closed2Important. Actual owned menu149/history11/cache playback smoke observed;dedicated sheet and full native comparison unaccepted. Final read-only CUA observation drifted toSimpleLive;input stopped. final-check149 passed;full migration stays active.
