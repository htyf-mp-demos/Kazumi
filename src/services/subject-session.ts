import {
  attachSubjectMetadata,
  needsSubjectRefresh,
} from '@/services/subject-details';
import type { RatingReview } from '@/utils/rating-review';
import type { BangumiInterest, BangumiItem, BangumiUser } from '@/types/bangumi';
import type { DetailTab, JsonObject } from '@/services/content-api';
export type SubjectTabState = {
  rows: JsonObject[];
  offset: number;
  phase: 'idle' | 'loading' | 'loaded' | 'error';
  hasLoaded: boolean;
  error?: unknown;
};
export type SubjectSessionState = {
  item: BangumiItem;
  metadataLoading: boolean;
  tabs: Record<DetailTab, SubjectTabState>;
};
const empty = (): SubjectTabState => ({
  rows: [],
  offset: 0,
  phase: 'idle',
  hasLoaded: false,
});
export function initialSubjectState(item: BangumiItem): SubjectSessionState {
  return {
    item,
    metadataLoading: needsSubjectRefresh(item),
    tabs: {
      characters: empty(),
      persons: empty(),
      subjects: empty(),
      comments: empty(),
    },
  };
}
type Dependencies = {
  fetchSubject: (id: number) => Promise<BangumiItem>;
  fetchTab: (
    id: number,
    tab: DetailTab,
    offset: number,
  ) => Promise<JsonObject[]>;
  onMetadataError?: (error: unknown) => void;
  preserveInterestOnMetadata?: boolean;
};
/** Source InfoPage owns independent lazy tab requests; switching tabs never cancels them. */
export class SubjectSession {
  state: SubjectSessionState;
  private alive = true;
  private metadataStarted = false;
  private requests = new Map<DetailTab, Promise<void>>();
  private delays = new Map<ReturnType<typeof setTimeout>, () => void>();
  constructor(
    item: BangumiItem,
    private publish: (state: SubjectSessionState) => void,
    private dependencies: Dependencies,
  ) {
    this.state = initialSubjectState(item);
  }
  private update(next: SubjectSessionState) {
    if (this.alive) {
      this.state = next;
      this.publish(next);
    }
  }
  private updateTab(tab: DetailTab, next: SubjectTabState) {
    this.update({ ...this.state, tabs: { ...this.state.tabs, [tab]: next } });
  }
  private mergeMetadata(incoming: BangumiItem) {
    const item = attachSubjectMetadata(this.state.item, incoming);
    if (this.dependencies.preserveInterestOnMetadata && this.state.item.interest)
      item.interest = this.state.item.interest;
    return item;
  }
  async start() {
    if (this.metadataStarted || !this.alive) return;
    this.metadataStarted = true;
    this.publish(this.state);
    if (!this.state.metadataLoading) return;
    const started = Date.now();
    try {
      const incoming = await this.dependencies.fetchSubject(this.state.item.id);
      this.update({
        ...this.state,
        item: this.mergeMetadata(incoming),
      });
    } catch (error) {
      if (this.alive) this.dependencies.onMetadataError?.(error);
    } finally {
      if (this.alive) {
        const remaining = Math.max(0, 600 - (Date.now() - started));
        if (remaining)
          await new Promise<void>(resolve => {
            const timer = setTimeout(() => {
              this.delays.delete(timer);
              resolve();
            }, remaining);
            this.delays.set(timer, resolve);
          });
        this.update({ ...this.state, metadataLoading: false });
      }
    }
  }
  updateAliases(aliases: string[] | undefined) {
    if (this.state.item.aliases !== aliases)
      this.update({ ...this.state, item: { ...this.state.item, aliases } });
  }
  fillInterestUser(user: BangumiUser) {
    const interest = this.state.item.interest;
    if (interest && !interest.user)
      this.update({
        ...this.state,
        item: { ...this.state.item, interest: { ...interest, user } },
      });
  }
  applyAccountInterestIfUnchanged(
    previous: BangumiInterest | null | undefined,
    interest: BangumiInterest,
  ) {
    if (!this.alive || this.state.item.interest !== previous) return false;
    this.update({
      ...this.state,
      item: { ...this.state.item, interest },
    });
    return true;
  }
  clearAccountInterest() {
    if (!this.alive || !this.state.item.interest) return undefined;
    const item = { ...this.state.item, interest: null };
    this.update({ ...this.state, item });
    return item;
  }
  applyReview(review: RatingReview) {
    this.update({
      ...this.state,
      item: {
        ...this.state.item,
        interest: {
          rate: review.score,
          tags: [...review.tags],
          comment: review.comment,
          updatedAt: Math.floor(Date.now() / 1000),
          user: this.state.item.interest?.user,
        },
      },
    });
  }
  async refreshMetadata() {
    try {
      const incoming = await this.dependencies.fetchSubject(this.state.item.id);
      this.update({
        ...this.state,
        item: this.mergeMetadata(incoming),
      });
    } catch (error) {
      if (this.alive) this.dependencies.onMetadataError?.(error);
    }
  }
  async reload(tab: DetailTab) {
    await this.requests.get(tab);
    return this.load(tab);
  }
  ensure(tab: DetailTab) {
    if (this.state.tabs[tab].phase === 'idle') return this.load(tab);
    return this.requests.get(tab) ?? Promise.resolve();
  }
  invalidate(tab: DetailTab) {
    if (!this.requests.has(tab)) this.updateTab(tab, empty());
  }
  load(tab: DetailTab, append = false): Promise<void> {
    if (!this.alive) return Promise.resolve();
    const pending = this.requests.get(tab);
    if (pending) return pending;
    const previous = this.state.tabs[tab],
      offset = append ? previous.offset : 0;
    this.updateTab(tab, {
      ...previous,
      rows: append || tab === 'subjects' ? previous.rows : [],
      offset,
      phase: 'loading',
      error: undefined,
      hasLoaded: append ? previous.hasLoaded : false,
    });
    const request = Promise.resolve()
      .then(() => this.dependencies.fetchTab(this.state.item.id, tab, offset))
      .then(rows => {
        if (this.alive)
          this.updateTab(tab, {
            rows: append ? [...previous.rows, ...rows] : rows,
            offset: offset + rows.length,
            phase: 'loaded',
            hasLoaded: true,
          });
      })
      .catch(error => {
        if (this.alive)
          this.updateTab(tab, {
            ...this.state.tabs[tab],
            phase: 'error',
            error,
          });
      })
      .finally(() => {
        if (this.requests.get(tab) === request) this.requests.delete(tab);
      });
    this.requests.set(tab, request);
    return request;
  }
  dispose() {
    this.alive = false;
    this.delays.forEach((resolve, timer) => {
      clearTimeout(timer);
      resolve();
    });
    this.delays.clear();
  }
}
