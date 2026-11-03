import { sourceTrim } from '@/utils/source-string';
import { useSettingsStore } from '@/stores/settings-store';
import type { CollectTypeValue } from '@/types/bangumi';
/** 本地与 Bangumi 的收藏编号不同，禁止直接透传。 */
export const toRemoteType: Record<number, number> = {
  2: 1,
  4: 2,
  1: 3,
  3: 4,
  5: 5,
};
export const fromRemoteType: Record<number, CollectTypeValue> = {
  1: 2,
  2: 4,
  3: 1,
  4: 3,
  5: 5,
};

export class BangumiRequestError extends Error {
  constructor(readonly status: number) {
    super(
      status === 401
        ? 'Token 已失效，请重新登录'
        : `Bangumi 请求失败 HTTP ${status}`,
    );
  }
}
export class BangumiAccountChangedError extends Error {
  constructor() {
    super('账号已改变，同步已取消');
  }
}
/** Source BangumiApi's write limiter is shared by status and evaluation writes. */
let nextWrite = Date.now();
async function acquireCollectionWrite() {
  const now = Date.now(),
    slot = Math.max(now, nextWrite);
  nextWrite = slot + 250;
  if (slot > now)
    await new Promise<void>(resolve => setTimeout(resolve, slot - now));
}
/** 认证仅发往官方 API，不把用户 Token 交给公开镜像。失败保留本地修改供重试。 */
export async function accountRequest(
  path: string,
  init: RequestInit = {},
  token = useSettingsStore.getState().settings.bangumiAccessToken,
) {
  if (!sourceTrim(token)) {
    throw new Error('请先填写 Bangumi Access Token');
  }
  if (
    init.method?.toUpperCase() === 'POST' &&
    /^\/v0\/users\/[^/]+\/collections\/[^/?]+$/.test(path)
  ) {
    await acquireCollectionWrite();
    if (
      sourceTrim(token) !==
      sourceTrim(useSettingsStore.getState().settings.bangumiAccessToken)
    )
      throw new BangumiAccountChangedError();
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`https://api.bgm.tv${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${sourceTrim(token)}`,
        'Content-Type': 'application/json',
        'User-Agent': 'Kazumi-HTYF/1.0 (https://github.com/Predidit/Kazumi)',
        ...init.headers,
      },
    });
    if (!response.ok) {
      throw new BangumiRequestError(response.status);
    }
    if (response.status === 204) return null;
    // Successful collection writes may have an empty response body. Source's
    // JSON transformer accepts it; a GET DTO validates null at its own boundary.
    if (typeof response.text === 'function') {
      const text = await response.text();
      return text.length ? JSON.parse(text) : null;
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

let accountQueue: Promise<unknown> = Promise.resolve();
/** Source BangumiSyncService serializes full sync and individual status writes. */
export function serialBangumiOperation<T>(
  operation: () => Promise<T>,
): Promise<T> {
  const job = accountQueue.then(operation, operation);
  accountQueue = job.catch(() => undefined);
  return job;
}
