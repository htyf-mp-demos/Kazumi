import type { BangumiInterest, BangumiUser } from '@/types/bangumi';
/** Official v0 collection fields -> Source Next interest/profile model. */
export function collectionInterest(
  collection: Record<string, unknown>,
  user: BangumiUser,
): BangumiInterest {
  const date =
    typeof collection.updated_at === 'string'
      ? Date.parse(collection.updated_at)
      : 0;
  return {
    rate: Math.max(0, Math.min(10, Number(collection.rate) || 0)),
    comment: typeof collection.comment === 'string' ? collection.comment : '',
    tags: Array.isArray(collection.tags)
      ? collection.tags.filter((tag): tag is string => typeof tag === 'string')
      : [],
    updatedAt: Number.isFinite(date) ? Math.floor(date / 1000) : 0,
    user,
  };
}
