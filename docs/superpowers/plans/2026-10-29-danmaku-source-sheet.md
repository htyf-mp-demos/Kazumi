# Danmaku Source Sheet Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans inline. Steps are tracked below. Existing user authorization is complete Source1:1 migration;no additional design approval or commit/publish is inferred.

**Goal:** Reproduce the Flutter dedicated danmaku source selection flow and HUD toggle semantics.

**Architecture:** A focused state hook handles the Source three-step/search/filter/jump state,with metadata-preserving API. A dedicated root-route sheet uses the existing adaptive surface in portrait and the Source right-side route in landscape. PlayerScreen owns live/controller load and invalidates automatic matching before manual application;the sheet owns mounted-only enable/feedback.

**Tech Stack:** Existing React Native,MMKV,Reanimated,Gorhom root sheets,Source dialog route store and Flutter typography/assets. No source/native project edits or new dependency.

**Spec:** .htyf-migration/evidence/danmaku-sheet148-before-audit.json and unchanged Source copies in test-support/source-danmaku-sheet148.

## Global Constraints
- Keep every Source state/string/layout/input/event ordering. Portrait88%,side width min440/46%,left radius28,side120ms easeOut/reduced0,keyboard180ms,header segments200ms.
- Search history key danmakuSearchHistory_<subject>,max5,private does not write. No fabricated API hasMore or pagination.
- Episode tools>25,segments/jump>100,100segment,64row;validated jump300ms easeOutCubic.
- HUD clear before branches;persist only explicit enabled/disabled HUD changes. Manual apply cancels automatic owner first;do not persist manual default enable.
- Source trace is not an executed Flutter oracle. Preserve all native fidelity and original feature/network/shader/platform gaps until proven.

## Review Focus
- An automatic result must not overwrite manual selection after apply starts.
- Closing during search/load/apply must respect actual mounted/controller ownership.
- Same route/subject search history and private-mode changes must not mix.
- 25/26 and100/101 episode boundaries and filtered jump must retain exact list position semantics.
- Portrait/landscape,reduced motion,root back/closing and keyboard must use matching owners without cutting reverse transitions.

### Task1: State/API and dedicated presentation
**Files:** src/hooks/useDanmakuSourceSheet.ts;src/components/DanmakuSourceSheet.tsx;src/services/danmaku.ts;SourceDialogRouteHost/source-dialog-routes;SourcePickerSheet optional close hook.
**Interfaces:** searchDanmakuSources(title) returns {animes:[animeId,animeTitle,typeDescription],hasMore};hook owns three steps and takes loadEpisode(id):Promise<boolean>,onApplied(bool),onClose();root presenter binds handle.
- [ ] Write/run RED tests for metadata,all state transitions/history/private/filter/jump/errors/loading/closed apply and Source presentation variants.
- [ ] Implement the Source behavior and dedicated UI;keep old API consumers functional.
- [ ] Run targeted tests and resolve actual failures;record exact native adaptation/unknown boundaries.

### Task2: Player integration and load ownership
**Files:** PlayerScreen.tsx;VideoPlayer.tsx;DanmakuLayer.tsx if explicit canvas-clear generation required;player integration regressions.
**Interfaces:** Open source sheet from empty disabled toggle/manual Source action;controller load cancellation generation separates manual from automatic;explicit clear generation resets current bullets before toggle branch.
- [ ] Write/run RED for HUD empty opens flow,nonempty toggles/persists,manual before automatic completion,closed apply and rapid episode switch.
- [ ] Implement full integration and preserve unrelated player/history/147font/native event guards.
- [ ] Independent read-only review per requesting-code-review;fix Critical/Important and retain all declined full-goal requirements.

### Task3: Verification and delivery
- [ ] TypeScript,ESLint,full Jest;strict frozen iOS/Android build,source658/native/asset preservation,QR and real local archive hashes.
- [ ] Update bilingual README/status/inventory/gaps/state/contracts. No GUI/runtime acceptance without actual owned-device proof;keep goal active until whole original scope is proven.
