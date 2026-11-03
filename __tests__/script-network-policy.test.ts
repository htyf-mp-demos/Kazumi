import { createDefaultScriptNetworkHost, createScriptNetworkHost, isPublicScriptUrl } from '@/collector/script/script-network-policy';
import type { ScriptRedirectClient } from '@/collector/script/script-redirect-transport';

it.each([
  'http://127.0.0.1/', 'http://127.1/', 'http://2130706433/', 'http://0x7f000001/',
  'http://0177.0.0.1/', 'http://%31%32%37.0.0.1/', 'http://192.168.1.1/',
  'http://10.0.0.1/', 'http://100.64.0.1/', 'http://169.254.1.1/',
  'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://[fc00::1]/',
  'http://localhost/', 'http://sub.localhost/', 'http://device.local/',
  'http://router/', 'http://name.internal/', 'http://user:pass@google.com/',
  'file:///etc/passwd', 'https://999.999.999.999/',
])('rejects direct non-public or malformed destination %s', url => {
  expect(isPublicScriptUrl(url)).toBe(false);
});

it.each([
  'https://search.cctv.com/search.php?q=新闻', 'http://example.com/path',
  'https://8.8.8.8/', 'https://[2001:4860:4860::8888]/',
])('permits supported public-looking destination %s', url => {
  expect(isPublicScriptUrl(url)).toBe(true);
});

it('checks every redirect before the native transport can reach a private address', async () => {
  const client: ScriptRedirectClient = {
    request:jest.fn(async request => ({
      url:request.url, status:302, redirected:false, headers:[{ key:'Location', value:'http://127.1/admin' }],
    })),
    cancelRequest:jest.fn(),
  };
  const host = createScriptNetworkHost(client);
  await expect(host('request', { url:'https://example.com/start' }, new AbortController().signal))
    .rejects.toThrow(/授权/);
  expect(client.request).toHaveBeenCalledTimes(1);
});

it('fetches normal data through the injected per-hop native client', async () => {
  const client: ScriptRedirectClient = {
    request:jest.fn(async request => ({
      url:request.url, status:200, redirected:false, headers:[], bodyString:'{"list":[]}',
    })), cancelRequest:jest.fn(),
  };
  const host = createScriptNetworkHost(client);
  await expect(host('request', { url:'https://example.com/search', options:{ data:{ word:'动画' } } }, new AbortController().signal))
    .resolves.toMatchObject({ content:'{"list":[]}', headers:{ status:'HTTP 200' } });
  expect(client.request).toHaveBeenCalledWith(expect.objectContaining({
    url:'https://example.com/search?word=%E5%8A%A8%E7%94%BB', followRedirects:false, credentials:'omit',
  }));
});

it('reports a missing native network module only when a script actually requests it', () => {
  expect(() => createDefaultScriptNetworkHost()).toThrow('当前环境不支持逐跳网络请求');
});

it('can carry an approximately three-megabyte rule asset but rejects larger responses', async () => {
  const client: ScriptRedirectClient = {
    request:jest.fn().mockResolvedValueOnce({url:'https://example.com/lib.js',status:200,redirected:false,headers:[],bodyString:'x'.repeat(2_993_334)})
      .mockResolvedValueOnce({url:'https://example.com/lib.js',status:200,redirected:false,headers:[],bodyString:'x'.repeat(3_000_001)}),
    cancelRequest:jest.fn(),
  };
  const host = createScriptNetworkHost(client), signal = new AbortController().signal;
  const result = await host('request',{url:'https://example.com/lib.js'},signal) as {content:string};
  expect(result.content.length).toBe(2_993_334);
  await expect(host('request',{url:'https://example.com/lib.js'},signal)).rejects.toThrow(/过大/);
});
