import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchBangumiSubject, fetchPublicBangumiSubject } from '@/services/bangumi-api';
import { subjectTab, type DetailTab } from '@/services/content-api';
import {
  initialSubjectState,
  SubjectSession,
} from '@/services/subject-session';
import { log } from '@/services/logger';
import { accountRequest, loadSubjectInterest } from '@/services/bangumi-account';
import { useSettingsStore } from '@/stores/settings-store';
import { useCollectStore } from '@/stores/collect-store';
import type { RatingReview } from '@/utils/rating-review';
import type { BangumiItem } from '@/types/bangumi';
export function useSubjectDetails(
  initial: BangumiItem,
  selected: DetailTab | 'overview',
  loadAccountInterest = false,
) {
  const token = useSettingsStore(value => value.settings.bangumiAccessToken);
  const syncEnabled = useSettingsStore(value => value.settings.bangumiSyncEnable);
  const profileRequest = useRef<SubjectSession | null>(null);
  const accountInterestOwner = useRef<{ session: SubjectSession; token: string } | null>(null);
  const skipPersist = useRef(new WeakSet<BangumiItem>());
  const [state, setState] = useState(() => initialSubjectState(initial));
  const controller = useRef<SubjectSession | null>(null),
    input = useRef(initial);
  input.current = initial;
  useEffect(() => {
    const session = new SubjectSession(input.current, setState, {
      fetchSubject: loadAccountInterest ? fetchPublicBangumiSubject : fetchBangumiSubject,
      preserveInterestOnMetadata: loadAccountInterest,
      fetchTab: subjectTab,
      onMetadataError: error =>
        log(`InfoPage: metadata load failed ${String(error)}`, 'error'),
    });
    controller.current = session;
    void session.start();
    return () => {
      session.dispose();
      if (controller.current === session) controller.current = null;
    };
  }, [initial.id, loadAccountInterest]);
  useEffect(() => {
    const session = controller.current;
    const owner = accountInterestOwner.current;
    if (owner && (owner.session !== session || !loadAccountInterest || !syncEnabled || owner.token !== token)) {
      if (owner.session === session) {
        const cleared = session?.clearAccountInterest();
        if (cleared) skipPersist.current.add(cleared);
      }
      accountInterestOwner.current = null;
    }
    if (!loadAccountInterest || !syncEnabled || !token.trim() || !session)
      return;
    const previous = session.state.item.interest;
    if (previous) return;
    let current = true;
    void loadSubjectInterest(initial.id, token)
      .then(interest => {
        const settings = useSettingsStore.getState().settings;
        if (
          current && interest && controller.current === session &&
          settings.bangumiSyncEnable && settings.bangumiAccessToken === token
        ) {
          if (session.applyAccountInterestIfUnchanged(previous, interest))
            accountInterestOwner.current = { session, token };
        }
      })
      .catch(error => log(`InfoPage: subject interest unavailable: ${String(error)}`, 'warning'));
    return () => { current = false; };
  }, [initial.id, loadAccountInterest, syncEnabled, token]);
  useEffect(() => {
    if (selected !== 'overview') void controller.current?.ensure(selected);
  }, [initial.id, selected]);
  useEffect(
    () => controller.current?.updateAliases(initial.aliases),
    [initial.id, initial.aliases],
  );
  useEffect(() => {
    if (skipPersist.current.has(state.item)) {
      skipPersist.current.delete(state.item);
      return;
    }
    useCollectStore.getState().updateSubject(state.item);
  }, [state.item]);
  useEffect(() => {
    const session = controller.current;
    if (
      selected !== 'comments' ||
      !state.item.interest ||
      state.item.interest.user ||
      !token.trim() ||
      !session ||
      profileRequest.current === session
    )
      return;
    profileRequest.current = session;
    void accountRequest('/v0/me', {}, token)
      .then(user => {
        if (
          user?.id &&
          useSettingsStore.getState().settings.bangumiAccessToken === token
        )
          session.fillInterestUser(user);
      })
      .catch(error =>
        log(`InfoPage: failed to fill interest user ${String(error)}`, 'error'),
      )
      .finally(() => {
        if (profileRequest.current === session) profileRequest.current = null;
      });
  }, [selected, token, state.item]);
  const load = useCallback(
    (tab: DetailTab, append = false) =>
      controller.current?.load(tab, append) ?? Promise.resolve(),
    [],
  );
  const invalidate = useCallback(
    (tab: DetailTab) => controller.current?.invalidate(tab),
    [],
  );
  const reload = useCallback(
    (tab: DetailTab) => controller.current?.reload(tab) ?? Promise.resolve(),
    [],
  );
  const refreshMetadata = useCallback(
    () => controller.current?.refreshMetadata() ?? Promise.resolve(),
    [],
  );
  const applyReview = useCallback(
    (review: RatingReview) => controller.current?.applyReview(review),
    [],
  );
  return { ...state, load, invalidate, reload, refreshMetadata, applyReview };
}
