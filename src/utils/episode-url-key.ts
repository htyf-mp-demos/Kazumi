/** Matches Flutter episodeUrlKey. Never modify the URL sent to the provider. */
export function episodeUrlKey(url: string) {
  const separator = url.search(/[?#]/);
  const pathEnd = separator < 0 ? url.length : separator;
  let end = pathEnd;
  while (end > 0 && url[end - 1] === '/') end--;
  return url.slice(0, end) + url.slice(pathEnd);
}
