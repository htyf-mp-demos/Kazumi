export function davXml(
  path: string,
  rows: {
    name: string;
    isDir?: boolean;
    extra?: string;
    status?: string;
  }[] = [],
) {
  const escape = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const response = (
    href: string,
    isDir: boolean,
    extra = '',
    status = 'HTTP/1.1 200 OK',
  ) =>
    `<d:response><d:href>${escape(href)}</d:href><d:propstat><d:prop><d:resourcetype>${isDir ? '<d:collection/>' : ''}</d:resourcetype>${extra}</d:prop><d:status>${status}</d:status></d:propstat></d:response>`;
  const dir = path.replace(/\/?$/, '/');
  return `<d:multistatus xmlns:d="DAV:">${response(dir, true)}${rows.map(row => response(dir + encodeURIComponent(row.name) + (row.isDir ? '/' : ''), !!row.isDir, row.extra, row.status)).join('')}</d:multistatus>`;
}
