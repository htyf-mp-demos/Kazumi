import {
  parseAnimeRelations,
  resolveRelatedAnimeChain,
} from '@/services/related-anime';
import { fetchJsonFromMirrors } from '@/services/bangumi-api';
import { useBangumiProxyStore } from '@/stores/bangumi-proxy-store';

export type JsonObject = Record<string, any>;
/** 内容元数据只用公开接口；认证接口在 bangumi-account 中直接访问官方服务。 */
export async function contentRequest(path: string, next = false): Promise<any> {
  const proxies = useBangumiProxyStore.getState();
  return fetchJsonFromMirrors(
    next ? proxies.getNextMirrors() : proxies.getApiMirrors(),
    path,
  );
}
export function listData(json: any): JsonObject[] {
  const list = Array.isArray(json) ? json : json?.data;
  if (!Array.isArray(list)) {
    throw new Error('服务返回的数据格式不正确');
  }
  return list;
}
export type DetailTab = 'characters' | 'persons' | 'subjects' | 'comments';
const staffPriority = [
  '动画制作',
  '原作',
  '总导演',
  '导演',
  '系列构成',
  '脚本',
  '人物设定',
  '总作画监督',
  '作画监督',
  '美术监督',
  '色彩设计',
  '音乐',
  '音响监督',
  '摄影监督',
];
export function normalizeSubjectTab(
  tab: DetailTab,
  rows: JsonObject[],
): JsonObject[] {
  if (tab === 'characters') {
    const priority = (row: JsonObject) =>
      ({ 主角: 1, 配角: 2, 客串: 3 })[String(row.relation)] ?? 4;
    return rows.slice().sort((a, b) => priority(a) - priority(b));
  }
  if (tab !== 'persons') return rows;
  const byId = new Map<number, { person: JsonObject; relations: string[] }>();
  const priority = (role: string) => {
    const index = staffPriority.indexOf(role);
    return index < 0 ? staffPriority.length : index;
  };
  rows.forEach(row => {
    const id =
      typeof row.id === 'number' && Number.isInteger(row.id) ? row.id : 0;
    if (!byId.has(id)) byId.set(id, { person: row, relations: [] });
    byId.get(id)!.relations.push(String(row.relation ?? ''));
  });
  const result = Array.from(byId.values());
  result.forEach(row =>
    row.relations.sort((a, b) => priority(a) - priority(b)),
  );
  return result.sort(
    (a, b) => priority(a.relations[0]) - priority(b.relations[0]),
  );
}
/** Same public endpoints, role ordering and bounded mainline traversal as Flutter. */
export async function subjectTab(id: number, tab: DetailTab, offset = 0) {
  if (tab === 'subjects')
    return resolveRelatedAnimeChain(id, async subjectId =>
      parseAnimeRelations(
        listData(await contentRequest(`/v0/subjects/${subjectId}/subjects`)),
      ),
    );
  return normalizeSubjectTab(
    tab,
    listData(
      await contentRequest(
        tab === 'comments'
          ? `/p1/subjects/${id}/comments?limit=20&offset=${offset}`
          : `/v0/subjects/${id}/${tab}`,
        tab === 'comments',
      ),
    ),
  );
}
export async function subjectEpisodes(id: number) {
  return listData(
    await contentRequest(
      `/v0/episodes?subject_id=${id}&type=0&limit=100&offset=0`,
    ),
  );
}
