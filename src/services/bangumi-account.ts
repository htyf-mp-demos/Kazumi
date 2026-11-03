import {
  accountRequest,
  BangumiRequestError,
} from '@/services/bangumi-transport';
import { collectionInterest } from '@/utils/subject-interest';
import type { BangumiUser } from '@/types/bangumi';
export {
  accountRequest,
  BangumiRequestError,
  toRemoteType,
  fromRemoteType,
  serialBangumiOperation,
} from '@/services/bangumi-transport';
/** Subject reads keep the token on the official API, independently of public mirrors. */
export async function loadSubjectInterest(id: number | string, token: string) {
  const user: BangumiUser = await accountRequest('/v0/me', {}, token);
  if (!user?.id || !user.username) throw Error('Bangumi 用户信息格式不正确');
  try {
    const collection = await accountRequest(
      `/v0/users/${encodeURIComponent(user.username)}/collections/${id}`,
      {},
      token,
    );
    if (!collection || typeof collection !== 'object')
      throw Error('Bangumi 收藏信息格式不正确');
    return collectionInterest(collection, user);
  } catch (error) {
    if (error instanceof BangumiRequestError && error.status === 404)
      return null;
    throw error;
  }
}
