import {
  decodeVideoSource,
  isAdUrl,
  isM3u8Url,
  normalizeVideoUrl,
} from '@/collector/webview/decode-video-source';
import { RoadStage, resolveRuleUrl } from '@/collector/engine/road-stage';
import { CookieStore } from '@/collector/http/cookie-store';
import { buildPluginHttpHeaders } from '@/collector/http/headers';
import { HttpClient } from '@/collector/http/http-client';
import { RuleEngine } from '@/collector/engine/rule-engine';
import { parsePluginRule } from '@/collector/models/plugin-rule';

describe('decodeVideoSource', () => {
  it('extracts m3u8 from iframe query params', () => {
    const iframe =
      'https://player.example.com/embed?url=https%3A%2F%2Fcdn.example.com%2Fvideo.m3u8';
    expect(decodeVideoSource(iframe)).toContain('video.m3u8');
  });
});

describe('normalizeVideoUrl', () => {
  it('resolves relative and protocol-relative media urls', () => {
    expect(
      normalizeVideoUrl('/stream/play?id=1', 'https://player.example.com/ep/1'),
    ).toBe('https://player.example.com/stream/play?id=1');
    expect(
      normalizeVideoUrl(
        '//cdn.example.com/live.m3u8',
        'https://player.example.com',
      ),
    ).toBe('https://cdn.example.com/live.m3u8');
  });

  it('rejects blobs, ads and non-http schemes', () => {
    expect(
      normalizeVideoUrl('blob:https://example.com/1', 'https://example.com'),
    ).toBeNull();
    expect(
      normalizeVideoUrl(
        'https://doubleclick.net/ad.mp4',
        'https://example.com',
      ),
    ).toBeNull();
    expect(
      normalizeVideoUrl('data:video/mp4;base64,AA==', 'https://example.com'),
    ).toBeNull();
  });
});

describe('url helpers', () => {
  it('detects ad urls', () => {
    expect(isAdUrl('https://googleads.example.com/x')).toBe(true);
    expect(isAdUrl('https://cdn.example.com/x.m3u8')).toBe(false);
  });

  it('detects m3u8 urls', () => {
    expect(isM3u8Url('https://cdn.example.com/play.m3u8?token=1')).toBe(true);
    expect(isM3u8Url('https://cdn.example.com/play.mp4')).toBe(false);
  });
});

describe('resolveRuleUrl', () => {
  it('classifies root-relative urls explicitly for the React Native URL implementation', () => {
    expect('/detail/18677/').not.toMatch(/^https?:\/\//i);
    expect(
      resolveRuleUrl('https://www.mxdm6.com/', '/detail/18677/'),
    ).toBe('https://www.mxdm6.com/detail/18677/');
  });

  it('resolves root-relative, path-relative and absolute episode urls', () => {
    expect(resolveRuleUrl('https://example.com/base/', '/play/1')).toBe(
      'https://example.com/play/1',
    );
    expect(resolveRuleUrl('https://example.com/base/', 'play/1')).toBe(
      'https://example.com/base/play/1',
    );
    expect(
      resolveRuleUrl(
        'https://example.com/base/',
        'http://media.example.net/1.m3u8',
      ),
    ).toBe('http://media.example.net/1.m3u8');
  });

  it('preserves ports and rejects invalid base urls', () => {
    expect(resolveRuleUrl('http://localhost:8080/site/', '../play/1')).toBe(
      'http://localhost:8080/play/1',
    );
    expect(() => resolveRuleUrl('', '/play/1')).toThrow(
      '规则缺少有效的 baseUrl',
    );
  });

  it('upgrades same-host detail urls to the secure scheme used by the rule', () => {
    expect(
      resolveRuleUrl(
        'https://www.agedm.io/',
        'http://www.agedm.io/detail/20220121',
      ),
    ).toBe('https://www.agedm.io/detail/20220121');
  });
});

describe('iOS-compatible plugin requests', () => {
  it('does not set transport-controlled headers and overrides names case-insensitively', () => {
    const headers = buildPluginHttpHeaders({
      extra: { 'User-Agent': 'Kazumi-iOS' },
    });
    expect(
      Object.keys(headers).some(name => name.toLowerCase() === 'connection'),
    ).toBe(false);
    expect(
      Object.entries(headers).filter(
        ([name]) => name.toLowerCase() === 'user-agent',
      ),
    ).toEqual([['User-Agent', 'Kazumi-iOS']]);
  });

  it('reuses cookies and the configured user agent for the detail request', async () => {
    const getText = jest.fn().mockResolvedValue({
      status: 200,
      text: '<html><body></body></html>',
    });
    const cookies = new CookieStore();
    cookies.saveFromDocumentCookie(
      'TEST',
      'https://example.com/search',
      'clearance=ok',
    );
    const stage = new RoadStage({ getText } as never, cookies);
    const rule = parsePluginRule({
      name: 'TEST',
      baseURL: 'https://example.com/',
      userAgent: 'Kazumi-iOS',
      chapterRoads: '//ul',
      chapterResult: '//a',
    });

    await stage.fetchRoads(rule, '/detail/1');

    expect(getText).toHaveBeenCalledWith('https://example.com/detail/1', {
      referer: 'https://example.com/',
      'user-agent': 'Kazumi-iOS',
      Cookie: 'clearance=ok',
    });
  });

  it('keeps episodes whose anchor has no title, like the Flutter source', () => {
    const stage = new RoadStage();
    const rule = parsePluginRule({
      name: 'TEST',
      baseURL: 'https://example.com/',
      chapterRoads: '//ul',
      chapterResult: '//a',
    });

    expect(
      stage.parseRoadHtml(
        rule,
        '<html><body><ul><li><a href="/play/1"></a></li></ul></body></html>',
      ),
    ).toEqual([
      {
        name: '播放线路1',
        data: ['https://example.com/play/1'],
        identifier: ['第1集'],
      },
    ]);
  });

  it('retries an iOS native network failure with system-managed headers', async () => {
    const originalFetch = globalThis.fetch;
    const fetchMock = jest
      .fn()
      .mockRejectedValueOnce(new TypeError('Network request failed'))
      .mockResolvedValueOnce({
        status: 200,
        text: jest.fn().mockResolvedValue('<html>ok</html>'),
      });
    globalThis.fetch = fetchMock as never;
    try {
      await expect(
        new HttpClient().getText('https://example.com/detail/1', {
          referer: 'https://example.com/',
          Cookie: 'clearance=ok',
        }),
      ).resolves.toEqual({ status: 200, text: '<html>ok</html>' });

      expect(fetchMock).toHaveBeenNthCalledWith(2,
        'https://example.com/detail/1',
        {
          method: 'GET',
          headers: {
            Accept: 'text/html,*/*;q=0.8',
            referer: 'https://example.com/',
            Cookie: 'clearance=ok',
          },
        },
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe('RuleEngine.resolveVideo', () => {
  it('returns direct episode urls without invoking the WebView sniffer', async () => {
    const sniffer = {
      resolve: jest.fn(),
      cancel: jest.fn(),
    };
    const engine = new RuleEngine(undefined, undefined, undefined, sniffer);
    const rule = parsePluginRule({
      name: 'DIRECT',
      baseURL: 'https://example.com/base/',
      useWebview: false,
    });

    await expect(engine.resolveVideo(rule, '/media/1.m3u8')).resolves.toEqual({
      url: 'https://example.com/media/1.m3u8',
      offset: 0,
      type: 'online',
    });
    expect(sniffer.resolve).not.toHaveBeenCalled();
  });
});
