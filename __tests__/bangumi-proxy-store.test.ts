import {
  DEFAULT_BANGUMI_PROXY_ENTRIES,
  isBuiltinBangumiProxyEntry,
  isKazumiOfficialProxyEntry,
} from '@/stores/bangumi-proxy-store';

describe('Kazumi Bangumi proxy', () => {
  it('uses the Kazumi-owned mirror as the first built-in endpoint', () => {
    expect(DEFAULT_BANGUMI_PROXY_ENTRIES[0]).toMatchObject({
      id: 'kazumi-official',
      nextBaseUrl: 'https://api.kazumi.fyi',
      apiBaseUrl: 'https://api.kazumi.fyi',
    });
    expect(isBuiltinBangumiProxyEntry('kazumi-official')).toBe(true);
    expect(isKazumiOfficialProxyEntry('kazumi-official')).toBe(true);
    expect(isKazumiOfficialProxyEntry('bangumi-lol')).toBe(false);
  });
});
