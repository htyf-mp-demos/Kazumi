import { MAX_SCRIPT_CODE_UNITS } from './script-source';
import { drpy3ImportRanges, isDrpy2Declaration } from './drpy3-imports';
import type { Drpy3ModuleGraph } from './drpy3-module-graph';

/** Experimental adapter for caller-provided drpy3 distribution text. Nothing is
 * downloaded or installed by this module. An optional prebundled synchronous
 * jsoup-compatible parser can be supplied by the caller. */
export type Drpy3Distribution = {
  globals: string;
  core: string;
  peer: string;
  engine: string;
  parser?: string;
};

/** A routing marker only: no service is listening here by implication. The
 * playback resolver must intercept it before handing a URL to a player. */
export const DRPY_PROXY_MARKER = 'http://127.0.0.1:9978/proxy?do=js';

export function buildDrpy3Bootstrap(
  distribution: Drpy3Distribution,
  sourceCode: string,
  sourceKey: string,
  sourceUrl?: string,
  persistentStore = false,
  graph?: Drpy3ModuleGraph,
): string {
  const { globals, core, peer, engine, parser } = distribution;
  if (!globals || !core || !peer || !engine || !sourceCode || !sourceKey)
    throw Error('drpy3 引擎、规则或标识为空');
  if (!peer.includes('./drpy3-globals-capture.js') ||
      !peer.includes('./drpy-core-lite.min.js') ||
      !engine.includes('./drpy3-peer.js'))
    throw Error('drpy3 引擎模块结构不受支持');
  // Source import and the engine assets each have their own limit. Charging
  // engine bytes against the source limit made some accepted rules unloadable.
  if (sourceCode.length > MAX_SCRIPT_CODE_UNITS ||
      globals.length + core.length + peer.length + engine.length + (parser?.length ?? 0) > 2 * 1024 * 1024)
    throw Error('drpy3 引擎或规则过大');
  // The wrapper runs only inside the experimental Worker. The source's own
  // relative imports/assets are not resolved by this proof-of-concept loader.
  const imports = [
    ...drpy3ImportRanges(sourceCode).map(([start,end]) => ({start,end,target:'engine'})),
    ...(graph?.root ?? []),
  ].sort((a,b) => a.start - b.start || b.end - a.end);
  const payload = JSON.stringify({ globals, core, peer, engine, parser, sourceCode, sourceKey, sourceUrl, persistentStore,
    legacy:isDrpy2Declaration(sourceCode), imports, modules:graph?.modules ?? [], aliases:graph?.aliases ?? [], proxyMarker:DRPY_PROXY_MARKER });
  return `
const files = ${payload};
const urls = [];
function moduleUrl(code) {
  const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));
  urls.push(url); return url;
}
function substitute(code, name, url) { return code.split(name).join(url); }
const globalsUrl = moduleUrl(files.globals);
const coreUrl = moduleUrl(files.core);
const peerUrl = moduleUrl(substitute(substitute(files.peer, './drpy3-globals-capture.js', globalsUrl), './drpy-core-lite.min.js', coreUrl));
const engineUrl = moduleUrl(substitute(files.engine, './drpy3-peer.js', peerUrl));
const moduleUrls = new Map([['engine', engineUrl]]), moduleAliases = new Map(), pendingModules = new Map();
let moduleChars = 0, moduleCount = 0;
function linkModule(code, imports) {
  // A dynamic import can itself contain imports. Render its argument first
  // so that both outer and inner ranges refer to the original source text.
  const ordered = [...imports].sort((a,b) => a.start - b.start || b.end - a.end);
  let index = 0;
  function render(start, end) {
    let next = '', offset = start;
    while (index < ordered.length && ordered[index].start < end) {
      const item = ordered[index++];
      if (item.start < offset || item.end < item.start || item.end > end) throw Error('规则模块依赖无效');
    let replacement;
    if (item.dynamic) {
      const computed = Object.prototype.hasOwnProperty.call(item.dynamic, 'expression');
      // An ordinary thunk preserves import()'s rejected-promise behavior if
      // evaluating the expression throws. await/yield must remain in the
      // original lexical context rather than inside a non-async arrow.
      const thunk = computed && !/\\b(?:await|yield)\\b/.test(item.dynamic.expression);
      let expression = item.dynamic.expression;
      if (computed && item.argumentStart !== undefined && item.argumentEnd !== undefined) {
        if (item.argumentStart < item.start || item.argumentEnd < item.argumentStart || item.argumentEnd > item.end)
          throw Error('规则模块依赖无效');
        expression = render(item.argumentStart, item.argumentEnd);
      }
      const argument = computed
        ? (thunk ? '() => (' : '(') + expression + '\\n)' : JSON.stringify(item.dynamic.specifier);
      replacement = 'globalThis.__kazumiModuleImport(' + argument + ',' + JSON.stringify(item.dynamic.parent) + ',' + thunk + ')';
    }
    else {
      const url = moduleUrls.get(item.target);
      if (!url) throw Error('规则模块依赖无效');
      replacement = JSON.stringify(url);
    }
      next += code.slice(offset, item.start) + replacement; offset = item.end;
    }
    return next + code.slice(offset, end);
  }
  const linked = render(0, code.length);
  if (index !== ordered.length) throw Error('规则模块依赖无效');
  return linked;
}
function installModules(graph) {
  const fresh = graph.modules.filter(item => !moduleUrls.has(item.id));
  const chars = fresh.reduce((total, item) => total + item.code.length, 0);
  if (moduleCount + fresh.length > 64 || moduleChars + chars > 2 * 1024 * 1024)
    throw Error('规则模块内容过大');
  for (const item of fresh) moduleUrls.set(item.id, moduleUrl(linkModule(item.code, item.imports)));
  moduleChars += chars; moduleCount += fresh.length;
  for (const [alias, target] of graph.aliases || []) {
    moduleAliases.set(alias, target);
    moduleAliases.set(new URL(alias).href, target);
  }
}
installModules(files);
Object.defineProperty(globalThis, '__kazumiModuleImport', {configurable:false, writable:false, value:async (value, parent, thunk) => {
  if (thunk) value = value();
  if (typeof value === 'symbol') throw TypeError('模块地址无效');
  const specifier = String(value);
  if (specifier === 'drpy3') return import(engineUrl);
  if (!(specifier.startsWith('./') || specifier.startsWith('../') || specifier.startsWith('/') || /^https?:/i.test(specifier))) return import(specifier);
  if (!parent) throw Error('本地规则缺少模块来源地址');
  const absolute = new URL(specifier, parent).href;
  const existing = moduleUrls.get(moduleAliases.get(absolute) || absolute);
  if (existing) return import(existing);
  let pending = pendingModules.get(absolute);
  if (!pending) {
    pending = (async () => {
      const graph = await globalThis.KazumiHost.module({specifier, parent});
      installModules(graph);
      const target = graph.root[0] && graph.root[0].target;
      const url = moduleUrls.get(target);
      if (!url) throw Error('规则模块依赖无效');
      return import(url);
    })();
    pendingModules.set(absolute, pending);
  }
  try { return await pending; }
  finally { if (pendingModules.get(absolute) === pending) pendingModules.delete(absolute); }
}});
let source;
let activeAudit = null;
let changes = [];
async function flushStore() {
  if (!files.persistentStore || changes.length === 0) return;
  const batch = changes; changes = [];
  try { await globalThis.KazumiHost.storage({action:'commit', changes:batch}); }
  catch (error) { changes = batch.concat(changes); throw error; }
}
async function withStore(work) {
  try { return await work(); } finally { await flushStore(); }
}
async function loadAsset(path) {
  if (!files.sourceUrl) throw Error('本地规则缺少资源来源地址');
  if (typeof path !== 'string' || !path || path.length > 8192 || /[\u0000-\u001f\u007f\\\\]/.test(path))
    throw Error('规则资源地址无效');
  const base = new URL(files.sourceUrl);
  let current = new URL(path, base);
  const origin = base.origin, seen = new Set();
  for (let hop = 0; hop < 6; hop++) {
    if (!['http:', 'https:'].includes(current.protocol) || current.origin !== origin || current.username || current.password || seen.has(current.href))
      throw Error('规则资源必须来自相同来源');
    seen.add(current.href);
    const binary = !/\\.m?js$/i.test(current.pathname);
    const options = {redirect:0,timeout:30000,...(binary ? {buffer:1} : {})};
    const response = await globalThis.KazumiHost.request({url:current.href, options});
    const status = /^HTTP ([1-5][0-9][0-9])$/.exec(response && response.headers && response.headers.status || '');
    const code = status ? Number(status[1]) : 0;
    if ([301,302,303,307,308].includes(code)) {
      const location = response.headers.location;
      if (typeof location !== 'string' || !location || /[\u0000-\u001f\u007f\\\\]/.test(location)) throw Error('规则资源重定向无效');
      current = new URL(location, current); continue;
    }
    if (code < 200 || code >= 300) throw Error('规则资源请求失败' + (code ? '：HTTP ' + code : ''));
    if (typeof response.content !== 'string' && !(response.content instanceof Uint8Array)) throw Error('规则资源内容无效');
    return response.content;
  }
  throw Error('规则资源重定向次数过多');
}
try {
  const { Runtime, exposeRuntimeGlobals } = await import(engineUrl);
  const missingParser = () => {
    if (activeAudit) activeAudit.missingParser = true;
    throw Error('drpy3 HTML parser unavailable');
  };
  let pdfh = missingParser, pdfa = missingParser, pd = missingParser, pdfl = missingParser;
  if (files.parser) {
    const parser = await import(moduleUrl(files.parser));
    if (typeof parser.jsoup !== 'function') throw Error('Invalid drpy3 HTML parser');
    pdfh = (html, rule, base = '') => new parser.jsoup(base).pdfh(html, rule, base);
    pdfa = (html, rule) => new parser.jsoup('').pdfa(html, rule);
    pd = (html, rule, base = '') => new parser.jsoup(base).pd(html, rule, base);
    pdfl = (html, rule, text, url, base = '') => new parser.jsoup(base).pdfl(html, rule, text, url, base);
  }
  let store;
  if (files.persistentStore) {
    const snapshot = await globalThis.KazumiHost.storage({action:'load'});
    const data = new Map(snapshot.map(([key, value]) => [key, value === null ? undefined : JSON.parse(value)]));
    store = {
      get: (_ns, key, fallback) => data.has(String(key)) ? data.get(String(key)) : fallback,
      set: (_ns, key, value) => {
        key = String(key);
        const encoded = JSON.stringify(value);
        if (encoded === undefined && value !== undefined) throw Error('规则存储值无法序列化');
        data.set(key, value);
        changes.push({key, value:encoded === undefined ? null : encoded});
        return value;
      },
      delete: (_ns, key) => { key = String(key); data.delete(key); changes.push({key, remove:true}); },
    };
  }
  const rt = new Runtime({
    ...(store ? {store} : {}),
    ...(files.legacy ? {syncReq:() => { throw Error('该规则需要同步网络请求，当前执行器暂不支持'); }} : {}),
    req: async (url, options) => {
      const audit = activeAudit;
      let response;
      try {
        response = await globalThis.KazumiHost.request({url, options});
      } catch (error) {
        if (audit && activeAudit === audit) audit.failure = audit.failure || '网络请求失败';
        // The drpy3 host returns an error response, allowing rules to try a
        // fallback endpoint. Cancellation still retires the Worker session.
        return {content:'', headers:{error:error && error.message ? String(error.message) : String(error)}};
      }
      if (audit && activeAudit === audit && response && typeof response === 'object') {
        const headers = response.headers || {};
        const match = typeof headers.status === 'string'
          ? /(?:^| )([1-5][0-9][0-9])(?: |$)/.exec(headers.status) : null;
        const status = match ? Number(match[1]) : 0;
        if (status >= 200 && status < 400) audit.success = true;
        else if (status === 401 || status === 403 || status === 429 || status >= 500)
          audit.failure = audit.failure || 'HTTP ' + status;
        else if (headers.error) audit.failure = audit.failure || '网络请求失败';
      }
      return response;
    },
    pdfh, pdfa, pd, pdfl, loadAsset,
    getProxy: () => files.proxyMarker,
    evalModule: async code => {
      const isSource = code === files.sourceCode;
      if (isSource && files.imports.length) code = linkModule(code, files.imports);
      const url = moduleUrl(code), retain = isSource && !!files.sourceUrl;
      if (retain) { moduleUrls.set(files.sourceUrl, url); moduleAliases.set(new URL(files.sourceUrl).href, files.sourceUrl); }
      try { return await import(url); }
      catch (error) { if (retain) { moduleUrls.delete(files.sourceUrl); moduleAliases.delete(new URL(files.sourceUrl).href); } throw error; }
      finally { if (!retain || !moduleUrls.has(files.sourceUrl)) URL.revokeObjectURL(url); }
    },
    log: () => {},
  });
  exposeRuntimeGlobals(rt);
  source = files.legacy
    ? await rt.load2x(files.sourceCode, {key:files.sourceKey})
    : await rt.load(files.sourceCode, {key:files.sourceKey, drpy3:true});
  await withStore(() => source.init(''));
} finally {
  // Modules remain addressable for dynamic imports until the Worker dies.
  const retained = new Set(moduleUrls.values());
  for (const url of urls) if (!retained.has(url)) URL.revokeObjectURL(url);
}
async function auditedCall(method, args) {
    const audit = { success:false, failure:'', missingParser:false };
    activeAudit = audit;
    try {
      let value;
      try { value = await source[method](...args); }
      catch (error) {
        // Rules often parse a failed HTTP response immediately; otherwise a
        // 403 HTML page or transport failure surfaces only as a JSON error.
        // A successful request makes attribution ambiguous, so retain the
        // source exception in mixed-request calls.
        if (audit.failure && !audit.success) throw Error('规则请求失败：' + audit.failure);
        throw error;
      }
      let inspected = value;
      if (typeof inspected === 'string') {
        try { inspected = JSON.parse(inspected); } catch (_) {}
      }
      const empty = inspected && typeof inspected === 'object' && !Array.isArray(inspected) &&
        (inspected.list === undefined || (Array.isArray(inspected.list) && inspected.list.length === 0));
      if (empty && audit.missingParser) throw Error('规则需要 HTML 解析器，当前环境尚不支持');
      if (empty && audit.failure && !audit.success) throw Error('规则请求失败：' + audit.failure);
      return value;
    } finally { if (activeAudit === audit) activeAudit = null; }
}
export default {
  search: (...args) => withStore(() => auditedCall('search', args)),
  detail: (...args) => withStore(() => auditedCall('detail', args)),
  play: (...args) => withStore(() => source.play(...args)),
  proxy: (...args) => withStore(() => source.proxy(...args)),
};`;
}
