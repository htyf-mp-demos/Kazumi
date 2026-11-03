import { createEmptyPluginRule, type PluginRule } from '@/collector/models/plugin-rule';
import { validateScriptSource } from '@/collector/script/script-source';
import { sourceHttpOrigin } from '@/collector/utils/http-origin';
import { requestSourceRulesRepoResource } from '@/collector/http/source-rules-repo-client';
import { normalizeRuleUrl } from '@/collector/plugins/fetch-plugin-rule';
import URLParse from 'url-parse';

export class ScriptRuleHtmlResponseError extends Error {
  constructor() {
    super('规则链接返回 HTML 页面，请使用 JavaScript 原始文件链接');
    this.name = 'ScriptRuleHtmlResponseError';
  }
}

/** The selected filename names the entry. Do not evaluate source code to guess
 * metadata; the runtime validates actual drpy3 compatibility when loading. */
export function createDrpyRuleFromFile(filename: string, text: string): PluginRule {
  if (!/\.(?:m?js)$/i.test(filename)) throw Error('请选择 JavaScript 规则文件');
  const name = filename.replace(/\.(?:m?js)$/i, '').trim();
  if (!name || /[\/\\\u0000-\u001f]/.test(name)) throw Error('规则名称无效');
  return { ...createEmptyPluginRule(), name, scriptSource:validateScriptSource({ format:'drpy3', code:text }) };
}

/** Only an explicit HTTP(S) JavaScript file URL selects the download path.
 * Other inputs remain the existing Kazumi JSON/link parser's responsibility. */
export function drpyRuleUrl(input: string): { url:string; filename:string } | null {
  let url = input.trim();
  if (!/^https?:\/\//i.test(url) || !sourceHttpOrigin(url)) return null;
  let parsed = URLParse(url);
  // GitHub's file page responds with HTML rather than the source file. Leave
  // explicit proxy URLs untouched: they may be the user's only access path.
  if (parsed.hostname.toLowerCase() === 'github.com' && /^\/[^/]+\/[^/]+\/blob\//.test(parsed.pathname)) {
    url = normalizeRuleUrl(url);
    parsed = URLParse(url);
  }
  const segment = parsed.pathname.split('/').pop() ?? '';
  let filename: string;
  try { filename = decodeURIComponent(segment); } catch { return null; }
  return /\.(?:m?js)$/i.test(filename) ? { url, filename } : null;
}

export async function downloadDrpyRule(input: { url:string; filename:string }, signal: AbortSignal) {
  const {text, url} = await requestSourceRulesRepoResource(input.url, signal);
  if (/^\s*(?:<!doctype\s+html(?:\s|>)|<html(?:\s|>))/i.test(text))
    throw new ScriptRuleHtmlResponseError();
  const rule = createDrpyRuleFromFile(input.filename, text);
  return { ...rule, scriptSource:validateScriptSource({ ...rule.scriptSource, sourceUrl:url }) };
}
