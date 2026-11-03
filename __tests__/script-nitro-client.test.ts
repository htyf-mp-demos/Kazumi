import { createScriptNitroClient } from '@/collector/script/script-nitro-client';
import { NitroModules } from 'react-native-nitro-modules';
import { Platform } from 'react-native';

jest.mock('react-native-nitro-modules', () => ({
  NitroModules: { hasHybridObject: jest.fn(), createHybridObject: jest.fn() },
}));

it('maps a single authorized hop to the existing native client contract', async () => {
  const native = { request: jest.fn(async () => ({ status: 200 })), cancelRequest: jest.fn() };
  jest.mocked(NitroModules.hasHybridObject).mockReturnValue(true);
  jest.mocked(NitroModules.createHybridObject).mockReturnValue({ createClient: () => native } as never);
  const client = createScriptNitroClient();
  await client.request({
    url: 'https://example.test/', method: 'POST', headers: { Referer: 'https://example.test/' },
    body: 'q=one', requestId: 'id', credentials: 'omit', followRedirects: false, timeoutMs: 5000,
  });
  expect(native.request).toHaveBeenCalledWith({
    url: 'https://example.test/', method: 'POST', headers: [{ key: 'Referer', value: 'https://example.test/' }],
    bodyString: 'q=one', requestId: 'id', credentials: 'omit', followRedirects: false, timeoutMs: 5000,
  });
  client.cancelRequest('id');
  expect(native.cancelRequest).toHaveBeenCalledWith('id');
});

it('fails closed when the host has no compatible native module', () => {
  jest.mocked(NitroModules.hasHybridObject).mockReturnValue(false);
  expect(() => createScriptNitroClient()).toThrow(/不支持/);
});

it('uses the existing native binary body field instead of a UTF-8 string', async () => {
  const native = { request: jest.fn(async (_request: unknown) => ({ status:200 })), cancelRequest: jest.fn() };
  jest.mocked(NitroModules.hasHybridObject).mockReturnValue(true);
  jest.mocked(NitroModules.createHybridObject).mockReturnValue({ createClient:() => native } as never);
  const bytes = Uint8Array.from([0,128,255]).buffer;
  const client = createScriptNitroClient();
  await client.request({ url:'https://example.test/', method:'POST', headers:{}, body:bytes,
    requestId:'id', credentials:'omit', followRedirects:false, timeoutMs:5000 });
  expect(native.request).toHaveBeenCalledWith(expect.objectContaining({ bodyBytes:bytes }));
  expect(native.request.mock.calls[0][0]).not.toHaveProperty('bodyString');
});

it('identifies only the iOS native GBK decoding shape verified in NitroFetch 1.8', async () => {
  const original = Object.getOwnPropertyDescriptor(Platform, 'OS')!;
  const native = {request:jest.fn(), cancelRequest:jest.fn()};
  jest.mocked(NitroModules.hasHybridObject).mockReturnValue(true);
  jest.mocked(NitroModules.createHybridObject).mockReturnValue({createClient:() => native} as never);
  const client = createScriptNitroClient();
  const request = {url:'https://example.test/', method:'GET' as const, headers:{}, requestId:'id',
    credentials:'omit' as const, followRedirects:false as const, timeoutMs:5000};
  async function fetch(type:string) {
    native.request.mockResolvedValueOnce({status:200, headers:[{key:'Content-Type',value:type}], bodyString:'你好'});
    return client.request(request);
  }
  try {
    Object.defineProperty(Platform, 'OS', {configurable:true, value:'ios'});
    expect((await fetch('text/html; charset=GBK')).nativeTextCharset).toBe('gbk');
    expect((await fetch('text/html; charset=gbk; version=1')).nativeTextCharset).toBeUndefined();
    expect((await fetch('text/html; charset="gbk"')).nativeTextCharset).toBeUndefined();
    expect((await fetch('text/html; charset=utf-8; charset=gbk')).nativeTextCharset).toBeUndefined();
    expect((await fetch('text/html; charset =gbk')).nativeTextCharset).toBeUndefined();
    Object.defineProperty(Platform, 'OS', {configurable:true, value:'android'});
    expect((await fetch('text/html; charset=gbk')).nativeTextCharset).toBeUndefined();
  } finally { Object.defineProperty(Platform, 'OS', original); }
});
