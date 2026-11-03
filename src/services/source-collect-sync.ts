import { sourceTrim } from '@/utils/source-string';
import { create } from 'zustand';
import {
  accountRequest,
  serialBangumiOperation,
  toRemoteType,
  fromRemoteType,
  BangumiRequestError,
  BangumiAccountChangedError,
} from '@/services/bangumi-transport';
import { useCollectStore } from '@/stores/collect-store';
import { useSettingsStore } from '@/stores/settings-store';
import {
  parseBangumiItem,
  type CollectedBangumi,
  type CollectTypeValue,
} from '@/types/bangumi';
import { sourceCollectDate } from '@/utils/source-collect';
export type CollectProgress = (
  message: string,
  current: number,
  total: number,
) => void;
export class SourceCollectError extends Error {}
type Priority = 'local' | 'remote' | 'newest';
/** Source CollectSyncMerger.planBangumi: same-state rows are deliberately
 * untouched, and a local deletion never becomes an invented remote deletion. */
export function planSourceCollectSync(
  local: CollectedBangumi[],
  remote: CollectedBangumi[],
  priority: Priority,
) {
  const a = new Map(local.map(x => [x.bangumi.id, x]));
  const b = new Map(
    remote.filter(x => x.type >= 1 && x.type <= 5).map(x => [x.bangumi.id, x]),
  );
  const sorted = (ids: Iterable<number>) => [...ids].sort((x, y) => x - y);
  const localOnly = sorted(a.keys())
    .filter(id => !b.has(id))
    .map(id => a.get(id)!);
  const remoteOnly = sorted(b.keys())
    .filter(id => !a.has(id))
    .map(id => b.get(id)!);
  const uploads: CollectedBangumi[] = [],
    updates: CollectedBangumi[] = [];
  for (const id of sorted(a.keys())) {
    const left = a.get(id)!,
      right = b.get(id);
    if (!right || left.type === right.type) continue;
    if (
      priority === 'local' ||
      (priority === 'newest' && left.updatedAt >= right.updatedAt)
    )
      uploads.push(left);
    else updates.push(right);
  }
  return {
    localOnly,
    remoteOnly,
    uploads,
    updates,
    total:
      localOnly.length + remoteOnly.length + uploads.length + updates.length,
  };
}
/** Reservation-based limiter matches AsyncRateLimiter (reserve before await). */
function limiter(period: number) {
  let next = Date.now();
  return async () => {
    const now = Date.now(),
      scheduled = Math.max(now, next);
    next = scheduled + period;
    if (scheduled > now)
      await new Promise<void>(resolve => setTimeout(resolve, scheduled - now));
  };
}
type ConnectionState = {
  verifiedToken: string | null;
  username: string;
  isConnecting: boolean;
  lastError: string | null;
};
export const useSourceBangumiConnection = create<ConnectionState>(() => ({
  verifiedToken: null,
  username: '',
  isConnecting: false,
  lastError: null,
}));
const tokenValue = () =>
  sourceTrim(useSettingsStore.getState().settings.bangumiAccessToken);
