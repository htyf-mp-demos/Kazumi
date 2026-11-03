export type LogLevel =
  | 'trace'
  | 'debug'
  | 'info'
  | 'warning'
  | 'error'
  | 'fatal';
export type LogEntry = { at: number; level: LogLevel; message: string };

export function sanitizeLogMessage(message: string) {
  return message
    .replace(/\x1b\[[0-9;]*m/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(
      /(Bearer\s+|password[=:]\s*|token[=:]\s*)[^\s,;]+/gi,
      '$1[redacted]',
    )
    .replace(/https?:\/\/[^\s]+/gi, raw => {
      // RN's URL exposes username/password as getter-only properties. Remove
      // userinfo and the query/fragment directly, even for malformed URLs.
      return raw
        .replace(/^(https?:\/\/)[^/?#]*@/i, '$1')
        .split(/[?#]/, 1)[0];
    });
}

/** Source KazumiLogPrinter's local HH:mm:ss.SSS and seven-column level. */
export function formatLogEntry(entry: LogEntry) {
  const date = new Date(entry.at),
    two = (n: number) => String(n).padStart(2, '0');
  return `${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}.${String(date.getMilliseconds()).padStart(3, '0')} ${entry.level.toUpperCase().padEnd(7)} ${sanitizeLogMessage(entry.message)}`;
}

export function persistsLog(level: LogLevel) {
  return level === 'warning' || level === 'error' || level === 'fatal';
}
