import type { BangumiItem } from '@/types/bangumi';

/** InfoPage refreshes missing summary/distribution, not a complete cached subject. */
export function needsSubjectRefresh(item: BangumiItem) {
  return (
    item.summary === '' ||
    !item.votesCount?.length ||
    (item.votes ?? 0) <= 0 ||
    item.votesCount.length < 10
  );
}
/** Source InfoController attach/update intentionally preserves rendered images and names. */
export function attachSubjectMetadata(
  current: BangumiItem,
  incoming: BangumiItem,
): BangumiItem {
  return {
    ...current,
    summary: incoming.summary,
    tags: incoming.tags,
    rank: incoming.rank,
    airDate: incoming.airDate,
    airWeekday: incoming.airWeekday,
    aliases: incoming.aliases,
    ratingScore: incoming.ratingScore,
    votes: incoming.votes,
    votesCount: incoming.votesCount,
    interest: incoming.interest
      ? {
          ...incoming.interest,
          user: incoming.interest.user ?? current.interest?.user,
        }
      : null,
  };
}
