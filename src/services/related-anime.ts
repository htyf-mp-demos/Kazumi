import type { JsonObject } from '@/services/content-api';
export type AnimeRelation = JsonObject & {
  id: number;
  type: number;
  relation: string;
};
const directions = ['前传', '续集'] as const;
type Direction = (typeof directions)[number];
/** Source BangumiRelation skips malformed rows, preserves direct order and labels. */
export function parseAnimeRelations(rows: unknown[]): AnimeRelation[] {
  const integer = (value: unknown) =>
    typeof value === 'number' && Number.isFinite(value)
      ? Math.trunc(value)
      : typeof value === 'string' && /^[+-]?\d+$/.test(value.trim())
        ? Number(value)
        : null;
  return rows.flatMap(raw => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
    const row = raw as JsonObject,
      id = integer(row.id);
    if (id === null) return [];
    const name = String(row.name ?? '').trim(),
      nameCn = String(row.name_cn ?? '').trim();
    return [
      {
        ...row,
        id,
        type: integer(row.type) ?? 0,
        name,
        name_cn: nameCn || name,
        relation: String(row.relation ?? '').trim() || '关联',
        images:
          row.images &&
          typeof row.images === 'object' &&
          !Array.isArray(row.images)
            ? Object.fromEntries(
                Object.entries(row.images).map(([key, value]) => [
                  key,
                  String(value ?? ''),
                ]),
              )
            : {},
      },
    ];
  });
}
/** Source bounded, direction-preserving breadth-first prequel/sequel traversal. */
export async function resolveRelatedAnimeChain(
  currentSubjectId: number,
  fetchRelations: (id: number) => Promise<AnimeRelation[]>,
  maxDepth = 12,
  maxFetchCount = 20,
) {
  if (maxDepth < 1 || maxFetchCount < 1)
    throw Error('Relation traversal limits must be positive');
  let fetchCount = 1,
    depth = 1;
  const root = await fetchRelations(currentSubjectId),
    seen = new Set<number>();
  const direct = root.filter(
    row =>
      row.type === 2 &&
      row.id !== currentSubjectId &&
      !seen.has(row.id) &&
      !!seen.add(row.id),
  );
  const byId = new Map(direct.map(row => [row.id, row])),
    mainline = new Map<number, Direction>(),
    scheduled = new Set([currentSubjectId]);
  const layers: Record<Direction, AnimeRelation[][]> = { 前传: [], 续集: [] };
  let frontier: { id: number; direction: Direction }[] = [];
  const directLayers: Record<Direction, AnimeRelation[]> = {
    前传: [],
    续集: [],
  };
  function include(
    row: AnimeRelation,
    direction: Direction,
    layer: Record<Direction, AnimeRelation[]>,
    next: typeof frontier,
  ) {
    if (row.type !== 2 || row.id === currentSubjectId) return;
    if (!byId.has(row.id)) byId.set(row.id, { ...row, relation: direction });
    if (!mainline.has(row.id)) {
      mainline.set(row.id, direction);
      layer[direction].push(byId.get(row.id)!);
    }
    if (!scheduled.has(row.id)) {
      scheduled.add(row.id);
      next.push({ id: row.id, direction });
    }
  }
  root.forEach(row => {
    if (row.relation === '前传' || row.relation === '续集')
      include(row, row.relation, directLayers, frontier);
  });
  directions.forEach(direction => {
    if (directLayers[direction].length)
      layers[direction].push(directLayers[direction]);
  });
  while (frontier.length && depth < maxDepth && fetchCount < maxFetchCount) {
    const nodes = frontier.slice(0, maxFetchCount - fetchCount),
      next: typeof frontier = [],
      nextLayers: Record<Direction, AnimeRelation[]> = { 前传: [], 续集: [] };
    const responses = await Promise.all(
      nodes.map(node => fetchRelations(node.id)),
    );
    fetchCount += nodes.length;
    nodes.forEach((node, index) =>
      responses[index].forEach(row => {
        if (row.relation === node.direction)
          include(row, node.direction, nextLayers, next);
      }),
    );
    directions.forEach(direction => {
      if (nextLayers[direction].length)
        layers[direction].push(nextLayers[direction]);
    });
    frontier = next;
    depth++;
  }
  return [
    ...layers['前传'].slice().reverse().flat(),
    ...layers['续集'].flat(),
    ...direct.filter(row => !mainline.has(row.id)),
  ];
}
