import { contentRequest } from '@/services/content-api';
import {
  sourceCommentEpisode,
  sourceCommentEpisodes,
  sourceEpisodeDiscussion,
  sourceCommentEpisodeType,
} from '@/services/source-episode-comments';
jest.mock('@/services/content-api', () => ({ contentRequest: jest.fn() }));
jest.mock('@/services/logger', () => ({ log: jest.fn() }));
const request = jest.mocked(contentRequest);
const episode = (id: number) => ({
  id,
  sort: id / 2,
  type: 1,
  name: `name${id}`,
});
beforeEach(() => request.mockReset());
it('uses Source ordinal offset without filtering type or matching displayed sort', async () => {
  request.mockResolvedValue({ data: [episode(12)] });
  expect(await sourceCommentEpisode(42, 3)).toEqual({
    id: 12,
    episode: 6,
    type: 1,
    name: 'name12',
    nameCn: '',
  });
  expect(request).toHaveBeenCalledWith(
    '/v0/episodes?subject_id=42&offset=2&limit=1',
  );
});
it('returns the Source empty episode template after lookup failure', async () => {
  request.mockRejectedValue(Error('offline'));
  expect(await sourceCommentEpisode(42, 2)).toEqual({
    id: 0,
    episode: 0,
    type: 0,
    name: '',
    nameCn: '',
  });
});
it('paginates every type using received item counts and the first total', async () => {
  request
    .mockResolvedValueOnce({ total: 3, data: [episode(1), episode(2)] })
    .mockResolvedValueOnce({ total: 999, data: [episode(3)] });
  expect((await sourceCommentEpisodes(42)).map(e => e.id)).toEqual([1, 2, 3]);
  expect(request.mock.calls).toEqual([
    ['/v0/episodes?subject_id=42&offset=0&limit=100'],
    ['/v0/episodes?subject_id=42&offset=2&limit=100'],
  ]);
});
it('continues missing-total pages to an empty page and skips nonmaps while counting their offsets', async () => {
  request
    .mockResolvedValueOnce({ data: [null, episode(1)] })
    .mockResolvedValueOnce({ data: [] });
  expect((await sourceCommentEpisodes(9)).map(e => e.id)).toEqual([1]);
  expect(request.mock.calls[1][0]).toBe(
    '/v0/episodes?subject_id=9&offset=2&limit=100',
  );
});
it('keeps accumulated episodes when a later page fails', async () => {
  request
    .mockResolvedValueOnce({ data: [episode(1)] })
    .mockRejectedValueOnce(Error('offline'));
  expect((await sourceCommentEpisodes(42)).map(e => e.id)).toEqual([1]);
});
it('rejects malformed discussion users/replies and maps Source defaults for valid comments', async () => {
  request.mockResolvedValueOnce([{ user: { avatar: {} }, replies: [] }]);
  const result = await sourceEpisodeDiscussion(12);
  expect(request).toHaveBeenCalledWith('/p1/episodes/12/comments', true);
  expect(result[0]).toMatchObject({
    content: '',
    createdAt: 0,
    replies: [],
    user: { id: 0, nickname: '', avatar: { small: '', medium: '', large: '' } },
  });
  request.mockResolvedValueOnce([{ user: {}, replies: [] }]);
  await expect(sourceEpisodeDiscussion(12)).rejects.toThrow(
    'Invalid comment user',
  );
  request.mockResolvedValueOnce([{ user: { avatar: {} } }]);
  await expect(sourceEpisodeDiscussion(12)).rejects.toThrow(
    'Invalid comment replies',
  );
});
it('uses the exact Source episode type names and leaves unknown types empty', () => {
  expect([0, 1, 2, 3, 4].map(sourceCommentEpisodeType)).toEqual([
    'EP',
    'SP',
    'OP',
    'ED',
    '',
  ]);
});

it('retains a Source int64 selected episode when subtracting the ordinal offset', async () => {
  request.mockResolvedValue({ data: [episode(12)] });
  await sourceCommentEpisode(42, '9007199254740993');
  expect(request).toHaveBeenCalledWith(
    '/v0/episodes?subject_id=42&offset=9007199254740992&limit=1',
  );
});
