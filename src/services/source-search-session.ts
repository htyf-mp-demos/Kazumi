import type { BangumiItem } from '@/types/bangumi';
import {
  sourceSearchInt,
  sourceSearchParse,
  type SourceSearchState,
} from '@/utils/source-search';

export type SourceSearchPage = { items: BangumiItem[]; rawCount: number };
export type SourceSearchSnapshot = {
  items: BangumiItem[];
  loading: boolean;
  failed: boolean;
  more: boolean;
  offset: number;
};
type Dependencies = {
  page: (
    state: SourceSearchState,
    offset: number,
  ) => Promise<SourceSearchPage | null>;
  subject: (id: string) => Promise<BangumiItem | null>;
  /** UI adapter implements private-mode/exact-query history policy. */
  history: (query: string) => Promise<void>;
  publish: (state: SourceSearchSnapshot) => void;
  onError?: (stage: 'history' | 'subject' | 'page', error: unknown) => void;
};

/** Source SearchPageController's observable request ownership. Page adapters
 * return null on failure like BangumiApi; raw count and parsed items must remain
 * separate. Stale generations never mutate or finish the newer search. */
export class SourceSearchSession {
  private generation = 0;
  private state: SourceSearchSnapshot = {
    items: [],
    loading: false,
    failed: false,
    more: true,
    offset: 0,
  };
  constructor(private readonly dependencies: Dependencies) {}
  snapshot() {
    return { ...this.state, items: [...this.state.items] };
  }
  private publish() {
    this.dependencies.publish(this.snapshot());
  }
  private report(stage: 'history' | 'subject' | 'page', error: unknown) {
    // Logging may use the same unavailable storage as search history.
    try { this.dependencies.onError?.(stage, error); } catch { /* continue */ }
  }
  dispose() {
    this.generation++;
  }

  async search(input: string, type: 'init' | 'add' = 'add') {
    if (type === 'add' && (this.state.loading || !this.state.more)) return;
    const generation = type === 'add' ? this.generation : ++this.generation;
    this.state = {
      ...this.state,
      loading: true,
      failed: false,
      ...(type === 'init' ? { items: [], offset: 0, more: true } : {}),
    };
    this.publish();
    if (type === 'init') {
      try {
        await this.dependencies.history(input);
      } catch (error) {
        if (generation !== this.generation) return;
        this.report('history', error);
      }
    }
    if (generation !== this.generation) return;
    const filters = sourceSearchParse(input),
      id = sourceSearchInt(filters.id);
    if (id !== null) {
      let item: BangumiItem | null;
      try {
        item = await this.dependencies.subject(id);
      } catch (error) {
        if (generation !== this.generation) return;
        this.report('subject', error);
        item = null;
      }
      if (generation !== this.generation) return;
      const items = item ? [...this.state.items, item] : this.state.items;
      this.state = {
        ...this.state,
        items,
        more: false,
        loading: false,
        failed: items.length === 0,
      };
      this.publish();
      return;
    }
    let pagesFetched = 0;
    do {
      let page: SourceSearchPage | null;
      try {
        page = await this.dependencies.page(filters, this.state.offset);
      } catch (error) {
        if (generation !== this.generation) return;
        this.report('page', error);
        page = null;
      }
      if (generation !== this.generation) return;
      if (page === null) break;
      pagesFetched++;
      this.state = {
        ...this.state,
        offset: this.state.offset + page.rawCount,
        more: page.rawCount === 20,
      };
      const existing = new Set(this.state.items.map(item => item.id));
      const added = page.items.filter(item => {
        if (existing.has(item.id)) return false;
        existing.add(item.id);
        return true;
      });
      if (added.length) {
        this.state = { ...this.state, items: [...this.state.items, ...added] };
        break;
      }
    } while (this.state.more && pagesFetched < 3);
    this.state = {
      ...this.state,
      loading: false,
      failed:
        this.state.items.length === 0 &&
        (pagesFetched === 0 || !this.state.more),
    };
    this.publish();
  }
}
