import URLParse from 'url-parse';

export const OFFICIAL_RULES_ROOT =
  'https://raw.githubusercontent.com/Predidit/KazumiRules/main/';

/** Validates a repository directory or its index, storing the official default as empty. */
export function normalizeRulesRepository(input: string): string {
  const value = input.trim();
  if (!value) return '';
  const url = URLParse(value);
  if (!/^https?:\/\/[^/?#]+/i.test(value) ||
      !/^https?:$/.test(url.protocol) || !url.hostname || /\s/.test(url.hostname)) {
    throw new Error('规则仓库地址必须是有效的 HTTP 或 HTTPS URL');
  }
  if (url.username || url.password)
    throw new Error('规则仓库地址不能包含用户名或密码');
  if (/[?#]/.test(value))
    throw new Error('规则仓库地址不能包含查询参数或片段');
  if (url.hostname === 'github.com')
    throw new Error('请使用 raw 文件地址，不要使用 GitHub 仓库网页地址');
  const pathname = url.pathname.replace(/\/+$/, '');
  const last = pathname.slice(pathname.lastIndexOf('/') + 1);
  const decoded = decodeURIComponent(last);
  if (decoded.toLowerCase() !== 'index.json' && decoded.includes('.') &&
      !url.pathname.endsWith('/')) {
    throw new Error('规则仓库地址必须是目录或以 index.json 结尾');
  }
  const directory = decoded.toLowerCase() === 'index.json'
    ? pathname.slice(0, pathname.lastIndexOf('/')) : pathname;
  const base = `${url.protocol}//${url.host}${directory}/`;
  return base === OFFICIAL_RULES_ROOT ? '' : base;
}

/** Resolves the rule name as one URL path segment, including literal slashes. */
export function configuredRuleUrl(repository: string, name: string): string {
  return `${repository || OFFICIAL_RULES_ROOT}${encodeURIComponent(name)}.json`;
}