export function sourceBangumiInitialized() {
  const s = useSourceBangumiConnection.getState();
  return s.verifiedToken !== null && s.verifiedToken === tokenValue();
}
export function describeCollectSyncError(error: unknown) {
  if (error instanceof BangumiAccountChangedError) return error.message;
  if (error instanceof BangumiRequestError)
    return error.status === 401
      ? 'Access Token 无效或已过期，请在「Bangumi 账号」中更换'
      : error.status === 403
        ? 'Bangumi 拒绝访问，请检查 Token 权限或稍后重试'
        : error.status === 429
          ? 'Bangumi 请求过于频繁，请稍后重试'
          : `Bangumi 服务请求失败（HTTP ${error.status}），请稍后重试`;
  if (error instanceof SourceCollectError) return error.message;
  if (error instanceof SyntaxError || error instanceof TypeError)
    return 'Bangumi 返回的用户信息格式异常，请稍后重试';
  return 'Bangumi 操作失败，请稍后重试';
}
function assertAccount(token: string) {
  if (tokenValue() !== token)
    throw new SourceCollectError('账号已改变，同步已取消');
}
async function validateToken(token: string) {
  if (!token) throw new SourceCollectError('请先连接 Bangumi 账号');
  const user = await accountRequest('/v0/me', {}, token);
  if (!user || typeof user.username !== 'string' || !sourceTrim(user.username))
    throw new TypeError('Invalid Bangumi user');
  return user.username as string;
}
async function connect(token: string) {
  useSourceBangumiConnection.setState({ isConnecting: true, lastError: null });
  try {
    const username = await validateToken(token);
    assertAccount(token);
    useSourceBangumiConnection.setState({ verifiedToken: token, username });
    return username;
  } catch (error) {
    useSourceBangumiConnection.setState({
      verifiedToken: null,
      username: '',
      lastError: describeCollectSyncError(error),
    });
    throw error;
  } finally {
    useSourceBangumiConnection.setState({ isConnecting: false });
  }
}
export function pingSourceBangumi() {
  return serialBangumiOperation(() => connect(tokenValue()));
}
export function saveSourceBangumiToken(value: string) {
  return serialBangumiOperation(async () => {
    const token = sourceTrim(value);
    useSourceBangumiConnection.setState({ isConnecting: true });
    try {
      const username = await validateToken(token);
      useSettingsStore.getState().set('bangumiAccessToken', token);
      useSourceBangumiConnection.setState({
        verifiedToken: token,
        username,
        lastError: null,
      });
    } catch (error) {
      if (token === tokenValue())
        useSourceBangumiConnection.setState({
          verifiedToken: null,
          username: '',
          lastError: describeCollectSyncError(error),
        });
      throw error;
    } finally {
      useSourceBangumiConnection.setState({ isConnecting: false });
    }
  });
}
export function setSourceBangumiEnabled(enabled: boolean) {
  return serialBangumiOperation(async () => {
    if (enabled) await connect(tokenValue());
    useSettingsStore.getState().set('bangumiSyncEnable', enabled);
  });
}
async function writeStatus(token: string, id: number, type: CollectTypeValue) {
  if (!toRemoteType[type]) return false;
  assertAccount(token);
  try {
    await accountRequest(
      `/v0/users/-/collections/${id}`,
      { method: 'POST', body: JSON.stringify({ type: toRemoteType[type] }) },
      token,
    );
    assertAccount(token);
    return true;
  } catch (error) {
    if (error instanceof BangumiRequestError) return false;
    throw error;
  }
}
export function writeSourceCollectStatus(id: number, type: CollectTypeValue) {
  return serialBangumiOperation(async () => {
    const token = tokenValue();
    if (!sourceBangumiInitialized()) await connect(token);
    return writeStatus(token, id, type);
  });
}
function map(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
/** BangumiCollection DTO adaptation. The shared BangumiItem model's broader
 * Dart int/double and microsecond persistence audit remains open. */
export function parseSourceRemoteCollect(
  value: unknown,
): CollectedBangumi | null {
  const json = map(value);
  if (!json) return null;
  const subject = json.subject == null ? {} : map(json.subject);
  if (!subject) return null;
  const id = subject.id ?? json.subject_id,
    date =
      typeof json.updated_at === 'string'
        ? sourceCollectDate(json.updated_at)
        : null;
  if (
    typeof id !== 'number' ||
    !Number.isInteger(id) ||
    id <= 0 ||
    !date ||
    typeof json.type !== 'number' ||
    !Number.isInteger(json.type)
  )
    return null;
  const type = fromRemoteType[json.type];
  if (!type) return null;
  for (const key of ['date', 'name', 'name_cn', 'short_summary'])
    if (subject[key] != null && typeof subject[key] !== 'string') return null;
  for (const key of ['eps', 'rank'])
    if (
      subject[key] != null &&
      (typeof subject[key] !== 'number' || !Number.isInteger(subject[key]))
    )
      return null;
  if (subject.score != null && typeof subject.score !== 'number') return null;
  const images =
    subject.images == null
      ? { large: '', common: '', medium: '', small: '', grid: '' }
      : map(subject.images);
  if (!images || !Object.values(images).every(x => typeof x === 'string'))
    return null;
  if (subject.tags != null && !Array.isArray(subject.tags)) return null;
  const tags = ((subject.tags ?? []) as unknown[]).filter(x => map(x));
  return {
    type,
    updatedAt: Number(date.micros) / 1000,
    ...(/[zZ]|[+-]\d\d(?::?\d\d)?$/.test(String(json.updated_at).slice(10))
      ? { sourceHiveDate: { utc: true, legacy: false } }
      : {}),
    bangumi: parseBangumiItem({
      id,
      type: 2,
      name: subject.name ?? '',
      name_cn: subject.name_cn ?? '',
      summary: subject.short_summary ?? '',
      date: subject.date ?? '',
      images,
      tags,
      rating: {
        rank: subject.rank ?? 0,
        score: subject.score ?? 0,
        total: 0,
        count: [],
      },
      info: '',
    }),
  };
}
async function readCollections(
  token: string,
  username: string,
  progress?: CollectProgress,
) {
  const acquire = limiter(200),
    limit = 50;
  const fetchPage = async (offset: number, pageLimit: number) => {
    await acquire();
    assertAccount(token);
    const raw = await accountRequest(
      `/v0/users/${encodeURIComponent(username)}/collections?subject_type=2&limit=${pageLimit}&offset=${offset}`,
      {},
      token,
    );
    assertAccount(token);
    const json = map(raw);
    if (!json || !Array.isArray(json.data))
      throw new TypeError('Invalid collection response');
    return json as { data: unknown[]; total?: number; limit?: number };
  };
  const first = await fetchPage(0, limit),
    total = first.total,
    serverLimit = first.limit ?? limit;
  if (
    !Number.isInteger(total) ||
    !Number.isInteger(serverLimit) ||
    (total! > 0 && first.data.length === 0)
  )
    throw new TypeError('Invalid collection total');
  const size = serverLimit > 0 ? serverLimit : limit;
  const parse = (rows: unknown[]) =>
    rows
      .map(parseSourceRemoteCollect)
      .filter((x): x is CollectedBangumi => x !== null);
  const result = parse(first.data);
  let current = first.data.length;
  progress?.('正在拉取 Bangumi 收藏', current, total!);
  if (total === 0 || current >= total!) return result;
  const offsets: number[] = [];
  for (let i = size; i < total!; i += size) offsets.push(i);
  const queue = [...offsets],
    pages = new Map<number, CollectedBangumi[]>();
  const worker = async () => {
    while (queue.length) {
      const offset = queue.shift()!,
        page = await fetchPage(offset, size);
      pages.set(offset, parse(page.data));
      current += page.data.length;
      progress?.('正在拉取 Bangumi 收藏', Math.min(current, total!), total!);
      if (page.data.length < serverLimit && offset + page.data.length >= total!)
        queue.length = 0;
    }
  };
  // Future.wait in Source waits for other workers even when one fails.
  const completed = await Promise.allSettled(
    Array.from({ length: Math.min(3, offsets.length) }, worker),
  );
  const failed = completed.find(x => x.status === 'rejected');
  if (failed?.status === 'rejected') throw failed.reason;
  const seen = new Set(result.map(x => x.bangumi.id));
  for (const offset of offsets)
    for (const row of pages.get(offset) ?? [])
      if (!seen.has(row.bangumi.id)) {
        seen.add(row.bangumi.id);
        result.push(row);
      }
  return result;
}
/** Source CollectSyncService's operation order and progress. Local puts are
 * committed one by one, preserving completed changes on a later failure. */
export function syncSourceCollectibles(progress?: CollectProgress) {
  return serialBangumiOperation(async () => {
    if (!useSettingsStore.getState().settings.bangumiSyncEnable)
      throw new SourceCollectError('请先开启 Bangumi 同步');
    const token = tokenValue(),
      username = await connect(token);
    progress?.('开始同步 Bangumi 状态', 0, 0);
    const priority = useSettingsStore.getState().settings.bangumiSyncPriority;
    const remote = await readCollections(token, username, progress);
    const plan = planSourceCollectSync(
      useCollectStore.getState().items,
      remote,
      priority,
    );
    if (!plan.total) {
      progress?.('未发现状态差异，无需同步', 1, 1);
      return;
    }
    let count = 0;
    const apply = async (
      rows: CollectedBangumi[],
      message: string,
      upload: boolean,
    ) => {
      if (!rows.length) return;
      progress?.(message, count, plan.total);
      for (const row of rows) {
        assertAccount(token);
        if (upload) {
          if (!(await writeStatus(token, row.bangumi.id, row.type))) {
            if (rows === plan.localOnly)
              progress?.('上传本地新增状态失败', count, plan.total);
            throw new Error(
              `同步失败：条目 ${row.bangumi.id} 上传到 Bangumi 失败`,
            );
          }
        } else {
          useCollectStore
            .getState()
            .applySourceMutation(row, rows === plan.remoteOnly ? 1 : 2);
        }
        progress?.(message, ++count, plan.total);
      }
    };
    const label = {
      local: '本地优先',
      remote: 'Bangumi优先',
      newest: '最新优先',
    }[priority];
    await apply(plan.localOnly, '正在上传本地新增状态', true);
    await apply(plan.remoteOnly, '正在补全本地缺失状态', false);
    await apply(plan.uploads, `${label}：正在上传冲突状态`, true);
    await apply(plan.updates, `${label}：正在更新本地冲突状态`, false);
    progress?.('Bangumi 状态同步完成', 1, 1);
  });
}
