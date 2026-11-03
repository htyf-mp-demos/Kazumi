import type { PluginRule } from '../models/plugin-rule';
import { sourceHttpOrigin } from '../utils/http-origin';
import URLParse from 'url-parse';
import { base64, decodeBase64Bytes, encodeBase64Bytes } from '@/utils/base64';
import { SourceHistoryUtf8Decoder } from '@/utils/source-history-utf8';

export const MAX_SCRIPT_CODE_UNITS = 2 * 1024 * 1024;
// Keep individual assets within the same byte budget as the network transport;
// a larger aggregate allows an actual source and its companion WASM glue.
export const MAX_LOCAL_SCRIPT_BYTES = 4 * 1024 * 1024;
export const MAX_LOCAL_SCRIPT_FILE_BYTES = 3_000_000;
export const MAX_LOCAL_SCRIPT_FILES = 128;
export function validLocalScriptPath(path: string) {
  if (!(path.length > 0 && path.length <= 2048 && path.split('/').length <= 32 &&
    path.split('/').every(part => !!part && part !== '.' && part !== '..' && !/[\\\u0000-\u001f\u007f]/.test(part)))) return false;
  try { encodeURIComponent(path); return true; } catch { return false; }
}
/** Local storage/import validation only; actual compatibility is determined by
 * loading the rule in its Worker, never by evaluating it in the UI runtime. */
export function validateScriptSource(value: unknown): NonNullable<PluginRule['scriptSource']> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      !('format' in value) || value.format !== 'drpy3')
    throw Error('脚本规则格式不支持');
  if (!('code' in value) || typeof value.code !== 'string' || !value.code.trim())
    throw Error('脚本规则内容为空');
  if (value.code.length > MAX_SCRIPT_CODE_UNITS) throw Error('脚本规则过大');
  if ('localBundle' in value && value.localBundle !== undefined) {
    if ('sourceUrl' in value && value.sourceUrl !== undefined) throw Error('脚本来源地址冲突');
    const bundle = value.localBundle;
    if (!bundle || typeof bundle !== 'object' || !('entry' in bundle) || typeof bundle.entry !== 'string' ||
      !validLocalScriptPath(bundle.entry) || !/\.m?js$/i.test(bundle.entry) || !('files' in bundle) ||
      !Array.isArray(bundle.files) || !bundle.files.length || bundle.files.length > MAX_LOCAL_SCRIPT_FILES)
      throw Error('脚本规则包无效');
    let size = 0, entryCode: string | undefined;
    const seen = new Set<string>(), files: {path:string; base64:string}[] = [];
    for (const file of bundle.files) {
      if (!file || typeof file !== 'object' || typeof file.path !== 'string' || !validLocalScriptPath(file.path) ||
          typeof file.base64 !== 'string' || seen.has(file.path.normalize('NFC'))) throw Error('脚本规则包文件无效');
      seen.add(file.path.normalize('NFC'));
      if (file.base64.length > Math.ceil(MAX_LOCAL_SCRIPT_FILE_BYTES / 3) * 4) throw Error('脚本规则包文件过大');
      const bytes = decodeBase64Bytes(file.base64);
      if (encodeBase64Bytes(bytes) !== file.base64) throw Error('脚本规则包文件无效');
      if (bytes.length > MAX_LOCAL_SCRIPT_FILE_BYTES) throw Error('脚本规则包文件过大');
      size += bytes.length;
      if (size > MAX_LOCAL_SCRIPT_BYTES) throw Error('脚本规则包过大');
      if (file.path === bundle.entry) entryCode = new SourceHistoryUtf8Decoder().convert(bytes, true);
      files.push({path:file.path, base64:file.base64});
    }
    if (entryCode !== value.code) throw Error('脚本规则入口内容不一致');
    return {format:'drpy3', code:value.code, localBundle:{entry:bundle.entry, files}};
  }
  if ('sourceUrl' in value && value.sourceUrl !== undefined) {
    const url = value.sourceUrl;
    if (typeof url !== 'string' || url.length > 8192 || /[\u0000-\u001f\u007f\\]/.test(url) || !sourceHttpOrigin(url))
      throw Error('脚本来源地址无效');
    const parsed = URLParse(url);
    if (parsed.username || parsed.password) throw Error('脚本来源地址无效');
    // Relative assets never inherit the importing URL's query or fragment.
    // Excluding them also keeps signed download parameters out of rule shares.
    return { format:'drpy3', code:value.code, sourceUrl:url.replace(/[?#].*$/, '') };
  }
  return { format:'drpy3', code:value.code };
}

/** Editing an entry updates its snapshot too, retaining all other resources. */
export function updateScriptSourceCode(source:PluginRule['scriptSource'], code:string) {
  const bundle = source?.localBundle;
  return validateScriptSource({...source,format:'drpy3',code,...(bundle ? {localBundle:{
    ...bundle,files:bundle.files.map(file => file.path === bundle.entry ? {...file,base64:base64(code)} : file),
  }} : {})});
}
