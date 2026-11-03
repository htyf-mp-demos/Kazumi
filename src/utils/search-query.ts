import type { SearchFilters } from '@/services/bangumi-api';
/** 源 SearchParser 的字段语法；未识别的普通文本仍作为关键词。 */
export function parseSearchQuery(query: string): {
  id?: number;
  keyword: string;
  filters: SearchFilters;
} {
  const filters: SearchFilters = { tags: [] };
  let id: number | undefined;
  const keyword = query
    .replace(
      /(?:^|\s)(id|tag|sort|season|date|rank|score|weekday|nsfw):([^\s]+)/gi,
      (_all, field: string, raw: string) => {
        switch (field.toLowerCase()) {
          case 'id':
            if (/^\d+$/.test(raw)) {
              id = Number(raw);
            }
            break;
          case 'tag':
            filters.tags!.push(raw);
            break;
          case 'sort':
            if (['heat', 'rank', 'score', 'match'].includes(raw)) {
              filters.sort = raw as SearchFilters['sort'];
            }
            break;
          case 'season': {
            const m = /^(\d{4})Q([1-4])$/i.exec(raw);
            if (m) {
              const year = Number(m[1]);
              const month = (Number(m[2]) - 1) * 3;
              filters.startDate = `${year}-${String(month + 1).padStart(2, '0')}-01`;
              filters.endDate = `${year + (month === 9 ? 1 : 0)}-${String(((month + 3) % 12) + 1).padStart(2, '0')}-01`;
            }
            break;
          }
          case 'date': {
            const [start, end] = raw.split('..');
            if (
              /^\d{4}-\d{2}-\d{2}$/.test(start) &&
              /^\d{4}-\d{2}-\d{2}$/.test(end ?? '')
            ) {
              filters.startDate = start;
              filters.endDate = end;
            }
            break;
          }
          case 'rank':
          case 'score': {
            const [min, max] = raw.split('..');
            const score = field.toLowerCase() === 'score';
            if (min && Number.isFinite(Number(min))) {
              filters[score ? 'minScore' : 'minRank'] = Number(min);
            }
            if (max && Number.isFinite(Number(max))) {
              filters[score ? 'maxScore' : 'maxRank'] = Number(max);
            }
            break;
          }
          case 'weekday':
            filters.weekdays = [
              ...new Set(
                raw
                  .split(',')
                  .map(Number)
                  .filter(n => n >= 1 && n <= 7),
              ),
            ];
            break;
        }
        return ' ';
      },
    )
    .replace(/\s+/g, ' ')
    .trim();
  return { id, keyword, filters };
}
