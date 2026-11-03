import { appStorage } from '@/services/storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type {
  BangumiItem,
  CollectTypeValue,
  CollectedBangumi,
} from '@/types/bangumi';
import { CollectType } from '@/types/bangumi';
import {
  appendSourceCollectChange,
  bootstrapSourceCollectChanges,
  type SourceCollectChange,
} from '@/utils/source-collect-file';

type CollectState = {
  items: CollectedBangumi[];
  changes: Record<string, number>;
  /** Null only for pre-Hive-compatible HTYF storage awaiting one-time bootstrap. */
  sourceChanges: SourceCollectChange[] | null;
  ensureSourceChanges: () => SourceCollectChange[];
  applySourceMutation: (row: CollectedBangumi, action: 1 | 2) => void;
  restoreSourceCollect: (
    items: CollectedBangumi[],
    changes: SourceCollectChange[],
  ) => void;
  updateSubject: (item: BangumiItem) => void;
  updateAliases: (id: number, aliases: string[]) => void;
  review: (
    id: number,
    patch: Pick<
      Partial<CollectedBangumi>,
      'rating' | 'comment' | 'tags' | 'progress'
    >,
  ) => void;
  setCollectType: (bangumi: BangumiItem, type: CollectTypeValue) => void;
  removeCollect: (bangumiId: number) => void;
  getCollectType: (bangumiId: number) => CollectTypeValue;
  listByType: (type: CollectTypeValue) => CollectedBangumi[];
};

export const useCollectStore = create<CollectState>()(
  persist(
    (set, get) => ({
      items: [],
      changes: {},
      sourceChanges: null,
      ensureSourceChanges: () => {
        const state = get();
        if (state.sourceChanges === null)
          set({
            sourceChanges: bootstrapSourceCollectChanges(
              state.items,
              state.changes,
            ),
          });
        return get().sourceChanges!;
      },
      applySourceMutation: (row, action) =>
        set(state => ({
          items: [
            ...state.items.filter(x => x.bangumi.id !== row.bangumi.id),
            row,
          ],
          changes: { ...state.changes, [row.bangumi.id]: Date.now() },
          sourceChanges: appendSourceCollectChange(
            state.sourceChanges ??
              bootstrapSourceCollectChanges(state.items, state.changes),
            row.bangumi.id,
            action,
            row.type,
          ),
        })),
      restoreSourceCollect: (items, changes) => {
        const rows = new Map(items.map(row => [row.bangumi.id, row]));
        for (const id of rows.keys())
          if (!Number.isInteger(id) || id < 0 || id > 0xffffffff)
            throw Error('Hive collectible key out of range');
        for (const c of changes)
          if (!Number.isInteger(c.id) || c.id < 0 || c.id > 0xffffffff)
            throw Error('Hive collection change key out of range');
        set({
          items: [...rows.values()].sort((a, b) => a.bangumi.id - b.bangumi.id),
          sourceChanges: [...changes].sort((a, b) => a.id - b.id),
          changes: Object.fromEntries(
            changes.map(c => [c.bangumiID, c.timestamp * 1000]),
          ),
        });
      },
      updateSubject: item =>
        set(state => ({
          items: state.items.map(row =>
            row.bangumi.id === item.id ? { ...row, bangumi: item } : row,
          ),
        })),
      updateAliases: (id, aliases) =>
        set(state => {
          if (!state.items.some(item => item.bangumi.id === id)) return state;
          const now = Date.now();
          return {
            items: state.items.map(item =>
              item.bangumi.id === id
                ? {
                    ...item,
                    aliasesUpdatedAt: now,
                    bangumi: { ...item.bangumi, aliases: [...aliases] },
                  }
                : item,
            ),
            changes: { ...state.changes, [id]: now },
          };
        }),
      review: (id, patch) =>
        set(state => ({
          items: state.items.map(item =>
            item.bangumi.id === id
              ? { ...item, ...patch, updatedAt: Date.now() }
              : item,
          ),
          changes: { ...state.changes, [id]: Date.now() },
        })),
      setCollectType: (bangumi, type) => {
        if (type === CollectType.none) {
          get().removeCollect(bangumi.id);
          return;
        }
        set(state => {
          const others = state.items.filter(
            item => item.bangumi.id !== bangumi.id,
          );
          return {
            items: [
              {
                ...state.items.find(item => item.bangumi.id === bangumi.id),
                bangumi,
                type,
                updatedAt: Date.now(),
                sourceHiveDate: undefined,
              },
              ...others,
            ],
            changes: { ...state.changes, [bangumi.id]: Date.now() },
            sourceChanges: appendSourceCollectChange(
              state.sourceChanges ??
                bootstrapSourceCollectChanges(state.items, state.changes),
              bangumi.id,
              state.items.some(x => x.bangumi.id === bangumi.id && x.type !== 0)
                ? 2
                : 1,
              type,
            ),
          };
        });
      },
      removeCollect: bangumiId => {
        set(state => ({
          items: state.items.filter(item => item.bangumi.id !== bangumiId),
          changes: { ...state.changes, [bangumiId]: Date.now() },
          sourceChanges: appendSourceCollectChange(
            state.sourceChanges ??
              bootstrapSourceCollectChanges(state.items, state.changes),
            bangumiId,
            3,
            5,
          ),
        }));
      },
      getCollectType: bangumiId => {
        return (
          get().items.find(item => item.bangumi.id === bangumiId)?.type ??
          CollectType.none
        );
      },
      listByType: type => {
        return get()
          .items.filter(item => item.type === type)
          .sort((a, b) => b.updatedAt - a.updatedAt);
      },
    }),
    {
      name: 'kazumi-collect',
      storage: createJSONStorage(() => appStorage),
    },
  ),
);
