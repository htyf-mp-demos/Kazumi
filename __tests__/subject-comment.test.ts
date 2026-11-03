import { readSubjectComment, sourceCommentDate } from '@/utils/subject-comment';
import { skeletonTextRect } from '@/utils/skeleton-text';

it('reads the public flat response and persisted nested comments without object strings', () => {
  const user = { id: 5, nickname: '昵称', avatar: { large: '/a.jpg' } },
    comment = { rate: 8, comment: '原文 [b]保持原样[/b]', updatedAt: 100 };
  const flat = readSubjectComment({ user, ...comment });
  expect(flat).toEqual({
    user,
    text: comment.comment,
    rate: 8,
    updatedAt: 100,
  });
  expect(readSubjectComment({ user, comment })).toEqual(flat);
  expect(readSubjectComment({ user, comment: '' }).text).toBe('');
});
it('matches source timestamp boundaries and local date formatting', () => {
  const now = new Date(2026, 9, 27, 18, 0).getTime(),
    seconds = now / 1000;
  expect(sourceCommentDate(seconds - 60, now)).toBe('刚刚');
  expect(sourceCommentDate(seconds - 61, now)).toBe('1分钟前');
  expect(sourceCommentDate(seconds - 3600, now)).toBe('60分钟前');
  expect(sourceCommentDate(seconds - 3601, now)).toBe('1小时前');
  expect(sourceCommentDate(seconds - 43200, now)).toBe('12小时前');
  expect(sourceCommentDate(seconds - 43201, now)).toBe('今天');
  expect(
    sourceCommentDate(new Date(2026, 9, 26, 9, 3).getTime() / 1000, now),
  ).toBe('10月26日 09:03');
  expect(
    sourceCommentDate(new Date(2025, 9, 26, 9, 3).getTime() / 1000, now),
  ).toBe('2025年10月26日 09:03');
});
it('keeps centered/last skeleton lines short and justifies only earlier edge-aligned lines', () => {
  const line = {
    ascent: 16,
    descent: 3,
    height: 20,
    left: 0,
    width: 80,
    baseline: 17,
    lineNumber: 0,
  };
  expect(skeletonTextRect(line, 2, 120)).toEqual({
    x: 0,
    y: 4,
    width: 120,
    height: 15.6,
  });
  expect(skeletonTextRect({ ...line, lineNumber: 1 }, 2, 120).width).toBe(80);
  expect(skeletonTextRect({ ...line, left: 20 }, 2, 120)).toMatchObject({
    x: 20,
    width: 80,
  });
  expect(skeletonTextRect({ ...line, ascent: 20 }, 1, 120).height).toBe(17);
});
