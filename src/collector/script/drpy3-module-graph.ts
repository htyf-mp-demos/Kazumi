import URLParse from 'url-parse';
import { abortableRequest } from '../http/abortable-request';
import { sourceHttpOrigin } from '../utils/http-origin';
import { decodeBase64Bytes, encodeBase64Bytes } from '@/utils/base64';
import { scanDrpy3Imports, type Drpy3Import } from './drpy3-imports';
import type { ScriptSourceSpec } from './script-runtime';
import type { ScriptHostRequest } from './script-worker-session';

export type ModuleImport = {start:number; end:number; target:string} | {start:number; end:number; argumentStart:number; argumentEnd:number; dynamic:({specifier:string} | {expression:string}) & {parent:string | null}};
export type Drpy3ModuleGraph = {root:ModuleImport[]; modules:{id:string; code:string; imports:ModuleImport[]}[]; aliases?:[string,string][]};
const MAX_MODULES = 64;
const MAX_DEPTH = 32;
const MAX_GRAPH_CHARS = 2 * 1024 * 1024;

/** Preload literal static ESM dependencies. Dynamic imports are not fetched
 * early: a conditional optional module must not break unrelated operations. */
export async function resolveDrpy3Modules(source: ScriptSourceSpec, request: ScriptHostRequest, signal: AbortSignal): Promise<Drpy3ModuleGraph> {
  const rootImports = scanDrpy3Imports(source.code).filter(item => item.dynamic ? dynamicResource(item) : isResource(item.specifier));
  if (!rootImports.some(item => !item.dynamic)) return {
    root:rootImports.map(item => dynamicImport(item, source.code, source.sourceUrl ?? null)), modules:[], aliases:[],
  };
  if (!source.sourceUrl) throw Error('本地规则缺少模块来源地址');
  const origin = sourceHttpOrigin(source.sourceUrl);
  if (!origin) throw Error('规则模块来源地址无效');
  const modules: Drpy3ModuleGraph['modules'] = [];
  const done = new Map<string, string>();
  const active = new Set<string>([source.sourceUrl]);
  let total = 0;
  const cancelled = () => { if (signal.aborted) throw Error('规则模块加载已取消'); };
  const resolveUrl = (value:string, base:string):string => {
    if (!value || /[\u0000-\u001f\u007f\\]/.test(value)) throw Error('规则模块地址无效');
    const url = URLParse(value, base);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password || sourceHttpOrigin(url.href) !== origin)
      throw Error('规则模块必须同源');
    return url.href;
  };
  const fetchResource = async (initial:string, binary:boolean) => {
    let current = initial;
    const redirects = new Set<string>();
    for (let hop = 0; hop < 6; hop++) {
      cancelled();
      if (redirects.has(current)) throw Error('规则模块重定向循环');
      redirects.add(current);
      const result = await abortableRequest(() => request('request', {
        url:current, options:{redirect:0,timeout:30000,...(binary ? {buffer:1} : {})},
      }, signal), signal);
      if (!result || typeof result !== 'object' || !('headers' in result) || !result.headers || typeof result.headers !== 'object')
        throw Error('规则模块响应无效');
      const headers = result.headers as Record<string, unknown>;
      const status = typeof headers.status === 'string' ? /^HTTP(?:\/\d(?:\.\d)?)?\s+(\d{3})/.exec(headers.status) : null;
      const code = status ? Number(status[1]) : 0;
      if ([301,302,303,307,308].includes(code)) {
        if (typeof headers.location !== 'string') throw Error('规则模块重定向无效');
        current = resolveUrl(headers.location, current); continue;
      }
      if (code < 200 || code >= 300) throw Error('规则模块请求失败' + (code ? `：HTTP ${code}` : ''));
      if (!('content' in result) || typeof result.content !== 'string') throw Error('规则模块响应无效');
      if (binary) {
        if (!('__kazumiBytes' in result) || result.__kazumiBytes !== true) throw Error('规则二进制模块不可用');
        let bytes:Uint8Array;
        try { bytes = decodeBase64Bytes(result.content); } catch { throw Error('规则二进制模块无效'); }
        if (encodeBase64Bytes(bytes) !== result.content) throw Error('规则二进制模块无效');
      } else if ('__kazumiEncoding' in result) throw Error('规则模块文本编码不支持');
      return {url:current, content:result.content};
    }
    throw Error('规则模块重定向次数过多');
  };
  const visit = async (specifier:string, base:string, depth:number):Promise<string> => {
    cancelled();
    if (depth > MAX_DEPTH || modules.length + active.size > MAX_MODULES) throw Error('规则模块依赖过多');
    const resolved = resolveUrl(specifier, base), binary = resolved.endsWith('?bytes');
    const key = resolved;
    if (active.has(key)) throw Error('规则模块存在循环依赖');
    const cached = done.get(key);
    if (cached) return cached;
    active.add(key);
    let finalKey = key;
    try {
      const loaded = await fetchResource(binary ? resolved.slice(0, -6) : resolved, binary);
      finalKey = loaded.url + (binary ? '?bytes' : '');
      if (finalKey !== key && active.has(finalKey)) throw Error('规则模块存在循环依赖');
      const redirected = done.get(finalKey);
      if (redirected) { done.set(key, redirected); return redirected; }
      if (finalKey !== key) active.add(finalKey);
      const code = binary
        ? `export default Uint8Array.from(atob(${JSON.stringify(loaded.content)}), c => c.charCodeAt(0));`
        : loaded.content;
      total += code.length;
      if (total > MAX_GRAPH_CHARS) throw Error('规则模块内容过大');
      const imports:ModuleImport[] = [];
      if (!binary) for (const item of scanDrpy3Imports(code)) {
        if (item.specifier === 'drpy3') imports.push({start:item.start,end:item.end,target:'engine'});
        else if (item.dynamic && dynamicResource(item)) imports.push(dynamicImport(item, code, loaded.url));
        else if (!item.dynamic && isResource(item.specifier))
          imports.push({start:item.start,end:item.end,target:await visit(item.specifier!, loaded.url, depth + 1)});
      }
      modules.push({id:finalKey, code, imports});
      done.set(key, finalKey); done.set(finalKey, finalKey);
      return finalKey;
    } finally { active.delete(key); if (finalKey !== key) active.delete(finalKey); }
  };
  const root:ModuleImport[] = [];
  for (const item of rootImports) {
    if (item.dynamic) root.push(dynamicImport(item, source.code, source.sourceUrl));
    else root.push({start:item.start,end:item.end,target:await visit(item.specifier!, source.sourceUrl, 1)});
  }
  return {root, modules, aliases:[...done.entries()]};
}

