import { RuleEngine } from '@/collector/engine/rule-engine';
import { parsePluginRule } from '@/collector/models/plugin-rule';

const rule = parsePluginRule({
  name: 'api-captcha-fixture',
  baseURL: 'https://fixture.test',
  searchMode: 'api',
  searchApiConfig: { request: { url: 'https://fixture.test/search' } },
  antiCrawlerConfig: {
    enabled: true,
    captchaDetectType: 2,
    captchaDetectValue: 'verify please',
  },
});

function respond(body: string, status = 200, headers = new Headers()) {
  jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    headers,
    text: async () => body,
  } as Response);
}

afterEach(() => jest.restoreAllMocks());

it.each([403, 429, 503])('classifies API HTTP %i challenge as captcha', async status => {
  respond('<html>verify please</html>', status);
  expect((await new RuleEngine().searchAll([rule], 'anime'))[0].status).toBe('captcha');
});

it('recognizes an empty Cloudflare challenge response', async () => {
  respond('', 403, new Headers({ 'cf-mitigated': 'challenge' }));
  expect((await new RuleEngine().searchAll([rule], 'anime'))[0].status).toBe('captcha');
});

it('recognizes a successful HTTP response containing an HTML challenge', async () => {
  respond('<html>verify please</html>');
  expect((await new RuleEngine().searchAll([rule], 'anime'))[0].status).toBe('captcha');
});

it('does not confuse a valid result mentioning the challenge text with a challenge', async () => {
  respond('{"data":[{"name":"verify please","url":"/anime"}]}');
  expect((await new RuleEngine().searchAll([rule], 'anime'))[0].status).toBe('success');
});

it('retains the usual error and empty-result statuses for unrelated responses', async () => {
  respond('<html>unrelated error</html>');
  expect((await new RuleEngine().searchAll([rule], 'anime'))[0].status).toBe('error');
  jest.restoreAllMocks();
  respond('{"data":[]}');
  expect((await new RuleEngine().searchAll([rule], 'anime'))[0].status).toBe('noResult');
});

it('does not classify challenges when the rule disables verification', async () => {
  respond('<html>verify please</html>');
  const disabled = { ...rule, antiCrawlerConfig: { ...rule.antiCrawlerConfig, enabled: false } };
  expect((await new RuleEngine().searchAll([disabled], 'anime'))[0].status).toBe('error');
});
