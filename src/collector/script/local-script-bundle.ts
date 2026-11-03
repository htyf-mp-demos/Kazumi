import URLParse from 'url-parse';
import type { PluginRule } from '../models/plugin-rule';
import type { ScriptHostRequest } from './script-worker-session';
import { validLocalScriptPath } from './script-source';
import { decodeBase64Bytes } from '@/utils/base64';
import { SourceHistoryUtf8Decoder } from '@/utils/source-history-utf8';

type Bundle = NonNullable<NonNullable<PluginRule['scriptSource']>['localBundle']>;
const ORIGIN = 'https://kazumi-local.invalid';
export function localScriptUrl(path:string) {
  if (!validLocalScriptPath(path)) throw Error('规则文件路径无效');
  return `${ORIGIN}/${path.split('/').map(encodeURIComponent).join('/')}`;
}
/** Synthetic URLs are resolved only from this rule's immutable snapshot. */
export function createLocalScriptRequest(bundle:Bundle, fallback:ScriptHostRequest, encodedText = false):ScriptHostRequest {
  const files = new Map(bundle.files.map(file => [file.path,file.base64]));
  return async (operation, input, signal) => {
    if (signal.aborted) throw Error('请求已取消');
    if (operation !== 'request' || !input || typeof input !== 'object' || !('url' in input) || typeof input.url !== 'string')
      return fallback(operation, input, signal);
    const url = URLParse(input.url);
    if (`${url.protocol}//${url.host}` !== ORIGIN) return fallback(operation, input, signal);
    if (url.username || url.password) throw Error('规则文件地址无效');
    let path:string;
    try { path = url.pathname.split('/').slice(1).map(decodeURIComponent).join('/'); }
    catch { throw Error('规则文件地址无效'); }
    if (!validLocalScriptPath(path)) throw Error('规则文件地址无效');
    const encoded = files.get(path);
    if (encoded === undefined) return {content:'',headers:{status:'HTTP 404'}};
    const options = 'options' in input && input.options && typeof input.options === 'object' ? input.options : {};
    const buffer = 'buffer' in options ? options.buffer : undefined;
    if (buffer === 1) return {content:encoded,__kazumiBytes:true,headers:{status:'HTTP 200'}};
    if (buffer === 2) return {content:encoded,headers:{status:'HTTP 200'}};
    // The WebView bridge escapes '<', which can expand HTML beyond its size
    // limit. Send the original UTF-8 bytes and decode them inside the Worker.
    if (encodedText) return {content:encoded,__kazumiEncoding:'utf-8',headers:{status:'HTTP 200'}};
    return {content:new SourceHistoryUtf8Decoder(true).convert(decodeBase64Bytes(encoded), true),headers:{status:'HTTP 200'}};
  };
}
