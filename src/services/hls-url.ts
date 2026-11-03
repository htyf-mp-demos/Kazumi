import URLParse from 'url-parse';
/** Resolve against the playlist document. RN's built-in URL appends relative
 * paths to the entire base (including its filename); use this JS resolver
 * locally without replacing the host's shared URL global. */
export function resolveHlsUrl(reference: string, playlistUrl: string): string {
  const resolved = URLParse(reference, playlistUrl);
  if (!/^https?:$/.test(resolved.protocol) || !resolved.hostname)
    throw Error('清单引用了不支持的资源协议');
  return resolved.toString();
}
export function hlsResourceExtension(url: string): string {
  return (
    URLParse(url).pathname.match(/\.(ts|m4s|mp4|aac|vtt|key)$/i)?.[0] ?? '.bin'
  );
}
