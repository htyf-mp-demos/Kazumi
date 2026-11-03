import { NitroModules, type HybridObject } from 'react-native-nitro-modules';
import { Platform } from 'react-native';
import type { ScriptRedirectClient, ScriptRedirectResponse } from './script-redirect-transport';

// Contract copied from the host's react-native-nitro-fetch 1.8.0 interface;
// the package itself is not imported or added as an application dependency.
type NativeRequest = {
  url: string;
  method: string;
  headers: { key: string; value: string }[];
  bodyString?: string;
  bodyBytes?: ArrayBuffer;
  requestId: string;
  followRedirects: false;
  credentials: 'omit';
  timeoutMs: number;
};
interface NativeClient extends HybridObject<{ ios: 'swift'; android: 'kotlin' }> {
  request(request: NativeRequest): Promise<ScriptRedirectResponse>;
  cancelRequest(id: string): void;
}
interface NativeFetch extends HybridObject<{ ios: 'swift'; android: 'kotlin' }> {
  createClient(): NativeClient;
}

/** Lazily binds to a module already provided by the host; never falls back to
 * auto-redirecting XHR. The standalone development app may lack the module. */
export function createScriptNitroClient(): ScriptRedirectClient {
  if (!NitroModules.hasHybridObject('NitroFetch'))
    throw Error('当前环境不支持逐跳网络请求');
  const native = NitroModules.createHybridObject<NativeFetch>('NitroFetch').createClient();
  return {
    request: async ({ headers, body, ...request }) => {
      const response = await native.request({
        ...request,
        headers: Object.entries(headers).map(([key, value]) => ({ key, value })),
        ...(body === undefined ? {} : typeof body === 'string' ? { bodyString: body } : { bodyBytes:body }),
      });
      // NitroFetch 1.8.0 uses strict UTF-8 decoding when no other response
      // charset is selected. The caller must still check headers and length.
      // iOS NitroFetch 1.8.0 tries the declared charset first, then UTF-8.
      // Its parser takes the entire remainder after charset=; extra params or
      // quoting therefore cannot be assumed to select GBK. Android's Cronet
      // implementation has different parsing and is intentionally excluded.
      const contentTypes = (response.headers ?? []).filter(header => header.key.toLowerCase() === 'content-type');
      const type = contentTypes[0]?.value ?? '';
      const nativeTextCharset = Platform.OS === 'ios' && typeof response.bodyString === 'string' &&
        contentTypes.length === 1 && (type.match(/charset\s*=/gi) ?? []).length === 1 &&
        /;\s*charset=gbk\s*$/i.test(type) ? 'gbk' as const : undefined;
      return { ...response, strictUtf8Text:true, ...(nativeTextCharset ? {nativeTextCharset} : {}) };
    },
    cancelRequest: id => native.cancelRequest(id),
  };
}
