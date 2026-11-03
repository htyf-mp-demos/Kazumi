import {
  initialReview,
  reviewCanSubmit,
  reviewDirty,
  reviewLength,
  reviewLimit,
  reviewPayload,
  reviewTagError,
} from '@/utils/rating-review';

it('defaults an unrated review to a submittable 5 without treating it as a dirty edit', () => {
  const initial = initialReview();
  expect(initial.score).toBe(5);
  expect(reviewCanSubmit(initial, initial, 0)).toBe(true);
  expect(reviewDirty(initial, initial)).toBe(false);
  const saved = initialReview({
    rate: 7,
    comment: '原有吐槽',
    tags: ['动画', '治愈'],
    updatedAt: 1,
  });
  expect(reviewCanSubmit(saved, saved, 7)).toBe(false);
  expect(reviewDirty({ ...saved, tags: ['治愈', '动画'] }, saved)).toBe(false);
  expect(reviewDirty({ ...saved, customTag: ' 新标签 ' }, saved)).toBe(true);
  expect(reviewCanSubmit({ ...saved, score: 0 }, saved, 7)).toBe(true);
});
it('counts complete emoji clusters and preserves them when enforcing input limits', () => {
  const clusters = ['👨‍👩‍👧‍👦', '🇨🇳', '👍🏽', 'é'];
  for (const cluster of clusters) {
    expect(reviewLength(cluster)).toBe(1);
    expect(reviewLimit(cluster.repeat(381), 380)).toBe(cluster.repeat(380));
  }
});
it('validates tags and includes a pending custom tag in an atomic trimmed submission', () => {
  const initial = initialReview();
  expect(reviewTagError(' ', [])).toBe('请输入标签');
  expect(reviewTagError('字'.repeat(11), [])).toBe('标签最多 10 字');
  expect(reviewTagError('动画', ['动画'])).toBe('标签已添加');
  expect(
    reviewTagError(
      '新增',
      Array.from({ length: 10 }, (_, index) => String(index)),
    ),
  ).toBe('最多 10 个标签');
  expect(
    reviewPayload({
      ...initial,
      tags: ['动画'],
      customTag: ' 治愈 ',
      comment: '  很好看  ',
    }),
  ).toEqual({ score: 5, tags: ['动画', '治愈'], comment: '很好看' });
  expect(() =>
    reviewPayload({ ...initial, comment: '字'.repeat(381) }),
  ).toThrow('吐槽最多 380 字');
});
