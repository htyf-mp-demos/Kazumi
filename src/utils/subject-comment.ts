import type { JsonObject } from '@/services/content-api';
/** Public API is flat; persisted CommentItem.toJson uses a nested comment. */
export function readSubjectComment(raw: JsonObject) {
  const comment =
    raw.comment && typeof raw.comment === 'object' ? raw.comment : raw;
  return {
    user: raw.user ?? {},
    text: String(comment.comment ?? ''),
    rate: Number(comment.rate ?? 0),
    updatedAt: Number(comment.updatedAt ?? 0),
  };
}
/** Canonical utils/date_time.dart dateFormat(list), including its local-day rule. */
export function sourceCommentDate(timestamp: number, now = Date.now()) {
  const distance = Math.round(now / 1000) - timestamp;
  if (distance <= 60) return '刚刚';
  if (distance <= 3600) return `${Math.floor(distance / 60)}分钟前`;
  if (distance <= 43200) return `${Math.floor(distance / 3600)}小时前`;
  const date = new Date(timestamp * 1000),
    current = new Date(now);
  if (
    date.getFullYear() === current.getFullYear() &&
    date.getMonth() === current.getMonth() &&
    date.getDate() === current.getDate()
  )
    return '今天';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear() === current.getFullYear() ? '' : `${date.getFullYear()}年`}${pad(date.getMonth() + 1)}月${pad(date.getDate())}日 ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
