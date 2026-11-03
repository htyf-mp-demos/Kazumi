/** Source Gregorian range picker: locale zh uses Monday first. UTC is used
 * only for calendar arithmetic so DST cannot change day/row boundaries. */
export function searchDateKey(year: number, month: number, day: number) {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
export function searchCompactDate(value: string | null) {
  if (!value) return '';
  const parts = value.split('-').map(Number);
  return `${parts[0]}/${parts[1]}/${parts[2]}`;
}
export function searchParseCompactDate(value: string): string | null {
  const m = /^(\d{1,4})\/(\d{1,2})\/(\d{1,2})$/.exec(value);
  if (!m) return null;
  const year = Number(m[1]),
    month = Number(m[2]),
    day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > searchMonthDays(year, month))
    return null;
  return searchDateKey(year, month, day);
}
export function searchMonthDays(year: number, month: number) {
  if (month === 2)
    return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}
/** Source initial ranges use DateTime.tryParse, normalizing ISO month/day
 * overflow before the calendar opens. Compact typed dates remain strict. */
export function searchParseSourceIsoDate(value: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const date = new Date(0);
  date.setUTCFullYear(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return searchDateKey(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate(),
  );
}
export function searchMonthLayout(year: number, month: number) {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, 1);
  date.setUTCHours(0, 0, 0, 0);
  const first = (date.getUTCDay() + 6) % 7,
    days = searchMonthDays(year, month),
    weeks = Math.ceil((first + days) / 7);
  return {
    year,
    month,
    days,
    first,
    weeks,
    height: 58 + weeks * 42 + (weeks - 1) * 8 + 12,
  };
}
export function searchSelectDate(
  start: string | null,
  end: string | null,
  date: string,
) {
  return start !== null && end === null && date >= start
    ? { start, end: date }
    : { start: date, end: null };
}
export function searchDateErrors(
  startText: string,
  endText: string,
  first: string,
  last: string,
) {
  const start = searchParseCompactDate(startText),
    end = searchParseCompactDate(endText);
  const error = (value: string | null) =>
    value === null
      ? '格式无效。'
      : value < first || value > last
        ? '超出范围。'
        : '';
  let startError = error(start);
  const endError = error(end);
  if (!startError && !endError && start! > end!) startError = '范围无效。';
  return { start, end, startError, endError };
}
/** _MonthItem's8pt edge bands exclude partial first/last weeks. */
export function searchMonthEdges(
  model: ReturnType<typeof searchMonthLayout>,
  week: number,
  start: string | null,
  end: string | null,
) {
  if (!start || !end) return { leading: false, trailing: false };
  const firstDay = week * 7 - model.first + 1,
    lastDay = Math.min((week + 1) * 7, model.first + model.days) - model.first;
  const firstDate = searchDateKey(model.year, model.month, firstDay),
    lastDate = searchDateKey(model.year, model.month, lastDay);
  return {
    leading:
      !(model.first > 0 && week === 0) && firstDate > start && firstDate <= end,
    trailing:
      (week + 1) * 7 <= model.first + model.days &&
      lastDate >= start &&
      lastDate < end,
  };
}
export function searchDateHeader(
  start: string | null,
  end: string | null,
  currentYear: number,
) {
  const label = (date: string, year: boolean) => {
    const [y, m, d] = date.split('-').map(Number);
    return `${year ? `${y}年` : ''}${m}月${d}日`;
  };
  return {
    start:
      start === null
        ? '开始日期'
        : label(start, end !== null && start.slice(0, 4) !== end.slice(0, 4)),
    end:
      end === null
        ? '结束日期'
        : label(
            end,
            !(
              start !== null &&
              start.slice(0, 4) === end.slice(0, 4) &&
              Number(start.slice(0, 4)) === currentYear
            ),
          ),
  };
}
