import cases from '../test-support/source-plugin-list/cases.json';
import results from '../test-support/source-plugin-list/results.json';
import {
  ruleMatchesQuery,
  ruleSearchQuery,
  sortRuleCatalog,
} from '@/utils/source-plugin-list';

it('matches actual Source catalog field filters and Dart name/date orders including equal-key partitions', () => {
  cases.forEach((c, index) => {
    if (c.kind !== 'catalog') return;
    const rows = c.items.filter(
      item =>
        ruleMatchesQuery(c.query, item.name, item.author) &&
        (c.filter === 'all' ||
          (c.filter === 'installed'
            ? item.status !== 'install'
            : item.status === 'update')),
    );
    expect(
      sortRuleCatalog(rows, c.sort as 'name' | 'lastUpdate').map(
        item => item.id,
      ),
    ).toEqual(results[index]);
  });
});
it('matches actual Source management field boundaries, Unicode search and reorder eligibility', () => {
  cases.forEach((c, index) => {
    if (c.kind !== 'manage') return;
    const rows = c.items.filter(
      item =>
        ruleMatchesQuery(c.query, item.name, item.baseUrl) &&
        (!c.updatesOnly || item.status === 'update'),
    );
    expect({
      ids: rows.map(item => item.id),
      canReorder: !ruleSearchQuery(c.query) && !c.updatesOnly && !c.selecting,
    }).toEqual(results[index]);
  });
});
