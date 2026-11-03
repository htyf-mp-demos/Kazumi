import cases from '../test-support/source-collect-sync/cases.json';
import results from '../test-support/source-collect-sync/results.json';
import { planSourceCollectSync } from '@/services/source-collect-sync';
import { fromRemoteType } from '@/services/bangumi-account';
import { parseBangumiItem, type CollectedBangumi } from '@/types/bangumi';
test('actual Dart planBangumi matches all status pairs, priorities, timestamp ties, duplicates and ordered operation groups', () => {
  for (const [i, c] of cases.entries()) {
    const local = (
      r: (typeof c.local)[number],
      remote: boolean,
    ): CollectedBangumi => ({
      bangumi: { ...parseBangumiItem({ id: r.id }), name: r.marker },
      type: (remote
        ? (fromRemoteType[r.type] ?? 0)
        : r.type) as CollectedBangumi['type'],
      updatedAt: r.time,
    });
    const p = planSourceCollectSync(
      c.local.map(r => local(r, false)),
      c.remote.map(r => local(r, true)),
      c.priority as 'local' | 'remote' | 'newest',
    );
    const uploads = (rows: CollectedBangumi[]) =>
      rows.map(r => ({ id: r.bangumi.id, type: r.type }));
    const puts = (rows: CollectedBangumi[], action: number) =>
      rows.map(r => ({
        id: r.bangumi.id,
        type: r.type,
        time: r.updatedAt,
        marker: r.bangumi.name,
        action,
      }));
    expect({
      case: i,
      localOnly: uploads(p.localOnly),
      remoteOnly: puts(p.remoteOnly, 1),
      uploads: uploads(p.uploads),
      updates: puts(p.updates, 2),
      total: p.total,
    }).toEqual({ case: i, ...results[i] });
  }
});