function isResource(specifier: string | undefined) {
  return typeof specifier === 'string' && /^(?:\.\.?\/|\/|https?:\/\/)/i.test(specifier);
}
function dynamicResource(item:Drpy3Import) {
  return item.expressionStart !== undefined && item.expressionEnd !== undefined &&
    (item.specifier === undefined || isResource(item.specifier));
}
function dynamicImport(item:Drpy3Import, code:string, parent:string | null):ModuleImport {
  const value = item.specifier === undefined
    ? {expression:code.slice(item.argumentStart!, item.argumentEnd!)} : {specifier:item.specifier};
  return {start:item.expressionStart!,end:item.expressionEnd!,argumentStart:item.argumentStart!,argumentEnd:item.argumentEnd!,dynamic:{...value,parent}};
}

/** Resolve a lazy import requested by a running Worker. The parent cannot
 * change the origin inherited from the rule's imported source. */
export async function resolveDrpy3DynamicModule(
  source: ScriptSourceSpec, parent: unknown, specifier: unknown,
  request: ScriptHostRequest, signal: AbortSignal,
): Promise<Drpy3ModuleGraph> {
  if (!source.sourceUrl) throw Error('本地规则缺少模块来源地址');
  if (typeof parent !== 'string' || typeof specifier !== 'string' || !isResource(specifier) ||
      /[\u0000-\u001f\u007f\\]/.test(parent + specifier)) throw Error('规则模块地址无效');
  const parsed = URLParse(parent), origin = sourceHttpOrigin(source.sourceUrl);
  if (!origin || parsed.username || parsed.password || sourceHttpOrigin(parent) !== origin)
    throw Error('规则模块必须同源');
  return resolveDrpy3Modules({...source, sourceUrl:parent, code:`import ${JSON.stringify(specifier)};`}, request, signal);
}
