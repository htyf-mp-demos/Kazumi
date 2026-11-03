// Dart SDK3.13.7 DateTime.parse and vm_shared/date_patch equivalent-year/local
// offset rules. BSD-3-Clause: docs/licenses/dart-sdk.txt. The native timezone
// lookup is supplied by JS Date; installed-device timezone acceptance is open.
const dayUs = 86400000000n,
  secondUs = 1000000n,
  maxUs = 8640000000000000000n;
function floor(n: bigint, d: bigint) {
  return n / d - (n < 0 && n % d !== 0n ? 1n : 0n);
}
function daysFromYear(y: number) {
  return (
    365 * (y - 1970) +
    Math.floor((y - 1969) / 4) -
    Math.floor((y - 1901) / 100) +
    Math.floor((y - 1601) / 400)
  );
}
function leap(y: number) {
  return y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
}
function yearAt(us: bigint) {
  const days = Number(floor(us, dayUs));
  let low = -300000,
    high = 300000;
  while (low + 1 < high) {
    const m = Math.floor((low + high) / 2);
    if (daysFromYear(m) <= days) low = m;
    else high = m;
  }
  return low;
}
function monthDay(y: number, month: number, day: number) {
  const shift = Math.floor((month - 1) / 12);
  y += shift;
  month -= shift * 12;
  const prior = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334][
    month - 1
  ];
  return daysFromYear(y) + prior + (month > 2 && leap(y) ? 1 : 0) + day - 1;
}
function offsetAt(us: bigint) {
  let seconds = Number(floor(us, secondUs));
  if (Math.abs(seconds) > 0x7fffffff) {
    const y = yearAt(us),
      weekday = (((daysFromYear(y) + 4) % 7) + 7) % 7;
    const recent = (leap(y) ? 1956 : 1967) + weekday * 12,
      equivalent = 2008 + ((((recent - 2008) % 28) + 28) % 28);
    seconds += (daysFromYear(equivalent) - daysFromYear(y)) * 86400;
  }
  const d = new Date(seconds * 1000);
  const local =
    monthDay(d.getFullYear(), d.getMonth() + 1, d.getDate()) * 86400 +
    d.getHours() * 3600 +
    d.getMinutes() * 60 +
    d.getSeconds();
  return BigInt(local - seconds) * secondUs;
}
function localOffset(wall: bigint) {
  let offset = offsetAt(wall);
  if (offset !== 0n) {
    const second = offsetAt(wall - offset);
    if (second !== offset) {
      const third = offsetAt(wall - second);
      return second <= third ? second : third;
    }
    offset = second;
  }
  const earlier = offsetAt(wall - offset - 7200000000n);
  if (
    earlier > offset &&
    (earlier === offset + 7200000000n || offsetAt(wall - earlier) === earlier)
  )
    return earlier;
  return offset;
}
export function sourceCollectDate(
  raw: string,
): { micros: bigint; year: number } | null {
  const m =
    /^([+-]?\d{4,6})-?(\d\d)-?(\d\d)(?:[ T](\d\d)(?::?(\d\d)(?::?(\d\d)(?:[.,](\d+))?)?)?( ?[zZ]| ?([-+])(\d\d)(?::?(\d\d))?)?)?$/.exec(
      raw,
    );
  if (!m) return null;
  const utc = !!m[8],
    fraction = (m[7] ?? '').slice(0, 6).padEnd(6, '0');
  let minute = Number(m[5] ?? 0);
  if (m[9])
    minute -=
      (m[9] === '-' ? -1 : 1) * (Number(m[10]) * 60 + Number(m[11] ?? 0));
  let micros =
    BigInt(monthDay(Number(m[1]), Number(m[2]), Number(m[3]))) * dayUs +
    BigInt(Number(m[4] ?? 0) * 3600 + minute * 60 + Number(m[6] ?? 0)) *
      secondUs +
    BigInt(fraction);
  // Native Dart int arithmetic wraps during the broken-down date sum,
  // before timezone conversion and the supported DateTime range check.
  micros = BigInt.asIntN(64, micros);
  if (!utc) {
    if (micros < -maxUs - dayUs || micros > maxUs + dayUs) return null;
    micros -= localOffset(micros);
  }
  if (micros < -maxUs || micros > maxUs) return null;
  return { micros, year: yearAt(utc ? micros : micros + offsetAt(micros)) };
}
