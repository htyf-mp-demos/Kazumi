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
    expect(resolveRuleUrl('https://www.mxdm6.com/', '/detail/18677/')).toBe(
      'https://www.mxdm6.com/detail/18677',
    );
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

  it('preserves ports and follows Flutter passthrough for an absent base URL', () => {
    expect(resolveRuleUrl('http://localhost:8080/site/', '../play/1')).toBe(
      'http://localhost:8080/play/1',
    );
    expect(resolveRuleUrl('', '/play/1')).toBe('/play/1');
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

  it('keeps XPath chapter requests free of stored cookies and playback UA as in Source', async () => {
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

    expect(getText).toHaveBeenCalledWith(
      'https://example.com/detail/1',
      {
        referer: 'https://example.com//',
      },
      undefined,
    );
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

  it('preserves Source single-attempt behavior and verified headers on a native network failure', async () => {
    const failure = new TypeError('Network request failed');
    const request = jest.spyOn(globalThis, 'fetch').mockRejectedValue(failure);
    try {
      await expect(
        new HttpClient().getText('https://example.com/detail/1', {
          referer: 'https://example.com/',
          Cookie: 'clearance=ok',
          'User-Agent': 'Verified/137',
        }),
      ).rejects.toBe(failure);
      expect(request).toHaveBeenCalledTimes(1);
      expect(request.mock.calls[0][1]?.headers).toMatchObject({
        Cookie: 'clearance=ok',
        'User-Agent': 'Verified/137',
        Connection: 'keep-alive',
      });
    } finally {
      request.mockRestore();
    }
  });
});

describe('RuleEngine.resolveVideo', () => {
  it('uses the sniffer even when the legacy useWebview flag is false', async () => {
    const sniffer = {
      resolve: jest.fn(async () => ({
        url: 'https://cdn.example.com/resolved.m3u8',
        offset: 0,
        type: 'online' as const,
      })),
      cancel: jest.fn(),
    };
    const engine = new RuleEngine(undefined, undefined, undefined, sniffer);
    const rule = parsePluginRule({
      name: 'LEGACY',
      baseURL: 'https://example.com/base/',
      useWebview: false,
    });
    await expect(engine.resolveVideo(rule, '/episode')).resolves.toMatchObject({
      url: 'https://cdn.example.com/resolved.m3u8',
    });
    expect(sniffer.resolve).toHaveBeenCalledWith(
      'https://example.com/episode',
      expect.objectContaining({ useLegacyParser: false }),
    );
  });
});
