import { contentRequest, type JsonObject } from './content-api';
import { log } from './logger';

export type SourceCommentEpisode = {
  id: number;
  episode: number;
  type: number;
  name: string;
  nameCn: string;
};
const emptyEpisode = (): SourceCommentEpisode => ({
  id: 0,
  episode: 0,
  type: 0,
  name: '',
  nameCn: '',
});
function readEpisode(raw: JsonObject): SourceCommentEpisode {
  if (!raw || Array.isArray(raw) || typeof raw !== 'object')
    throw new TypeError('Invalid EpisodeInfo');
  const id = raw.id ?? 0,
    episode = raw.sort ?? 0,
    type = raw.type ?? 0,
    name = raw.name ?? '',
    nameCn = raw.name_cn ?? '';
  if (
    !Number.isInteger(id) ||
    typeof episode !== 'number' ||
    !Number.isInteger(type) ||
    typeof name !== 'string' ||
    typeof nameCn !== 'string'
  )
    throw new TypeError('Invalid EpisodeInfo');
  return { id, episode, type, name, nameCn };
}
/** Source EpisodeInfo.readType; unknown episode types have an empty label. */
export const sourceCommentEpisodeType = (type: number) =>
  ({ 0: 'EP', 1: 'SP', 2: 'OP', 3: 'ED' })[type] ?? '';

/** Source BangumiApi.getBangumiEpisodeByID uses ordinal offset, without a type
 * filter or sort-number search. Resolution failure returns its empty template;
 * the following comments request still uses that template's id (zero). */
export async function sourceCommentEpisode(
  subject: number,
  episode: number | string,
) {
  try {
    const response = await contentRequest(
      `/v0/episodes?subject_id=${subject}&offset=${BigInt.asIntN(64, BigInt(episode) - 1n)}&limit=1`,
    );
    return readEpisode(response.data[0]);
  } catch (error) {
    log(`Network: resolve bangumi episode failed: ${String(error)}`, 'error');
    return emptyEpisode();
  }
}

/** Source episode picker pages all episode types in100item pages. Missing total
 * continues until an empty page; failure returns already accumulated episodes.
 * No cancellation signal is invented: task cancellation stops waiting and
 * consumes the original operation's eventual result. */
export async function sourceCommentEpisodes(subject: number) {
  const episodes: SourceCommentEpisode[] = [];
  let offset = 0,
    total: number | undefined;
  try {
    do {
      const response = await contentRequest(
        `/v0/episodes?subject_id=${subject}&offset=${offset}&limit=100`,
      );
      if (total === undefined && response.total != null) {
        if (!Number.isInteger(response.total))
          throw new TypeError('Invalid episode total');
        total = response.total;
      }
      const data = response.data ?? [];
      if (!Array.isArray(data)) throw new TypeError('Invalid episode list');
      if (!data.length) break;
      for (const raw of data)
        if (raw && typeof raw === 'object' && !Array.isArray(raw))
          episodes.push(readEpisode(raw));
      offset += data.length;
    } while (total === undefined || offset < total);
  } catch (error) {
    log(
      `Network: resolve bangumi episode list failed: ${String(error)}`,
      'error',
    );
  }
  return episodes;
}

/** Original episode discussion endpoint; rich comment/reply objects retain
 * their identities through sorting so expanded replies and image sizes survive. */
export async function sourceEpisodeDiscussion(
  id: number,
): Promise<JsonObject[]> {
  const raw = await contentRequest(`/p1/episodes/${id}/comments`, true);
  if (!Array.isArray(raw)) throw new TypeError('Invalid episode comments');
  return raw.map(row => {
    if (!Array.isArray(row?.replies))
      throw new TypeError('Invalid comment replies');
    return { ...readComment(row), replies: row.replies.map(readComment) };
  });
}

function readComment(raw: JsonObject): JsonObject {
  const user = raw?.user,
    avatar = user?.avatar;
  const map = (v: unknown) =>
    v != null && typeof v === 'object' && !Array.isArray(v);
  if (!map(raw) || !map(user) || !map(avatar))
    throw new TypeError('Invalid comment user');
  const strings = {
    content: raw.content ?? '',
    username: user.username ?? '',
    nickname: user.nickname ?? '',
    sign: user.sign ?? '',
    small: avatar.small ?? '',
    medium: avatar.medium ?? '',
    large: avatar.large ?? '',
  };
  if (
    Object.values(strings).some(value => typeof value !== 'string') ||
    !Number.isInteger(raw.createdAt ?? 0) ||
    !Number.isInteger(user.id ?? 0) ||
    !Number.isInteger(user.joinedAt ?? 0)
  )
    throw new TypeError('Invalid episode comment');
  return {
    content: strings.content,
    createdAt: raw.createdAt ?? 0,
    user: {
      id: user.id ?? 0,
      username: strings.username,
      nickname: strings.nickname,
      sign: strings.sign,
      joinedAt: user.joinedAt ?? 0,
      avatar: {
        small: strings.small,
        medium: strings.medium,
        large: strings.large,
      },
    },
  };
}
