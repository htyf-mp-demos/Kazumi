import Graphemer from 'graphemer';
import type { BangumiInterest } from '@/types/bangumi';
const graphemes = new Graphemer();
export const reviewLength = (text: string) => graphemes.countGraphemes(text);
export const reviewLimit = (text: string, limit: number) =>
  graphemes.splitGraphemes(text).slice(0, limit).join('');
export const scoreLabels = [
  '未评分',
  '不忍直视',
  '很差',
  '差',
  '较差',
  '不过不失',
  '还行',
  '推荐',
  '力荐',
  '神作',
  '超神作',
];
export type RatingReview = { score: number; tags: string[]; comment: string };
export type ReviewDraft = RatingReview & { customTag: string };
export function initialReview(interest?: BangumiInterest | null): ReviewDraft {
  const saved = Math.max(0, Math.min(10, interest?.rate ?? 0));
  return {
    score: saved > 0 ? saved : 5,
    tags: [...new Set(interest?.tags ?? [])],
    comment: interest?.comment ?? '',
    customTag: '',
  };
}
export function reviewTextChanged(draft: ReviewDraft, initial: ReviewDraft) {
  return (
    draft.comment !== initial.comment ||
    draft.tags.length !== initial.tags.length ||
    draft.tags.some(tag => !initial.tags.includes(tag)) ||
    draft.customTag.trim() !== ''
  );
}
export const reviewDirty = (draft: ReviewDraft, initial: ReviewDraft) =>
  draft.score !== initial.score || reviewTextChanged(draft, initial);
export const reviewCanSubmit = (
  draft: ReviewDraft,
  initial: ReviewDraft,
  savedScore: number,
) => draft.score !== savedScore || reviewTextChanged(draft, initial);
export function reviewTagError(tag: string, selected: string[]) {
  if (!tag.trim()) return '请输入标签';
  if (reviewLength(tag.trim()) > 10) return '标签最多 10 字';
  if (selected.includes(tag.trim())) return '标签已添加';
  if (selected.length >= 10) return '最多 10 个标签';
  return '';
}
export function reviewPayload(draft: ReviewDraft): RatingReview {
  if (reviewLength(draft.comment) > 380 || draft.tags.length > 10)
    throw Error('吐槽最多 380 字，标签最多 10 个');
  const tags = [...draft.tags],
    pending = draft.customTag.trim();
  if (pending) {
    const error = reviewTagError(pending, tags);
    if (error) throw Error(error);
    tags.push(pending);
  }
  return { score: draft.score, tags, comment: draft.comment.trim() };
}
